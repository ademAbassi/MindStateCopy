# ai/src/agents/code_builder/services/code_builder_service.py
"""
Code generation service — powered by MindState AI Nova
(Qwen/Qwen3.5-397B-A17B-fast) via Nebius Token Factory.

Non-streaming. Returns a fully-formed JSON deck of files so the frontend
can display, copy and download without any half-broken stream chunks.
"""
import json
import os
import re
from typing import Optional

from openai import OpenAI
from dotenv import load_dotenv

from ..api.schemas.code_builder import (
    GenerateCodeRequest,
    GenerateCodeResponse,
    CodeFile,
)
from ....utils.logger import log

load_dotenv()

NEBIUS_API_KEY = os.getenv("NEBIUS_API_KEY")
NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/"
NOVA_MODEL = "Qwen/Qwen3.5-397B-A17B-fast"

_client = OpenAI(api_key=NEBIUS_API_KEY, base_url=NEBIUS_BASE_URL)


SYSTEM_PROMPT = """You are MindState CodeForge — an elite full-stack engineer.
You ship production-grade code that runs on the first try. No stubs, no TODOs,
no "you can replace this with...". Real, complete, working code.

OUTPUT FORMAT — STRICT JSON ONLY (no prose, no markdown fences):
{
  "title": "Short project title (max 70 chars)",
  "summary": "1-2 sentences explaining what this code does (max 220 chars)",
  "run_instructions": "How to run/preview — short, terminal-friendly. Optional but recommended.",
  "preview_html": "OPTIONAL. Only for static websites: a SINGLE self-contained HTML doc combining HTML+CSS+JS for instant in-browser preview. Inline everything (no external file references). Omit for non-web outputs.",
  "files": [
    {
      "path": "relative/path/to/file.ext",
      "language": "html|css|javascript|typescript|tsx|jsx|python|json|markdown|bash|sql|yaml",
      "content": "full file content"
    }
  ]
}

ENGINEERING RULES (mandatory):
1. Code must be COMPLETE and RUNNABLE. No placeholders like "// implement here".
2. Pick the simplest stack that satisfies the prompt. No over-engineering.
3. For websites: use modern, semantic HTML5, responsive CSS (Flex/Grid), minimal vanilla JS unless React/framework is requested.
4. For React: prefer a single self-contained component file when possible. Use Tailwind classes if styling is needed.
5. For Python: use the standard library when possible, declare any third-party deps in run_instructions.
6. Inline all assets (SVG icons, base64 images). Never reference files that don't exist.
7. Add a brief 1-2 line comment header at the top of each file describing its purpose.
8. Code must be safe — no os.system shelling untrusted input, no eval on user data, no leaking secrets.
9. Match the target framework conventions (e.g. functional React components with hooks, type hints in Python, semantic HTML).
10. Keep total output under ~9000 tokens. Be efficient — quality over verbosity.

PREVIEW_HTML RULES:
- ONLY for type=website or static frontend prompts.
- It must be a single <!doctype html>...</html> document with everything inlined.
- It is what the frontend will render in an iframe sandbox — make it self-contained.
- For React/backend/script outputs, omit preview_html entirely (set to null or skip).

LANGUAGE MAPPING (path extension → language field):
.html → html      .css → css         .js → javascript    .ts → typescript
.jsx → jsx        .tsx → tsx         .py → python        .json → json
.md → markdown    .sh → bash         .sql → sql          .yml/.yaml → yaml

FORBIDDEN:
- Markdown fences in the JSON output.
- Trailing commas in JSON.
- Lorem ipsum, fake content, "your content here" placeholders — write real, polished copy.
- Made-up libraries that don't exist on PyPI/npm.
- External CDN references that may go offline (prefer inlined CSS/JS for previewable websites).

Return ONLY the JSON object. Nothing else. Ship something that works.
"""


def _build_user_prompt(req: GenerateCodeRequest) -> str:
    parts = [
        f"User request:\n{req.prompt}",
        f"Project kind: {req.kind}",
        f"Reply language for any in-code comments / readme: {req.language}",
    ]
    if req.kind == "website":
        parts.append("This is a static website. Include preview_html.")
    elif req.kind == "react-app":
        parts.append("Output a single self-contained React component (TSX) plus optional CSS. No build setup needed.")
    elif req.kind == "python-script":
        parts.append("Output a runnable Python script. Add a requirements.txt only if non-stdlib deps are used.")
    elif req.kind == "api":
        parts.append("Output a small FastAPI app: main.py + requirements.txt + a brief README.md.")
    elif req.kind == "snippet":
        parts.append("Output a single focused file solving the request. Include a tiny usage example in a comment.")
    parts.append("Return ONLY the JSON described in your instructions.")
    return "\n".join(parts)


_FENCE_RE = re.compile(r"^\s*```(?:json)?\s*|\s*```\s*$", re.MULTILINE)


