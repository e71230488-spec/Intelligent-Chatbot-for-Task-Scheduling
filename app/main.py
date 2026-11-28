"""FastAPI application entry point for IntelliMate AI."""

from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
import time
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from sqlalchemy import text

from app.api import auth, chat, documents, tasks
from app.core.config import BASE_DIR, settings
from app.core.database import Base, engine
from app.ml.intent_router import intent_router


RATE_LIMIT_MAX_REQUESTS = 120
RATE_LIMIT_WINDOW_SECONDS = 60
_ip_request_log: dict[str, deque[float]] = defaultdict(deque)


def _run_lightweight_migrations() -> None:
    """Safely add new columns to existing SQLite/SQL tables without losing user data."""
    if engine.dialect.name == "sqlite":
        with engine.begin() as conn:
            cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(study_documents)")).fetchall()
            }
            if cols and "summary" not in cols:
                conn.execute(text("ALTER TABLE study_documents ADD COLUMN summary TEXT"))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize database tables, upload directory, and ML intent router on startup."""
    Base.metadata.create_all(bind=engine)
    _run_lightweight_migrations()
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    intent_router.reload()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    description="Intelligent Daily Productivity & Study Assistant powered by Hybrid ML + LLM",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    """Basic in-memory sliding-window per-IP rate limiting for API routes."""
    if request.url.path.startswith("/api/"):
        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        timestamps = _ip_request_log[client_ip]
        cutoff = now - RATE_LIMIT_WINDOW_SECONDS

        while timestamps and timestamps[0] < cutoff:
            timestamps.popleft()

        if len(timestamps) >= RATE_LIMIT_MAX_REQUESTS:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please wait a moment and retry."},
            )
        timestamps.append(now)

    return await call_next(request)


# Register API routers
app.include_router(auth.router)
app.include_router(chat.router)
app.include_router(tasks.router)
app.include_router(documents.router)

# Mount static assets and Jinja2 templates
STATIC_DIR = BASE_DIR / "static"
TEMPLATES_DIR = BASE_DIR / "templates"
STATIC_DIR.mkdir(parents=True, exist_ok=True)
TEMPLATES_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
templates = Jinja2Templates(directory=str(TEMPLATES_DIR))


@app.get("/", response_class=HTMLResponse, include_in_schema=False)
async def serve_index(request: Request) -> HTMLResponse:
    """Render the main three-pane IntelliMate AI workspace."""
    return templates.TemplateResponse(request, "index.html", {"app_name": settings.APP_NAME})


@app.get("/login", response_class=HTMLResponse, include_in_schema=False)
async def serve_login(request: Request) -> HTMLResponse:
    """Render the authentication (login & registration) page."""
    return templates.TemplateResponse(request, "login.html", {"app_name": settings.APP_NAME})


@app.get("/health", tags=["System"])
def health_check() -> dict[str, str]:
    """Lightweight health check endpoint."""
    return {"status": "ok", "app": settings.APP_NAME}
