// Counts extension-messaging references in the lab page code, to prove the recurring
// "message channel closed" console error cannot originate from the lab.
//   node check-ext-refs.cjs
const fs = require('fs');
const files = ['main.mjs', 'index.html', 'geometry.mjs', 'fixture.mjs', 'labels.mjs', 'prng.mjs', 'baseline.mjs']
  .map((name) => `d:/source_code/plushify/sdd-workspace/nesting-lab/${name}`);
const PATTERN = /chrome\.|browser\.|runtime\.|sendMessage|onMessage|connectNative|port\.postMessage/g;
let total = 0;
for (const file of files) {
  const hits = fs.readFileSync(file, 'utf8').match(PATTERN) || [];
  total += hits.length;
  if (hits.length) console.log(`${file}: ${hits.join(', ')}`);
}
console.log(total === 0
  ? 'OK: zero extension-messaging APIs in the lab page -> the error is not ours'
  : `FAIL: ${total} suspicious reference(s) found`);
