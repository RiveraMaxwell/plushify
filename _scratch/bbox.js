const fs = require('fs');
const text = fs.readFileSync(process.argv[2], 'utf8');
let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], n = 0;
for (const line of text.split(/\r?\n/)) {
  if (line[0] !== 'v' || line[1] !== ' ') continue;
  const p = line.slice(2).trim().split(/\s+/).map(Number);
  for (let a = 0; a < 3; a++) { if (p[a] < min[a]) min[a] = p[a]; if (p[a] > max[a]) max[a] = p[a]; }
  n++;
}
console.log('vertices', n);
console.log('min', min.map(v => v.toFixed(4)).join(', '));
console.log('max', max.map(v => v.toFixed(4)).join(', '));
console.log('size', max.map((v, a) => (v - min[a]).toFixed(4)).join(', '));
