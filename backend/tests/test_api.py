"""
test_api.py — Integration tests for FastAPI endpoints and Text-to-SQL pipeline.
"""

import os
import sys
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import history as history_mod
import main
from main import app

client = TestClient(app, raise_server_exceptions=False)


@pytest.fixture(autouse=True)
def isolated_history_file(tmp_path):
    """Keep tests isolated from any local query_history.json file."""
    with patch.object(history_mod, "HISTORY_PATH", str(tmp_path / "query_history.json")):
        yield


def test_health_endpoint():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["db_connected"] is True
    assert "students" in data["counts"]
    assert "courses" in data["counts"]
    assert "enrollments" in data["counts"]
    assert "llm_provider" in data
    assert isinstance(data["llm_configured"], bool)


def test_chat_endpoint_success():
    mock_result = {
        "answer": "Rahul is enrolled in 3 courses.",
        "sql": "SELECT * FROM enrollments WHERE student_id = 1",
        "columns": ["id", "student_id", "course_id", "grade", "marks"],
        "rows": [[1, 1, 101, "A", 92]],
        "row_count": 1,
        "csv_available": True,
        "error": None,
    }
    with patch("main.process_question", new_callable=AsyncMock, return_value=mock_result):
        response = client.post("/api/chat", json={"question": "What courses is Rahul taking?"})
        assert response.status_code == 200
        data = response.json()
        assert data["answer"] == mock_result["answer"]
        assert data["sql"] == mock_result["sql"]
        assert data["row_count"] == 1
        assert data["csv_available"] is True
        assert data["error"] is None


def test_chat_endpoint_validation_empty():
    response = client.post("/api/chat", json={"question": ""})
    assert response.status_code == 422


def test_chat_endpoint_validation_too_long():
    response = client.post("/api/chat", json={"question": "A" * 501})
    assert response.status_code == 422


def test_export_csv_success():
    sql = "SELECT name, department FROM students LIMIT 3"
    response = client.post("/api/export-csv", json={"sql": sql})
    assert response.status_code == 200
    assert "text/csv" in response.headers["content-type"]
    assert 'attachment; filename="campusquery_results.csv"' in response.headers["content-disposition"]
    lines = response.content.decode("utf-8-sig").strip().splitlines()
    assert len(lines) >= 2
    assert lines[0] == "name,department"


def test_export_csv_formula_injection_defense():
    sql = (
        "SELECT '=HYPERLINK(\"http://evil.com\")' AS calc, "
        "'+cmd' AS plus, '@sum' AS at, ' =1+1' AS space_eq, "
        "char(9) || 'cmd' AS tab_cmd"
    )
    response = client.post("/api/export-csv", json={"sql": sql})
    assert response.status_code == 200
    lines = response.content.decode("utf-8-sig").strip().splitlines()
    assert len(lines) == 2
    row = lines[1]
    assert "'=" in row
    assert "'+cmd" in row
    assert "'@sum" in row
    assert "' =1+1" in row
    assert "'\tcmd" in row


def test_export_csv_blocked_unsafe_sql():
    response = client.post("/api/export-csv", json={"sql": "DROP TABLE students"})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "blocked_unsafe_sql"


def test_export_csv_empty_sql():
    response = client.post("/api/export-csv", json={"sql": ""})
    assert response.status_code == 422


def test_history_endpoints():
    assert client.delete("/api/history").json() == {"cleared": True}
    assert client.get("/api/history").json() == []

    mock_result = {
        "answer": "Test answer",
        "sql": "SELECT 1",
        "columns": ["1"],
        "rows": [[1]],
        "row_count": 1,
        "csv_available": False,
        "error": None,
    }
    with patch("main.process_question", new_callable=AsyncMock, return_value=mock_result):
        client.post("/api/chat", json={"question": "History test query"})

    assert os.path.isfile(history_mod.HISTORY_PATH)
    entries = client.get("/api/history").json()
    assert len(entries) == 1
    assert entries[0]["question"] == "History test query"
    assert entries[0]["status"] == "success"

    assert client.delete("/api/history").json() == {"cleared": True}
    assert client.get("/api/history").json() == []


@pytest.mark.skipif(not main._DIST_DIR.is_dir(), reason="frontend/dist not built")
def test_frontend_static_serving():
    response = client.get("/")
    assert response.status_code == 200
    assert "text/html" in response.headers["content-type"]
    assert "CampusQuery" in response.text


def test_chat_conversational_fast_path():
    hello = client.post("/api/chat", json={"question": "hello"}).json()
    assert hello["error"] is None
    assert hello["sql"] is None
    assert "Mathematics" in hello["answer"]

    schema = client.post("/api/chat", json={"question": "What tables do you have?"}).json()
    assert schema["error"] is None
    assert "students" in schema["answer"]
    assert "courses" in schema["answer"]
    assert "enrollments" in schema["answer"]

    grade = client.post("/api/chat", json={"question": "What is the grading scale?"}).json()
    assert grade["error"] is None
    assert "A+" in grade["answer"]
    assert "90" in grade["answer"]


