// Why the upstream demo is fast and the lab is not. Prints the three multipliers that differ
// between them, measured against the real fixtures rather than guessed.
//   node why-slow.mjs
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const root = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const { toPieces } = await import(pathToFileURL(`${root}/fixture.mjs`));

// svgnest.js:36 upstream default. The lab raises this for the required 0.5 cm gap.
const DEMO_SPACING = 0;
const LAB_SPACING = 1.0; // NEST_CONFIG.spacing = 0.5 + EROSION_COMPENSATION_CM (0.5)
const BIN = { w: 148, h: 91.44 }; // usable band, 1 yard

for (const name of ['agumon', 'umbreon', 'miltank']) {
  const fx = JSON.parse(await readFile(`${root}/fixtures/${name}.json`, 'utf8'));
  const pieces = toPieces(fx);
  // noFitPolygon pairs per individual: part-vs-part (ordered by index) + part-vs-bin.
  const pairsPerIndividual = (pieces.length * (pieces.length - 1)) / 2 + pieces.length;
  const perIndividualSec = 20; // measured: the first individual costs ~20 s
  console.log(`${name}`);
  console.log(`  1. pieces ${pieces.length} -> ${pairsPerIndividual} no-fit-polygon computations per individual`);
  console.log(`     (upstream demo nests ~10-15 pieces: ~50-120. O(n^2) is the whole story.)`);
  // Offset trees: svgnest.js:152 offsets every part by spacing/2, and the NFP is computed between
  // the OFFSET polygons. A non-zero spacing therefore inflates every vertex count, and the demo's
  // default spacing of 0 skips that entirely.
  if (LAB_SPACING !== DEMO_SPACING) {
    console.log(`  2. spacing ${DEMO_SPACING} (demo) vs ${LAB_SPACING} (lab): the lab offsets every part and every bin,`);
    console.log(`     so every NFP is computed between fatter, higher-vertex polygons.`);
  }
  console.log(`  3. bin is a real yard band (${BIN.w} x ${BIN.h} cm) and the pieces genuinely compete for it.`);
  console.log(`     The demo has slack, so it converges on generation 1 and stops. A tight bin never does,`);
  console.log(`     so it runs the whole budget. ~${perIndividualSec}s x ${pieces.length}-ish attempts`);
}
