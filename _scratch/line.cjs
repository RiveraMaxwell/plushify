// Print exact JSON.stringify of specific lines so unicode/whitespace is unambiguous.
const fs = require('fs');
const file = 'd:/source_code/plushify/sdd-workspace/nesting-lab/main.mjs';
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
for (const n of process.argv.slice(2)) console.log(n + ': ' + JSON.stringify(lines[Number(n) - 1]));
