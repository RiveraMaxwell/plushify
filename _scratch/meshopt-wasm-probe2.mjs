import fs from 'node:fs'
const dir = 'app/node_modules/meshoptimizer'
for (const file of ['meshopt_encoder.js', 'meshopt_decoder.mjs', 'meshopt_simplifier.js']) {
  const src = fs.readFileSync(`${dir}/${file}`, 'utf8')
  console.log('====', file, src.length, 'bytes')
  for (const pattern of ['atob', 'WebAssembly', 'base64', 'Instantiate', '.wasm', 'var wasm', 'const wasm']) {
    const count = src.split(pattern).length - 1
    console.log('  ', pattern, count)
  }
  const head = src.slice(0, 160).replace(/\n/g, '\\n')
  console.log('   head:', head)
  const longest = src.split(/['"`]/).sort((a, b) => b.length - a.length)[0]
  console.log('   longest literal len:', longest.length, JSON.stringify(longest.slice(0, 40)))
}
