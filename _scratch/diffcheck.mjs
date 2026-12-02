import { execSync } from 'node:child_process'
const d = execSync('git diff -- app/src/App.css', { cwd: 'd:/source_code/plushify', encoding: 'utf8' })
console.log(d.slice(0, 900))
console.log('... total diff bytes:', d.length)
console.log('lines starting with - (excluding ---):', d.split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---')).length)
console.log('lines starting with + (excluding +++):', d.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).length)
