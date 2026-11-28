"""Pytest fixtures: isolated in-memory SQLite DB, TestClient, and authenticated user."""

from typing import Generator
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.main import _ip_request_log, app
from app.services import llm_service


TEST_DATABASE_URL = "sqlite:///:memory:"


@pytest.fixture()
def db_session_factory():
    """Create a fresh in-memory SQLite engine and sessionmaker per test."""
    engine = create_engine(
        TEST_DATABASE_URL,
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _enable_fk(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    try:
        yield TestingSessionLocal
    finally:
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def db(db_session_factory) -> Generator[Session, None, None]:
    """Provide an isolated SQLAlchemy session for direct service/unit tests."""
    session = db_session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(db_session_factory, tmp_path, monkeypatch) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to the isolated in-memory database."""
    _ip_request_log.clear()
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path / "uploads"))
    monkeypatch.setattr(llm_service, "SessionLocal", db_session_factory)

    def _override_get_db() -> Generator[Session, None, None]:
        session = db_session_factory()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def registered_user(client: TestClient) -> dict:
    """Register a standard test user and return credentials + profile."""
    payload = {
        "username": "test_scholar",
        "email": "scholar@university.edu",
        "full_name": "Test Scholar",
        "password": "StrongPassword123",
    }
    response = client.post("/api/auth/register", json=payload)
    assert response.status_code == 201
    return {**payload, "profile": response.json()}


@pytest.fixture()
def auth_headers(client: TestClient, registered_user: dict) -> dict[str, str]:
    """Authenticate the test user and return Bearer authorization headers."""
    response = client.post(
        "/api/auth/login",
        data={
            "username": registered_user["username"],
            "password": registered_user["password"],
        },
    )
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
