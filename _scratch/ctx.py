import pathlib, re, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
path = pathlib.Path(sys.argv[1])
pattern = re.compile(sys.argv[2])
before = int(sys.argv[3]) if len(sys.argv) > 3 else 200
after = int(sys.argv[4]) if len(sys.argv) > 4 else 400
text = path.read_text(encoding="utf-8", errors="replace")
for number, match in enumerate(pattern.finditer(text), 1):
    line = text.count("\n", 0, match.start()) + 1
    chunk = text[max(0, match.start() - before):match.end() + after]
    print(f"--- {path}:{line} (match {number}) ---")
    print(chunk.replace("\r", ""))
    print()
