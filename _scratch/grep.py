import io, sys
# Counts a marker and lists the line numbers holding it; survives very long lines findstr chokes on.
path, marker = sys.argv[1], sys.argv[2]
lines = io.open(path, encoding='utf-8').read().split('\n')
hits = [index + 1 for index, line in enumerate(lines) if marker in line]
sys.stdout.buffer.write(('%s: %d hits %s\n' % (marker, len(hits), hits[:40])).encode('utf-8', 'replace'))
