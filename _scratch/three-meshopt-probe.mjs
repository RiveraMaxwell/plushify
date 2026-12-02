import fs from 'node:fs'
const targets = [
  'app/node_modules/three/examples/jsm/loaders/GLTFLoader.js',
  'app/node_modules/three/build/three.module.js',
  'app/node_modules/@react-three/drei/core/Gltf.js',
  'app/node_modules/@react-three/drei/index.js',
]
for (const file of targets) {
  if (!fs.existsSync(file)) { console.log(file, 'MISSING'); continue }
  const src = fs.readFileSync(file, 'utf8')
  const hits = ['meshopt', 'Meshopt', 'EXT_meshopt_compression', 'draco', 'DRACOLoader'].map((needle) => `${needle}=${src.split(needle).length - 1}`)
  console.log(file, src.length, hits.join(' '))
}
const gltf = fs.readFileSync('app/node_modules/three/examples/jsm/loaders/GLTFLoader.js', 'utf8')
const index = gltf.indexOf('meshoptDecoder')
console.log('GLTFLoader meshoptDecoder index:', index)
if (index > 0) console.log(gltf.slice(index - 200, index + 300))
