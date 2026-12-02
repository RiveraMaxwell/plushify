// Scratch: typecheck + run the two scene tests, detached, so the 30s wrapper cannot cut them.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const read = (error) => String(error.stdout || '') + String(error.stderr || '') + String(error.message || '')
let out = ''
try {
  out += '=== TSC OK\n' + execFileSync('npx tsc --noEmit -p tsconfig.app.json', { cwd: 'd:/source_code/plushify/app', encoding: 'utf8', shell: true })
} catch (error) {
  out += '=== TSC FAILED\n' + read(error)
}
try {
  out += '=== VITEST OK\n' + execFileSync('npx vitest run --config vitest.config.ts src/features/preview/SceneModel.test.ts src/features/preview/viewportTools.test.tsx --reporter=dot', { cwd: 'd:/source_code/plushify/app', encoding: 'utf8', shell: true })
} catch (error) {
  out += '=== VITEST FAILED\n' + read(error)
}
writeFileSync('d:/source_code/plushify/_scratch/scene-check.txt', out)
writeFileSync('d:/source_code/plushify/_scratch/scene-check.done', 'ok')
