// node show.mjs <file> <fromLine> <count>
import { readFileSync } from 'node:fs';
const [file, from, count] = process.argv.slice(2);
const lines = readFileSync(file, 'utf8').split(/\r?\n/);
const start = Number(from) - 1;
console.log(lines.slice(start, start + Number(count || 999)).join('\n'));
