import io, sys

# Prints an inclusive line range; snip.py's window finder comes back empty on some markers.
path, first, last = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
lines = io.open(path, encoding='utf-8', errors='replace').read().split('\n')
for number in range(first, min(last, len(lines)) + 1):
    sys.stdout.buffer.write(('%d | %s\n' % (number, lines[number - 1])).encode('utf-8', 'replace'))
