import { readFileSync } from 'node:fs';
const f = process.argv[2];
const from = Number(process.argv[3]);
const to = Number(process.argv[4]);
const lines = readFileSync(f, 'utf8').split(/\r?\n/);
for (let i = from - 1; i < Math.min(to, lines.length); i++) console.log(`${i + 1}: ${lines[i]}`);
