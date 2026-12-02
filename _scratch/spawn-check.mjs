import { spawn } from 'node:child_process'
// Runs the tsc + full vitest check detached, so it survives the wrapper's 30s command timeout.
spawn('cmd.exe', ['/c', 'd:\\source_code\\plushify\\_scratch\\appcheck.cmd'], { detached: true, stdio: 'ignore' }).unref()
console.log('spawned')
