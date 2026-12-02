// Validates the two .vscode files still parse, and that no lab reference survives.
//   node check-vscode-clean.cjs
const fs = require('fs');
const root = 'd:/source_code/plushify';
let bad = 0;
for (const f of ['.vscode/launch.json', '.vscode/tasks.json']) {
  try {
    const cfg = JSON.parse(fs.readFileSync(`${root}/${f}`, 'utf8'));
    console.log(`${f}: JSON OK`);
    const flat = JSON.stringify(cfg);
    for (const term of ['nesting-lab', '8128', '8129', 'lab-server', 'svgnest', 'SVGnest']) {
      if (flat.includes(term)) { console.error(`  FAIL still references "${term}"`); bad++; }
    }
  } catch (e) {
    console.error(`${f}: INVALID JSON - ${e.message}`);
    bad++;
  }
}
// The lab folder and its app-side doc must be gone.
for (const p of ['sdd-workspace/nesting-lab', 'app/docs/nesting-svgnest-integration-plan.md']) {
  const gone = !fs.existsSync(`${root}/${p}`);
  console.log(`${gone ? 'removed' : 'STILL PRESENT'}: ${p}`);
  if (!gone) bad++;
}
// And the archive must exist with the record inside.
const zip = fs.statSync(`${root}/archive/nesting-lab-2026-09-23.zip`);
console.log(`archive/nesting-lab-2026-09-23.zip: ${(zip.size / 1024).toFixed(1)} KB`);
process.exit(bad ? 1 : 0);
