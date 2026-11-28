# IntelliMate AI

**IntelliMate AI** is a full-stack, intelligent daily productivity and study companion built with **FastAPI**, **SQLAlchemy 2.0**, **scikit-learn**, an **OpenAI-compatible async LLM engine**, and a responsive **Bootstrap 5.3** workspace with **RAG-Lite document retrieval** and **Web Speech API** voice interaction.

> **Live Web App (GitHub Pages):** [https://e71230488-spec.github.io/Intelligent-Chatbot-for-Task-Scheduling/](https://e71230488-spec.github.io/Intelligent-Chatbot-for-Task-Scheduling/)  
> Runs directly in your browser (with built-in task scheduling, calendar, alarms, study notes RAG, and voice call), and optionally connects to a custom FastAPI backend URL or browser-local OpenAI/Groq API key in **Settings**.

---

## 1. Project Overview & Technology Stack Justification

IntelliMate AI combines **classical machine learning** (for fast, deterministic intent classification) with **modern generative AI** (for adaptive explanations, Socratic tutoring, active-recall quizzes, and natural-language task automation).

| Layer | Technology | Justification |
| :--- | :--- | :--- |
| **Backend Framework** | FastAPI + Uvicorn | Native `async`/`await` support for Server-Sent Events (SSE), automatic OpenAPI docs, and strict Pydantic v2 validation. |
| **Database & ORM** | SQLAlchemy 2.0 (SQLite / PostgreSQL) | 3NF relational schema with cascading deletes and zero-code switching between local SQLite and production PostgreSQL via `DATABASE_URL`. |
| **Authentication** | OAuth2 Bearer + JWT (`python-jose`, `passlib[bcrypt]`) | Stateless, industry-standard token authentication with salted bcrypt password hashing. |
| **Classical NLP** | `scikit-learn` (`TfidfVectorizer` + `LogisticRegression`) | Sub-millisecond intent routing (`greeting`, `task_create`, `task_query`, `study_quiz`, `code_help`, `general_qa`) with a `0.70` confidence threshold fallback. |
| **RAG-Lite Engine** | `pypdf` + Stdlib XML/CSV/HTML + TF-IDF Cosine Similarity | Multi-format document extraction (`.pdf`, `.pptx`, `.docx`, `.txt`, `.md`, `.csv`, `.json`, `.html`), auto-simplified study bullet points on upload, and top-3 cosine retrieval. |
| **Generative AI** | `AsyncOpenAI` (OpenAI-compatible SDK) | Supports real-time token streaming, sliding-window memory (last 10 messages), background summarization, and Function Calling (`create_task`, `get_daily_briefing`). |
| **Frontend UI** | Bootstrap 5.3 + Vanilla ES6+ + Marked/Highlight.js/DOMPurify | Responsive three-pane editorial workspace with Light/Dark theming, hands-free **Voice Call Mode**, Web Audio **Task Alarm Notifications**, and drag-and-drop study notes. |
| **Testing** | `pytest` + `httpx` (`TestClient`) | Isolated in-memory SQLite unit and integration tests for ML, RAG, auth, tasks, documents, and mocked SSE streaming. |

---

## 2. System Architecture Diagram

```mermaid
flowchart LR
    UI["Bootstrap 5.3 UI & Web Speech API"] -->|JWT + REST / SSE| API["FastAPI App & Rate Limiter"]
    API --> AUTH["OAuth2 / JWT Security"]
    API --> ML["IntentRouter (TF-IDF + LogReg)"]
    API --> TASK["Task Service & Daily Briefing"]
    API --> RAG["RAG-Lite (pypdf + Cosine Similarity)"]
    ML -->|Intent + Confidence| LLM["Async LLM Service (Streaming + Tools)"]
    RAG -->|Top-3 Chunks| LLM
    TASK <-->|Function Calling| LLM
    API <--> DB[("SQLite / PostgreSQL (3NF)")]
```

---

## 3. Database Entity-Relationship Diagram (3NF)

```mermaid
erDiagram
    USERS ||--o{ CONVERSATIONS : owns
    USERS ||--o{ TASKS : manages
    USERS ||--o{ STUDY_DOCUMENTS : uploads
    CONVERSATIONS ||--o{ MESSAGES : contains

    USERS {
        int id PK
        string username UK
        string email UK
        string hashed_password
        string full_name
        datetime created_at
    }
    CONVERSATIONS {
        int id PK
        int user_id FK
        string title
        text summary
        datetime created_at
        datetime updated_at
    }
    MESSAGES {
        int id PK
        int conversation_id FK
        string role
        text content
        string intent
        float confidence
        datetime created_at
    }
    TASKS {
        int id PK
        int user_id FK
        string title
        text description
        string priority
        string status
        datetime due_date
        datetime created_at
        datetime updated_at
    }
    STUDY_DOCUMENTS {
        int id PK
        int user_id FK
        string filename
        string file_type
        string file_path
        text extracted_text
        int chunk_count
        datetime created_at
    }
```

---

## 4. Project Directory Structure

```text
├── app/
│   ├── __init__.py
│   ├── main.py                  # FastAPI entry point, middleware, static & HTML routes
│   ├── core/
│   │   ├── config.py            # Pydantic BaseSettings environment loader
│   │   ├── database.py          # SQLAlchemy engine, SessionLocal, Base, get_db
│   │   └── security.py          # Bcrypt hashing, JWT tokens, get_current_user
│   ├── models/
│   │   └── models.py            # 3NF ORM models (User, Conversation, Message, Task, StudyDocument)
│   ├── schemas/
│   │   └── schemas.py           # Pydantic v2 request/response schemas
│   ├── ml/
│   │   ├── intents.json         # Labeled training utterances across 6 intents
│   │   ├── train_classifier.py  # TF-IDF + LogisticRegression trainer & evaluator
│   │   └── intent_router.py     # Singleton IntentRouter with 0.70 fallback threshold
│   ├── services/
│   │   ├── task_service.py      # Task CRUD & daily briefing generator
│   │   ├── rag_service.py       # PDF/TXT/MD extraction, chunking & cosine retrieval
│   │   └── llm_service.py       # AsyncOpenAI streaming, memory, summarization & tools
│   └── api/
│       ├── auth.py              # /api/auth/* endpoints
│       ├── chat.py              # /api/conversations/* & /api/chat/stream SSE endpoint
│       ├── tasks.py             # /api/tasks/* endpoints
│       └── documents.py         # /api/documents/* endpoints
├── templates/
│   ├── index.html               # Three-pane Bootstrap 5.3 workspace
│   └── login.html               # Authentication & registration page
├── static/
│   ├── css/style.css            # Custom styling, themes, code blocks & mic pulse
│   └── js/app.js                # ES6+ SSE reader, Markdown, Speech API & CRUD handlers
├── tests/
│   ├── conftest.py              # In-memory SQLite TestClient & auth fixtures
│   ├── test_ml.py               # IntentRouter & RAG-Lite unit tests
│   └── test_api.py              # API integration tests
├── .env.example
├── requirements.txt
└── README.md
```

---

## 5. Local Setup, ML Training & Running Instructions

### Step 1: Create & Activate a Virtual Environment

```bash
python -m venv .venv
# Windows (PowerShell)
.\.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate
```

### Step 2: Install Dependencies

```bash
pip install -r requirements.txt
```

### Step 3: Configure Environment Variables

Copy `.env.example` to `.env` and populate your secret key and OpenAI-compatible API key:

```bash
cp .env.example .env
```

Key variables in `.env`:
- `SECRET_KEY`: Random hex string used to sign JWT tokens.
- `DATABASE_URL`: Defaults to `sqlite:///./intellimate.db` (or `postgresql+psycopg://...`).
- `LLM_API_KEY`: Your OpenAI (or compatible provider) API key.
- `LLM_BASE_URL`: Defaults to `https://api.openai.com/v1`.
- `LLM_MODEL`: Defaults to `gpt-4o-mini`.

### Step 4: Train & Evaluate the Intent Classifier

```bash
python -m app.ml.train_classifier
```

This evaluates a stratified 80/20 split, prints **Precision**, **Recall**, **F1-Score**, and the **Confusion Matrix**, and saves `app/ml/intent_model.joblib`.

### Step 5: Launch the Application

```bash
uvicorn app.main:app --reload
```

Open your browser to:
- **Workspace:** `http://127.0.0.1:8000/`
- **Login / Register:** `http://127.0.0.1:8000/login`
- **Swagger API Docs:** `http://127.0.0.1:8000/docs`

---

## 6. REST API Endpoint Reference

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | No | Register a new user account |
| `POST` | `/api/auth/login` | No | Authenticate via OAuth2 form and receive Bearer JWT |
| `GET` | `/api/auth/me` | Yes | Return current authenticated user profile |
| `GET` | `/api/conversations` | Yes | List user conversations |
| `POST` | `/api/conversations` | Yes | Create a new conversation session |
| `GET` | `/api/conversations/{id}/messages` | Yes | Fetch message history for a conversation |
| `DELETE` | `/api/conversations/{id}` | Yes | Delete a conversation and its messages |
| `POST` | `/api/chat/stream` | Yes | Classify intent, retrieve RAG chunks, and stream SSE reply |
| `GET` | `/api/tasks` | Yes | List user tasks (optional `status` / `priority` filters) |
| `POST` | `/api/tasks` | Yes | Create a new task |
| `PATCH` | `/api/tasks/{task_id}` | Yes | Update task title, priority, status, or due date |
| `DELETE` | `/api/tasks/{task_id}` | Yes | Delete a task |
| `GET` | `/api/tasks/briefing` | Yes | Generate daily summary of pending, overdue & high-priority tasks |
| `POST` | `/api/documents/upload` | Yes | Upload and chunk a `.pdf`, `.txt`, or `.md` document |
| `GET` | `/api/documents` | Yes | List uploaded study documents |
| `DELETE` | `/api/documents/{doc_id}` | Yes | Delete an uploaded document |
| `GET` | `/health` | No | Service health check |

---

## 7. Running the Automated Test Suite (`pytest`)

Run all unit and integration tests from the project root:

```bash
pytest -v
```

The test suite uses an isolated in-memory SQLite database (`tests/conftest.py`) and mocked LLM streams (`tests/test_api.py`), so it runs offline with zero side effects on your local database or upload folder.
