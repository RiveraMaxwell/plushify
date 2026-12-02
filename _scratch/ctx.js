const fs = require('fs');
const file = process.argv[2], token = process.argv[3];
const span = Number(process.argv[4] || 1200);
const text = fs.readFileSync(file, 'utf8');
let idx = -1, n = 0;
while ((idx = text.indexOf(token, idx + 1)) !== -1 && n < 12) {
  n++;
  console.log('===== match ' + n + ' @ ' + idx + ' =====');
  console.log(text.slice(Math.max(0, idx - span), idx + span));
  console.log();
}
