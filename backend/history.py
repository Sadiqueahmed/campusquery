"""
history.py — Persistent JSON-backed query history store (capped at 50 recent queries).
"""

from datetime import datetime, timezone
import json
import logging
import os
import tempfile
import threading
import uuid
from typing import Optional, List, Dict, Any

MAX_HISTORY_ENTRIES = 50
HISTORY_PATH = os.getenv("HISTORY_PATH") or os.path.join(
    os.path.dirname(__file__), "query_history.json"
)

_lock = threading.Lock()
logger = logging.getLogger(__name__)


def _load_history_unlocked() -> List[Dict[str, Any]]:
    if not os.path.isfile(HISTORY_PATH):
        return []
    try:
        with open(HISTORY_PATH, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, list):
            return data[:MAX_HISTORY_ENTRIES]
    except Exception as exc:
        logger.warning("Failed to load query history from %s: %s", HISTORY_PATH, exc)
    return []


def _save_history_unlocked(entries: List[Dict[str, Any]]) -> None:
    parent = os.path.dirname(os.path.abspath(HISTORY_PATH))
    os.makedirs(parent, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".history_", suffix=".json", dir=parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(entries[:MAX_HISTORY_ENTRIES], fh, ensure_ascii=False, indent=2)
        os.replace(tmp_path, HISTORY_PATH)
    except Exception:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
        raise


def add_entry(
    question: str,
    sql: Optional[str],
    answer: str,
    row_count: int,
    status: str = "success",
) -> Dict[str, Any]:
    """Record a query execution in the persistent history log."""
    entry = {
        "id": str(uuid.uuid4()),
        "question": question,
        "sql": sql,
        "answer": answer[:500] if answer else "",
        "row_count": row_count,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "status": status,
    }
    with _lock:
        entries = _load_history_unlocked()
        entries.insert(0, entry)  # Prepend latest first
        entries = entries[:MAX_HISTORY_ENTRIES]
        _save_history_unlocked(entries)
    return entry


def get_history() -> List[Dict[str, Any]]:
    """Return the list of recorded history items (most recent first)."""
    with _lock:
        return list(_load_history_unlocked())


def clear_history() -> None:
    """Clear all recorded history."""
    with _lock:
        _save_history_unlocked([])
