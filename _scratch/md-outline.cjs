// Prints every markdown heading with its line number, in order.
//   node md-outline.cjs <file>
const { readFileSync } = require('fs');
const lines = readFileSync(process.argv[2], 'utf8').split(/\r?\n/);
lines.forEach((l, i) => {
  if (/^#{1,3} /.test(l)) console.log(`${String(i + 1).padStart(4)}  ${l}`);
});
console.log(`--- ${lines.length} lines total`);
