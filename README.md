# CampusQuery

Conversational Student & Course Assistant backed by a read-only SQLite academic database.

[![CI](https://github.com/Sadiqueahmed/campusquery/actions/workflows/ci.yml/badge.svg)](https://github.com/Sadiqueahmed/campusquery/actions)
[![Tests](https://img.shields.io/badge/Tests-34%20Backend%20%2B%203%20Frontend%20Passing-brightgreen.svg?style=flat)](backend/tests/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg?style=flat)](LICENSE)

CampusQuery pairs a clean chat interface (with multi-turn follow-up context, collapsible result tables/charts, CSV export, and persistent query history) with a multi-layer read-only SQLite execution engine and optional direct SQL/records APIs.

## Features

- **Conversational Student & Course Assistant**: Translates natural-language questions (including multi-turn follow-ups, greetings, schema questions, and grading-scale inquiries) into read-only SQLite queries via Gemini, Groq, or local Ollama, with a built-in deterministic fallback for common academic queries when offline or unconfigured.
- **Interactive Results & Charts**: Expandable result tables with auto-detected bar chart visualization for numeric columns (`DataVisualization`) and copyable plain-text summaries.
- **Safe CSV Export**: Streams UTF-8 BOM CSV files (`POST /api/export-csv`) with SQL re-validation and formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`).
- **Persistent Query History & Theme Support**: Slide-out drawer backed by disk persistence (`backend/query_history.json`, capped at 50 entries) plus light/dark mode persistence.
- **Direct Read-Only APIs**: Also exposes `/api/schema`, `/api/records/{table}`, and `/api/sql` endpoints protected by the same read-only SQLite sandbox.

## Architecture

```mermaid
flowchart TD
    UI[React + Vite Frontend] -->|REST API| API[FastAPI Backend]

    API -->|GET /api/schema, /api/records| DB_Direct[Parameterized Read Queries]
    API -->|POST /api/sql| Val[SQL Validator]
    API -->|POST /api/chat| LLM[LLM Client: Gemini / Groq / Ollama]
    LLM --> Val

    Val -->|Validated SELECT/WITH| Sandbox[Read-Only SQLite Connection]
    DB_Direct --> Sandbox

    subgraph Sandbox["SQLite Read-Only Isolation"]
        URI["?mode=ro URI"] --> Pragma["PRAGMA query_only = ON"]
        Pragma --> Auth["set_authorizer (SELECT/READ/FUNCTION only)"]
        Auth --> Prog["set_progress_handler (1M VM op limit)"]
        Prog --> File[(student_data.db)]
    end
```

## Database Schema

```mermaid
erDiagram
    STUDENTS ||--o{ ENROLLMENTS : "has"
    COURSES ||--o{ ENROLLMENTS : "records"

    STUDENTS {
        INTEGER id PK
        TEXT roll_number UK
        TEXT name
        TEXT email UK
        TEXT department
        INTEGER year
        TEXT enrollment_date
    }

    COURSES {
        INTEGER id PK
        TEXT course_code UK
        TEXT course_name
        TEXT department
        INTEGER credits
        TEXT instructor
    }

    ENROLLMENTS {
        INTEGER id PK
        INTEGER student_id FK
        INTEGER course_id FK
        TEXT semester
        INTEGER marks
        TEXT grade
    }
```

The seeded dataset (`backend/seed.py`) contains 15 students, 8 courses, and 51 enrollment records.

## Read-Only Database Safeguards

Query execution does not rely on prompt instructions for safety:

1. **URI read-only mode** (`file:...db?mode=ro`) blocks writes at the SQLite VFS layer.
2. **`PRAGMA query_only = ON`** rejects write statements inside SQLite.
3. **`set_authorizer` callback** permits only `SQLITE_SELECT`, `SQLITE_READ`, and `SQLITE_FUNCTION`, denying DDL/DML, `PRAGMA`, `ATTACH`, and `DETACH`.
4. **`set_progress_handler`** aborts queries exceeding 1,000,000 SQLite VM steps.
5. **Pre-execution validator (`backend/sql_validator.py`)** strips comments/fences, rejects stacked semicolons, restricts statements to `SELECT`/`WITH`, blocks write keywords and `sqlite_*` metadata tables.
6. **CSV export sanitization (`POST /api/export-csv`)** re-validates client SQL and prefixes cells starting with `=`, `+`, `-`, or `@` with `'`.

## Local Setup

### Prerequisites

- Python 3.10+
- Node.js 18+
- Optional (for Ask Query mode): Gemini API key, Groq API key, or local Ollama

### Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python seed.py
cp .env.example .env
```

Edit `backend/.env` if using natural-language querying:

```env
LLM_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
```

Start the API server:

```bash
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. (In production, after `npm run build`, FastAPI serves `frontend/dist` directly on port 8000.)

### Docker

```bash
cp backend/.env.example backend/.env
docker compose up --build
```

The app runs on `http://localhost:8000`.

## API Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | DB connection status, table counts, LLM config state |
| `GET` | `/api/schema` | Table schemas, column metadata, departments, semesters |
| `GET` | `/api/records/{table}` | Parameterized browse/filter for `students`, `courses`, `enrollments` |
| `POST` | `/api/sql` | Validate and execute a direct read-only SQL query |
| `POST` | `/api/chat` | Convert natural language to SQL and summarize results |
| `POST` | `/api/export-csv` | Re-validate SQL and stream UTF-8 BOM CSV |
| `GET` | `/api/history` | Recent persistent query log (up to 50 entries) |
| `DELETE` | `/api/history` | Clear query log |

## Tests

```bash
./backend/venv/bin/pytest backend/tests/ -v
cd frontend && npm test
```

Covers SQL validation rules (`test_sql_validator.py`), SQLite authorizer and runaway query protections (`test_database.py`), FastAPI endpoint/fallback/CSV/history behavior (`test_api.py`), and frontend API client behavior (`frontend/tests/api.test.mjs`).

## Project Layout

```text
campusquery/
├── .github/workflows/ci.yml
├── Dockerfile
├── docker-compose.yml
├── docker-entrypoint.sh
├── LICENSE
├── README.md
├── backend/
│   ├── .env.example
│   ├── database.py
│   ├── history.py
│   ├── llm_client.py
│   ├── main.py
│   ├── query_engine.py
│   ├── requirements.txt
│   ├── seed.py
│   ├── sql_validator.py
│   └── tests/
│       ├── test_api.py
│       ├── test_database.py
│       └── test_sql_validator.py
└── frontend/
    ├── index.html
    ├── package.json
    ├── tailwind.config.js
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── api.js
        ├── index.css
        ├── main.jsx
        ├── hooks/useTheme.js
        └── components/
            ├── ChatMessage.jsx
            ├── DataVisualization.jsx
            ├── HistoryDrawer.jsx
            ├── RecordsBrowser.jsx
            ├── SampleQuestions.jsx
            ├── SchemaSidebar.jsx
            ├── SqlResultPanel.jsx
            ├── SqlWorkbench.jsx
            └── ThemeToggle.jsx
```

## License

MIT — see [LICENSE](LICENSE).
