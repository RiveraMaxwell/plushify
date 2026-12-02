// Proves the EADDRINUSE fallback prints a usable ready-URL (the launch.json
// serverReadyAction depends on that line) instead of crashing.
//   node test-fallback.cjs [busyPort]
import { spawn } from 'child_process';
import net from 'net';

const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const busyPort = Number(process.argv[2] || 8132);

// Occupy the port we hand to serve.mjs.
const blocker = net.createServer(() => {});
await new Promise((r) => blocker.listen(busyPort, '127.0.0.1', r));
console.log('occupying port', busyPort);

const child = spawn(process.execPath, ['serve.mjs'], {
  cwd: lab,
  env: { ...process.env, PORT: String(busyPort) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
child.stdout.on('data', (d) => { out += d; });
child.stderr.on('data', (d) => { out += d; });

const url = await new Promise((resolve) => {
  const timer = setTimeout(() => resolve(null), 8000);
  const poll = setInterval(() => {
    const m = /nesting lab -> (http:\/\/\S+)/.exec(out);
    if (m) { clearInterval(poll); clearTimeout(timer); resolve(m[1]); }
  }, 100);
});

if (!url) {
  console.error('FAIL: no ready URL printed.\n--- output ---\n' + out);
  process.exit(1);
}
const res = await fetch(url).catch(() => null);
console.log('ready URL:', url, '->', res ? `HTTP ${res.status}` : 'UNREACHABLE');
if (res?.status !== 200) process.exit(1);
child.kill();
blocker.close();
