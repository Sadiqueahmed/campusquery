# CampusQuery

Natural-language query interface for a read-only SQLite student and course database.

[![CI](https://github.com/Sadiqueahmed/campusquery/actions/workflows/ci.yml/badge.svg)](https://github.com/Sadiqueahmed/campusquery/actions)
[![License](https://img.shields.io/badge/License-MIT-blue.svg?style=flat)](LICENSE)

CampusQuery translates plain-English questions into validated, read-only SQLite queries, presents the answer alongside an inspectable SQL view and results table, and supports formula-safe CSV exports.

## How It Works

```mermaid
flowchart LR
    UI[React UI] -->|POST /api/chat| API[FastAPI]
    API --> FastPath{Greeting / Schema / Scale?}
    FastPath -->|Yes| Reply[Direct Reply]
    FastPath -->|No| LLM[LLM: Gemini / Groq / Ollama]
    LLM --> Val[SQL Validator]
    Val --> DB[(Read-Only SQLite)]
    DB -->|1x1 scalar| Reply
    DB -->|Rows| Synth[LLM Summary + Table]
    UI -->|POST /api/export-csv| Val
```

1. **Fast path (`query_engine.py`)**: Simple greetings, grading-scale lookups, and schema questions are answered without an LLM call.
2. **Text-to-SQL**: The LLM receives the live `CREATE TABLE` schema, distinct domain values (departments, courses, semesters, grades), and recent conversation turns to generate a single `SELECT` or `WITH` query.
3. **Validation & Repair**: `sql_validator.py` strips fences/comments, rejects stacked statements, enforces `SELECT`/`WITH`, and blocks write keywords and `sqlite_*` tables. If SQLite raises an execution error on a valid read query, the engine performs one automated SQL repair pass.
4. **Answer Synthesis**: Single-value (`1x1`) scalar results skip the second LLM call; multi-row results are summarized in plain text and returned with the structured table and an inspectable `SQL` toggle.

## Database Schema

- **`students`** (15 rows): `id`, `roll_number`, `name`, `email`, `department`, `year`, `enrollment_date`
- **`courses`** (8 rows): `id`, `course_code`, `course_name`, `department`, `credits`, `instructor`
- **`enrollments`** (51 rows): `id`, `student_id`, `course_id`, `semester`, `marks`, `grade`

## Read-Only Database Safeguards

Safety is enforced at multiple layers rather than relying on prompt instructions:

1. **Pre-execution SQL validator (`backend/sql_validator.py`)**: Strips markdown fences and comments, blocks multiple statements, allows only `SELECT`/`WITH`, rejects write/DDL/admin keywords (`DROP`, `DELETE`, `PRAGMA`, `ATTACH`, etc.), and blocks `sqlite_*` metadata tables.
2. **URI read-only mode (`file:...db?mode=ro`)**: Prevents writes at the SQLite VFS layer.
3. **`PRAGMA query_only = ON`**: Rejects write operations inside SQLite.
4. **`set_authorizer` callback (`backend/database.py`)**: Permits only `SQLITE_SELECT`, `SQLITE_READ`, and `SQLITE_FUNCTION`, and denies `sqlite_*` table reads directly at the SQLite C authorizer level.
5. **`set_progress_handler`**: Aborts queries exceeding 1,000,000 SQLite VM steps.
6. **Bounded results & safe CSV export**: Queries are capped at 500 rows (`fetchmany`), and `POST /api/export-csv` re-validates client-submitted SQL and neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`, or leading whitespace before formula prefixes).

## Local Setup

### Prerequisites

- Python 3.10+
- Node.js 18+
- Gemini API key, Groq API key, or local Ollama

### Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python seed.py
cp .env.example .env
```

Set your provider and key in `backend/.env`:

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

Open `http://localhost:5173`. In production, after `npm run build`, FastAPI serves `frontend/dist` on port 8000.

### Docker

```bash
cp backend/.env.example backend/.env
docker compose up --build
```

The app runs on `http://localhost:8000`.

## API Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | DB status, table row counts, LLM provider config state |
| `POST` | `/api/chat` | Convert natural language to SQL, execute read-only, summarize |
| `POST` | `/api/export-csv` | Re-validate SQL and stream UTF-8 BOM CSV |
| `GET` | `/api/history` | Recent persistent query log (up to 50 entries) |
| `DELETE` | `/api/history` | Clear query log |

## Tests

```bash
./backend/venv/bin/pytest backend/tests/ -v
cd frontend && npm test
```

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
    ├── src/
    │   ├── App.jsx
    │   ├── api.js
    │   ├── index.css
    │   ├── main.jsx
    │   ├── hooks/useTheme.js
    │   └── components/
    │       ├── ChatMessage.jsx
    │       ├── HistoryDrawer.jsx
    │       ├── SampleQuestions.jsx
    │       ├── SqlResultPanel.jsx
    │       └── ThemeToggle.jsx
    └── tests/
        └── api.test.mjs
```

## License

MIT — see [LICENSE](LICENSE).
