import pathlib, re, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
pattern = re.compile(r"cone|sphere", re.I)
for path in sorted(pathlib.Path("app/src").rglob("*.ts*")):
    if ".test." in path.name:
        continue
    for number, text in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
        if pattern.search(text) and "BoundingSphere" not in text:
            print(f"{path}:{number}: {text.strip()[:200]}")
