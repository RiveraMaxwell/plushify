// node grep.mjs <file> <pattern>   (plain substring, prints line numbers)
import { readFileSync } from 'node:fs';
const [file, pat] = process.argv.slice(2);
const lines = readFileSync(file, 'utf8').split(/\r?\n/);
let n = 0;
lines.forEach((l, i) => {
  if (!l.includes(pat)) return;
  n++;
  if (n <= 25) console.log(`${i + 1}: ${l.slice(0, 220)}`);
});
console.log(`-- ${n} matching lines for /${pat}/ in ${file.split(/[\\/]/).pop()}`);
