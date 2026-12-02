// Bounded poll: returns the instant `marker` shows up in `file`, or after `maxSec`.
// Keeps every tool call well under the 30 s limit — no long sleeps, no interrupted polls.
const fs = require('fs')
const file = process.argv[2]
const marker = process.argv[3] || 'SUITE_EXIT'
const maxSec = Number(process.argv[4] || 24)
const deadline = Date.now() + maxSec * 1000
const tail = (n) => {
  const L = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : []
  return L.slice(-n).join('\n')
}
while (Date.now() < deadline) {
  const L = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : []
  if (L.some((l) => l.includes(marker))) {
    console.log('=== DONE ===')
    console.log(tail(14))
    process.exit(0)
  }
  const { execSync } = require('child_process')
  try { execSync('powershell -NoProfile -Command "Start-Sleep -Seconds 2"', { stdio: 'ignore' }) } catch {}
}
console.log('=== STILL RUNNING (lines: ' + (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').length : 0) + ') ===')
console.log(tail(6))
