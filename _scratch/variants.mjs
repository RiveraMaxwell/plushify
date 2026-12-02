// Distinct variant tags per dataset: node _scratch/variants.mjs <file...>
import { readFileSync } from 'node:fs'
for (const f of process.argv.slice(2)) {
  const m = new Map()
  for (const l of readFileSync(f, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l)
    m.set(`${r.variant}`, (m.get(r.variant) ?? 0) + 1)
  }
  console.log(`${f}:`)
  for (const [k, v] of [...m].sort()) console.log(`  ${k} × ${v}`)
}
