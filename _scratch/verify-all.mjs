import { spawn } from 'node:child_process'

// tsc alone outruns the wrapper's 30s timeout, so both checks run detached into files that the next
// call reads. Comments say what the files hold: tsc errors, vitest's reporter output, and DONE.
const script = [
  'cd /d d:\\source_code\\plushify\\app',
  'echo TSC-START > ..\\_scratch\\tsc.txt',
  'npx tsc --noEmit -p tsconfig.app.json >> ..\\_scratch\\tsc.txt 2>&1',
  'echo TSC-EXIT %ERRORLEVEL% >> ..\\_scratch\\tsc.txt',
  'echo VITEST-START > ..\\_scratch\\vitest.txt',
  'npx vitest run --config vitest.config.ts src/features/preview/viewportTools.test.tsx --reporter=basic >> ..\\_scratch\\vitest.txt 2>&1',
  'echo VITEST-EXIT %ERRORLEVEL% >> ..\\_scratch\\vitest.txt',
  'echo DONE > ..\\_scratch\\verify.done',
].join(' & ')
spawn('cmd.exe', ['/c', script], { detached: true, stdio: 'ignore' }).unref()
console.log('spawned')
