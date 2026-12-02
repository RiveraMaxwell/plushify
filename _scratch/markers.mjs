// Scratch: report every line containing a probe marker.
import { readFileSync } from 'node:fs';
const src = readFileSync('d:/source_code/plushify/sdd-workspace/nesting-lab/main.mjs', 'utf8');
src.split(/\r?\n/).forEach((line, i) => {
  if (/__stage|__rev|__probe/.test(line)) console.log(`${i + 1}: ${line}`);
});
console.log('done');
