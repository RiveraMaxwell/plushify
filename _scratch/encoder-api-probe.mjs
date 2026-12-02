import fs from 'node:fs'
const src = fs.readFileSync('app/node_modules/meshoptimizer/meshopt_encoder.js', 'utf8')
for (const needle of ['encodeGltfBuffer', 'ATTRIBUTES', 'TRIANGLES', 'INDICES']) {
  const index = src.indexOf(needle)
  console.log('---', needle, index)
}
const at = src.indexOf('encodeGltfBuffer: function')
console.log(src.slice(at, at + 700))
