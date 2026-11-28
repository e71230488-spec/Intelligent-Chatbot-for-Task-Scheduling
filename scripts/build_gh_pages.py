"""Build the static GitHub Pages bundle for IntelliMate AI."""

from pathlib import Path
import shutil
import sys

ROOT = Path(__file__).resolve().parent.parent
TEMPLATES_DIR = ROOT / "templates"
STATIC_DIR = ROOT / "static"


def render_static_html(template_path: Path, app_name: str = "IntelliMate AI") -> str:
    """Convert a Jinja2 template into a static HTML file with relative asset paths."""
    html = template_path.read_text(encoding="utf-8")
    html = html.replace("{{ app_name }}", app_name)
    html = html.replace('href="/static/', 'href="./static/')
    html = html.replace('src="/static/', 'src="./static/')
    html = html.replace(
        '<script src="./static/js/web-runtime.js"></script>',
        '<script>window.INTELLIMATE_STATIC = true;</script>\n  <script src="./static/js/web-runtime.js"></script>',
    )
    return html


def build(output_dir: Path) -> None:
    """Write static HTML, CSS, JS, and .nojekyll into output_dir."""
    if output_dir.exists():
        shutil.rmtree(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    (output_dir / ".nojekyll").write_text("", encoding="utf-8")
    (output_dir / "index.html").write_text(
        render_static_html(TEMPLATES_DIR / "index.html"),
        encoding="utf-8",
    )
    (output_dir / "login.html").write_text(
        render_static_html(TEMPLATES_DIR / "login.html"),
        encoding="utf-8",
    )
    (output_dir / "404.html").write_text(
        '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=./index.html"></head><body>Redirecting to <a href="./index.html">IntelliMate AI</a>...</body></html>\n',
        encoding="utf-8",
    )
    shutil.copytree(STATIC_DIR, output_dir / "static")
    print(f"Built static GitHub Pages site in {output_dir}")


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist-gh-pages"
    build(target)
