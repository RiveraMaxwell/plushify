const fs = require('fs');
const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const file = lab + '/main.mjs';
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const lines = raw.split(/\r?\n/);
const at = lines.findIndex((l) => l.includes("// the GA is wedged (working never reset) and waiting longer cannot help."));
if (at < 0) throw new Error('watchdog comment not found');
lines.splice(at, 0,
  "        // `steps > 0` is the latch: before the first individual is evaluated the run is");
fs.writeFileSync(file, lines.join(eol));
console.log('comment reflowed');
