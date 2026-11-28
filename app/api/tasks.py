"""Task management and daily productivity briefing API endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User
from app.schemas.schemas import TaskBriefingOut, TaskCreate, TaskOut, TaskUpdate
from app.services import task_service


router = APIRouter(prefix="/api/tasks", tags=["Tasks"])


@router.get("/briefing", response_model=TaskBriefingOut)
def get_daily_briefing(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TaskBriefingOut:
    """Generate a daily productivity briefing for the current user."""
    return task_service.generate_daily_briefing(current_user.id, db)


@router.get("", response_model=list[TaskOut])
def list_tasks(
    status_filter: str | None = Query(default=None, alias="status"),
    priority: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list:
    """List tasks belonging to the authenticated user."""
    return task_service.get_user_tasks(
        db=db,
        user_id=current_user.id,
        status=status_filter,
        priority=priority,
    )


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    task_in: TaskCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> object:
    """Create a new task for the authenticated user."""
    return task_service.create_task(db=db, user_id=current_user.id, task_in=task_in)


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(
    task_id: int,
    task_in: TaskUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> object:
    """Update an existing task owned by the authenticated user."""
    updated = task_service.update_task(
        db=db,
        user_id=current_user.id,
        task_id=task_id,
        task_in=task_in,
    )
    if updated is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return updated


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete a task owned by the authenticated user."""
    deleted = task_service.delete_task(db=db, user_id=current_user.id, task_id=task_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
