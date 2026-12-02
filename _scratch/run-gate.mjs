// Scratch: runs the A/B gate detached, capturing output to gate.log + an exit-code marker.
// The shell wrapper times out at 30s, and a full fixture walk takes minutes.
import { spawn } from 'node:child_process';
import { openSync, writeFileSync } from 'node:fs';

const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const log = 'd:/source_code/plushify/_scratch/gate.log';
const marker = 'd:/source_code/plushify/_scratch/gate.exit';
writeFileSync(marker, '');
const fd = openSync(log, 'w');
const child = spawn(process.execPath, ['tests/ab-test.mjs'], {
  cwd: lab,
  env: { ...process.env },
  detached: true,
  stdio: ['ignore', fd, fd],
});
child.unref();
child.on('exit', (code) => writeFileSync(marker, String(code)));
console.log(`gate started, pid ${child.pid} -> ${log}`);
