// Per-fixture geometry cost: vertex counts are what dominate an NFP computation, so this is the
// number that explains why the lab is slow and the upstream demo is not.
//   node geometry-cost.mjs
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const dir = 'd:/source_code/plushify/sdd-workspace/nesting-lab/fixtures';
const root = 'd:/source_code/plushify/sdd-workspace/nesting-lab';

const { toPieces } = await import(pathToFileURL(`${root}/fixture.mjs`));
const { polyArea, bbox } = await import(pathToFileURL(`${root}/baseline.mjs`));

for (const name of ['agumon', 'umbreon', 'miltank']) {
  const fx = JSON.parse(await readFile(`${dir}/${name}.json`, 'utf8'));
  const pieces = toPieces(fx);
  const verts = pieces.map((p) => p.points.length).sort((a, b) => a - b);
  const total = verts.reduce((a, b) => a + b, 0);
  const area = pieces.reduce((sum, p) => sum + polyArea(p.points), 0);
  const boxArea = pieces.reduce((sum, p) => { const b = bbox(p.points); return sum + b.width * b.height; }, 0);
  console.log(`${name}: ${pieces.length} pieces, ${total} vertices total ` +
    `(min ${verts[0]}, median ${verts[verts.length >> 1]}, max ${verts[verts.length - 1]}, mean ${(total / pieces.length).toFixed(1)}) ` +
    `= ${(total / pieces.length / 10).toFixed(0)}x a 10-vertex shape`);
  console.log(`   cut area ${area.toFixed(0)} cm2, bbox area ${boxArea.toFixed(0)} cm2, fill ${(area / boxArea * 100).toFixed(1)}% (low fill = high concavity = expensive NFP)`);
  const pairs = (pieces.length * (pieces.length + 1)) / 2;
  console.log(`   NFP pairs/attempt ~${pairs}, each ~${(total / pieces.length).toFixed(0)}x${(total / pieces.length).toFixed(0)} vertices`);
}

