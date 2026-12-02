// Scratch: run another script detached (survives this wrapper's 30s timeout), logging to a file.
//   node _scratch/run-detached.mjs <script.mjs> [logFile]
import { spawn } from 'node:child_process';
import { openSync, writeFileSync } from 'node:fs';

const script = process.argv[2];
const log = process.argv[3] || 'd:/source_code/plushify/_scratch/detached.log';
writeFileSync('d:/source_code/plushify/_scratch/detached.exit', '');
const fd = openSync(log, 'w');
const child = spawn(process.execPath, [script], { cwd: 'd:/source_code/plushify', detached: true, stdio: ['ignore', fd, fd] });
child.unref();
child.on('exit', (code) => writeFileSync('d:/source_code/plushify/_scratch/detached.exit', String(code)));
console.log(`started pid ${child.pid} -> ${log}`);
