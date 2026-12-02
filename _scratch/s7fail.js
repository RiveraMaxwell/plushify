const t = require('fs').readFileSync('_scratch/s7-lab.txt', 'utf8').replace(/\u001b\[[0-9;]*m/g, '')
for (const line of t.split('\n')) if (/clears both caches|counts while a run|walks every source/.test(line)) console.log(line.trim())
