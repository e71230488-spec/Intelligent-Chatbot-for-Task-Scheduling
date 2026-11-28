"""Async LLM streaming service with sliding-window memory, summarization, function calling, and RAG grounding."""

import asyncio
from datetime import datetime, timezone
import json
import logging
import re
from typing import Any, AsyncGenerator
from openai import AsyncOpenAI
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.models import Conversation, Message, StudyDocument, User
from app.schemas.schemas import TaskCreate
from app.services import rag_service, task_service


logger = logging.getLogger(__name__)

SLIDING_WINDOW_SIZE = 10
VOICE_WINDOW_SIZE = 6
PLACEHOLDER_API_KEYS = {"", "your-openai-or-compatible-api-key", "sk-placeholder"}
TASK_TRIGGER_KEYWORDS = (
    "remind", "task", "todo", "to-do", "schedule", "alarm",
    "deadline", "briefing", "agenda", "pending", "overdue",
)
_client_cache: tuple[str, str, AsyncOpenAI] | None = None

MODE_PROMPTS: dict[str, str] = {
    "default": (
        "You are IntelliMate AI, an all-purpose intelligent assistant for daily productivity, "
        "academic study, coding, data analysis, and general knowledge. Format answers clearly "
        "with Markdown headings, concise bullet points, comparison tables, or fenced code blocks "
        "depending on the topic."
    ),
    "explain_mode": (
        "You are IntelliMate AI in Explain Mode (Socratic Tutor). Break down complex topics across "
        "science, engineering, humanities, or programming step by step using plain-English intuition, "
        "concrete analogies, worked examples, and a quick recap of key takeaways."
    ),
    "quiz_mode": (
        "You are IntelliMate AI in Quiz Mode (Active Recall Examiner). Generate challenging, "
        "well-structured practice questions (MCQs, short-answer, or applied scenarios) based on the "
        "user's topic or uploaded study notes. Evaluate answers constructively and explain the reasoning."
    ),
}

TOOLS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "create_task",
            "description": (
                "Create a new task or reminder in the user's productivity planner whenever "
                "the user asks to add a task, schedule a reminder, or track a to-do item."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {
                        "type": "string",
                        "description": "Concise actionable title of the task.",
                    },
                    "description": {
                        "type": "string",
                        "description": "Optional additional notes or context for the task.",
                    },
                    "priority": {
                        "type": "string",
                        "enum": ["low", "medium", "high"],
                        "description": "Priority level inferred from urgency.",
                    },
                    "due_date": {
                        "type": "string",
                        "description": (
                            "Optional ISO-8601 datetime string (e.g. '2026-11-29T17:00:00Z') "
                            "if a date or time was mentioned."
                        ),
                    },
                },
                "required": ["title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_daily_briefing",
            "description": (
                "Retrieve the user's pending, overdue, and high-priority tasks for a daily "
                "productivity briefing or task query."
            ),
            "parameters": {
                "type": "object",
                "properties": {},
            },
        },
    },
]


def get_openai_client() -> AsyncOpenAI | None:
    """Return a pooled AsyncOpenAI client when an API key is configured, else None."""
    global _client_cache
    api_key = (settings.LLM_API_KEY or "").strip()
    if api_key in PLACEHOLDER_API_KEYS:
        return None
    base_url = settings.LLM_BASE_URL or "https://api.openai.com/v1"
    if _client_cache is not None and _client_cache[0] == api_key and _client_cache[1] == base_url:
        return _client_cache[2]
    client = AsyncOpenAI(
        api_key=api_key,
        base_url=base_url,
        max_retries=2,
    )
    _client_cache = (api_key, base_url, client)
    return client


def _should_attach_tools(intent: str, user_message: str) -> bool:
    """Attach task/briefing tool schemas only when intent or phrasing relates to tasks."""
    if intent in {"task_create", "task_query"}:
        return True
    lowered = (user_message or "").lower()
    return any(kw in lowered for kw in TASK_TRIGGER_KEYWORDS)


