"""Pack the shipped interface into an offline ChatGPT review fragment.

Development-only helper: python -m pip install fonttools, then run this file.
No applicant data, credentials, server connections, or production file edits.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import re
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]


def text(name: str) -> str:
    return (ROOT / name).read_text(encoding="utf-8")


def body(name: str) -> str:
    match = re.search(r"<body[^>]*>([\s\S]*?)</body>", text(name), re.I)
    if not match:
        raise ValueError(f"No body in {name}")
    return re.sub(r"<script\b[^>]*>[\s\S]*?</script>", "", match[1], flags=re.I)


def css(name: str) -> str:
    value = re.sub(r"@font-face\s*\{[^}]*\}", "", text(name))
    value = value.replace("Manrope", "AkberReviewManrope").replace(":root", ":host")
    value = re.sub(r"(?<![-\w.])html(?![-\w])", ":host", value)
    value = re.sub(r"(?<![-\w.])body(?![-\w])", ".review-body", value)
    value = re.sub(r"@media\s*\((min|max)-width\s*:\s*([^)]*)\)", r"@container akber-review (\1-width:\2)", value)
    value = re.sub(r"(\d+(?:\.\d+)?)vw\b", r"\1cqw", value)
    value = re.sub(r"min-height:\s*100d?vh", "min-height:720px", value)
    value = re.sub(r"(?<![-\w])height:\s*100d?vh", "height:100%", value)
    value = re.sub(r"position:\s*fixed", "position:absolute", value)
    return value + "\n:host{display:block;position:relative}.review-body{position:relative;min-width:0;overflow-wrap:break-word}.skip-link:not(:focus){clip-path:inset(100%);height:1px;width:1px;overflow:hidden}.skip-link:focus{top:8px}dialog[open]{z-index:99}"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("/workspace/akber-impex-review.html"))
    args = parser.parse_args()
    fonts = []
    for weight in (400, 500, 600, 700):
        font = TTFont(ROOT / f"dist/assets/manrope-{weight}.ttf")
        font.flavor = "woff"
        buffer = io.BytesIO()
        font.save(buffer)
        encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
        fonts.append(f'@font-face{{font-family:AkberReviewManrope;src:url("data:font/woff;base64,{encoded}") format("woff");font-style:normal;font-weight:{weight};font-display:swap}}')
    photograph = "data:image/jpeg;base64," + base64.b64encode((ROOT / "dist/assets/recruitment-handshake.jpg").read_bytes()).decode("ascii")
    public = text("dist/app.js")
    public = public.replace("const fileURL = file => '/api/files/' + encodeURIComponent(file.id);", "const fileURL = file => window.reviewFileURL(file);")
    public = public.replace("/assets/recruitment-handshake.jpg", photograph)
    admin = text("dist/admin.js").replace("function fileUrl(file) { return '/api/files/' + encodeURIComponent(String(file.id)); }", "function fileUrl(file) { return window.reviewFileURL(file); }")
    favicon = "data:image/svg+xml;base64," + base64.b64encode((ROOT / "dist/assets/favicon.svg").read_bytes()).decode("ascii")
    admin = admin.replace("/assets/favicon.svg", favicon)
    # Bind the UI's request helper to the local adapter. No network capability is
    # used by the review. The shipped production scripts themselves are unchanged.
    public = re.sub(r"\bfetch\s*\(", "reviewRequest(", public)
    admin = re.sub(r"\bfetch\s*\(", "reviewRequest(", admin)
    bundle = {
        "fonts":"\n".join(fonts),
        "publicCss":css("dist/styles.css"), "adminCss":css("dist/admin.css"),
        "publicBody":body("dist/index.html"), "adminBody":body("dist/admin.html"),
        "publicJs":public, "adminJs":admin,
        "translations":text("dist/i18n.js"), "adapter":text("scripts/review-adapter.js"),
    }
    encoded = json.dumps(bundle,ensure_ascii=False,separators=(",", ":")).replace("</", "<\\/")
    fragment = text("scripts/review-shell.html").replace("__AKBER_REVIEW_BUNDLE__", encoded)
    size = len(fragment.encode("utf-8"))
    if size >= 1_000_000:
        raise SystemExit(f"Review fragment exceeds 1 MB: {size} bytes")
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(fragment,encoding="utf-8")
    print(f"Offline review: {args.output} ({size:,} bytes)")


if __name__ == "__main__":
    main()
