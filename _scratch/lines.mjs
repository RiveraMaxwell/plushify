// Scratch: print a file's lines in a range, prefixed with line numbers.
import { readFileSync } from 'node:fs';
const [file, from = '1', to = '99999'] = process.argv.slice(2);
const lines = readFileSync(file, 'utf8').split(/\r?\n/);
for (let i = Number(from); i <= Math.min(Number(to), lines.length); i++) console.log(`${i}| ${lines[i - 1]}`);