def build_system_prompt(
    mode: str,
    intent: str,
    confidence: float,
    user: User,
    conversation_summary: str | None,
    rag_chunks: list[dict],
    voice_mode: bool = False,
    local_time: str | None = None,
) -> str:
    """Assemble adaptive system prompt grounded with user context, summary, and RAG chunks."""
    base_prompt = MODE_PROMPTS.get(mode, MODE_PROMPTS["default"])
    current_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    time_line = f"Current UTC time: {current_utc}."
    if local_time:
        time_line = (
            f"User's current LOCAL date/time: {local_time} ({time_line}) "
            "CRITICAL: Whenever the user sets an alarm, reminder, or task for a clock time "
            "(e.g. '6:25', '6:25 AM', '6:25 PM'), ALWAYS interpret it in the User's LOCAL timezone above "
            "and pass `due_date` in ISO-8601 WITH that exact timezone offset (e.g. '2026-11-28T06:25:00-08:00'). "
            "If AM/PM is omitted (e.g. 'set alarm for 6:25'), pick the NEXT upcoming occurrence after the user's current local time."
        )
    parts = [
        base_prompt,
        f"{time_line} User: {user.full_name or user.username}.",
        f"Detected user intent: '{intent}' (confidence: {confidence:.2f}).",
        (
            "When the user asks to remember, remind, schedule, or set an alarm/task, "
            "call the `create_task` tool immediately. When the user asks about their tasks, "
            "schedule, or daily briefing, call `get_daily_briefing`."
        ),
    ]

    if voice_mode:
        parts.append(
            "LIVE VOICE CALL MODE: You are speaking face-to-face with the user in a real-time voice call. "
            "Answer naturally, warmly, and directly like a human speaking out loud—usually in 1 to 3 concise "
            "spoken sentences unless they ask for a detailed explanation. Do NOT use Markdown formatting, "
            "bullet symbols, asterisks, emojis, or long URLs; use natural conversational phrasing and contractions."
        )

    if conversation_summary:
        parts.append(f"Earlier conversation summary:\n{conversation_summary}")

    if rag_chunks:
        context_lines = ["Relevant excerpts from the user's uploaded study documents:"]
        for i, chunk in enumerate(rag_chunks, start=1):
            context_lines.append(
                f"[{i}] Source: {chunk['filename']} (relevance {chunk['score']:.2f})\n{chunk['text']}"
            )
        context_lines.append(
            "Ground your answer in these excerpts when relevant and cite the source filenames."
        )
        parts.append("\n\n".join(context_lines))

    return "\n\n".join(parts)


def _get_sliding_window_messages(
    db: Session,
    conversation_id: int,
    limit: int = SLIDING_WINDOW_SIZE,
) -> list[dict[str, str]]:
    """Fetch the most recent messages formatted for OpenAI chat."""
    recent = (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.desc(), Message.id.desc())
        .limit(limit)
        .all()
    )
    recent.reverse()
    return [{"role": m.role, "content": m.content} for m in recent if m.role in {"user", "assistant"}]


async def summarize_conversation_background(conversation_id: int) -> None:
    """Background task that summarizes older conversation turns when history exceeds window."""
    db = SessionLocal()
    try:
        conversation = db.query(Conversation).filter(Conversation.id == conversation_id).first()
        if not conversation:
            return

        messages = (
            db.query(Message)
            .filter(Message.conversation_id == conversation_id)
            .order_by(Message.created_at.asc(), Message.id.asc())
            .all()
        )
        if len(messages) <= SLIDING_WINDOW_SIZE:
            return

        older_messages = messages[:-SLIDING_WINDOW_SIZE]
        transcript = "\n".join(
            f"{m.role.upper()}: {m.content[:400]}" for m in older_messages[-20:]
        )

        client = get_openai_client()
        if client is not None:
            try:
                response = await client.chat.completions.create(
                    model=settings.LLM_MODEL,
                    messages=[
                        {
                            "role": "system",
                            "content": (
                                "Summarize the key facts, user goals, tasks, and study topics "
                                "from this conversation history in 3-5 concise bullet points."
                            ),
                        },
                        {"role": "user", "content": transcript},
                    ],
                    max_tokens=250,
                    temperature=0.3,
                )
                summary_text = (response.choices[0].message.content or "").strip()
                if summary_text:
                    conversation.summary = summary_text
                    db.commit()
                    return
            except Exception as exc:
                logger.warning("Background LLM summarization failed, using extractive fallback: %s", exc)

        # Extractive fallback when no LLM API key is configured
        snippet_lines = [
            f"- {m.role}: {m.content[:120].replace(chr(10), ' ')}"
            for m in older_messages[-6:]
        ]
        conversation.summary = "Previous context:\n" + "\n".join(snippet_lines)
        db.commit()
    except Exception as exc:
        logger.warning("Failed to summarize conversation %s: %s", conversation_id, exc)
    finally:
        db.close()


