"""
llm_client.py — Unified LLM interface supporting Groq, Gemini, and Ollama.

Each provider returns raw text. The caller is responsible for JSON parsing.
Temperature 0 is used for SQL generation (deterministic output).
"""

import os
import json
import httpx
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

_GEMINI_FALLBACK_MODELS = (
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
)


def get_provider_name() -> str:
    return os.getenv("LLM_PROVIDER", "groq").strip().lower()


def _get_config() -> dict:
    """Return provider-specific configuration."""
    provider = get_provider_name()
    if provider == "groq":
        return {
            "provider": provider,
            "api_key": os.getenv("GROQ_API_KEY", "").strip(),
            "model": os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip(),
            "url": "https://api.groq.com/openai/v1/chat/completions",
        }
    elif provider == "gemini":
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        return {
            "provider": provider,
            "api_key": api_key,
            "model": model,
            "url": f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        }
    elif provider == "ollama":
        base_url = os.getenv("OLLAMA_URL", "http://localhost:11434").strip().rstrip("/")
        return {
            "provider": provider,
            "api_key": "",  # Ollama is local, no key needed
            "model": os.getenv("OLLAMA_MODEL", "llama3.1").strip(),
            "url": f"{base_url}/api/chat",
        }
    else:
        raise ValueError(f"Unknown LLM_PROVIDER: {provider}")


def is_configured() -> bool:
    """Check if the LLM provider has the necessary credentials."""
    try:
        cfg = _get_config()
    except ValueError:
        return False
    if cfg["provider"] in ("groq", "gemini"):
        key = cfg["api_key"]
        return bool(key) and not key.startswith("your_")
    # Ollama doesn't need a key
    return True


async def chat(
    system_prompt: str,
    user_message: str,
    temperature: float = 0,
    json_mode: bool = True,
) -> str:
    """
    Send a chat message to the configured LLM and return the response text.
    Raises httpx.HTTPStatusError or ValueError on failure.
    """
    cfg = _get_config()
    provider = cfg["provider"]

    if provider == "groq":
        return await _chat_openai_compatible(cfg, system_prompt, user_message, temperature, json_mode)
    elif provider == "gemini":
        return await _chat_gemini(cfg, system_prompt, user_message, temperature, json_mode)
    elif provider == "ollama":
        return await _chat_ollama(cfg, system_prompt, user_message, temperature, json_mode)
    else:
        raise ValueError(f"Unknown LLM_PROVIDER: {provider}")


async def _chat_openai_compatible(
    cfg: dict, system: str, user: str, temp: float, json_mode: bool = True
) -> str:
    """Groq uses the OpenAI-compatible API."""
    headers = {
        "Authorization": f"Bearer {cfg['api_key']}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": cfg["model"],
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": temp,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}  # Groq supports JSON mode
    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(cfg["url"], headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
        choices = data.get("choices") or []
        if not choices or not choices[0].get("message", {}).get("content"):
            raise ValueError("Groq returned an empty response.")
        return choices[0]["message"]["content"]


async def _chat_gemini(
    cfg: dict, system: str, user: str, temp: float, json_mode: bool = True
) -> str:
    """Google Gemini REST API with automatic fallback on transient/unavailable models."""
    gen_config: dict = {"temperature": temp}
    if json_mode:
        gen_config["responseMimeType"] = "application/json"

    headers = {
        "x-goog-api-key": cfg["api_key"],
        "Content-Type": "application/json",
    }
    payload = {
        "system_instruction": {"parts": [{"text": system}]},
        "contents": [{"parts": [{"text": user}]}],
        "generationConfig": gen_config,
    }
    candidates = [cfg["model"]] + [m for m in _GEMINI_FALLBACK_MODELS if m != cfg["model"]]
    last_exc: Exception | None = None

    async with httpx.AsyncClient(timeout=20) as client:
        for model in candidates:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            try:
                resp = await client.post(url, headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()
                resp_candidates = data.get("candidates") or []
                if not resp_candidates:
                    raise ValueError(f"Gemini model '{model}' returned no candidates.")
                parts = resp_candidates[0].get("content", {}).get("parts") or []
                if not parts or "text" not in parts[0]:
                    raise ValueError(f"Gemini model '{model}' returned empty content.")
                return parts[0]["text"]
            except httpx.HTTPStatusError as exc:
                last_exc = exc
                if exc.response.status_code in (404, 429, 500, 503):
                    continue
                raise
            except httpx.TimeoutException as exc:
                last_exc = exc
                continue

    assert last_exc is not None
    raise last_exc


async def _chat_ollama(
    cfg: dict, system: str, user: str, temp: float, json_mode: bool = True
) -> str:
    """Local Ollama API."""
    payload = {
        "model": cfg["model"],
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "stream": False,
        "options": {"temperature": temp},
    }
    if json_mode:
        payload["format"] = "json"
    async with httpx.AsyncClient(timeout=120) as client:
        resp = await client.post(cfg["url"], json=payload)
        resp.raise_for_status()
        data = resp.json()
        content = data.get("message", {}).get("content")
        if not content:
            raise ValueError("Ollama returned an empty response.")
        return content