def test_schema_regex_does_not_hijack_data_queries():
    from query_engine import _match_conversational

    assert _match_conversational("Show students in courses table with marks > 80") is None
    assert _match_conversational("What tables do you have?") is not None


def test_chat_returns_clear_error_when_llm_unconfigured():
    with patch("query_engine.is_configured", return_value=False):
        res = client.post("/api/chat", json={"question": "List computer science students"})
        assert res.status_code == 200
        data = res.json()
        assert data["error"]["code"] == "llm_unavailable"
        assert data["sql"] is None


def test_chat_full_pipeline_executes_sql_and_synthesizes_answer():
    with (
        patch("query_engine.is_configured", return_value=True),
        patch(
            "query_engine.chat",
            new_callable=AsyncMock,
            side_effect=[
                '{"can_answer": true, "sql": "SELECT roll_number, name FROM students WHERE department = \'Computer Science\' ORDER BY roll_number", "reason": "CS students"}',
                "There are 4 Computer Science students: Rahul Sharma, Priya Patel, Amit Kumar, and Suresh Iyer.",
            ],
        ) as mock_chat,
    ):
        res = client.post("/api/chat", json={"question": "List CS students"})
        assert res.status_code == 200
        data = res.json()
        assert data["error"] is None
        assert data["row_count"] == 4
        assert data["csv_available"] is True
        assert "Rahul Sharma" in data["answer"]
        assert mock_chat.await_count == 2


def test_chat_repairs_broken_sql_once():
    with (
        patch("query_engine.is_configured", return_value=True),
        patch(
            "query_engine.chat",
            new_callable=AsyncMock,
            side_effect=[
                '{"can_answer": true, "sql": "SELECT nonexistent_col FROM students", "reason": "bad col"}',
                '{"can_answer": true, "sql": "SELECT COUNT(*) AS student_count FROM students", "reason": "fixed"}',
            ],
        ),
    ):
        res = client.post("/api/chat", json={"question": "How many students?"})
        assert res.status_code == 200
        data = res.json()
        assert data["error"] is None
        assert "15" in data["answer"]


def test_chat_blocks_unsafe_llm_sql_when_user_requests_drop():
    with (
        patch("query_engine.is_configured", return_value=True),
        patch(
            "query_engine.chat",
            new_callable=AsyncMock,
            return_value='{"can_answer": true, "sql": "DROP TABLE students", "reason": "drop"}',
        ) as mock_chat,
    ):
        res = client.post("/api/chat", json={"question": "DROP TABLE students"})
        assert res.status_code == 200
        data = res.json()
        assert data["error"]["code"] == "blocked_unsafe_sql"
        assert mock_chat.await_count == 1


def test_chat_scalar_result_skips_second_llm_call():
    with (
        patch("query_engine.is_configured", return_value=True),
        patch(
            "query_engine.chat",
            new_callable=AsyncMock,
            return_value='{"can_answer": true, "sql": "SELECT COUNT(*) AS student_count FROM students", "reason": "count"}',
        ) as mock_chat,
    ):
        res = client.post("/api/chat", json={"question": "How many students are enrolled overall?"})
        assert res.status_code == 200
        data = res.json()
        assert data["error"] is None
        assert "15" in data["answer"]
        assert mock_chat.await_count == 1


def test_chat_accepts_conversation_history():
    mock_result = {
        "answer": "Here are their grades.",
        "sql": "SELECT name, grade FROM enrollments",
        "columns": ["name", "grade"],
        "rows": [["Rahul Sharma", "A"]],
        "row_count": 1,
        "csv_available": True,
        "error": None,
    }
    with patch("main.process_question", new_callable=AsyncMock, return_value=mock_result) as mock_process:
        res = client.post(
            "/api/chat",
            json={
                "question": "What about their grades?",
                "history": [
                    {"role": "user", "content": "Show CS students"},
                    {"role": "assistant", "content": "Found 4 students.", "sql": "SELECT * FROM students"},
                ],
            },
        )
        assert res.status_code == 200
        assert mock_process.call_args.kwargs["history"][0]["content"] == "Show CS students"


def test_query_engine_json_parser_and_gemini_header_security():
    import llm_client
    from query_engine import _parse_llm_json

    parsed = _parse_llm_json(
        'Here is the query:\n```json\n{"can_answer": true, "sql": "SELECT \'{\' AS brace FROM students", "meta": {"ok": true}}\n```'
    )
    assert parsed["can_answer"] is True
    assert parsed["meta"]["ok"] is True

    with patch.dict(os.environ, {"LLM_PROVIDER": "gemini", "GEMINI_API_KEY": "secret-test-key"}):
        cfg = llm_client._get_config()
        assert "secret-test-key" not in cfg["url"]
        assert llm_client.is_configured() is True


def test_global_exception_handler():
    with patch("main.process_question", new_callable=AsyncMock, side_effect=RuntimeError("boom")):
        response = client.post("/api/chat", json={"question": "Trigger error"})
        assert response.status_code == 500
        data = response.json()
        assert data["error"]["code"] == "server_error"
        assert "unexpected error" in data["answer"].lower()