def schedule_conversation_summarization(conversation_id: int) -> None:
    """Schedule background conversation summarization on the active asyncio loop if available."""
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(summarize_conversation_background(conversation_id))
    except RuntimeError:
        pass


def _parse_due_date(raw_due_date: str | None, local_time: str | None = None) -> datetime | None:
    """Parse an ISO-8601 string safely into a UTC datetime using local offset if naive."""
    if not raw_due_date:
        return None
    try:
        cleaned = raw_due_date.strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            fallback_tz = timezone.utc
            if local_time:
                try:
                    local_dt = datetime.fromisoformat(local_time.strip().replace("Z", "+00:00"))
                    if local_dt.tzinfo is not None:
                        fallback_tz = local_dt.tzinfo
                except ValueError:
                    pass
            dt = dt.replace(tzinfo=fallback_tz)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def _execute_tool_call(
    tool_name: str,
    arguments_json: str,
    db: Session,
    user: User,
    local_time: str | None = None,
) -> tuple[str, dict[str, Any] | None]:
    """Execute a supported LLM function call against local application services."""
    try:
        args = json.loads(arguments_json) if arguments_json else {}
    except json.JSONDecodeError:
        args = {}

    if tool_name == "create_task":
        title = str(args.get("title") or "Untitled Task").strip()
        description = args.get("description")
        priority = args.get("priority", "medium")
        if priority not in {"low", "medium", "high"}:
            priority = "medium"
        due_date = _parse_due_date(args.get("due_date"), local_time=local_time)

        task = task_service.create_task(
            db=db,
            user_id=user.id,
            task_in=TaskCreate(
                title=title,
                description=description,
                priority=priority,
                due_date=due_date,
            ),
        )
        task_dict = {
            "id": task.id,
            "title": task.title,
            "priority": task.priority,
            "status": task.status,
            "due_date": task.due_date.isoformat() if task.due_date else None,
        }
        return json.dumps({"status": "created", "task": task_dict}), {"name": "create_task", "task": task_dict}

    if tool_name == "get_daily_briefing":
        briefing = task_service.generate_daily_briefing(user.id, db)
        return (
            json.dumps(
                {
                    "total_pending": briefing.total_pending,
                    "overdue_count": briefing.overdue_count,
                    "high_priority_count": briefing.high_priority_count,
                    "summary_text": briefing.summary_text,
                }
            ),
            {"name": "get_daily_briefing"},
        )

    return json.dumps({"error": f"Unknown tool '{tool_name}'"}), None


