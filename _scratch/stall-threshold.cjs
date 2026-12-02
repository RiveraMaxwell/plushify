const fs = require('fs');
const file = 'd:/source_code/plushify/sdd-workspace/nesting-lab/main.mjs';
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const lines = raw.split(/\r?\n/);
const at = lines.findIndex((l) => l.includes('stalledTicks++'));
if (at < 0) throw new Error('watchdog line not found');
// 20 ticks x 100 ms = 2 s. A real step for a 25-31 part fixture computes ~300 NFP pairs and
// takes several seconds, so 2 s of "no new step" is NORMAL, not a stall. Lowering the stall
// threshold below the cost of one legitimate step silently degrades the result.
lines.splice(at, 1,
  '        // 300 ticks x 100 ms = 30 s of no new step. That is the stall threshold: one',
  '        // legitimate step evaluates ~300 NFPs and can take over 20 s, so "no new step" is',
  '        // normal inside that window. Only a genuinely wedged GA (working never reset) is',
  '        // silent this long — measured on agumon/yard-2 it ran 600 s past the point where',
  '        // every attempt had already failed.',
  '        if (stalledTicks >= 300) finish();');
lines.splice(at + 5, 0, '        stalledTicks++;');
fs.writeFileSync(file, lines.join(eol));
console.log('stall threshold 20 -> 300 ticks (2 s -> 30 s)');
