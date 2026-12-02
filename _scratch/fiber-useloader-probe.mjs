import fs from 'node:fs'
const dir = 'app/node_modules/@react-three/fiber/dist'
const src = fs.readFileSync(`${dir}/events-583399dd.cjs.prod.js`, 'utf8')
const at = src.indexOf('function loadingFn')
console.log(src.slice(at, at + 1500))
const at2 = src.indexOf('function loaderExtensions')
console.log('---')
console.log(at2 < 0 ? 'no loaderExtensions' : src.slice(at2, at2 + 800))


