import { spawn } from 'node:child_process'
spawn('cmd.exe', ['/c', 'd:\\source_code\\plushify\\_scratch\\mech.bat'], { detached: true, stdio: 'ignore' }).unref()
console.log('spawned mech')