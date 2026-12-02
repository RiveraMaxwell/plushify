// Count drawn pieces per harness SVG: scratch, not shipped.
import { readFileSync, readdirSync } from 'node:fs'

const dir = 'nesting/lab/out'
const match = process.argv[2] ?? 'primarina'
for (const file of readdirSync(dir).filter((entry) => entry.includes(match) && entry.endsWith('.svg'))) {
  const svg = readFileSync(`${dir}/${file}`, 'utf8')
  const paths = (svg.match(/<path/g) ?? []).length
  const labels = (svg.match(/<text/g) ?? []).length
  const yards = (svg.match(/Yard \d/g) ?? []).length
  const pages = (svg.match(/Page \d+/g) ?? []).length
  console.log(`${file}: ${paths} path(s), ${labels} label(s), ${yards} yard(s), ${pages} page(s)`)
}
