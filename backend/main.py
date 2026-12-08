"""
main.py — FastAPI backend for CampusQuery.
"""

import asyncio
import csv
import io
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

try:
    from slowapi import Limiter
    from slowapi.errors import RateLimitExceeded
    from slowapi.util import get_remote_address

    _HAS_SLOWAPI = True
except ImportError:
    _HAS_SLOWAPI = False

import database
import history
import llm_client
from query_engine import process_question
from sql_validator import ValidationError, validate

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not database.db_exists():
        logger.warning("Database not found. Run 'python seed.py' first.")
    yield
    await llm_client.close_client()


app = FastAPI(title="CampusQuery API", version="1.0.0", lifespan=lifespan)

if _HAS_SLOWAPI:
    limiter = Limiter(key_func=get_remote_address)
    app.state.limiter = limiter

    @app.exception_handler(RateLimitExceeded)
    async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
        return JSONResponse(
            status_code=429,
            content={"error": {"code": "rate_limited", "message": "Too many requests. Please slow down."}},
        )

    _rate_limit = limiter.limit
else:
    def _rate_limit(*_args, **_kwargs):
        return lambda fn: fn


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatTurn(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: str = Field(..., max_length=2000)
    sql: str | None = Field(default=None, max_length=4000)


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=500)
    history: list[ChatTurn] = Field(default_factory=list, max_length=12)


class ErrorDetail(BaseModel):
    code: str
    message: str


class ChatResponse(BaseModel):
    answer: str
    sql: str | None = None
    columns: list = []
    rows: list = []
    row_count: int = 0
    csv_available: bool = False
    error: ErrorDetail | None = None


class ExportRequest(BaseModel):
    sql: str = Field(..., min_length=1, max_length=4000)


class HealthResponse(BaseModel):
    status: str
    db_connected: bool
    counts: dict = {}
    llm_provider: str
    llm_configured: bool


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error("Unhandled error: %s", exc, exc_info=True)
    return JSONResponse(
        status_code=500,
        content={
            "answer": "An unexpected error occurred. Please try again.",
            "sql": None,
            "columns": [],
            "rows": [],
            "row_count": 0,
            "csv_available": False,
            "error": {"code": "server_error", "message": "Internal server error."},
        },
    )


@app.get("/api/health", response_model=HealthResponse)
def health():
    db_ok = database.db_exists()
    counts = database.get_table_counts() if db_ok else {}
    return HealthResponse(
        status="ok" if db_ok else "db_missing",
        db_connected=db_ok,
        counts=counts,
        llm_provider=llm_client.get_provider_name(),
        llm_configured=llm_client.is_configured(),
    )


@app.post("/api/chat", response_model=ChatResponse)
@_rate_limit("30/minute")
async def chat_endpoint(request: Request, req: ChatRequest):
    if not database.db_exists():
        return ChatResponse(
            answer="Database not found. Please run 'python seed.py' to set up the database.",
            error=ErrorDetail(code="db_missing", message="student_data.db not found."),
        )

    result = await process_question(
        req.question,
        history=[turn.model_dump() for turn in req.history],
    )

    error = ErrorDetail(**result["error"]) if result.get("error") else None
    if error:
        status = "refused" if error.code in ("cannot_answer", "blocked_unsafe_sql") else "error"
    else:
        status = "success"

    await asyncio.to_thread(
        history.add_entry,
        question=req.question,
        sql=result.get("sql"),
        answer=result["answer"],
        row_count=result.get("row_count", 0),
        status=status,
    )

    return ChatResponse(
        answer=result["answer"],
        sql=result.get("sql"),
        columns=result.get("columns", []),
        rows=result.get("rows", []),
        row_count=result.get("row_count", 0),
        csv_available=result.get("csv_available", False),
        error=error,
    )


@app.get("/api/history")
def get_history_endpoint():
    """Return recent query history."""
    return history.get_history()


@app.delete("/api/history")
def clear_history_endpoint():
    """Clear query history."""
    history.clear_history()
    return {"cleared": True}


@app.post("/api/export-csv")
@_rate_limit("20/minute")
def export_csv(request: Request, req: ExportRequest):
    """Re-validate SQL, execute read-only, and stream a formula-safe UTF-8 BOM CSV."""
    if not database.db_exists():
        return JSONResponse(
            status_code=503,
            content={"error": {"code": "db_missing", "message": "student_data.db not found."}},
        )

    try:
        clean_sql = validate(req.sql)
    except ValidationError as ve:
        return JSONResponse(
            status_code=400,
            content={"error": {"code": ve.code, "message": ve.message}},
        )

    try:
        result = database.execute_query(clean_sql)
    except Exception as exc:
        return JSONResponse(
            status_code=400,
            content={"error": {"code": "query_failed", "message": str(exc)}},
        )

    output = io.StringIO()
    output.write("\ufeff")
    writer = csv.writer(output)
    writer.writerow(result["columns"])

    for row in result["rows"]:
        safe_row = []
        for cell in row:
            if isinstance(cell, str) and cell and (
                cell[0] in ("=", "+", "-", "@", "\t", "\r", "\n")
                or cell.lstrip()[:1] in ("=", "+", "-", "@")
            ):
                cell = "'" + cell
            safe_row.append(cell)
        writer.writerow(safe_row)

    output.seek(0)
    headers = {"Content-Disposition": 'attachment; filename="campusquery_results.csv"'}
    if result.get("truncated"):
        headers["X-Truncated"] = "true"

    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers=headers,
    )


# Serve built React frontend when present (Docker / single-port mode)
_DIST_DIR = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if _DIST_DIR.is_dir():
    _DIST_ROOT = _DIST_DIR.resolve()
    if (_DIST_DIR / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=_DIST_DIR / "assets"), name="assets")

    @app.get("/{full_path:path}")
    async def serve_frontend(full_path: str):
        if full_path == "api" or full_path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "Not Found"})
        target = (_DIST_DIR / full_path).resolve()
        if target.is_relative_to(_DIST_ROOT) and target.is_file():
            return FileResponse(target)
        return FileResponse(
            _DIST_DIR / "index.html",
            headers={"Cache-Control": "no-cache, no-store, must-revalidate"},
        )
