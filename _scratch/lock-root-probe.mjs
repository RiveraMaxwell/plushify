import fs from 'node:fs'
const lock = JSON.parse(fs.readFileSync('app/package-lock.json', 'utf8'))
console.log(JSON.stringify(lock.packages[''], null, 2))
console.log('--- @types/three entry:', JSON.stringify(lock.packages['node_modules/@types/three']))
console.log('--- meshoptimizer entry:', JSON.stringify(lock.packages['node_modules/meshoptimizer']))
console.log('--- lockfileVersion', lock.lockfileVersion)
