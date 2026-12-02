// Posts a test line to the lab's /__log sink and verifies it landed in run.log.
//   node scratch-log.cjs
const fs = require('fs');
const file = 'd:/source_code/plushify/sdd-workspace/nesting-lab/run.log';
const before = fs.existsSync(file) ? fs.statSync(file).size : 0;
const marker = `__log sink self-check ${new Date().toISOString()}`;

(async () => {
  const res = await fetch('http://localhost:8128/__log', { method: 'POST', body: `${marker}\n` });
  console.log('POST /__log ->', res.status);
  for (let i = 0; i < 20; i++) {
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes(marker)) {
      console.log('run.log OK: marker found, size', fs.statSync(file).size, '(was', before + ')');
      process.exit(0);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  console.error('FAIL: marker never appeared in run.log');
  process.exit(1);
})();

