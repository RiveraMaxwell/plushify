import pathlib, re, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
pattern = re.compile(sys.argv[1], re.I)
roots = [pathlib.Path(p) for p in sys.argv[2:]]

def files(root):
    if root.is_dir():
        return [p for p in sorted(root.rglob("*")) if p.is_file() and p.suffix in (".ts", ".tsx", ".css", ".py")]
    return [root]

for root in roots:
    for path in files(root):
        for number, text in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            if pattern.search(text):
                print(f"{path}:{number}: {text.strip()[:200]}")
