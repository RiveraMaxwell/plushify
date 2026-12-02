/**
 * Builds `out/index.html` from the SVGs `compare.ts` wrote — one page, no server, no deps.
 * Opens straight from disk (`file://`), because every SVG is inlined rather than linked.
 *
 *   app/node_modules/.bin/vite-node nesting/lab/view.ts
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT = join(import.meta.dirname, 'out')
const ARM_ORDER = ['original', 'contour', 'svgnest', 'stack']
const ARM_LABEL: Record<string, string> = { original: 'original (ships today)', contour: 'contourNest', svgnest: 'SVGnest', stack: 'stack: page block (cut + glue)' }
const FIXTURE_ORDER = ['agumon', 'umbreon', 'miltank']

type Shot = { fixture: string; section: string; arm: string; svg: string }

function readShots(): Shot[] {
  const shots: Shot[] = []
  for (const file of readdirSync(OUT).filter((name) => name.endsWith('.svg'))) {
    const base = file.replace(/\.svg$/, '')
    const match = base.match(/^(.+?)-(?:size|(.+?)-print)-(.+)$/)
    if (!match) continue
    const [, fixture, paper, arm] = match
    const section = paper ? `Print · ${paper}` : 'Size · bolt'
    // Strip width/height from the ROOT <svg> only (its pixel size comes from the file's own
    // scale; CSS should own it) — a blanket regex would also empty every <rect> in the drawing.
    const source = readFileSync(join(OUT, file), 'utf8')
    const svg = source.replace(/<svg\b[^>]*>/, (tag) =>
      `<svg class="shot" preserveAspectRatio="xMinYMin meet"${tag
        .replace(/^<svg/, '')
        .replace(/\s(?:width|height)="[^"]*"/g, '')}`)
    shots.push({ fixture, section, arm, svg })
  }
  return shots.sort((a, b) =>
    FIXTURE_ORDER.indexOf(a.fixture) - FIXTURE_ORDER.indexOf(b.fixture)
    || a.section.localeCompare(b.section)
    || ARM_ORDER.indexOf(a.arm) - ARM_ORDER.indexOf(b.arm))
}

const shots = readShots()
if (!shots.length) {
  console.error(`no SVGs in ${OUT} — run compare.ts first`)
  process.exit(1)
}
// The inliner must keep every <rect>: a stray width/height strip empties the page frames and
// the clip rects, which renders as a blank panel instead of failing loudly.
const blank = shots.filter((shot) => !/<rect[^>]*\swidth="/.test(shot.svg) || !shot.svg.includes('viewBox'))
if (blank.length) {
  console.error(`inlining broke ${blank.map((shot) => `${shot.fixture}/${shot.section}/${shot.arm}`).join(', ')} — no <rect width> or viewBox survived`)
  process.exit(1)
}

const fixtures = [...new Set(shots.map((shot) => shot.fixture))]
const sections = [...new Set(shots.map((shot) => shot.section))]
const report = existsSync(join(OUT, 'REPORT.md')) ? readFileSync(join(OUT, 'REPORT.md'), 'utf8') : ''

const body = fixtures.map((fixture) => `
<h2>${fixture}</h2>
${sections.map((section) => {
  const row = shots.filter((shot) => shot.fixture === fixture && shot.section === section)
  if (!row.length) return ''
  const missing = ARM_ORDER.filter((arm) => !row.some((shot) => shot.arm === arm))
  return `<h3>${section}</h3>
<div class="row">
${row.map((shot) => `<figure><figcaption>${ARM_LABEL[shot.arm] ?? shot.arm}</figcaption>${shot.svg}</figure>`).join('\n')}
</div>
${missing.length ? `<p class="miss">not run: ${missing.join(', ')}</p>` : ''}`
}).join('\n')}`).join('\n')

const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Nesting lab</title>
<style>
  :root { color-scheme: light }
  body { margin: 0; padding: 24px; background: #f1f5f9; color: #0f172a;
         font: 14px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif }
  h1 { font-size: 20px; margin: 0 0 4px }
  h2 { font-size: 16px; margin: 32px 0 8px; padding-top: 12px; border-top: 1px solid #cbd5e1 }
  h3 { font-size: 13px; margin: 16px 0 8px; color: #475569; text-transform: uppercase; letter-spacing: .04em }
  .row { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; align-items: start }
  figure { margin: 0; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px; overflow: auto; max-height: 80vh }
  figcaption { font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 6px }
  .shot { width: 100%; height: auto; display: block }
  .miss { margin: 6px 0 0; font-size: 12px; color: #b45309 }
  pre { background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; overflow: auto; font-size: 12px }
  details { margin-top: 24px }
  summary { cursor: pointer; font-weight: 600 }
</style>
<h1>Nesting lab</h1>
<p>Same cut contours, three packers. Size = 150 cm bolt with a line per yard; Print = A3 pages.</p>
${body}
<details><summary>REPORT.md</summary><pre>${report.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]!)}</pre></details>
</html>`

writeFileSync(join(OUT, 'index.html'), html)
for (const fixture of fixtures) {
  for (const section of sections) {
    const arms = shots.filter((shot) => shot.fixture === fixture && shot.section === section)
    if (arms.length) console.log(`  ${fixture} · ${section}: ${arms.map((shot) => shot.arm).join(', ')}`)
  }
}
console.log(`wrote ${join(OUT, 'index.html')} (${shots.length} shots, ${fixtures.length} fixtures)`)

