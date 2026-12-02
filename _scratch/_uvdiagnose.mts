// Scratch: how much of the mesh does the real rebuild RE-PROJECT vs REUSE, and is the reused UV
// scale identical to the original? Answers "can we fix squared+heatmap without changing real UVs".
import { readFileSync } from 'node:fs'
import { parseProjectData } from '../app/src/persistence/riverifyArchive'
import { meshEdges, rebuildFromSeams } from '../app/src/geometry/seams'
import { calculateLabStretch } from '../app/src/features/lab/labStretch'

const DIR = 'd:/source_code/plushify/test_file'
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['miltank', 'latias']
for (const name of names) {
  const { project } = await parseProjectData(new Uint8Array(readFileSync(`${DIR}/${name}.riverify`)))
  const model = project.sourceMesh.model
  const baseEdges = project.cutGraph.edges
  // Force a rebuild with the SAME edges — pieces that reuse vs re-project split here.
  const rebuilt = rebuildFromSeams(
    { model, pattern: project.pieceSet.pieces, markings: project.decorationLayer.elements } as never,
    baseEdges,
  )
  const stretch = calculateLabStretch(rebuilt.model, 'median')
  const before = calculateLabStretch(model, 'median')
  // uv-space size ratio per face: rebuilt / original. preserveComponent should be ==1 (translate only);
  // projectComponent pieces differ in area -> that is the reshape.
  let same = 0, reshaped = 0, degenerate = 0
  rebuilt.model.faces.forEach((face, faceId) => {
    const ob = triangleArea2d(...model.faces[faceId].uvs.map((id) => model.uvs[id]))
    const nb = triangleArea2d(...face.uvs.map((id) => rebuilt.model.uvs[id]))
    if (nb <= 1e-12 || !Number.isFinite(nb)) { degenerate++; return }
    const ratio = nb / (ob || 1e-12)
    if (Math.abs(ratio - 1) < 1e-3) same++
    else reshaped++
  })
  console.log(name,
    '| faces:', model.faces.length,
    '| uv-size SAME:', same,
    '| uv-size CHANGED (re-projected):', reshaped,
    '| degenerate:', degenerate)
  console.log('   stretch median before:', (before.score * 100).toFixed(1) + '%', '-> after:', (stretch.score * 100).toFixed(1) + '%')
}
function triangleArea2d(a: number[], b: number[], c: number[]) {
  return Math.abs((a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])) / 2)
}
