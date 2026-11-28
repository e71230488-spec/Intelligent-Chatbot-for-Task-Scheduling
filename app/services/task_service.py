"""Task CRUD operations and daily productivity briefing service."""

from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.models import Task
from app.schemas.schemas import TaskBriefingOut, TaskCreate, TaskOut, TaskUpdate


PRIORITY_ORDER = {"high": 0, "medium": 1, "low": 2}


def _ensure_utc(dt: datetime | None) -> datetime | None:
    """Normalize naive datetimes (e.g., from SQLite) to UTC-aware datetimes."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def create_task(db: Session, user_id: int, task_in: TaskCreate) -> Task:
    """Create and persist a new task for the given user."""
    task = Task(
        user_id=user_id,
        title=task_in.title.strip(),
        description=task_in.description.strip() if task_in.description else None,
        priority=task_in.priority,
        status="pending",
        due_date=_ensure_utc(task_in.due_date),
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


def get_user_tasks(
    db: Session,
    user_id: int,
    status: str | None = None,
    priority: str | None = None,
) -> list[Task]:
    """Fetch all tasks belonging to a user, optionally filtered by status or priority."""
    query = db.query(Task).filter(Task.user_id == user_id)
    if status:
        query = query.filter(Task.status == status)
    if priority:
        query = query.filter(Task.priority == priority)

    tasks = query.order_by(Task.created_at.desc()).all()
    return sorted(
        tasks,
        key=lambda t: (
            0 if t.status == "pending" else 1,
            PRIORITY_ORDER.get(t.priority, 1),
            _ensure_utc(t.due_date) or datetime.max.replace(tzinfo=timezone.utc),
        ),
    )


def get_task_by_id(db: Session, user_id: int, task_id: int) -> Task | None:
    """Fetch a specific task owned by the user."""
    return (
        db.query(Task)
        .filter(Task.id == task_id, Task.user_id == user_id)
        .first()
    )


def update_task(db: Session, user_id: int, task_id: int, task_in: TaskUpdate) -> Task | None:
    """Update fields on an existing task owned by the user."""
    task = get_task_by_id(db, user_id, task_id)
    if task is None:
        return None

    update_data = task_in.model_dump(exclude_unset=True)
    if "due_date" in update_data:
        update_data["due_date"] = _ensure_utc(update_data["due_date"])
    if "title" in update_data and update_data["title"] is not None:
        update_data["title"] = update_data["title"].strip()

    for field, value in update_data.items():
        setattr(task, field, value)

    db.commit()
    db.refresh(task)
    return task


def delete_task(db: Session, user_id: int, task_id: int) -> bool:
    """Delete a task owned by the user; returns True if deleted."""
    task = get_task_by_id(db, user_id, task_id)
    if task is None:
        return False
    db.delete(task)
    db.commit()
    return True


def generate_daily_briefing(user_id: int, db: Session) -> TaskBriefingOut:
    """Summarize pending, overdue, and high-priority tasks for the user."""
    now = datetime.now(timezone.utc)
    pending_tasks = get_user_tasks(db, user_id, status="pending")

    overdue_tasks: list[Task] = []
    high_priority_tasks: list[Task] = []

    for task in pending_tasks:
        due = _ensure_utc(task.due_date)
        if due is not None and due < now:
            overdue_tasks.append(task)
        if task.priority == "high":
            high_priority_tasks.append(task)

    lines: list[str] = ["### Daily Productivity Briefing"]
    if not pending_tasks:
        lines.append("You have **0 pending tasks**. Great job staying on top of your schedule!")
    else:
        lines.append(
            f"You currently have **{len(pending_tasks)} pending task(s)** "
            f"(**{len(overdue_tasks)} overdue**, **{len(high_priority_tasks)} high-priority**)."
        )
        if overdue_tasks:
            lines.append("\n**Overdue Tasks:**")
            for task in overdue_tasks[:5]:
                due_str = _ensure_utc(task.due_date).strftime("%Y-%m-%d %H:%M UTC")
                lines.append(f"- **{task.title}** (priority: `{task.priority}`, due: {due_str})")

        if high_priority_tasks:
            lines.append("\n**High-Priority Focus:**")
            for task in high_priority_tasks[:5]:
                due_str = (
                    _ensure_utc(task.due_date).strftime("%Y-%m-%d %H:%M UTC")
                    if task.due_date
                    else "No due date"
                )
                lines.append(f"- **{task.title}** (due: {due_str})")

        remaining = [
            t for t in pending_tasks
            if t not in overdue_tasks and t not in high_priority_tasks
        ]
        if remaining:
            lines.append("\n**Other Pending Tasks:**")
            for task in remaining[:5]:
                lines.append(f"- {task.title} (`{task.priority}`)")

    return TaskBriefingOut(
        total_pending=len(pending_tasks),
        overdue_count=len(overdue_tasks),
        high_priority_count=len(high_priority_tasks),
        summary_text="\n".join(lines),
        pending_tasks=[TaskOut.model_validate(t) for t in pending_tasks],
    )
