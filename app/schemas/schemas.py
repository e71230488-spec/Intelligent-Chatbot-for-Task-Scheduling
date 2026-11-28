"""Pydantic v2 schemas for request validation and response serialization."""

from datetime import datetime, timezone
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserCreate(BaseModel):
    """Schema for registering a new user."""

    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_ .-]+$")
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    full_name: str | None = Field(default=None, max_length=100)

    @field_validator("username")
    @classmethod
    def _strip_username(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 3:
            raise ValueError("Username must be at least 3 characters long")
        return cleaned


class UserOut(BaseModel):
    """Public representation of a user account."""

    id: int
    username: str
    email: EmailStr
    full_name: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    """JWT access token response schema."""

    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    """Decoded JWT payload claims."""

    user_id: int | None = None
    username: str | None = None


class ChatRequest(BaseModel):
    """Incoming chat message payload for SSE streaming."""

    conversation_id: int | None = None
    message: str = Field(..., min_length=1, max_length=8000)
    mode: Literal["default", "explain_mode", "quiz_mode"] = "default"
    document_ids: list[int] | None = None
    voice_mode: bool = False
    local_time: str | None = None


class MessageOut(BaseModel):
    """Serialized chat message."""

    id: int
    conversation_id: int
    role: str
    content: str
    intent: str | None = None
    confidence: float | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ConversationCreate(BaseModel):
    """Schema for explicitly creating a conversation."""

    title: str = Field(default="New Conversation", min_length=1, max_length=200)


class ConversationOut(BaseModel):
    """Serialized conversation metadata."""

    id: int
    user_id: int
    title: str
    summary: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TaskCreate(BaseModel):
    """Schema for creating a new task."""

    title: str = Field(..., min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    priority: Literal["low", "medium", "high"] = "medium"
    due_date: datetime | None = None


class TaskUpdate(BaseModel):
    """Schema for partially updating a task."""

    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    priority: Literal["low", "medium", "high"] | None = None
    status: Literal["pending", "completed"] | None = None
    due_date: datetime | None = None


class TaskOut(BaseModel):
    """Serialized task object."""

    id: int
    user_id: int
    title: str
    description: str | None = None
    priority: str
    status: str
    due_date: datetime | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @field_validator("due_date", "created_at", "updated_at", mode="after")
    @classmethod
    def _ensure_utc_tz(cls, dt: datetime | None) -> datetime | None:
        if dt is None:
            return None
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)


class TaskBriefingOut(BaseModel):
    """Structured summary of pending, overdue, and high-priority tasks."""

    total_pending: int
    overdue_count: int
    high_priority_count: int
    summary_text: str
    pending_tasks: list[TaskOut]


class DocumentOut(BaseModel):
    """Serialized uploaded study document metadata and simplified study points."""

    id: int
    user_id: int
    filename: str
    file_type: str
    chunk_count: int
    summary: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
