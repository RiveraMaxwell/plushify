// Scratch: list every line referencing `fixture.pieces` or `.pieces` in main.mjs.
import { readFileSync } from 'node:fs';
const src = readFileSync('d:/source_code/plushify/sdd-workspace/nesting-lab/main.mjs', 'utf8');
src.split(/\r?\n/).forEach((line, i) => {
  if (/\.pieces/.test(line)) console.log(`${i + 1}: ${line.trim()}`);
});
console.log('done');
