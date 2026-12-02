import pathlib, re, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
pattern = re.compile(r"[\u25A0-\u25FF\u2600-\u26FF\u2B00-\u2BFF]")
for root in ("app/src", "blender"):
    for path in sorted(pathlib.Path(root).rglob("*")):
        if not path.is_file() or path.suffix not in (".ts", ".tsx", ".css", ".py", ".html"):
            continue
        for number, text in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            for match in pattern.finditer(text):
                context = text[max(0, match.start() - 60):match.end() + 60]
                print(f"{path}:{number}: [{match.group()}] {context.strip()}")
