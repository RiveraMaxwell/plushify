import pathlib, re, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
path = pathlib.Path(sys.argv[1])
lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
wanted = re.compile(sys.argv[2], re.I)
for line in lines:
    if wanted.search(line):
        print(re.sub(r"\x1b\[[0-9;]*m", "", line))
