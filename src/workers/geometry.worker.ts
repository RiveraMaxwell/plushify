import { processObj } from '../geometry/obj'
import { rebuildFromSeams } from '../geometry/seams'
import type { SeamRebuildInput } from './processModel'

self.onmessage = (event: MessageEvent<{ type: 'obj'; source: string } | { type: 'seams'; input: SeamRebuildInput; seamEdges: string[] }>) => {
  try {
    const result = event.data.type === 'obj' ? processObj(event.data.source) : rebuildFromSeams({ model: event.data.input.sourceMesh.model, seamEdges: event.data.input.cutGraph.edges, pattern: event.data.input.pieceSet.pieces, colors: event.data.input.materialPlan.fabrics, markingAssets: event.data.input.decorationLayer.assets, markings: event.data.input.decorationLayer.elements } as Parameters<typeof rebuildFromSeams>[0], event.data.seamEdges)
    self.postMessage({ ok: true, result })
  } catch (reason) {
    self.postMessage({
      ok: false,
      error: reason instanceof Error ? reason.message : 'The model could not be processed.',
    })
  }
}