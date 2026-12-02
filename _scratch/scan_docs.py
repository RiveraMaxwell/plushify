import pathlib

NEEDLES = ("riverify:", "riverify-scene", "plushPositions", "customObjects")
for path in sorted(pathlib.Path(".").rglob("*.md")):
    text = path.as_posix()
    if "node_modules" in text or "superpowers/plans" in text or "_scratch" in text:
        continue
    body = path.read_text(encoding="utf-8", errors="ignore")
    hits = [needle for needle in NEEDLES if needle in body]
    if hits:
        print(text, hits)
