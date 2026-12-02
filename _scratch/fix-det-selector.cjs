// One-shot patcher: fix the determinism signature selector in ab-test.mjs.
// Previous attempt put single quotes inside the outer single-quoted JS string and broke the
// module. Use unquoted CSS attribute selectors: `nest-group` / `nest-piece` are valid idents,
// so no quoting is needed at all.
const fs = require('fs');
const file = 'd:/source_code/plushify/sdd-workspace/nesting-lab/tests/ab-test.mjs';
const raw = fs.readFileSync(file, 'utf8');

const broken = `document.querySelectorAll("[id^='nest-group-'], [id^='nest-piece-']")`;
const before = `document.querySelectorAll("#nest-group-*, #nest-piece-*")`;
const after = `document.querySelectorAll("[id^=nest-group], [id^=nest-piece]")`;
if (!raw.includes(broken) && !raw.includes(before)) throw new Error('selector not found');
const patched = raw.replaceAll(broken, after).replaceAll(before, after);
if (/querySelectorAll\("(?!\[id\^=nest-group)/.test(patched.slice(patched.indexOf('const signature')))) {
  throw new Error('unexpected selector still present');
}
fs.writeFileSync(file, patched);
console.log('determinism signature selector ->', after);


