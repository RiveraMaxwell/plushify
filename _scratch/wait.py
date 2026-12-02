import os, sys, time

# Waits for the detached verify run to finish, then prints both logs (the 30s wrapper cuts the run).
done = sys.argv[2] if len(sys.argv) > 2 else '_scratch/verify.done'
limit = float(sys.argv[1]) if len(sys.argv) > 1 else 24
end = time.time() + limit
while not os.path.exists(done) and time.time() < end:
    time.sleep(1)
print('state: %s' % ('done' if os.path.exists(done) else 'pending'))
for name in ('tsc.txt', 'tscb.txt', 'vitest.txt', 'vitest2.txt', 'buildlog.txt', 'build.log'):
    path = '_scratch/' + name
    if not os.path.exists(path):
        continue
    text = open(path, encoding='utf-8', errors='replace').read()
    sys.stdout.buffer.write(('=== %s (%d chars)\n' % (name, len(text))).encode('utf-8'))
    sys.stdout.buffer.write(text[-4000:].encode('utf-8', 'replace'))
    sys.stdout.buffer.write(b'\n')
