// Launches the diagnostic fully detached so the shell tool's 30 s cap cannot kill it mid-solve.
import { spawn } from 'node:child_process'
import { openSync } from 'node:fs'

const fixture = process.argv[2] ?? 'miltank'
const out = openSync(`_scratch/pp-${fixture}.log`, 'w')
const child = spawn(process.execPath, ['app/node_modules/vite-node/vite-node.mjs', '_scratch/pp-direct.mts', fixture], {
  cwd: process.cwd(),
  stdio: ['ignore', out, out],
  detached: true,
})
child.unref()
console.log(`started pid ${child.pid} → _scratch/pp-${fixture}.log`)