async def _offline_fallback_response(
    user_message: str,
    intent: str,
    mode: str,
    rag_chunks: list[dict],
    db: Session,
    user: User,
) -> tuple[str, list[dict[str, Any]]]:
    """Deterministic fallback response when LLM_API_KEY is not configured."""
    tool_events: list[dict[str, Any]] = []

    if intent == "greeting":
        return (
            f"Hello **{user.full_name or user.username}**! I'm **IntelliMate AI**. "
            "I can help manage your tasks, generate daily briefings, and quiz or explain concepts "
            "from your uploaded study notes. *(Tip: Set `LLM_API_KEY` in `.env` for full generative AI responses.)*",
            tool_events,
        )

    if intent == "task_query":
        briefing = task_service.generate_daily_briefing(user.id, db)
        return briefing.summary_text, tool_events

    if intent == "task_create":
        cleaned_title = re.sub(
            r"^(please\s+)?(remind me to|add a task to|create a task(?: to|:)?|add|schedule)\s+",
            "",
            user_message.strip(),
            flags=re.IGNORECASE,
        ).strip() or user_message.strip()
        priority = "high" if any(w in user_message.lower() for w in ("urgent", "high priority", "asap")) else "medium"
        task = task_service.create_task(
            db=db,
            user_id=user.id,
            task_in=TaskCreate(title=cleaned_title[:250], priority=priority),
        )
        task_dict = {
            "id": task.id,
            "title": task.title,
            "priority": task.priority,
            "status": task.status,
            "due_date": None,
        }
        tool_events.append({"name": "create_task", "task": task_dict})
        return (
            f"Task created: **{task.title}** (priority: `{task.priority}`). "
            "You can view or manage it in the Task Manager drawer.",
            tool_events,
        )

    if rag_chunks:
        lines = [f"Here are the most relevant excerpts from your study notes (`{mode}`):"]
        for idx, chunk in enumerate(rag_chunks, start=1):
            lines.append(f"\n**[{idx}] {chunk['filename']}** (score: {chunk['score']:.2f})\n> {chunk['text']}")
        lines.append("\n*Configure `LLM_API_KEY` in `.env` to synthesize full explanations or quizzes from these excerpts.*")
        return "\n".join(lines), tool_events

    return (
        f"Intent classified as **`{intent}`** in **`{mode}`**.\n\n"
        "No active `LLM_API_KEY` is configured in `.env`, so live generative streaming is currently in offline mode. "
        "Add your OpenAI-compatible `LLM_API_KEY` to `.env` and restart the server to enable full LLM responses.",
        tool_events,
    )


