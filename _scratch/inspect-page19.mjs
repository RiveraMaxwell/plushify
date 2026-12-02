const fs = require('fs')
const L = JSON.parse(fs.readFileSync('_scratch/pp-miltank.layout.json', 'utf8'))
const PAGE = { w: 21, h: 29.7, margin: 0.8 }
const PW = PAGE.w - PAGE.margin * 2, PH = PAGE.h - PAGE.margin * 2
for (const page of L.layout.pages) {
  if (page.index !== 18) continue
  console.log('=== page 19 ===')
  for (const p of page.placements) {
    const xs = p.piece.cutPaths[0].match(/-?\d+\.?\d*/g).map(Number)
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...xs), y1 = Math.max(...xs)
    const rectW = Math.max(0, x1 - x0), rectH = Math.max(0, y1 - y0)
    const insideX = Math.max(0, x0) + Math.max(0, PW - Math.max(x0, PW))
    const insideY = Math.max(0, y0) + Math.max(0, PH - Math.max(y0, PH))
    const inside = Math.max(0, Math.min(x1, PW) - Math.max(x0, 0)) * Math.max(0, Math.min(y1, PH) - Math.max(y0, 0))
    console.log(`  id=${p.piece.id} displayId=${p.piece.displayId} x=${p.x.toFixed(2)} y=${p.y.toFixed(2)}  bbox x[${x0.toFixed(1)},${x1.toFixed(1)}] y[${y0.toFixed(1)},${y1.toFixed(1)}]  w=${rectW.toFixed(1)} h=${rectH.toFixed(1)}  inside=${inside.toFixed(1)}`)
  }
}
console.log('printable: w=' + PW.toFixed(2) + ' h=' + PH.toFixed(2))
