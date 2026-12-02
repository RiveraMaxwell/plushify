// Option E: introduce --nav-rail-width token and replace hardcoded 48px rail column width.
import { readFileSync, writeFileSync } from 'node:fs'
const p = 'd:/source_code/plushify/app/src/App.css'
const before = readFileSync(p, 'utf8')
const lines = before.split('\n')

const rep = (lineNo, from, to) => {
  const l = lines[lineNo - 1]
  if (!l.includes(from)) throw new Error(`line ${lineNo}: missing [${from}]`)
  const n = lines[lineNo - 1].split(from).length - 1
  if (n !== 1) throw new Error(`line ${lineNo}: ${n} occurrences of [${from}]`)
  lines[lineNo - 1] = l.replace(from, to)
  console.log(`line ${lineNo}: ok`)
}

// token on :root
rep(1, '--coral:#ef7d60; }', '--coral:#ef7d60; --nav-rail-width:48px; }')

// @media(max-width:1000px) print-view grid
rep(176, 'grid-template-columns:48px 1fr', 'grid-template-columns:var(--nav-rail-width) 1fr')

// root shell grids
rep(318, 'grid-template-columns:48px var(--editor-info-width) minmax(0,1fr)', 'grid-template-columns:var(--nav-rail-width) var(--editor-info-width) minmax(0,1fr)')
rep(319, 'grid-template-columns:48px 0 minmax(0,1fr)', 'grid-template-columns:var(--nav-rail-width) 0 minmax(0,1fr)')
rep(320, 'grid-template-columns:48px minmax(0,1fr)', 'grid-template-columns:var(--nav-rail-width) minmax(0,1fr)')

// root resizer
rep(325, 'left:calc(48px + var(--editor-info-width) - 5px)', 'left:calc(var(--nav-rail-width) + var(--editor-info-width) - 5px)')

// @media(1100-851) shell grids + resizer
rep(327, 'grid-template-columns:48px var(--editor-info-width) minmax(0,1fr)', 'grid-template-columns:var(--nav-rail-width) var(--editor-info-width) minmax(0,1fr)')
rep(328, 'grid-template-columns:48px 0 minmax(0,1fr)', 'grid-template-columns:var(--nav-rail-width) 0 minmax(0,1fr)')
rep(329, 'grid-template-columns:48px minmax(0,1fr)', 'grid-template-columns:var(--nav-rail-width) minmax(0,1fr)')
rep(330, 'left:calc(48px + var(--editor-info-width) - 5px)', 'left:calc(var(--nav-rail-width) + var(--editor-info-width) - 5px)')

// HUD: left calc + the info-hidden/print-view 66px (= 48 + 18)
rep(504, 'left:calc(48px + var(--editor-info-width, 360px) + 18px)', 'left:calc(var(--nav-rail-width) + var(--editor-info-width, 360px) + 18px)')
rep(505, 'left:66px', 'left:calc(var(--nav-rail-width) + 18px)')

const after = lines.join('\n')
writeFileSync(p, after)
console.log(`bytes ${before.length} -> ${after.length}`)
