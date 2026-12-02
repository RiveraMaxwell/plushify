import sys, pathlib

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
path = pathlib.Path(sys.argv[1])
lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
start = int(sys.argv[2]) if len(sys.argv) > 2 else 1
end = int(sys.argv[3]) if len(sys.argv) > 3 else len(lines)
for number in range(start - 1, min(end, len(lines))):
    print(f"{number + 1} {lines[number]}")
