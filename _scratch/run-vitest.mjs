import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

// Captures vitest in-process: shell redirection through cmd came back empty, so the reporter text is
// written here instead. Anything the run printed — pass or fail — lands in _scratch/vitest.txt.
try {
  const out = execFileSync('npx vitest run --config vitest.config.ts', { cwd: 'd:/source_code/plushify/app', encoding: 'utf8', shell: true })
  writeFileSync('d:/source_code/plushify/_scratch/vitest.txt', out)
  writeFileSync('d:/source_code/plushify/_scratch/vitest.done', 'exit 0')
} catch (error) {
  writeFileSync('d:/source_code/plushify/_scratch/vitest.txt', String(error.stdout || '') + String(error.stderr || '') + String(error))
  writeFileSync('d:/source_code/plushify/_scratch/vitest.done', 'exit ' + error.status)
}
