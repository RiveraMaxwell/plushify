// Scratch: per-fixture area lower bound on the yard walk.
// A run over N yards cannot possibly fit if the bin's area is below the parts' total area
// (parts cannot overlap), so those attempts can be skipped instead of costing a full GA run.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bbox, polyArea, YARD_CM } from '../sdd-workspace/nesting-lab/baseline.mjs';
import { toPieces } from '../sdd-workspace/nesting-lab/fixture.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'sdd-workspace', 'nesting-lab', 'fixtures');
const MARGIN = 1;
const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
for (const entry of index) {
  const fx = JSON.parse(readFileSync(join(dir, `${entry.name}.json`), 'utf8'));
  const cuts = toPieces(fx);
  const area = cuts.reduce((s, p) => s + polyArea(p.points), 0);
  const bolt = fx.boltWidthCm;
  const binW = bolt - MARGIN * 2;
  const minYards = Math.ceil((area / binW + MARGIN * 2) / YARD_CM);
  const boxArea = cuts.reduce((s, p) => { const b = bbox(p.points); return s + b.width * b.height; }, 0);
  const boxMinYards = Math.ceil((boxArea / binW + MARGIN * 2) / YARD_CM);
  console.log(`${entry.name}: ${cuts.length} pieces | poly ${area.toFixed(0)} cm² | bbox ${boxArea.toFixed(0)} cm² | baseline ${fx.baseline.yards} yd`
    + ` | min yards by poly ${minYards} | by bbox ${boxMinYards}`);
}
