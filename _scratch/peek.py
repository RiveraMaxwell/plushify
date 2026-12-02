import io
import sys

path = sys.argv[1]
start = int(sys.argv[2])
end = int(sys.argv[3])
lines = io.open(path, encoding="utf-8").read().splitlines()
for number in range(start - 1, min(end, len(lines))):
    print("%d %s" % (number + 1, lines[number]))
