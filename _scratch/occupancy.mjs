/** Where the pieces actually land inside each rendered sheet: drawn bbox vs sheet box. Read-only. */
import { readFileSync, readdirSync } from 'node:fs'

const argv = process.argv.slice(2)
const files = argv.length > 1
  ? argv.filter((arg) => !arg.startsWith('--'))
  : readdirSync('nesting/lab/out').filter((name) => name.endsWith('.svg')).map((name) => `nesting/lab/out/${name}`)

const numbers = /[ML]\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/g

for (const file of files.sort()) {
  const svg = readFileSync(file, 'utf8')
  const [, sheetW, sheetH] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number)
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  // Panels wrap their local geometry in `translate(dx dy)`; bolt strips have no transform at all.
  const panels = [...svg.matchAll(/transform="translate\((-?[\d.]+) (-?[\d.]+)\)"/g)]
    .map((match, index, all) => ({ dx: +match[1], dy: +match[2], from: match.index, to: all[index + 1]?.index ?? svg.length }))
  if (!panels.length) panels.push({ dx: 0, dy: 0, from: 0, to: svg.length })
  for (const panel of panels) {
    for (const path of svg.slice(panel.from, panel.to).matchAll(/\bd="([^"]*)"/g)) {
      for (const [, x, y] of path[1].matchAll(numbers)) {
        minX = Math.min(minX, +x + panel.dx); maxX = Math.max(maxX, +x + panel.dx)
        minY = Math.min(minY, +y + panel.dy); maxY = Math.max(maxY, +y + panel.dy)
      }
    }
  }
  if (minX === Infinity) { console.log(`${file}: no geometry`); continue }
  const width = maxX - minX, height = maxY - minY
  console.log(`${file.replace('nesting/lab/out/', '').padEnd(34)} sheet ${sheetW.toFixed(1)} × ${sheetH.toFixed(1)}  pieces x ${minX.toFixed(1)}..${maxX.toFixed(1)} (${width.toFixed(1)} cm, ${(width / sheetW * 100).toFixed(0)}% wide)  y ${minY.toFixed(1)}..${maxY.toFixed(1)} (${height.toFixed(1)} cm, ${(height / sheetH * 100).toFixed(0)}% tall)`)
  // Page grids park tiled pieces outside their page, so measure each panel's own pieces only.
  if (!process.argv.includes('--pages') || panels.length === 1) continue
  const spans = []
  for (const panel of panels) {
    const rect = svg.slice(panel.from, panel.to).match(/<rect width="([\d.]+)" height="([\d.]+)"/)
    if (!rect) continue
    const pageW = +rect[1], pageH = +rect[2]
    let minPX = Infinity, maxPX = -Infinity, minPY = Infinity, maxPY = -Infinity, kept = 0
    for (const path of svg.slice(panel.from, panel.to).matchAll(/\bd="([^"]*)"/g)) {
      const xs = [], ys = []
      for (const [, x, y] of path[1].matchAll(numbers)) { xs.push(+x); ys.push(+y) }
      if (!xs.length) continue
      // A parked piece crosses the page edge; its visible slice is a clipped stub, so skip it.
      if (Math.min(...xs) < -0.5 || Math.max(...xs) > pageW + 0.5 || Math.min(...ys) < -0.5 || Math.max(...ys) > pageH + 0.5) continue
      minPX = Math.min(minPX, ...xs); maxPX = Math.max(maxPX, ...xs)
      minPY = Math.min(minPY, ...ys); maxPY = Math.max(maxPY, ...ys)
      kept++
    }
    if (kept) spans.push([(maxPX - minPX) / pageW, (maxPY - minPY) / pageH])
  }
  const mean = (index) => spans.reduce((sum, span) => sum + span[index], 0) / spans.length * 100
  console.log(`  ${' '.repeat(32)}${spans.length} pages with own pieces: pieces span ${mean(0).toFixed(0)}% of the page width, ${mean(1).toFixed(0)}% of its height`)
}
