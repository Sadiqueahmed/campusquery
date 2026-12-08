"""
llm_client.py — Thin, provider-agnostic LLM client for Groq, Gemini, and Ollama.
"""

import os
from typing import Optional

import httpx
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

_GEMINI_FALLBACK_MODELS = (
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
)

_client: Optional[httpx.AsyncClient] = None


def _get_http_client() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(timeout=30)
    return _client


async def close_client() -> None:
    """Close the shared HTTP client on application shutdown."""
    global _client
    if _client is not None and not _client.is_closed:
        await _client.aclose()
        _client = None


def get_provider_name() -> str:
    return os.getenv("LLM_PROVIDER", "groq").strip().lower()


def _get_config() -> dict:
    """Return provider-specific configuration from environment variables."""
    provider = get_provider_name()
    if provider == "groq":
        return {
            "provider": provider,
            "api_key": os.getenv("GROQ_API_KEY", "").strip(),
            "model": os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip(),
            "url": "https://api.groq.com/openai/v1/chat/completions",
        }
    if provider == "gemini":
        model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        return {
            "provider": provider,
            "api_key": os.getenv("GEMINI_API_KEY", "").strip(),
            "model": model,
            "url": f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        }
    if provider == "ollama":
        base_url = os.getenv("OLLAMA_URL", "http://localhost:11434").strip().rstrip("/")
        return {
            "provider": provider,
            "api_key": "",
            "model": os.getenv("OLLAMA_MODEL", "llama3.1").strip(),
            "url": f"{base_url}/api/chat",
        }
    raise ValueError(f"Unknown LLM_PROVIDER: {provider}")


def is_configured() -> bool:
    """Check if the configured LLM provider has credentials."""
    try:
        cfg = _get_config()
    except ValueError:
        return False
    if cfg["provider"] in ("groq", "gemini"):
        key = cfg["api_key"]
        return bool(key) and not key.startswith("your_")
    return True


async def chat(
    system_prompt: str,
    user_message: str,
    temperature: float = 0,
    json_mode: bool = True,
) -> str:
    """Send a system + user message to the configured LLM and return raw text."""
    cfg = _get_config()
    provider = cfg["provider"]

    if provider == "groq":
        return await _chat_openai_compatible(cfg, system_prompt, user_message, temperature, json_mode)
    if provider == "gemini":
        return await _chat_gemini(cfg, system_prompt, user_message, temperature, json_mode)
    if provider == "ollama":
        return await _chat_ollama(cfg, system_prompt, user_message, temperature, json_mode)
    raise ValueError(f"Unknown LLM_PROVIDER: {provider}")


async def _chat_openai_compatible(
    cfg: dict, system: str, user: str, temp: float, json_mode: bool = True
) -> str:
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
        payload["response_format"] = {"type": "json_object"}

    resp = await _get_http_client().post(cfg["url"], headers=headers, json=payload, timeout=60)
    resp.raise_for_status()
    choices = resp.json().get("choices") or []
    content = choices[0].get("message", {}).get("content") if choices else None
    if not content:
        raise ValueError("Groq returned an empty response.")
    return content


async def _chat_gemini(
    cfg: dict, system: str, user: str, temp: float, json_mode: bool = True
) -> str:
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
    last_exc: Optional[Exception] = None
    client = _get_http_client()

    for model in candidates:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            resp = await client.post(url, headers=headers, json=payload, timeout=20)
            resp.raise_for_status()
            resp_candidates = resp.json().get("candidates") or []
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

    resp = await _get_http_client().post(cfg["url"], json=payload, timeout=120)
    resp.raise_for_status()
    content = resp.json().get("message", {}).get("content")
    if not content:
        raise ValueError("Ollama returned an empty response.")
    return content