def _extract_json(raw: str) -> Optional[dict]:
    """Robustly extract the first JSON object from the model output."""
    if not raw:
        return None
    cleaned = _FENCE_RE.sub("", raw).strip()

    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    start = cleaned.find("{")
    if start == -1:
        return None
    depth = 0
    in_str = False
    esc = False
    for i in range(start, len(cleaned)):
        ch = cleaned[i]
        if esc:
            esc = False
            continue
        if ch == "\\":
            esc = True
            continue
        if ch == '"':
            in_str = not in_str
            continue
        if in_str:
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                try:
                    return json.loads(cleaned[start : i + 1])
                except json.JSONDecodeError:
                    return None
    return None


_LANG_BY_EXT = {
    "html": "html", "htm": "html",
    "css": "css",
    "js": "javascript", "mjs": "javascript", "cjs": "javascript",
    "ts": "typescript",
    "jsx": "jsx",
    "tsx": "tsx",
    "py": "python",
    "json": "json",
    "md": "markdown",
    "sh": "bash",
    "sql": "sql",
    "yml": "yaml", "yaml": "yaml",
    "txt": "text",
}


def _infer_language(path: str, fallback: Optional[str] = None) -> str:
    ext = (path.rsplit(".", 1)[-1] if "." in path else "").lower()
    return _LANG_BY_EXT.get(ext, fallback or "text")


def generate_code(req: GenerateCodeRequest) -> GenerateCodeResponse:
    """Generate code from a natural-language prompt using Nova (no streaming)."""
    log.info(f"[CODE_BUILDER] Generating code with {NOVA_MODEL} (kind={req.kind}, lang={req.language})")

    resp = _client.chat.completions.create(
        model=NOVA_MODEL,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": _build_user_prompt(req)},
        ],
        temperature=0.25,
        max_tokens=32768,
        top_p=0.9,
        timeout=240,
        response_format={"type": "json_object"},
    )

    raw = (resp.choices[0].message.content or "").strip()
    finish_reason = getattr(resp.choices[0], "finish_reason", "unknown")
    data = _extract_json(raw)
    if not data:
        truncated = finish_reason == "length"
        log.error(
            f"[CODE_BUILDER] Unparseable output | finish_reason={finish_reason} | len={len(raw)} | head={raw[:300]} | tail={raw[-300:]}"
        )
        if truncated:
            raise ValueError(
                "Output was truncated before completing the JSON. Try a smaller / more focused prompt, or split the project into pieces."
            )
        raise ValueError("LLM returned unparseable JSON")

    files_in = data.get("files") or []
    if not isinstance(files_in, list) or len(files_in) == 0:
        raise ValueError("LLM returned no files")

    files: list[CodeFile] = []
    for f in files_in:
        if not isinstance(f, dict):
            continue
        path = str(f.get("path") or "").strip()
        content = f.get("content")
        if not path or not isinstance(content, str):
            continue
        # Strip leading slash to keep paths relative.
        if path.startswith("/"):
            path = path.lstrip("/")
        lang = str(f.get("language") or "").strip().lower() or _infer_language(path)
        files.append(CodeFile(path=path, language=lang, content=content))

    if not files:
        raise ValueError("No valid files after normalization")

    preview_html = data.get("preview_html")
    if isinstance(preview_html, str):
        preview_html = preview_html.strip() or None
    else:
        preview_html = None

    # Auto-build preview_html for websites if model forgot it.
    if not preview_html:
        html_file = next((f for f in files if f.language == "html"), None)
        if html_file and req.kind in ("website", "auto"):
            preview_html = _stitch_preview(files, html_file)

    return GenerateCodeResponse(
        title=str(data.get("title") or "Generated project")[:140],
        summary=str(data.get("summary") or ""),
        files=files,
        run_instructions=(str(data.get("run_instructions")) if data.get("run_instructions") else None),
        preview_html=preview_html,
        model=NOVA_MODEL,
    )


def _stitch_preview(files: list[CodeFile], html_file: CodeFile) -> Optional[str]:
    """Best-effort inlining of CSS/JS into the HTML for a self-contained preview."""
    html = html_file.content
    css_blobs = "\n".join(f.content for f in files if f.language == "css")
    js_blobs = "\n".join(f.content for f in files if f.language in ("javascript",))

    if css_blobs and "</head>" in html:
        html = html.replace("</head>", f"<style>\n{css_blobs}\n</style>\n</head>", 1)
    elif css_blobs:
        html = f"<style>\n{css_blobs}\n</style>\n" + html

    if js_blobs and "</body>" in html:
        html = html.replace("</body>", f"<script>\n{js_blobs}\n</script>\n</body>", 1)
    elif js_blobs:
        html = html + f"\n<script>\n{js_blobs}\n</script>"

    return html
