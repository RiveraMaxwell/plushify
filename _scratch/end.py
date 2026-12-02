import pathlib, sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
count = int(sys.argv[2]) if len(sys.argv) > 2 else 20
lines = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8", errors="replace").splitlines()
for line in lines[-count:]:
    print(line)
