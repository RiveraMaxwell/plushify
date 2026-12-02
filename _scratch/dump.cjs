const fs = require('fs');
const file = process.argv[2];
const from = Number(process.argv[3]), to = Number(process.argv[4]);
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
for (let i = from; i <= to; i++) console.log(i + ' | ' + lines[i - 1]);