async def stream_chat_response(
    db: Session,
    user: User,
    conversation: Conversation,
    user_message: str,
    intent: str,
    confidence: float,
    mode: str = "default",
    document_ids: list[int] | None = None,
    voice_mode: bool = False,
    local_time: str | None = None,
) -> AsyncGenerator[dict[str, Any], None]:
    """Stream SSE events for an assistant reply, supporting RAG and LLM tool calls."""
    # 1. Fetch active study documents and retrieve top-k RAG chunks
    doc_query = db.query(StudyDocument).filter(StudyDocument.user_id == user.id)
    if document_ids:
        doc_query = doc_query.filter(StudyDocument.id.in_(document_ids))
    documents = doc_query.all()
    rag_chunks = rag_service.retrieve_relevant_chunks(
        user_message,
        documents,
        top_k=2 if voice_mode else 3,
        allow_broad_fallback=bool(document_ids or intent == "study_quiz" or mode != "default"),
    )

    yield {
        "event": "meta",
        "data": {
            "conversation_id": conversation.id,
            "intent": intent,
            "confidence": confidence,
            "mode": mode,
            "rag_sources": [
                {"filename": c["filename"], "score": c["score"]} for c in rag_chunks
            ],
        },
    }

    # 2. Build system prompt + sliding-window history
    system_prompt = build_system_prompt(
        mode=mode,
        intent=intent,
        confidence=confidence,
        user=user,
        conversation_summary=conversation.summary,
        rag_chunks=rag_chunks,
        voice_mode=voice_mode,
        local_time=local_time,
    )
    window_limit = VOICE_WINDOW_SIZE if voice_mode else SLIDING_WINDOW_SIZE
    history = _get_sliding_window_messages(db, conversation.id, limit=window_limit)
    messages: list[dict[str, Any]] = [{"role": "system", "content": system_prompt}, *history]
    if not history or history[-1].get("content") != user_message:
        messages.append({"role": "user", "content": user_message})

    client = get_openai_client()
    if client is None:
        fallback_text, tool_events = await _offline_fallback_response(
            user_message=user_message,
            intent=intent,
            mode=mode,
            rag_chunks=rag_chunks,
            db=db,
            user=user,
        )
        for te in tool_events:
            yield {"event": "tool", "data": te}
        for word in fallback_text.split(" "):
            yield {"event": "token", "data": {"text": word + " "}}
            await asyncio.sleep(0.005)
        yield {"event": "done", "data": {"full_text": fallback_text}}
        return

    full_response_parts: list[str] = []
    tool_calls_acc: dict[int, dict[str, Any]] = {}

    try:
        create_kwargs: dict[str, Any] = {
            "model": settings.LLM_MODEL,
            "messages": messages,
            "stream": True,
        }
        if _should_attach_tools(intent, user_message):
            create_kwargs["tools"] = TOOLS
            create_kwargs["tool_choice"] = "auto"
        if voice_mode:
            create_kwargs["max_tokens"] = 180
            create_kwargs["temperature"] = 0.6

        stream = await client.chat.completions.create(**create_kwargs)

        async for chunk in stream:
            if not getattr(chunk, "choices", None):
                continue
            delta = chunk.choices[0].delta

            content_piece = getattr(delta, "content", None)
            if content_piece:
                full_response_parts.append(content_piece)
                yield {"event": "token", "data": {"text": content_piece}}

            delta_tools = getattr(delta, "tool_calls", None)
            if delta_tools:
                for tc in delta_tools:
                    raw_idx = getattr(tc, "index", None)
                    idx = raw_idx if raw_idx is not None else 0
                    entry = tool_calls_acc.setdefault(
                        idx, {"id": "", "name": "", "arguments": "", "extra_content": None}
                    )
                    if getattr(tc, "id", None):
                        entry["id"] = tc.id
                    extra = getattr(tc, "extra_content", None)
                    if extra is None and hasattr(tc, "model_extra") and tc.model_extra:
                        extra = tc.model_extra.get("extra_content")
                    if extra is not None:
                        entry["extra_content"] = extra
                    fn = getattr(tc, "function", None)
                    if fn:
                        if getattr(fn, "name", None):
                            entry["name"] += fn.name
                        if getattr(fn, "arguments", None):
                            entry["arguments"] += fn.arguments

        # If the model requested tool execution, run tools and stream the follow-up answer
        if tool_calls_acc:
            assistant_tool_calls = []
            tool_result_messages = []
            for idx in sorted(tool_calls_acc.keys()):
                tc_data = tool_calls_acc[idx]
                call_id = tc_data["id"] or f"call_{idx}"
                tc_payload: dict[str, Any] = {
                    "id": call_id,
                    "type": "function",
                    "function": {
                        "name": tc_data["name"],
                        "arguments": tc_data["arguments"],
                    },
                }
                if tc_data.get("extra_content") is not None:
                    tc_payload["extra_content"] = tc_data["extra_content"]
                assistant_tool_calls.append(tc_payload)
                result_str, tool_event = _execute_tool_call(
                    tc_data["name"], tc_data["arguments"], db, user, local_time=local_time
                )
                if tool_event:
                    yield {"event": "tool", "data": tool_event}
                tool_result_messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": call_id,
                        "content": result_str,
                    }
                )

            followup_messages = [
                *messages,
                {"role": "assistant", "content": None, "tool_calls": assistant_tool_calls},
                *tool_result_messages,
            ]
            followup_stream = await client.chat.completions.create(
                model=settings.LLM_MODEL,
                messages=followup_messages,
                stream=True,
            )
            async for chunk in followup_stream:
                if not getattr(chunk, "choices", None):
                    continue
                delta = chunk.choices[0].delta
                content_piece = getattr(delta, "content", None)
                if content_piece:
                    full_response_parts.append(content_piece)
                    yield {"event": "token", "data": {"text": content_piece}}

        full_text = "".join(full_response_parts).strip()
        if not full_text:
            full_text = "Done."
            yield {"event": "token", "data": {"text": full_text}}

        yield {"event": "done", "data": {"full_text": full_text}}
    except Exception as exc:
        logger.exception("LLM streaming error: %s", exc)
        error_msg = f"I encountered an error communicating with the AI provider: {exc}"
        yield {"event": "token", "data": {"text": error_msg}}
        yield {"event": "done", "data": {"full_text": error_msg}}
