"""Chat, conversation history, and SSE streaming API endpoints."""

from datetime import datetime, timezone
import json
from fastapi import APIRouter, Body, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.ml.intent_router import intent_router
from app.models.models import Conversation, Message, User
from app.schemas.schemas import ChatRequest, ConversationCreate, ConversationOut, MessageOut
from app.services import llm_service


router = APIRouter(prefix="/api", tags=["Chat & Conversations"])


def _auto_title(message_text: str) -> str:
    """Create a concise conversation title from the first user prompt."""
    cleaned = " ".join((message_text or "").strip().split())
    if not cleaned:
        return "New Conversation"
    if len(cleaned) <= 50:
        return cleaned
    return cleaned[:47].rstrip() + "..."


@router.get("/conversations", response_model=list[ConversationOut])
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Conversation]:
    """List all conversations belonging to the authenticated user."""
    return (
        db.query(Conversation)
        .filter(Conversation.user_id == current_user.id)
        .order_by(Conversation.updated_at.desc(), Conversation.id.desc())
        .all()
    )


@router.post("/conversations", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate | None = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Conversation:
    """Create a new conversation session for the authenticated user."""
    title = payload.title if payload else "New Conversation"
    conversation = Conversation(user_id=current_user.id, title=title)
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


@router.get("/conversations/{conversation_id}/messages", response_model=list[MessageOut])
def get_conversation_messages(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Message]:
    """Retrieve all messages in a conversation owned by the current user."""
    conversation = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == current_user.id)
        .first()
    )
    if conversation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    return (
        db.query(Message)
        .filter(Message.conversation_id == conversation.id)
        .order_by(Message.created_at.asc(), Message.id.asc())
        .all()
    )


@router.delete("/conversations/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete a conversation and cascade-delete all its messages."""
    conversation = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == current_user.id)
        .first()
    )
    if conversation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    db.delete(conversation)
    db.commit()


@router.post("/chat/stream")
async def stream_chat(
    request: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """Classify intent, persist user prompt, stream SSE assistant reply, and save history."""
    if request.conversation_id is not None:
        conversation = (
            db.query(Conversation)
            .filter(
                Conversation.id == request.conversation_id,
                Conversation.user_id == current_user.id,
            )
            .first()
        )
        if conversation is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found",
            )
    else:
        conversation = Conversation(
            user_id=current_user.id,
            title=_auto_title(request.message),
        )
        db.add(conversation)
        db.commit()
        db.refresh(conversation)

    if conversation.title == "New Conversation":
        conversation.title = _auto_title(request.message)

    intent, confidence = intent_router.predict(request.message)

    user_msg = Message(
        conversation_id=conversation.id,
        role="user",
        content=request.message,
        intent=intent,
        confidence=confidence,
    )
    db.add(user_msg)
    conversation.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user_msg)

    user_id = current_user.id
    conversation_id = conversation.id
    conversation_title = conversation.title

    async def event_generator():
        with llm_service.SessionLocal() as stream_db:
            stream_user = stream_db.query(User).filter(User.id == user_id).first()
            stream_conv = (
                stream_db.query(Conversation)
                .filter(Conversation.id == conversation_id)
                .first()
            )
            if stream_user is None or stream_conv is None:
                return

            async for event_item in llm_service.stream_chat_response(
                db=stream_db,
                user=stream_user,
                conversation=stream_conv,
                user_message=request.message,
                intent=intent,
                confidence=confidence,
                mode=request.mode,
                document_ids=request.document_ids,
                voice_mode=request.voice_mode,
                local_time=request.local_time,
            ):
                event_name = event_item["event"]
                data_payload = event_item["data"]
                if event_name == "done":
                    full_assistant_text = data_payload.get("full_text", "")
                    if full_assistant_text:
                        assistant_msg = Message(
                            conversation_id=conversation_id,
                            role="assistant",
                            content=full_assistant_text,
                            intent=intent,
                            confidence=confidence,
                        )
                        stream_db.add(assistant_msg)
                        stream_conv.updated_at = datetime.now(timezone.utc)
                        stream_db.commit()
                        stream_db.refresh(assistant_msg)
                        data_payload = {
                            **data_payload,
                            "message_id": assistant_msg.id,
                            "conversation_id": conversation_id,
                            "title": conversation_title,
                        }
                        llm_service.schedule_conversation_summarization(conversation_id)

                yield f"event: {event_name}\ndata: {json.dumps(data_payload)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
