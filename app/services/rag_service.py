"""RAG-Lite multi-format parsing, overlapping chunking, cosine retrieval, and study point simplification."""

import csv
from html.parser import HTMLParser
import io
import json
import logging
from pathlib import Path
import re
from typing import Any
import xml.etree.ElementTree as ET
import zipfile
from pypdf import PdfReader
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.core.config import settings
from app.models.models import StudyDocument


logger = logging.getLogger(__name__)

TEXT_EXTENSIONS = {
    ".txt", ".md", ".py", ".js", ".ts", ".sql", ".yaml", ".yml", ".log", ".xml", ".rtf",
}
SUPPORTED_EXTENSIONS = {
    ".pdf", ".pptx", ".docx", ".csv", ".json", ".html", ".htm", *TEXT_EXTENSIONS,
}


class _HTMLTextExtractor(HTMLParser):
    """Strip script/style tags and collect visible HTML text."""

    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self._parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() in {"script", "style", "noscript"}:
            self._skip_depth += 1

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() in {"script", "style", "noscript"} and self._skip_depth > 0:
            self._skip_depth -= 1
        elif tag.lower() in {"p", "div", "li", "h1", "h2", "h3", "h4", "tr", "br"}:
            self._parts.append("\n")

    def handle_data(self, data: str) -> None:
        if self._skip_depth == 0 and data.strip():
            self._parts.append(data.strip() + " ")

    def get_text(self) -> str:
        return "".join(self._parts)


def _decode_bytes(content: bytes) -> str:
    """Decode text bytes using UTF-8 with Latin-1 fallback."""
    try:
        return content.decode("utf-8")
    except UnicodeDecodeError:
        return content.decode("latin-1", errors="replace")


def _extract_pptx_text(content: bytes) -> str:
    """Extract slide-by-slide text from a .pptx ZIP archive."""
    slides_text: list[str] = []
    with zipfile.ZipFile(io.BytesIO(content)) as zf:
        slide_files = [
            name for name in zf.namelist()
            if re.match(r"^ppt/slides/slide\d+\.xml$", name)
        ]
        slide_files.sort(key=lambda s: int(re.search(r"slide(\d+)\.xml$", s).group(1)))

        for idx, slide_name in enumerate(slide_files, start=1):
            root = ET.fromstring(zf.read(slide_name))
            texts = [elem.text.strip() for elem in root.iter() if elem.tag.endswith("}t") and elem.text]
            if texts:
                slides_text.append(f"Slide {idx}: " + " ".join(texts))

    return "\n\n".join(slides_text)


def _extract_docx_text(content: bytes) -> str:
    """Extract paragraph text from a .docx ZIP archive."""
    paragraphs: list[str] = []
    with zipfile.ZipFile(io.BytesIO(content)) as zf:
        if "word/document.xml" not in zf.namelist():
            return ""
        root = ET.fromstring(zf.read("word/document.xml"))
        for para in root.iter():
            if para.tag.endswith("}p"):
                runs = [
                    node.text for node in para.iter()
                    if node.tag.endswith("}t") and node.text
                ]
                line = "".join(runs).strip()
                if line:
                    paragraphs.append(line)

    return "\n\n".join(paragraphs)


def _extract_csv_text(content: bytes) -> str:
    """Convert CSV rows into readable key-value study records."""
    text = _decode_bytes(content)
    reader = csv.reader(io.StringIO(text))
    rows = [row for row in reader if any(cell.strip() for cell in row)]
    if not rows:
        return ""
    headers = [h.strip() for h in rows[0]]
    if len(rows) == 1:
        return ", ".join(headers)
    lines = ["Columns: " + ", ".join(headers)]
    for row in rows[1:500]:
        pairs = [
            f"{headers[i] if i < len(headers) else f'Col{i+1}'}: {val.strip()}"
            for i, val in enumerate(row)
            if val.strip()
        ]
        if pairs:
            lines.append(" | ".join(pairs))
    return "\n".join(lines)


def _extract_json_text(content: bytes) -> str:
    """Pretty-format JSON content into readable text."""
    text = _decode_bytes(content)
    try:
        parsed = json.loads(text)
        return json.dumps(parsed, indent=2, ensure_ascii=False)
    except json.JSONDecodeError:
        return text


def _extract_html_text(content: bytes) -> str:
    """Extract visible text from HTML documents."""
    parser = _HTMLTextExtractor()
    parser.feed(_decode_bytes(content))
    return parser.get_text()


def extract_text_from_bytes(filename: str, content: bytes) -> tuple[str, str]:
    """Extract clean text and normalized extension from supported document formats."""
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{ext}'. Supported types: {', '.join(sorted(SUPPORTED_EXTENSIONS))}"
        )

    try:
        if ext == ".pdf":
            reader = PdfReader(io.BytesIO(content))
            pages = [page.extract_text() or "" for page in reader.pages]
            raw_text = "\n\n".join(pages)
        elif ext == ".pptx":
            raw_text = _extract_pptx_text(content)
        elif ext == ".docx":
            raw_text = _extract_docx_text(content)
        elif ext == ".csv":
            raw_text = _extract_csv_text(content)
        elif ext == ".json":
            raw_text = _extract_json_text(content)
        elif ext in {".html", ".htm"}:
            raw_text = _extract_html_text(content)
        else:
            raw_text = _decode_bytes(content)
    except zipfile.BadZipFile as exc:
        raise ValueError(f"The uploaded '{ext}' file appears corrupted or invalid.") from exc

    cleaned = re.sub(r"\n{3,}", "\n\n", raw_text).strip()
    if not cleaned:
        raise ValueError("No readable text could be extracted from the uploaded file.")

    return cleaned, ext.lstrip(".")


