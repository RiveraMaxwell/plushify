// Proves the EADDRINUSE fallback prints a usable ready-URL (the launch.json
// serverReadyAction depends on that line) instead of crashing.
//   node test-fallback.mjs [busyPort]
import { spawn } from 'node:child_process';
import net from 'node:net';

const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const busyPort = Number(process.argv[2] || 8132);

// Occupy the port exactly the way serve.mjs binds it (no host => `::`, dual-stack), otherwise
// an IPv4-only blocker does not collide and the fallback path is never exercised.
const blocker = net.createServer(() => {});
await new Promise((r) => blocker.listen(busyPort, r));
console.log('occupying port ' + busyPort);

const child = spawn(process.execPath, ['serve.mjs'], {
  cwd: lab,
  env: { ...process.env, PORT: String(busyPort) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
child.stdout.on('data', (d) => { out += d.toString(); });
child.stderr.on('data', (d) => { out += d.toString(); });

const url = await new Promise((resolve) => {
  const done = (value) => { clearInterval(poll); clearTimeout(timer); resolve(value); };
  const timer = setTimeout(() => done(null), 8000);
  const poll = setInterval(() => {
    const m = /nesting lab -> (http:\/\/\S+)/.exec(out);
    if (m) done(m[1]);
  }, 100);
});

if (!url) {
  console.error('FAIL: no ready URL printed');
  console.error(out);
  process.exit(1);
}
const res = await fetch(url).catch((e) => { console.error('fetch failed: ' + e.message); return null; });
console.log('ready URL: ' + url + ' -> ' + (res ? 'HTTP ' + res.status : 'UNREACHABLE'));
if (!res || res.status !== 200) process.exit(1);
child.kill();
blocker.close();
