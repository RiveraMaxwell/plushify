import io
import re
import sys

lines = io.open(sys.argv[1], encoding="utf-8", errors="replace").read().splitlines()
for line in lines[-int(sys.argv[2]) :]:
    plain = re.sub(r"\x1b\[[0-9;]*m", "", line)
    print(plain.encode("ascii", "replace").decode())
