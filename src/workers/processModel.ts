import type { ProcessedObj } from '../geometry/obj'
import type { SeamRebuildResult } from '../geometry/seams'
import type { DecorationLayer, CutGraph, MaterialPlan, PieceSet, SourceMesh } from '../types/project'

type WorkerResponse<T> = { ok: true; result: T } | { ok: false; error: string }

export function processModel(source: string): Promise<ProcessedObj> {
  if (import.meta.env.MODE === 'test') {
    return import('../geometry/obj').then(({ processObj }) => processObj(source))
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./geometry.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<WorkerResponse<ProcessedObj>>) => {
      worker.terminate()
      if (event.data.ok) resolve(event.data.result)
      else reject(new Error(event.data.error))
    }
    worker.onerror = () => {
      worker.terminate()
      reject(new Error('The geometry worker stopped unexpectedly.'))
    }
    worker.postMessage({ type: 'obj', source })
  })
}

export interface SeamRebuildInput {
  sourceMesh: SourceMesh
  cutGraph: CutGraph
  pieceSet: PieceSet
  materialPlan: MaterialPlan
  decorationLayer: DecorationLayer
}

export function rebuildPattern(input: SeamRebuildInput, seamEdges: string[]): Promise<SeamRebuildResult> {
  if (import.meta.env.MODE === 'test') return import('../geometry/seams').then(({ rebuildFromSeams }) => rebuildFromSeams({ model: input.sourceMesh.model, seamEdges: input.cutGraph.edges, pattern: input.pieceSet.pieces, colors: input.materialPlan.fabrics, markingAssets: input.decorationLayer.assets, markings: input.decorationLayer.elements } as Parameters<typeof rebuildFromSeams>[0], seamEdges))
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./geometry.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<WorkerResponse<SeamRebuildResult>>) => {
      worker.terminate()
      if (event.data.ok) resolve(event.data.result)
      else reject(new Error(event.data.error))
    }
    worker.onerror = () => { worker.terminate(); reject(new Error('The geometry worker stopped unexpectedly.')) }
    worker.postMessage({ type: 'seams', input, seamEdges })
  })
}