def chunk_text(text: str, chunk_size: int = 800, overlap: int = 150) -> list[str]:
    """Split text into overlapping character chunks while respecting word boundaries."""
    cleaned = re.sub(r"\s+", " ", (text or "")).strip()
    if not cleaned:
        return []

    if len(cleaned) <= chunk_size:
        return [cleaned]

    step = max(1, chunk_size - overlap)
    chunks: list[str] = []
    start = 0
    text_len = len(cleaned)

    while start < text_len:
        end = min(start + chunk_size, text_len)
        if end < text_len:
            space_idx = cleaned.rfind(" ", start + step // 2, end)
            if space_idx > start:
                end = space_idx

        chunk = cleaned[start:end].strip()
        if chunk:
            chunks.append(chunk)

        if end >= text_len:
            break
        start = max(start + 1, end - overlap)

    return chunks


def retrieve_relevant_chunks(
    query: str,
    documents: list[StudyDocument],
    top_k: int = 3,
    chunk_size: int = 800,
    overlap: int = 150,
    allow_broad_fallback: bool = False,
) -> list[dict]:
    """Rank all document chunks via TF-IDF cosine similarity and return top-k matches."""
    cleaned_query = (query or "").strip()
    if not cleaned_query or not documents:
        return []

    records: list[dict] = []
    for doc in documents:
        doc_chunks = chunk_text(doc.extracted_text, chunk_size=chunk_size, overlap=overlap)
        for idx, chunk in enumerate(doc_chunks):
            records.append(
                {
                    "document_id": doc.id,
                    "filename": doc.filename,
                    "chunk_index": idx,
                    "text": chunk,
                }
            )

    if not records:
        return []

    corpus = [rec["text"] for rec in records]
    vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
    try:
        tfidf_matrix = vectorizer.fit_transform(corpus + [cleaned_query])
    except ValueError:
        vectorizer = TfidfVectorizer(ngram_range=(1, 2))
        tfidf_matrix = vectorizer.fit_transform(corpus + [cleaned_query])

    doc_vectors = tfidf_matrix[:-1]
    query_vector = tfidf_matrix[-1]
    similarities = cosine_similarity(query_vector, doc_vectors).flatten()

    ranked_indices = similarities.argsort()[::-1]
    results: list[dict] = []
    for idx in ranked_indices[:top_k]:
        score = float(similarities[idx])
        if score <= 0.0:
            continue
        item = dict(records[idx])
        item["score"] = round(score, 4)
        results.append(item)

    # Broad fallback when user selects notes and asks general questions ("summarize", "quiz me")
    if not results and allow_broad_fallback:
        for rec in records[:top_k]:
            item = dict(rec)
            item["score"] = 0.1
            results.append(item)

    return results


def build_extractive_study_points(filename: str, extracted_text: str) -> str:
    """Create clean extractive study bullet points without external LLM calls."""
    sentences = [
        s.strip()
        for s in re.split(r"(?<=[.!?])\s+|\n+", extracted_text)
        if len(s.strip()) >= 20
    ]
    if not sentences:
        sentences = [extracted_text[:300].strip()]

    selected = sentences[:8]
    bullets = "\n".join(f"- {s[:240]}" for s in selected)
    return (
        f"### Study Notes: `{filename}`\n\n"
        f"**Simplified Key Points:**\n{bullets}\n\n"
        "*Ask follow-up questions or switch to **Quiz** mode to test your understanding of this file.*"
    )


async def generate_study_notes_summary(
    filename: str,
    extracted_text: str,
    client: Any = None,
) -> str:
    """Simplify an uploaded document into a detailed study explanation and key bullet points."""
    if client is None:
        return build_extractive_study_points(filename, extracted_text)

    # Sample up to 24,000 chars (beginning + middle + end for large documents)
    if len(extracted_text) > 24000:
        excerpt = (
            extracted_text[:10000]
            + "\n\n...[middle section]...\n\n"
            + extracted_text[len(extracted_text) // 2 - 4000 : len(extracted_text) // 2 + 4000]
            + "\n\n...[ending section]...\n\n"
            + extracted_text[-6000:]
        )
    else:
        excerpt = extracted_text

    try:
        response = await client.chat.completions.create(
            model=settings.LLM_MODEL,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are an expert professor and academic tutor. Analyze the uploaded study file and "
                        "produce a thorough, crystal-clear, well-structured Detailed Study Explanation in Markdown. "
                        "Make complex ideas easy to grasp while preserving all important details.\n\n"
                        "Always structure your response with these exact sections:\n"
                        "1. **Topic Overview & Big Picture** — Explain clearly what this document covers and why it matters.\n"
                        "2. **Detailed Concept-by-Concept Explanation** — Walk through every major topic, slide, or section "
                        "in plain English with clear subheadings, simple examples/analogies, and step-by-step breakdowns.\n"
                        "3. **High-Yield Revision Bullet Points** — Concise, exam-ready bullet points summarizing the core facts.\n"
                        "4. **Key Terms & Definitions** — A clean Markdown table or bullet list of important terms/formulas.\n"
                        "5. **Self-Check Practice Questions** — 3 to 5 thoughtful review questions with brief answer hints."
                    ),
                },
                {
                    "role": "user",
                    "content": f"Filename: {filename}\n\nDocument Content:\n{excerpt}",
                },
            ],
            max_tokens=2000,
            temperature=0.3,
        )
        content = (response.choices[0].message.content or "").strip()
        if content:
            return f"### Detailed Study Explanation: `{filename}`\n\n{content}"
    except Exception as exc:
        logger.warning("LLM study summary failed for %s, using extractive fallback: %s", filename, exc)

    return build_extractive_study_points(filename, extracted_text)
