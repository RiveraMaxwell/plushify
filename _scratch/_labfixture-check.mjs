// Scratch: confirm a test_file/*.riverify carries the sourceMesh.model the stretch lab renders.
import { readFileSync, readdirSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'

const dir = 'd:/source_code/plushify/test_file'
const names = readdirSync(dir).filter((e) => e.endsWith('.riverify'))
for (const file of names) {
  const files = unzipSync(new Uint8Array(readFileSync(`${dir}/${file}`)))
  const docPath = Object.keys(files).find((p) => p.endsWith('schema-3.json'))
  if (!docPath) { console.log(`${file}: no schema-3.json`); continue }
  const doc = JSON.parse(strFromU8(files[docPath]))
  const model = doc.sourceMesh?.model
  const pieces = doc.pieceSet?.pieces?.length ?? 0
  const verts = model?.vertices?.length ?? 0
  const faces = model?.faces?.length ?? 0
  const uvs = model?.uvs?.length ?? 0
  const pieceIds = new Set((model?.faces ?? []).map((f) => f.pieceId)).size
  console.log(`${file}: verts=${verts} uvs=${uvs} faces=${faces} pieces=${pieces} distinctPieceIds=${pieceIds}`)
}
