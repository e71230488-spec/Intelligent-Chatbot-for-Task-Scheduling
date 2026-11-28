"""Integration tests for auth, tasks, documents, pages, and mocked LLM SSE chat."""

from types import SimpleNamespace
from fastapi.testclient import TestClient

from app.services import llm_service


def test_health_and_html_pages(client: TestClient):
    """Verify health endpoint and HTML frontend routes render cleanly."""
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    assert client.get("/").status_code == 200
    assert client.get("/login").status_code == 200


def test_auth_lifecycle_and_unauthorized_rejection(client: TestClient):
    """Verify registration, duplicate check, login JWT, /me, and 401 protection."""
    # Unauthorized access rejected
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/tasks").status_code == 401
    assert client.get("/api/conversations").status_code == 401
    assert client.get("/api/documents").status_code == 401

    reg_payload = {
        "username": "alice_dev",
        "email": "alice@example.com",
        "full_name": "Alice Dev",
        "password": "Password123!",
    }
    res = client.post("/api/auth/register", json=reg_payload)
    assert res.status_code == 201
    assert res.json()["username"] == "alice_dev"

    # Duplicate registration rejected
    dup_res = client.post("/api/auth/register", json=reg_payload)
    assert dup_res.status_code == 400

    # Invalid password rejected
    bad_login = client.post(
        "/api/auth/login",
        data={"username": "alice_dev", "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401

    # Valid login returns bearer token
    login_res = client.post(
        "/api/auth/login",
        data={"username": "alice_dev", "password": "Password123!"},
    )
    assert login_res.status_code == 200
    token_data = login_res.json()
    assert token_data["token_type"] == "bearer"
    headers = {"Authorization": f"Bearer {token_data['access_token']}"}

    me_res = client.get("/api/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "alice@example.com"


def test_task_crud_and_briefing(client: TestClient, auth_headers: dict[str, str]):
    """Verify Task CRUD lifecycle and daily productivity briefing endpoint."""
    # Create task
    create_res = client.post(
        "/api/tasks",
        headers=auth_headers,
        json={
            "title": "Study Operating Systems Chapter 5",
            "description": "Focus on deadlocks and scheduling",
            "priority": "high",
            "due_date": "2020-01-01T10:00:00Z",  # Intentionally overdue
        },
    )
    assert create_res.status_code == 201
    task = create_res.json()
    task_id = task["id"]
    assert task["status"] == "pending"
    assert task["priority"] == "high"
    # Verify UTC timezone suffix is preserved from SQLite so browser alarms convert local time accurately
    assert task["due_date"].endswith("Z") or task["due_date"].endswith("+00:00")

    # List tasks
    list_res = client.get("/api/tasks", headers=auth_headers)
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1

    # Daily briefing summarizes overdue and high-priority items
    briefing_res = client.get("/api/tasks/briefing", headers=auth_headers)
    assert briefing_res.status_code == 200
    briefing = briefing_res.json()
    assert briefing["total_pending"] == 1
    assert briefing["overdue_count"] == 1
    assert briefing["high_priority_count"] == 1
    assert "Study Operating Systems Chapter 5" in briefing["summary_text"]

    # Update task to completed
    patch_res = client.patch(
        f"/api/tasks/{task_id}",
        headers=auth_headers,
        json={"status": "completed"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "completed"

    # Delete task
    del_res = client.delete(f"/api/tasks/{task_id}", headers=auth_headers)
    assert del_res.status_code == 204
    assert client.get("/api/tasks", headers=auth_headers).json() == []


def test_document_upload_list_and_delete(client: TestClient, auth_headers: dict[str, str], monkeypatch):
    """Verify study document upload, auto-summary generation, listing, and deletion."""
    monkeypatch.setattr(llm_service, "get_openai_client", lambda: None)

    # Reject unsupported extension
    bad_upload = client.post(
        "/api/documents/upload",
        headers=auth_headers,
        files={"file": ("malware.exe", b"binary", "application/octet-stream")},
    )
    assert bad_upload.status_code == 400

    # Valid Markdown upload
    md_content = b"# Neural Networks\nBackpropagation computes gradients via the chain rule across layers.\n"
    upload_res = client.post(
        "/api/documents/upload",
        headers=auth_headers,
        files={"file": ("ml_notes.md", md_content, "text/markdown")},
    )
    assert upload_res.status_code == 201
    doc = upload_res.json()
    assert doc["filename"] == "ml_notes.md"
    assert doc["file_type"] == "md"
    assert doc["chunk_count"] >= 1
    assert doc["summary"]
    assert "Simplified Key Points" in doc["summary"]

    list_res = client.get("/api/documents", headers=auth_headers)
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1

    del_res = client.delete(f"/api/documents/{doc['id']}", headers=auth_headers)
    assert del_res.status_code == 204
    assert client.get("/api/documents", headers=auth_headers).json() == []


def test_mocked_llm_chat_streaming_and_persistence(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch,
):
    """Verify SSE chat streaming with a mocked AsyncOpenAI client and DB persistence."""

    class _FakeCompletions:
        async def create(self, **kwargs):
            async def _gen():
                for token in ["Hello ", "from ", "mocked ", "IntelliMate!"]:
                    yield SimpleNamespace(
                        choices=[
                            SimpleNamespace(
                                delta=SimpleNamespace(content=token, tool_calls=None)
                            )
                        ]
                    )

            return _gen()

    class _FakeOpenAIClient:
        def __init__(self):
            self.chat = SimpleNamespace(completions=_FakeCompletions())

    monkeypatch.setattr(llm_service, "get_openai_client", lambda: _FakeOpenAIClient())

    with client.stream(
        "POST",
        "/api/chat/stream",
        headers=auth_headers,
        json={"message": "Explain backpropagation in neural networks", "mode": "explain_mode"},
    ) as response:
        assert response.status_code == 200
        body_text = "".join(response.iter_text())

    assert "event: meta" in body_text
    assert "event: token" in body_text
    assert "event: done" in body_text
    assert "Hello from mocked IntelliMate!" in body_text

    # Verify conversation was auto-created and messages persisted
    convs_res = client.get("/api/conversations", headers=auth_headers)
    assert convs_res.status_code == 200
    convs = convs_res.json()
    assert len(convs) == 1
    conv_id = convs[0]["id"]
    assert "Explain backpropagation" in convs[0]["title"]

    msgs_res = client.get(f"/api/conversations/{conv_id}/messages", headers=auth_headers)
    assert msgs_res.status_code == 200
    msgs = msgs_res.json()
    assert len(msgs) == 2
    assert msgs[0]["role"] == "user"
    assert msgs[1]["role"] == "assistant"
    assert msgs[1]["content"] == "Hello from mocked IntelliMate!"

    # Cleanup conversation
    del_res = client.delete(f"/api/conversations/{conv_id}", headers=auth_headers)
    assert del_res.status_code == 204


def test_mocked_llm_tool_call_preserves_extra_content(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch,
):
    """Verify streamed tool calls create tasks and preserve provider extra_content (thought_signature)."""
    captured_followup_messages = []

    class _FakeCompletions:
        def __init__(self):
            self.call_count = 0

        async def create(self, **kwargs):
            self.call_count += 1
            if self.call_count == 1:
                async def _first_gen():
                    yield SimpleNamespace(
                        choices=[
                            SimpleNamespace(
                                delta=SimpleNamespace(
                                    content=None,
                                    tool_calls=[
                                        SimpleNamespace(
                                            index=None,
                                            id="call_test_1",
                                            function=SimpleNamespace(
                                                name="create_task",
                                                arguments='{"title":"Revise OS","priority":"high"}',
                                            ),
                                            extra_content={"google": {"thought_signature": "sig123"}},
                                        )
                                    ],
                                )
                            )
                        ]
                    )

                return _first_gen()

            captured_followup_messages.extend(kwargs["messages"])

            async def _second_gen():
                yield SimpleNamespace(
                    choices=[
                        SimpleNamespace(
                            delta=SimpleNamespace(content="Task created: Revise OS.", tool_calls=None)
                        )
                    ]
                )

            return _second_gen()

    class _FakeOpenAIClient:
        def __init__(self):
            self.chat = SimpleNamespace(completions=_FakeCompletions())

    monkeypatch.setattr(llm_service, "get_openai_client", lambda: _FakeOpenAIClient())

    with client.stream(
        "POST",
        "/api/chat/stream",
        headers=auth_headers,
        json={"message": "Remind me to revise OS", "mode": "default"},
    ) as response:
        assert response.status_code == 200
        body_text = "".join(response.iter_text())

    assert "event: tool" in body_text
    assert "Task created: Revise OS." in body_text

    # Confirm extra_content was preserved in the assistant tool_calls followup message
    assistant_tool_msgs = [
        m for m in captured_followup_messages if m.get("role") == "assistant" and m.get("tool_calls")
    ]
    assert len(assistant_tool_msgs) == 1
    assert assistant_tool_msgs[0]["tool_calls"][0]["extra_content"] == {
        "google": {"thought_signature": "sig123"}
    }

    # Confirm task was persisted in DB
    tasks = client.get("/api/tasks", headers=auth_headers).json()
    assert any(t["title"] == "Revise OS" for t in tasks)


def test_voice_mode_injects_conversational_prompt(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch,
):
    """Verify voice_mode=True injects live face-to-face spoken prompt instructions."""
    captured_messages = []

    class _FakeCompletions:
        async def create(self, **kwargs):
            captured_messages.extend(kwargs["messages"])

            async def _gen():
                yield SimpleNamespace(
                    choices=[
                        SimpleNamespace(
                            delta=SimpleNamespace(content="Hey there, how can I help?", tool_calls=None)
                        )
                    ]
                )

            return _gen()

    class _FakeOpenAIClient:
        def __init__(self):
            self.chat = SimpleNamespace(completions=_FakeCompletions())

    monkeypatch.setattr(llm_service, "get_openai_client", lambda: _FakeOpenAIClient())

    with client.stream(
        "POST",
        "/api/chat/stream",
        headers=auth_headers,
        json={"message": "Hey, how are you?", "mode": "default", "voice_mode": True},
    ) as response:
        assert response.status_code == 200
        body = "".join(response.iter_text())

    assert "Hey there, how can I help?" in body
    assert any("LIVE VOICE CALL MODE" in (m.get("content") or "") for m in captured_messages)
