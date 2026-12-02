// What would meshopt compression actually save on a real Riverify scene?
// Parses the shipped bed.zip scene.glb, encodes its geometry buffers with the npm encoder,
// and compares against both the raw GLB and what the zip/deflate path already achieves.
import fs from 'node:fs'
import { unzipSync } from '../app/node_modules/fflate/esm/browser.js'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder } from '../app/node_modules/meshoptimizer/index.js'

const COMPONENT_BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }
const TYPE_COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }

const zip = unzipSync(new Uint8Array(fs.readFileSync('app/src/assets/scenes/bed.zip')))
const glb = zip['scene.glb']
const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
const jsonLength = view.getUint32(12, true)
const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLength)))
const binOffset = 20 + jsonLength + 8
const bin = glb.subarray(binOffset)

const accessorBytes = (accessor) => accessor.count * COMPONENT_BYTES[accessor.componentType] * TYPE_COMPONENTS[accessor.type]

function sourceFor(accessor) {
  const bufferView = json.bufferViews[accessor.bufferView]
  const start = binOffset + (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
  const stride = bufferView.byteStride
  const size = COMPONENT_BYTES[accessor.componentType] * TYPE_COMPONENTS[accessor.type]
  if (stride !== undefined && stride !== size) return undefined
  return glb.subarray(start, start + accessorBytes(accessor))
}

await MeshoptEncoder.ready

let originalGeometry = 0
let compressedGeometry = 0
let skipped = 0
const detail = {}
for (const mesh of json.meshes) {
  for (const prim of mesh.primitives) {
    const buffers = [
      ...Object.entries(prim.attributes).map(([name, index]) => ['ATTRIBUTES', name, json.accessors[index]]),
      ...(prim.indices !== undefined ? [['TRIANGLES', 'INDICES', json.accessors[prim.indices]]] : []),
    ]
    for (const [mode, name, accessor] of buffers) {
      const source = sourceFor(accessor)
      if (!source) { skipped++; continue }
      const size = COMPONENT_BYTES[accessor.componentType] * TYPE_COMPONENTS[accessor.type]
      const encoded = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(source), accessor.count, size, mode)
      originalGeometry += source.length
      compressedGeometry += encoded.length
      detail[name] = detail[name] ?? { original: 0, compressed: 0 }
      detail[name].original += source.length
      detail[name].compressed += encoded.length
    }
  }
}

const jsonBytes = jsonLength
const meshoptGlb = jsonBytes + compressedGeometry + 8 + 20
const imageBytes = (json.images ?? []).reduce((sum, image) => sum + (json.bufferViews[image.bufferView]?.byteLength ?? 0), 0)

console.log(JSON.stringify({
  'glb.rawBytes': glb.length,
  'glb.deflatedBytes': gzipSync(glb).length,
  'zip.entryBytes': fs.statSync('app/src/assets/scenes/bed.zip').size,
  'geometry.originalBytes': originalGeometry,
  'geometry.meshoptBytes': compressedGeometry,
  'geometry.ratio': +(originalGeometry / compressedGeometry).toFixed(2),
  'geometry.skippedBuffers': skipped,
  'geometry.perAttribute': Object.fromEntries(Object.entries(detail).map(([name, value]) => [name, {
    original: value.original, compressed: value.compressed, ratio: +(value.original / value.compressed).toFixed(2),
  }])),
  'glb.wouldBeMeshoptBytes': meshoptGlb,
  'glb.meshoptThenDeflated': gzipSync(Buffer.alloc(meshoptGlb)).length,
  'imageBytes': imageBytes,
  'document.base64OfZipToday': Math.ceil(fs.statSync('app/src/assets/scenes/bed.zip').size * 4 / 3),
  'document.base64OfMeshoptGlb': Math.ceil(meshoptGlb * 4 / 3),
}, null, 1))
