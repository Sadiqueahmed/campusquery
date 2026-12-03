"""
test_api.py — Integration tests for FastAPI endpoints (/api/health, /api/chat, /api/export-csv).

Covers:
1. GET /api/health returns 200 and schema counts
2. POST /api/chat success with mocked query engine
3. POST /api/chat validation errors (empty question, >500 chars)
4. POST /api/export-csv valid SQL streaming with UTF-8 BOM
5. POST /api/export-csv formula injection neutralization
6. POST /api/export-csv unsafe SQL rejection (400)
7. Global exception handling (500)
"""

import sys
import os
from unittest.mock import patch, AsyncMock
import pytest
from fastapi.testclient import TestClient

# Add backend directory to sys.path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from main import app
import history as history_mod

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
    with patch("main.process_question", new_callable=AsyncMock) as mock_process:
        mock_process.return_value = mock_result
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
    long_q = "A" * 501
    response = client.post("/api/chat", json={"question": long_q})
    assert response.status_code == 422


def test_export_csv_success():
    sql = "SELECT name, department FROM students LIMIT 3"
    response = client.post("/api/export-csv", json={"sql": sql})
    assert response.status_code == 200
    assert "text/csv" in response.headers["content-type"]
    assert "attachment; filename=\"query_results.csv\"" in response.headers["content-disposition"]
    content = response.content.decode("utf-8-sig")
    lines = content.strip().splitlines()
    assert len(lines) >= 2  # header + at least 1 row
    assert lines[0] == "name,department"


def test_export_csv_formula_injection_defense():
    """Verify cells starting with =, +, -, @, tab, or leading space+formula are escaped with leading single quote."""
    sql = "SELECT '=HYPERLINK(\"http://evil.com\")' AS calc, '+cmd' AS plus, '@sum' AS at, ' =1+1' AS space_eq, char(9) || 'cmd' AS tab_cmd"
    response = client.post("/api/export-csv", json={"sql": sql})
    assert response.status_code == 200
    content = response.content.decode("utf-8-sig")
    lines = content.strip().splitlines()
    assert len(lines) == 2
    row = lines[1]
    assert "'=" in row
    assert "'+cmd" in row
    assert "'@sum" in row
    assert "' =1+1" in row
    assert "'\tcmd" in row


def test_export_csv_blocked_unsafe_sql():
    sql = "DROP TABLE students"
    response = client.post("/api/export-csv", json={"sql": sql})
    assert response.status_code == 400
    data = response.json()
    assert "error" in data
    assert data["error"]["code"] == "blocked_unsafe_sql"


def test_export_csv_empty_sql():
    response = client.post("/api/export-csv", json={"sql": ""})
    assert response.status_code == 422


def test_history_endpoints():
    # Clear history first
    del_res = client.delete("/api/history")
    assert del_res.status_code == 200
    assert del_res.json() == {"cleared": True}

    # Verify history is empty
    get_res = client.get("/api/history")
    assert get_res.status_code == 200
    assert get_res.json() == []

    # Send a chat message to record history
    mock_result = {
        "answer": "Test answer",
        "sql": "SELECT 1",
        "columns": ["1"],
        "rows": [[1]],
        "row_count": 1,
        "csv_available": False,
        "error": None,
    }
    with patch("main.process_question", new_callable=AsyncMock) as mock_process:
        mock_process.return_value = mock_result
        client.post("/api/chat", json={"question": "History test query"})

    # Verify history persisted to disk and returned
    assert os.path.isfile(history_mod.HISTORY_PATH)
    get_res = client.get("/api/history")
    assert get_res.status_code == 200
    entries = get_res.json()
    assert len(entries) == 1
    assert entries[0]["question"] == "History test query"
    assert entries[0]["status"] == "success"

    # Clear history again
    del_res = client.delete("/api/history")
    assert del_res.status_code == 200
    assert client.get("/api/history").json() == []


def test_frontend_static_serving():
    """Verify that root / serves index.html when frontend dist exists."""
    response = client.get("/")
    assert response.status_code == 200
    assert "text/html" in response.headers["content-type"]
    assert "CampusQuery" in response.text


def test_schema_endpoint():
    response = client.get("/api/schema")
    assert response.status_code == 200
    data = response.json()
    table_names = [t["name"] for t in data["tables"]]
    assert table_names == ["students", "courses", "enrollments"]
    assert "Computer Science" in data["departments"]
    assert len(data["semesters"]) > 0


