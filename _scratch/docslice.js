const fs = require('fs')
const file = 'd:/source_code/plushify/app/docs/sparrow-jagua-integration-plan.md'
const L = fs.readFileSync(file, 'utf8').split('\n')
const show = (a, b) => { for (let i = a - 1; i < b; i++) console.log((i + 1) + '| ' + L[i]) }
show(55, 70)
console.log('=== 300-312 ===')
show(300, 312)
console.log('=== 800-860 ===')
show(800, 860)
