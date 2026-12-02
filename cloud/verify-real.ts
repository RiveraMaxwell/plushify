/**
 * Acceptance check against real exports: `node verify-real.ts ..\test_file`
 * Validates every .riverify in a folder exactly as an upload would, and reports the cost.
 * Use it after changing the app's export format — if this rejects, uploads of real files would.
 */
import { readdir, readFile } from 'node:fs/promises'
import { validateUpload } from './validate.ts'

const directory = process.argv[2] ?? '../test_file'
let accepted = 0
let refused = 0

for (const name of (await readdir(directory)).filter((entry) => entry.endsWith('.riverify'))) {
  const bytes = new Uint8Array(await readFile(`${directory}/${name}`))
  const started = performance.now()
  const size = `${(bytes.length / 1024 / 1024).toFixed(2)} MiB`
  try {
    const result = await validateUpload(bytes, name)
    accepted += 1
    console.log(`ok    ${name} ${size} -> ${result.kind} "${result.name}"${result.hasPassword ? ' (locked)' : ''} ${Math.round(performance.now() - started)}ms`)
  } catch (error) {
    refused += 1
    console.log(`refused ${name} ${size} -> ${(error as { code?: string }).code}: ${(error as Error).message}`)
  }
}

console.log(`\n${accepted} accepted, ${refused} refused`)
if (refused > 0) process.exitCode = 1
