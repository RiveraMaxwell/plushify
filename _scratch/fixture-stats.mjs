// Sanity-check exported real fixtures: are contours real, concave, sized in cm, and how
// wasteful is the shelf-pack baseline (i.e. does SVGnest have room to win)?
import { readFileSync } from 'node:fs';
const YARD = 91.44;

const parse = (d) => {
  const nums = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  const pts = [];
  for (let i = 0; i < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  return pts;
};

const area = (pts) => Math.abs(pts.reduce((s, [x, y], i) => s + (x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * y), 0) / 2);

for (const name of process.argv.slice(2)) {
  const f = JSON.parse(readFileSync(`sdd-workspace/nesting-lab/fixtures/${name}.json`, 'utf8'));
  const contours = f.pieces.map((p) => parse(p.outer));
  const areas = contours.map(area);
  const total = areas.reduce((a, b) => a + b, 0);
  const bbox = contours.map((c) => (Math.max(...c.map((p) => p[0])) - Math.min(...c.map((p) => p[0]))) * (Math.max(...c.map((p) => p[1])) - Math.min(...c.map((p) => p[1]))));
  const fill = areas.map((a, i) => a / bbox[i]);
  const sheetW = f.boltWidthCm, sheetH = f.baseline.yards * YARD;
  console.log(`\n=== ${name}  bolt ${sheetW}cm, ${f.baseline.yards} yard(s) = ${sheetH}cm, ${f.pieces.length} instances`);
  console.log(`  contour pts: min ${Math.min(...contours.map((c) => c.length))} max ${Math.max(...contours.map((c) => c.length))}`);
  console.log(`  piece bbox (cm): w ${Math.min(...f.pieces.map((p) => p.width)).toFixed(1)}..${Math.max(...f.pieces.map((p) => p.width)).toFixed(1)}  h ${Math.min(...f.pieces.map((p) => p.height)).toFixed(1)}..${Math.max(...f.pieces.map((p) => p.height)).toFixed(1)}`);
  console.log(`  degenerate (area<0.01cm2): ${areas.filter((a) => a < 0.01).length}; bbox fill ${(Math.min(...fill) * 100).toFixed(1)}%..${(Math.max(...fill) * 100).toFixed(1)}% (concavity signal)`);
  console.log(`  cut area total ${total.toFixed(0)} cm2 = ${(total / sheetW / YARD).toFixed(2)} yard-equivalents`);
  console.log(`  BASELINE utilization ${(total / (sheetW * sheetH) * 100).toFixed(1)}%  (headroom for SVGnest: ${(100 - total / (sheetW * sheetH) * 100).toFixed(1)}pp)`);
}
