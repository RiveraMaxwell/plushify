const fs = require('fs');
const file = process.argv[2];
const re = new RegExp(process.argv[3], 'i');
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
lines.forEach((s, i) => { if (re.test(s)) console.log((i + 1) + ': ' + s.trim()); });
