import fs from 'node:fs'
const dir = 'app/node_modules/meshoptimizer'
for (const file of fs.readdirSync(dir)) {
  if (!/\.(js|mjs|cjs)$/.test(file)) continue
  const src = fs.readFileSync(`${dir}/${file}`, 'utf8')
  const inlineWasm = /(?:wasm|WASM)[A-Za-z]*\s*[:=]\s*["'`][A-Za-z0-9+/=]{200,}/.test(src) || /AGFzbQ/.test(src)
  const urlRef = [...src.matchAll(/new URL\([^)]*\)/g)].map((m) => m[0])
  const fetchRef = [...src.matchAll(/fetch\([^)]*\)/g)].map((m) => m[0].slice(0, 60))
  console.log(file.padEnd(32), 'bytes=' + src.length, 'inlineWasm=' + inlineWasm, 'url=' + JSON.stringify(urlRef.slice(0, 2)), 'fetch=' + JSON.stringify(fetchRef.slice(0, 2)))
}
const pkg = JSON.parse(fs.readFileSync(`${dir}/package.json`, 'utf8'))
console.log('exports keys:', Object.keys(pkg.exports))
console.log('license:', pkg.license, 'author:', pkg.author)
