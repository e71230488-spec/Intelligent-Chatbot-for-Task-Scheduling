"""Unit tests for the classical ML IntentRouter and RAG-Lite cosine retrieval."""

from datetime import datetime, timezone
from app.ml.intent_router import IntentRouter
from app.models.models import StudyDocument
from app.services import rag_service


def test_intent_router_singleton_and_predictions():
    """Verify IntentRouter acts as a singleton and predicts core intents accurately."""
    router_a = IntentRouter()
    router_b = IntentRouter()
    assert router_a is router_b

    test_cases = [
        ("Hello, good morning!", "greeting"),
        ("Remind me to submit my lab report tomorrow", "task_create"),
        ("What are my pending tasks for today?", "task_query"),
        ("Quiz me on my uploaded operating systems notes", "study_quiz"),
        ("Debug this Python function that raises a KeyError", "code_help"),
    ]
    for utterance, expected_intent in test_cases:
        intent, confidence = router_a.predict(utterance)
        assert 0.0 <= confidence <= 1.0
        assert intent == expected_intent


def test_intent_router_confidence_fallback():
    """Verify predictions below threshold fall back to general_qa."""
    router = IntentRouter()

    # Empty input must safely fall back
    intent, confidence = router.predict("   ")
    assert intent == "general_qa"
    assert confidence == 0.0

    # Forcing an unreachable threshold (0.9999) triggers general_qa fallback
    intent_high_thresh, conf = router.predict("Hello there", threshold=0.9999)
    assert intent_high_thresh == "general_qa"
    assert 0.0 <= conf <= 1.0

    # Nonsense tokens should yield low confidence and fall back under default 0.70 threshold
    intent_noise, conf_noise = router.predict("zxqvbnm qwertyuiop asdfghjkl")
    assert intent_noise == "general_qa"
    assert conf_noise < 0.70


def test_rag_text_extraction_and_overlapping_chunking():
    """Verify UTF-8 text extraction and overlapping chunk generation."""
    raw = ("Operating systems manage hardware resources, processes, memory, and file systems. " * 25).encode("utf-8")
    extracted, ext = rag_service.extract_text_from_bytes("os_notes.md", raw)
    assert ext == "md"
    assert "Operating systems manage hardware" in extracted

    chunks = rag_service.chunk_text(extracted, chunk_size=300, overlap=80)
    assert len(chunks) > 2
    assert all(len(c) <= 300 for c in chunks)


def test_rag_pptx_extraction():
    """Verify .pptx slide text extraction using stdlib zipfile + XML parsing."""
    import io
    import zipfile

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr(
            "ppt/slides/slide1.xml",
            '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
            'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
            '<p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Operating Systems Lecture 1</a:t></a:r></a:p>'
            '</p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
        )

    extracted, ext = rag_service.extract_text_from_bytes("lecture1.pptx", buf.getvalue())
    assert ext == "pptx"
    assert "Operating Systems Lecture 1" in extracted


def test_rag_csv_html_json_extraction_and_study_points():
    """Verify CSV, HTML, JSON extraction and extractive study points generation."""
    csv_text, csv_ext = rag_service.extract_text_from_bytes(
        "scores.csv", b"Topic,Score\nPaging,95\nDeadlocks,88\n"
    )
    assert csv_ext == "csv"
    assert "Topic: Paging | Score: 95" in csv_text

    html_text, html_ext = rag_service.extract_text_from_bytes(
        "notes.html", b"<html><body><h1>Virtual Memory</h1><p>Paging maps pages to frames.</p></body></html>"
    )
    assert html_ext == "html"
    assert "Virtual Memory" in html_text

    points = rag_service.build_extractive_study_points(
        "notes.html",
        "Virtual memory separates logical memory from physical memory. Paging avoids external fragmentation.",
    )
    assert "Simplified Key Points" in points
    assert "Virtual memory separates" in points


def test_rag_cosine_similarity_retrieval():
    """Verify TF-IDF cosine similarity retrieves the most relevant document chunks."""
    now = datetime.now(timezone.utc)
    doc_os = StudyDocument(
        id=1,
        user_id=1,
        filename="operating_systems.md",
        file_type="md",
        extracted_text=(
            "Virtual memory uses paging and page tables to map virtual addresses to physical frames. "
            "Thrashing occurs when the system spends excessive time swapping pages."
        ),
        chunk_count=1,
        created_at=now,
    )
    doc_bio = StudyDocument(
        id=2,
        user_id=1,
        filename="biology_notes.txt",
        file_type="txt",
        extracted_text=(
            "Mitochondria generate adenosine triphosphate (ATP) through cellular respiration "
            "and oxidative phosphorylation inside eukaryotic cells."
        ),
        chunk_count=1,
        created_at=now,
    )

    results = rag_service.retrieve_relevant_chunks(
        query="How does virtual memory paging and thrashing work?",
        documents=[doc_bio, doc_os],
        top_k=3,
    )
    assert len(results) >= 1
    assert results[0]["filename"] == "operating_systems.md"
    assert results[0]["score"] > 0.0
