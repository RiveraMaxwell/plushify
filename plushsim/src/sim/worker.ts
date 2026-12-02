import { DEFAULT_PARAMS, PlushSolver, type SimParams } from './solver'
import type { SimMesh } from './build'

export type SimRequest =
  | { type: 'init'; mesh: SimMesh; params: SimParams }
  | { type: 'params'; params: Partial<SimParams> }
  | { type: 'settle'; iterations: number }
  | { type: 'reset' }
  | { type: 'step'; dt: number; iterations: number }

export type SimResponse =
  | { type: 'frame'; positions: Float32Array; ms: number; volume: number }
  | { type: 'error'; message: string }

let solver: PlushSolver | undefined

function frame(ms: number): void {
  if (!solver) return
  const response: SimResponse = { type: 'frame', positions: solver.positions.slice(), ms, volume: solver.volume() }
  self.postMessage(response)
}

self.addEventListener('message', (event) => {
  try {
    handle((event as MessageEvent<SimRequest>).data)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The simulation stopped unexpectedly.'
    self.postMessage({ type: 'error', message } satisfies SimResponse)
  }
})

function handle(message: SimRequest): void {
  if (message.type === 'init') {
    solver = new PlushSolver(message.mesh, message.params ?? DEFAULT_PARAMS)
    const started = performance.now()
    solver.settle()
    frame(performance.now() - started)
    return
  }
  if (!solver) return
  if (message.type === 'params') {
    solver.setParams(message.params)
    const started = performance.now()
    solver.settle(40)
    frame(performance.now() - started)
  } else if (message.type === 'settle') {
    const started = performance.now()
    solver.settle(message.iterations)
    frame(performance.now() - started)
  } else if (message.type === 'reset') {
    solver.reset()
    frame(0)
  } else if (message.type === 'step') {
    const started = performance.now()
    solver.step(message.dt, message.iterations)
    frame(performance.now() - started)
  }
}
