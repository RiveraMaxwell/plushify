import os, sys, time

limit = float(sys.argv[1]) if len(sys.argv) > 1 else 25
end = time.time() + limit
while time.time() < end:
    path = '_scratch/tests.txt'
    text = open(path, encoding='utf-8', errors='replace').read() if os.path.exists(path) else ''
    if '===VITEST-EXIT' in text:
        sys.stdout.buffer.write(text[-3000:].encode('utf-8', 'replace'))
        break
    time.sleep(2)
else:
    print('still running')
