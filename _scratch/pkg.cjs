const fs = require('fs')
const { unzipSync } = require('d:/source_code/plushify/app/node_modules/fflate/lib/index.cjs')
const pkgPath = process.argv[2]
const outDir = process.argv[3]
if (outDir) fs.mkdirSync(outDir, { recursive: true })
const files = unzipSync(new Uint8Array(fs.readFileSync(pkgPath)))
for (const [name, bytes] of Object.entries(files)) {
  if (outDir) fs.writeFileSync(`${outDir}/${name.replace(/\//g, '_')}`, Buffer.from(bytes))
  if (name === 'scene.json') console.log('--- scene.json ---\n' + Buffer.from(bytes).toString('utf8'))
}
// GLB: 12-byte header, then chunks (length u32, type u32, data)
const glb = files['scene.glb']
if (glb) {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
  let offset = 12
  while (offset < glb.byteLength) {
    const length = view.getUint32(offset, true)
    const type = view.getUint32(offset + 4, true)
    if (type === 0x4e4f534a) {
      const json = JSON.parse(new TextDecoder().decode(glb.subarray(offset + 8, offset + 8 + length)))
      console.log('--- glb node names ---')
      console.log((json.nodes || []).map((n, i) => `${i}: ${JSON.stringify(n.name)}`).join('\n'))
      console.log('--- glb mesh names ---')
      console.log((json.meshes || []).map((m, i) => `${i}: ${JSON.stringify(m.name)}`).join('\n'))
    }
    offset += 8 + length
  }
}
