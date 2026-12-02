import { spawn } from 'node:child_process'
// Runs the standalone tsc check detached; it writes its own output to _scratch/tsc.txt.
spawn('cmd.exe', ['/c', 'd:\\source_code\\plushify\\_scratch\\tsc.bat'], { detached: true, stdio: 'ignore' }).unref()
console.log('spawned')
