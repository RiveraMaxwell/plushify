/**
 * One sparrow solve per message. The wasm module is initialised once and the worker is kept
 * alive, so a second solve on the same tab pays only the solve.
 *
 * `run()` blocks this worker for the whole time budget — sparrow is a synchronous optimizer with
 * no yield points — so the listener messages the bridge posts during a solve are delivered to the
 * main thread in a burst when it ends. That is the same trade the studio's bridge makes; the lab's
 * progress line is posted before the call and the arm's note carries what the run cost.
 */
import init, { run } from '@plushify/sparrow-wasm/run'
import wasmUrl from '@plushify/sparrow-wasm/wasm?url'
import { sparrowErrorMessage } from './errorMessage'
import type { SparrowMessage, SparrowSolution } from './sparrowClient'

export type SparrowRequest = { type: 'run'; id: number; input: string; seconds: number; seed: string; clearance: number; preset: string }
type SparrowReply =
  | { type: 'message'; id: number; message: SparrowMessage }
  | { type: 'done'; id: number; solution: SparrowSolution }
  | { type: 'error'; id: number; message: string }

let ready: Promise<void> | null = null

/** The wasm binary travels with the bundle; fetching it here keeps the vendored glue free of URL rewriting. */
function load(): Promise<void> {
  ready ??= (async () => {
    const response = await fetch(wasmUrl)
    if (!response.ok) throw new Error(`the sparrow wasm is not readable (HTTP ${response.status}).`)
    await init({ module_or_path: await response.arrayBuffer() })
  })()
  return ready
}

self.onmessage = (event: MessageEvent<SparrowRequest>) => {
  const { id, input, seconds, seed, clearance, preset } = event.data
  // Manual Stop terminates this worker, so the interrupt the bridge polls always answers "keep
  // going"; the time budget is what bounds a run. `sparrowClient.ts` documents the same choice.
  const interrupt = () => false
  // The last feasible layout the listener reports; the bridge throttles the non-feasible ones.
  let best: SparrowSolution | null = null
  load()
    .then(() => new Promise<void>((resolve) => {
      run(input, seconds, seed, clearance, preset, (line: string) => {
        const message = JSON.parse(line) as SparrowMessage
        if (message.type === 'candidate') best = message.solution
        self.postMessage({ type: 'message', id, message } satisfies SparrowReply)
      }, interrupt)
      resolve()
    }))
    .then(() => {
      if (!best) {
        self.postMessage({ type: 'error', id, message: 'sparrow found no feasible layout.' } satisfies SparrowReply)
        return
      }
      self.postMessage({ type: 'done', id, solution: best } satisfies SparrowReply)
    })
    .catch((reason: unknown) => {
      self.postMessage({ type: 'error', id, message: sparrowErrorMessage(reason) } satisfies SparrowReply)
    })
}
