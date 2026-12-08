"""
database.py — Read-only SQLite access with defense-in-depth security.

Security layers:
 1. URI mode with ?mode=ro (VFS-level read-only)
 2. PRAGMA query_only = ON (SQLite-level write block)
 3. set_authorizer callback (allows SELECT/READ/FUNCTION, blocks sqlite_* tables)
 4. Progress handler timeout (aborts runaway queries)
 5. Row cap via fetchmany(MAX_ROWS)
"""

import os
import sqlite3
from pathlib import Path

DB_PATH = os.getenv("DB_PATH") or os.path.join(os.path.dirname(__file__), "student_data.db")
MAX_ROWS = 500

_ALLOWED_ACTIONS = {
    sqlite3.SQLITE_SELECT,
    sqlite3.SQLITE_READ,
    sqlite3.SQLITE_FUNCTION,
}


def _authorizer(action, arg1, arg2, db_name, trigger_name):
    """Allow read-only SELECT/READ/FUNCTION ops and block sqlite_* internal tables."""
    if action == sqlite3.SQLITE_READ and arg1 and arg1.lower().startswith("sqlite_"):
        return sqlite3.SQLITE_DENY
    if action in _ALLOWED_ACTIONS:
        return sqlite3.SQLITE_OK
    return sqlite3.SQLITE_DENY


def _ro_uri() -> str:
    """Build a SQLite read-only URI safe for paths with spaces or special characters."""
    return f"{Path(DB_PATH).resolve().as_uri()}?mode=ro"


def get_read_connection() -> sqlite3.Connection:
    """Open a hardened read-only SQLite connection."""
    conn = sqlite3.connect(_ro_uri(), uri=True)
    conn.execute("PRAGMA query_only = ON")
    conn.execute("PRAGMA foreign_keys = ON")
    conn.set_authorizer(_authorizer)
    conn.set_progress_handler(lambda: 1, 1_000_000)
    return conn


def execute_query(sql: str, params: tuple = ()) -> dict:
    """Execute a validated read-only SQL query and return bounded results."""
    conn = get_read_connection()
    try:
        cur = conn.execute(sql, params)
        columns = [desc[0] for desc in cur.description] if cur.description else []
        rows = cur.fetchmany(MAX_ROWS)
        truncated = cur.fetchone() is not None
        return {
            "columns": columns,
            "rows": [list(row) for row in rows],
            "row_count": len(rows),
            "truncated": truncated,
        }
    finally:
        conn.close()


def get_schema() -> str:
    """Read CREATE TABLE statements for the LLM prompt."""
    # Uses a direct ?mode=ro connection because _authorizer blocks sqlite_master.
    conn = sqlite3.connect(_ro_uri(), uri=True)
    conn.execute("PRAGMA query_only = ON")
    try:
        cur = conn.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
        )
        schemas = [row[0] for row in cur.fetchall() if row[0]]
        return "\n\n".join(schemas)
    finally:
        conn.close()


def get_distinct_values() -> dict:
    """Fetch distinct values used in the LLM prompt for exact matching."""
    conn = get_read_connection()
    try:
        queries = {
            "student_departments": "SELECT DISTINCT department FROM students ORDER BY department",
            "course_departments": "SELECT DISTINCT department FROM courses ORDER BY department",
            "course_names": "SELECT DISTINCT course_name FROM courses ORDER BY course_name",
            "course_codes": "SELECT course_code FROM courses ORDER BY course_code",
            "instructors": "SELECT DISTINCT instructor FROM courses ORDER BY instructor",
            "semesters": (
                "SELECT DISTINCT semester FROM enrollments "
                "ORDER BY CAST(SUBSTR(semester, -4) AS INTEGER) DESC, "
                "CASE WHEN semester LIKE 'Fall%' THEN 2 ELSE 1 END DESC"
            ),
            "grades": "SELECT DISTINCT grade FROM enrollments ORDER BY grade",
            "years": "SELECT DISTINCT year FROM students ORDER BY year",
        }
        return {
            label: [r[0] for r in conn.execute(sql).fetchall()]
            for label, sql in queries.items()
        }
    finally:
        conn.close()


def get_table_counts() -> dict:
    """Return row counts for health check and schema summary."""
    conn = get_read_connection()
    try:
        return {
            table: conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
            for table in ("students", "courses", "enrollments")
        }
    finally:
        conn.close()


def db_exists() -> bool:
    return os.path.isfile(DB_PATH)
