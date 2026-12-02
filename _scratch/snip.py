import io, sys
# Prints a window of App.tsx around a marker, so edits can be copied byte-for-byte.
path = sys.argv[1]
marker = sys.argv[2]
before = int(sys.argv[3])
after = int(sys.argv[4])
text = io.open(path, encoding='utf-8').read()
start = 0
while True:
    index = text.find(marker, start)
    if index < 0:
        break
    chunk = text[max(0, index - before):index + after]
    sys.stdout.buffer.write(('--- %d ---\n' % index).encode('utf-8'))
    sys.stdout.buffer.write(chunk.encode('utf-8', 'replace'))
    sys.stdout.buffer.write(b'\n')
    start = index + 1
