import { DEFAULT_PARAMS, type SimParams } from './solver'
import type { SimMesh } from './build'
import type { SimRequest, SimResponse } from './worker'

export interface SimFrame {
  positions: Float32Array
  ms: number
  volume: number
}

/**
 * Owns the sim worker. One request is in flight at a time; parameter changes coalesce to the newest
 * one and a pending step is dropped rather than queued, so a slow mesh lowers the sim rate instead of
 * building a backlog the user cannot catch up with.
 */
export class SimClient {
  private readonly worker: Worker
  private busy = false
  private pendingParams: Partial<SimParams> | undefined
  private pendingStep: { dt: number; iterations: number } | undefined

  constructor(private readonly onFrame: (frame: SimFrame) => void, private readonly onError?: (message: string) => void) {
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    this.worker.addEventListener('message', (event) => {
      const response = (event as MessageEvent<SimResponse>).data
      this.busy = false
      if (response.type === 'error') {
        this.onError?.(response.message)
        return
      }
      this.onFrame({ positions: response.positions, ms: response.ms, volume: response.volume })
      this.drain()
    })
    this.worker.addEventListener('error', () => {
      this.busy = false
      this.onError?.('The simulation worker stopped unexpectedly.')
    })
  }

  init(mesh: SimMesh, params: SimParams = DEFAULT_PARAMS): void {
    this.send({ type: 'init', mesh, params })
  }

  setParams(params: Partial<SimParams>): void {
    this.pendingParams = params
    this.drain()
  }

  settle(iterations = 200): void {
    this.send({ type: 'settle', iterations })
  }

  reset(): void {
    this.send({ type: 'reset' })
  }

  step(dt: number, iterations: number): void {
    this.pendingStep = { dt, iterations }
    this.drain()
  }

  dispose(): void {
    this.worker.terminate()
  }

  private send(message: SimRequest): void {
    this.busy = true
    this.worker.postMessage(message)
  }

  private drain(): void {
    if (this.busy) return
    if (this.pendingParams) {
      const params = this.pendingParams
      this.pendingParams = undefined
      this.send({ type: 'params', params })
      return
    }
    const step = this.pendingStep
    if (step) {
      this.pendingStep = undefined
      this.send({ type: 'step', dt: step.dt, iterations: step.iterations })
    }
  }
}