def test_records_browser_endpoints():
    res = client.get("/api/records/students?search=Rahul")
    assert res.status_code == 200
    data = res.json()
    assert data["table"] == "students"
    assert data["row_count"] >= 1
    assert "roll_number" in data["columns"]

    res_enroll = client.get("/api/records/enrollments?department=Mathematics")
    assert res_enroll.status_code == 200
    assert res_enroll.json()["row_count"] > 0

    res_bad = client.get("/api/records/unknown_table")
    assert res_bad.status_code == 404


def test_sql_workbench_endpoint():
    res = client.post("/api/sql", json={"sql": "SELECT roll_number, name FROM students LIMIT 3"})
    assert res.status_code == 200
    data = res.json()
    assert data["row_count"] == 3
    assert data["columns"] == ["roll_number", "name"]
    assert data["csv_available"] is True
    assert data["duration_ms"] >= 0

    blocked = client.post("/api/sql", json={"sql": "DROP TABLE students"})
    assert blocked.status_code == 400
    assert blocked.json()["error"]["code"] == "blocked_unsafe_sql"


def test_chat_greeting_returns_friendly_reply():
    response = client.post("/api/chat", json={"question": "hello"})
    assert response.status_code == 200
    data = response.json()
    assert data["error"] is None
    assert data["sql"] is None
    assert data["row_count"] == 0
    assert "CampusQuery" in data["answer"]


def test_chat_schema_and_grading_scale_meta_questions():
    schema_res = client.post("/api/chat", json={"question": "What tables do you have?"})
    assert schema_res.status_code == 200
    schema_data = schema_res.json()
    assert schema_data["error"] is None
    assert "students" in schema_data["answer"]
    assert "courses" in schema_data["answer"]
    assert "enrollments" in schema_data["answer"]

    grade_res = client.post("/api/chat", json={"question": "What is the grading scale?"})
    assert grade_res.status_code == 200
    grade_data = grade_res.json()
    assert grade_data["error"] is None
    assert "A+" in grade_data["answer"]
    assert "90" in grade_data["answer"]


def test_chat_deterministic_fallback_answers_common_queries():
    with patch("query_engine.is_configured", return_value=False):
        r1 = client.post("/api/chat", json={"question": "Which students scored above 80% in Mathematics?"})
        assert r1.status_code == 200
        d1 = r1.json()
        assert d1["error"] is None
        assert d1["row_count"] >= 1
        assert d1["csv_available"] is True

        r2 = client.post("/api/chat", json={"question": "List all courses taken by Rahul and his grades"})
        assert r2.status_code == 200
        d2 = r2.json()
        assert d2["error"] is None
        assert d2["row_count"] >= 4

        r3 = client.post("/api/chat", json={"question": "What is the average marks per course?"})
        assert r3.status_code == 200
        d3 = r3.json()
        assert d3["error"] is None
        assert d3["row_count"] == 8

        r4 = client.post("/api/chat", json={"question": "List computer science students"})
        assert r4.status_code == 200
        d4 = r4.json()
        assert d4["error"] is None
        assert d4["row_count"] == 4

        r5 = client.post("/api/chat", json={"question": "Show 1st year students"})
        assert r5.status_code == 200
        d5 = r5.json()
        assert d5["error"] is None
        assert d5["row_count"] == 4

        r6 = client.post("/api/chat", json={"question": "Which courses are taught by Banerjee?"})
        assert r6.status_code == 200
        d6 = r6.json()
        assert d6["error"] is None
        assert d6["row_count"] == 1

        r7 = client.post("/api/chat", json={"question": "Show enrollments from Fall 2026"})
        assert r7.status_code == 200
        d7 = r7.json()
        assert d7["error"] is None
        assert d7["row_count"] > 0

        r8 = client.post("/api/chat", json={"question": "DROP TABLE students"})
        assert r8.status_code == 200
        d8 = r8.json()
        assert d8["error"] is not None
        assert d8["sql"] is None


def test_chat_scalar_result_skips_second_llm_call():
    import query_engine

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
    with patch("main.process_question", new_callable=AsyncMock) as mock_process:
        mock_process.return_value = mock_result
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
    from query_engine import _parse_llm_json
    import llm_client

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
    with patch("main.process_question", new_callable=AsyncMock) as mock_process:
        mock_process.side_effect = RuntimeError("Simulated internal crash")
        response = client.post("/api/chat", json={"question": "Trigger error"})
        assert response.status_code == 500
        data = response.json()
        assert data["error"]["code"] == "server_error"
        assert "unexpected error" in data["answer"].lower()
