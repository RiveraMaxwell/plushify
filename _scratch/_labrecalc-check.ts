// Scratch: does the real rebuildPattern corrupt UVs / stretch even on an unchanged cut graph,
// and by how much after adding interior seams? Mirrors what /lab/recalc shows.
import { readFileSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { meshEdges, rebuildFromSeams } from '../app/src/geometry/seams'
import { calculateLabStretch } from '../app/src/features/lab/labStretch'

const DIR = 'd:/source_code/plushify/test_file'
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['agumon']
for (const name of names) {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`${DIR}/${name}.riverify`)))
  const model = project.sourceMesh.model
  const input = { model, pattern: project.pieceSet.pieces, markings: project.decorationLayer.elements }
  const baseEdges = project.cutGraph.edges

  const baseline = rebuildFromSeams({ model, seamEdges: baseEdges, pattern: input.pattern, colors: [], markingAssets: [], markings: input.markings } as never, baseEdges)
  const cv0 = calculateLabStretch(model, 'cv').score
  const md0 = calculateLabStretch(model, 'median').score
  const cv1 = calculateLabStretch(baseline.model, 'cv').score
  const md1 = calculateLabStretch(baseline.model, 'median').score

  // +3 interior seams as the lab's "+N seams" does.
  const uses = meshEdges(model)
  const seam = new Set(baseEdges)
  const extra = [...uses.keys()].filter((key) => uses.get(key)!.length === 2 && !seam.has(key)).slice(0, 3)
  const changed = rebuildFromSeams({ model, seamEdges: [...seam, ...extra], pattern: input.pattern, colors: [], markingAssets: [], markings: input.markings } as never, [...seam, ...extra])
  const cv2 = calculateLabStretch(changed.model, 'cv').score
  const md2 = calculateLabStretch(changed.model, 'median').score

  const dec0 = model.faces.filter((_, i) => !Number.isFinite(calculateLabStretch(model, 'cv').perFace[i])).length
  const dec1 = baseline.model.faces.filter((_, i) => !Number.isFinite(cvPerFace(baseline.model))[i]).length
  const dec2 = changed.model.faces.filter((_, i) => !Number.isFinite(cvPerFace(changed.model))[i]).length

  console.log(name)
  console.log(`  edges: ${baseEdges.length} -> +${extra.length}`)
  console.log(`  cv score     original ${(cv0*100).toFixed(1)}% | rebuilt-same ${(cv1*100).toFixed(1)}% | rebuilt+3 ` + (cv2===Infinity?'Inf':(cv2*100).toFixed(1)) + '%')
  console.log(`  median score original ${(md0*100).toFixed(1)}% | rebuilt-same ${(md1*100).toFixed(1)}% | rebuilt+3 ` + (md2===Infinity?'Inf':(md2*100).toFixed(1)) + '%')
  console.log(`  degenerate faces original ${dec0} | rebuilt-same ${dec1} | rebuilt+3 ${dec2}`)
}

function cvPerFace(m: { vertices: unknown[]; uvs: unknown[]; faces: unknown[] }) {
  return calculateLabStretch(m as never, 'cv').perFace
}
