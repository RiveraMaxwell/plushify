// Wait for the gate to finish, then dump its log. Never blocks past DEADLINE.
//   node wait-gate.cjs [seconds]
const fs = require('fs');
const seconds = Number(process.argv[2] || 20);
const log = 'd:/source_code/plushify/_scratch/gate.log';
const exit = 'd:/source_code/plushify/_scratch/gate.exit';
const deadline = Date.now() + seconds * 1000;
let code = '';
while (Date.now() < deadline) {
  if (fs.existsSync(exit)) {
    const c = fs.readFileSync(exit, 'utf8').trim();
    if (c) { code = c; break; }
  }
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
}
const text = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '(no log)';
const lines = text.split(/\r?\n/).filter(Boolean);
console.log(code === '' ? `STILL RUNNING (${lines.length} log lines)` : `EXIT CODE ${code}`);
console.log(lines.slice(-40).join('\n'));
