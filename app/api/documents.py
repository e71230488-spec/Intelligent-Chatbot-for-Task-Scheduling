"""Study document upload, listing, and deletion API endpoints for RAG-Lite."""

from pathlib import Path
from uuid import uuid4
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import StudyDocument, User
from app.schemas.schemas import DocumentOut
from app.services import llm_service, rag_service


router = APIRouter(prefix="/api/documents", tags=["Study Documents"])

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB


@router.post("/upload", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StudyDocument:
    """Upload a study document, index its chunks, and generate simplified study points."""
    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Filename is required")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds 10 MB maximum upload limit",
        )

    try:
        extracted_text, file_type = rag_service.extract_text_from_bytes(file.filename, content)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    chunks = rag_service.chunk_text(extracted_text)
    clean_filename = Path(file.filename).name
    study_summary = await rag_service.generate_study_notes_summary(
        filename=clean_filename,
        extracted_text=extracted_text,
        client=llm_service.get_openai_client(),
    )

    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    safe_name = f"{current_user.id}_{uuid4().hex}_{clean_filename}"
    saved_path = upload_dir / safe_name
    saved_path.write_bytes(content)

    document = StudyDocument(
        user_id=current_user.id,
        filename=clean_filename,
        file_type=file_type,
        file_path=str(saved_path),
        extracted_text=extracted_text,
        summary=study_summary,
        chunk_count=len(chunks),
    )
    db.add(document)
    db.commit()
    db.refresh(document)
    return document


@router.get("", response_model=list[DocumentOut])
def list_documents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[StudyDocument]:
    """List all study documents uploaded by the authenticated user."""
    return (
        db.query(StudyDocument)
        .filter(StudyDocument.user_id == current_user.id)
        .order_by(StudyDocument.created_at.desc(), StudyDocument.id.desc())
        .all()
    )


@router.delete("/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete an uploaded study document and its stored file."""
    doc = (
        db.query(StudyDocument)
        .filter(StudyDocument.id == doc_id, StudyDocument.user_id == current_user.id)
        .first()
    )
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    if doc.file_path:
        try:
            Path(doc.file_path).unlink(missing_ok=True)
        except OSError:
            pass

    db.delete(doc)
    db.commit()
