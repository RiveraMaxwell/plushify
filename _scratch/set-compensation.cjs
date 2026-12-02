// One-shot patcher: set EROSION_COMPENSATION_CM and rewrite its explanatory block.
// CRLF-safe (works on a line array, joins with the file's own EOL).
const fs = require('fs');
const file = 'd:/source_code/plushify/sdd-workspace/nesting-lab/main.mjs';
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const lines = raw.split(/\r?\n/);

const at = lines.findIndex((l) => l.startsWith('const EROSION_COMPENSATION_CM'));
if (at < 0) throw new Error('EROSION_COMPENSATION_CM not found');
const from = lines.findIndex((l, i) => i < at && l.includes('How much extra gap to request'));
if (from < 0) throw new Error('comment block not found');

const block = [
  '// How much extra gap to request so the *rendered* gap still meets FULL_PATTERN_GAP_CM.',
  '//',
  '// Why: svgnest.js nests `offset(cleanPolygon(P), +spacing/2)` (parsesvg cleanPolygon at line',
  '// 603, polygonOffset per part) but applyPlacement clones and transforms the ORIGINAL <path>',
  '// nodes (line 751), so what the user sees is the un-simplified contour. cleanPolygon is',
  '// SimplifyPolygon + Clipper.CleanPolygon(tolerance*scale), which pulls the contour inward by',
  '// more than the nominal tolerance: measured per part at curveTolerance 0.1 (erode2-probe) —',
  '// agumon 0.161, umbreon 0.169, miltank 0.236 cm. Two facing parts each lose that, so the',
  '// rendered gap is `spacing + compensation - erosion_A - erosion_B`.',
  '//',
  '// Compensation is the measured worst pair-sum (0.236+0.236 = 0.47) plus a little headroom: at',
  '// 0.5, rendering 0.5 cm still holds even for the worst pair. Measured on the real fixtures',
  '// with compensation 0.08: agumon rendered 0.45 cm, umbreon 0.38 cm — both below the 0.5 cm',
  '// the audit asserts, which is what the check.mjs invariant pins (spacing + compensation >= 0.5',
  '// + 2 x measured worst per-part erosion).',
  'const EROSION_COMPENSATION_CM = 0.5;',
];

const out = [...lines.slice(0, from), ...block, ...lines.slice(at + 1)];
if (out.filter((l) => l.startsWith('const EROSION_COMPENSATION_CM')).length !== 1) {
  throw new Error('duplicate EROSION_COMPENSATION_CM after patch');
}
fs.writeFileSync(file, out.join(eol));
console.log(`patched lines ${from + 1}-${at + 1} -> ${block.length} lines (eol=${eol === '\r\n' ? 'CRLF' : 'LF'})`);
console.log('EROSION_COMPENSATION_CM = 0.5, requested spacing = 1.0');
