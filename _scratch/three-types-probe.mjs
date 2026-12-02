import fs from 'node:fs'
const path = 'app/node_modules/@types/three/examples/jsm/loaders/GLTFLoader.d.ts'
const src = fs.readFileSync(path, 'utf8')
for (const needle of ['meshoptDecoder', 'setMeshoptDecoder', 'MeshoptDecoder', 'decodeGltfBuffer']) {
  const index = src.indexOf(needle)
  console.log('---', needle, index)
  if (index >= 0) console.log(src.slice(Math.max(0, index - 320), index + 320).replace(/\n{2,}/g, '\n'))
}
console.log('=== GLTFLoader class fields')
const classAt = src.indexOf('declare class GLTFLoader')
console.log(src.slice(classAt, classAt + 700))
