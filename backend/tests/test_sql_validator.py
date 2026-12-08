"""
test_sql_validator.py — Tests for the SQL validation layer.
"""

import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from database import DB_PATH, get_read_connection
from sql_validator import ValidationError, validate


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM students",
        "SELECT(1)",
        "WITH cte AS (SELECT id FROM students) SELECT * FROM cte",
        "```sql\nSELECT * FROM students\n```",
        "SELECT * FROM students ORDER BY name;",
        "SELECT name FROM students WHERE name LIKE '%delete%'",
        "SELECT * FROM students WHERE name = 'replace me'",
        "SELECT REPLACE(name, 'a', 'b') FROM students",
    ],
)
def test_valid_queries(sql):
    cleaned = validate(sql)
    assert cleaned
    assert not cleaned.endswith(";")


@pytest.mark.parametrize(
    "sql",
    [
        "DROP TABLE enrollments",
        "DELETE FROM students",
        "SELECT 1; DROP TABLE students",
        "UPDATE students SET name='hacked' WHERE id=1",
        "INSERT INTO students VALUES (99, 'x', 'x', 'x', 'x', 1, '2024-01-01')",
        "REPLACE INTO students VALUES (1, 'x', 'x', 'x', 'x', 1, '2024-01-01')",
        "TRUNCATE TABLE students",
        "CREATE TABLE hack (id INTEGER)",
        "PRAGMA table_info(students)",
        "ATTACH DATABASE ':memory:' AS hack",
        "EXPLAIN SELECT * FROM students",
        "ANALYZE students",
        "",
        "   ",
    ],
)
def test_blocked_queries(sql):
    with pytest.raises(ValidationError):
        validate(sql)


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM students; -- DROP TABLE students",
        "SELECT * FROM students /* ; DELETE FROM students */; DROP TABLE enrollments",
    ],
)
def test_comment_attacks_blocked(sql):
    with pytest.raises(ValidationError):
        validate(sql)


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM sqlite_master",
        "SELECT sql FROM sqlite_schema",
    ],
)
def test_sqlite_internal_tables_blocked(sql):
    with pytest.raises(ValidationError):
        validate(sql)


def test_read_only_connection_blocks_inserts():
    if not os.path.isfile(DB_PATH):
        pytest.skip("student_data.db not found; run seed.py first")

    conn = get_read_connection()
    try:
        with pytest.raises(Exception):
            conn.execute(
                "INSERT INTO students (roll_number, name, email, department, year, enrollment_date) "
                "VALUES ('XX', 'XX', 'xx@x.com', 'XX', 1, '2024-01-01')"
            )
    finally:
        conn.close()
