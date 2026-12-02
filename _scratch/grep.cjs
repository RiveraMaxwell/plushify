// Minimal grep: node grep.cjs <dir-or-file> <regex>
const fs = require('fs');
const path = require('path');
const root = path.resolve(process.argv[2]);
const re = new RegExp(process.argv[3]);
const files = fs.statSync(root).isDirectory()
  ? fs.readdirSync(root, { recursive: true }).filter((f) => /\.(js|mjs|html|txt)$/.test(String(f))).map((f) => path.join(root, String(f)))
  : [root];
let hits = 0;
for (const f of files) {
  fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (re.test(line)) { hits++; console.log(`${path.relative(root, f)}:${i + 1}: ${line.trim().slice(0, 160)}`); }
  });
}
console.log(`--- ${hits} hit(s) in ${files.length} file(s)`);
