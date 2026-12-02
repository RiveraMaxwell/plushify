const fs = require('fs');
const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const file = lab + '/main.mjs';
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const lines = raw.split(/\r?\n/);
const start = lines.findIndex((l) => l.includes('// Stall watchdog: progressCallback fires'));
const end = lines.findIndex((l) => l.includes('if (steps > 0 && steps === lastTickSteps)'));
if (start < 0 || end < 0 || end <= start) throw new Error('comment block bounds not found');
lines.splice(start, end - start,
  '        // Stall watchdog: progressCallback fires once per setInterval tick (svgnest.js:239),',
  '        // displayCallback once per evaluated individual. A tick that lands with no new step',
  '        // means the GA is wedged \u2014 svgnest.js launchWorkers only resets `self.working = false`',
  '        // on the displayCallback path, so the early returns at :551/:585/:588 leave it stuck',
  '        // true and every later tick is skipped. Measured on agumon/yard-2: 24/24 placed but',
  '        // split over 2 bins, fitness never improved, and the attempt ran the full 600 s',
  '        // safety net (600984 ms) instead of the step budget.',
  '        // `steps > 0` latches it: before the first individual is evaluated the run is',
  "        // legitimately silent for tens of seconds (cold NFP cache), which is not a stall.");
fs.writeFileSync(file, lines.join(eol));
console.log('watchdog comment rewritten');
