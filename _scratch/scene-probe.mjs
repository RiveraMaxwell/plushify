import fs from 'node:fs'
import { unzipSync } from '../app/node_modules/fflate/esm/browser.js'

for (const file of ['app/src/assets/scenes/bed.zip', 'blender/bed.zip', 'blender/livingroom1.zip']) {
  if (!fs.existsSync(file)) { console.log(file, 'MISSING'); continue }
  const zipBytes = fs.readFileSync(file)
  const entries = unzipSync(new Uint8Array(zipBytes))
  console.log('==', file, 'zip bytes', zipBytes.length)
  for (const [name, bytes] of Object.entries(entries)) console.log('   ', name, bytes.length)
  const glb = entries['scene.glb']
  if (!glb) continue
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
  const magic = view.getUint32(0, true).toString(16)
  const jsonLength = view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLength)))
  console.log('    magic', magic, 'glb bytes', glb.length, 'json bytes', jsonLength, 'bin bytes', glb.length - 20 - jsonLength)
  console.log('    extensionsUsed', json.extensionsUsed, 'extensionsRequired', json.extensionsRequired)
  console.log('    meshes', json.meshes?.length, 'nodes', json.nodes?.length, 'images', json.images?.length, 'textures', json.textures?.length, 'materials', json.materials?.length)
  const buffers = json.buffers?.[0]
  console.log('    buffer bytes', buffers?.byteLength)
  const totals = {}
  for (const mesh of json.meshes ?? []) for (const prim of mesh.primitives) {
    for (const [attribute, index] of Object.entries(prim.attributes)) {
      const accessor = json.accessors[index]
      const key = `${attribute}:${accessor.componentType}:${accessor.type}`
      totals[key] = (totals[key] ?? 0) + accessor.count
    }
    if (prim.indices !== undefined) {
      const accessor = json.accessors[prim.indices]
      const key = `INDICES:${accessor.componentType}:${accessor.type}`
      totals[key] = (totals[key] ?? 0) + accessor.count
    }
  }
  console.log('    attribute totals', JSON.stringify(totals))
  const imageBytes = (json.images ?? []).reduce((sum, image) => sum + (json.bufferViews[image.bufferView]?.byteLength ?? 0), 0)
  console.log('    image bufferView bytes', imageBytes, 'of', buffers?.byteLength)
  const { gzipSync } = await import('node:zlib')
  console.log('    glb raw', glb.length, 'deflated', gzipSync(glb).length)
}
