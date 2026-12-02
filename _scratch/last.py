import pathlib, re, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
path = pathlib.Path(sys.argv[1])
count = int(sys.argv[2]) if len(sys.argv) > 2 else 15
lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
for line in lines[-count:]:
    print(re.sub(r"\x1b\[[0-9;]*m", "", line))
