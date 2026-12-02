import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

// Production build detached, output captured in-process (cmd redirection came back empty).
const log = 'd:/source_code/plushify/_scratch/build.log'
writeFileSync(log, '')
const child = spawn('cmd.exe', ['/c', 'npm run build'], { cwd: 'd:/source_code/plushify/app' })
let out = ''
child.stdout.on('data', (chunk) => { out += chunk })
child.stderr.on('data', (chunk) => { out += chunk })
child.on('exit', (code) => {
  writeFileSync(log, out + '\n=== BUILD-EXIT ' + code)
  writeFileSync('d:/source_code/plushify/_scratch/build.done', String(code))
})
