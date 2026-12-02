const fs = require('fs');
const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const file = lab + '/main.mjs';
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const lines = raw.split(/\r?\n/);
const at = lines.findIndex((l) => l.includes('if (steps === lastTickSteps) { stalledTicks++; if (stalledTicks >= 20) finish(); }'));
if (at < 0) throw new Error('watchdog line not found');
const before = lines[at - 1].trim();
lines.splice(at, 0,
  '        // `steps > 0` is the latch: before the first individual is evaluated the run is',
  '        // legitimately silent for tens of seconds (cold NFP cache, ~10 s observed), and',
  '        // that must never be mistaken for a stall.',
  '        if (steps > 0 && steps === lastTickSteps) { stalledTicks++; if (stalledTicks >= 20) finish(); }',
  '        else if (steps > 0) stalledTicks = 0;');
lines.splice(at, 1);
const out = lines.join(eol);
if (!out.includes('if (steps > 0 && steps === lastTickSteps)')) throw new Error('guard not applied');
if (out.includes('else stalledTicks = 0;\n        lastTickSteps')) throw new Error('stale bare reset left behind');
fs.writeFileSync(file, out);
console.log('watchdog latched on the first evaluated individual');
