import fs from 'node:fs'
const path = 'app/node_modules/@types/three/examples/jsm/libs/meshopt_decoder.module.d.ts'
if (!fs.existsSync(path)) { console.log('MISSING', path); process.exit(0) }
console.log(fs.readFileSync(path, 'utf8'))
