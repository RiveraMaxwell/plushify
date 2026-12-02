import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

// Typecheck + the two suites the scene/archive changes touch, captured in-process (shell redirection
// through cmd came back empty) and written to _scratch/<name>.txt for the wait script to print.
const cwd = 'd:/source_code/plushify/app'
const run = (name, cmd) => {
  try {
    writeFileSync('d:/source_code/plushify/_scratch/' + name + '.txt', execFileSync(cmd, { cwd, encoding: 'utf8', shell: true, timeout: 300000 }) + '\n=== exit 0')
  } catch (error) {
    writeFileSync('d:/source_code/plushify/_scratch/' + name + '.txt', String(error.stdout || '') + String(error.stderr || '') + '\n=== exit ' + error.status)
  }
}
run('tscb', 'npx tsc -b')
run('vitest2', 'npx vitest run --config vitest.config.ts src/persistence/riverifyArchive.test.ts src/features/preview/viewportTools.test.tsx src/features/preview/projectScenes.test.ts src/features/preview/scenePackage.test.ts')
run('buildlog', 'npm run build')
writeFileSync('d:/source_code/plushify/_scratch/verify2.done', 'ok')
