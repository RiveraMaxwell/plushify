// Shows the tail of a file, stripping the ANSI noise so counts are readable.
//   node tail.cjs <file> [lines]
const { readFileSync } = require('fs');
const file = process.argv[2];
const n = Number(process.argv[3] || 25);
const strip = (s) => s.replace(/\u001b\[[0-9;]*m/g, '');
const lines = readFileSync(file, 'utf8').split(/\r?\n/).map(strip).filter((l) => l.trim());
console.log(lines.slice(-n).join('\n'));
