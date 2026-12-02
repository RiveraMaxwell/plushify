const fs = require('fs');
const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const file = lab + '/main.mjs';
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const lines = raw.split(/\r?\n/);
// Remove the stale (unguarded) pair left behind by the previous patch's index shift.
const stale = lines.filter((l) => l.includes('if (steps === lastTickSteps) { stalledTicks++; if (stalledTicks >= 20) finish(); }')
  || l.trim() === 'else stalledTicks = 0;');
if (stale.length !== 2) throw new Error('expected 2 stale lines, found ' + stale.length);
const out = lines.filter((l) => !stale.includes(l)).join(eol);
if (out.includes('if (steps === lastTickSteps) { stalledTicks++; if (stalledTicks >= 20) finish(); }')) {
  throw new Error('unguarded watchdog still present');
}
if (!out.includes('if (steps > 0 && steps === lastTickSteps)')) throw new Error('guarded watchdog missing');
fs.writeFileSync(file, out);
console.log('removed 2 stale watchdog lines');
