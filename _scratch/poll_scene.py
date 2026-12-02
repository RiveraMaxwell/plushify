import os, sys, time

limit = float(sys.argv[1]) if len(sys.argv) > 1 else 25
end = time.time() + limit
while not os.path.exists('_scratch/scene-check.done') and time.time() < end:
    time.sleep(1)
print('state: %s' % ('done' if os.path.exists('_scratch/scene-check.done') else 'pending'))
path = '_scratch/scene-check.txt'
if os.path.exists(path):
    text = open(path, encoding='utf-8', errors='replace').read()
    sys.stdout.buffer.write(text[-6000:].encode('utf-8', 'replace'))
