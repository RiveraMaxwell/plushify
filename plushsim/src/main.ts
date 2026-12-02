import './style.css'
import { processObj } from './import/obj'
import { buildSimMesh } from './sim/build'
import { SimClient } from './sim/client'
import { DEFAULT_PARAMS, type SimParams } from './sim/solver'
import { PlushView } from './view/renderer'
import { createControls } from './ui/controls'

const viewport = document.querySelector<HTMLElement>('#viewport')!
const panel = document.querySelector<HTMLElement>('#panel')!
const status = document.querySelector<HTMLElement>('#status')!
const fileInput = document.querySelector<HTMLInputElement>('#file')!
const sampleButton = document.querySelector<HTMLButtonElement>('#sample')!

const view = new PlushView(viewport)
const params: SimParams = { ...DEFAULT_PARAMS }

let client: SimClient | undefined
let counts = { vertices: 0, triangles: 0, seams: 0 }
let stepMs = 0
let name = ''

function report(): void {
  if (!counts.triangles) return
  status.textContent = `${name} · ${counts.vertices.toLocaleString()} verts · ${counts.triangles.toLocaleString()} tris · ${counts.seams.toLocaleString()} seam segs · sim ${stepMs.toFixed(1)} ms/tick`
}

const controls = createControls(panel, params, {
  onParams: (next) => { Object.assign(params, next); client?.setParams(next) },
  onSettle: () => client?.settle(200),
  onReset: () => client?.reset(),
  onSeams: (visible) => view.setSeamsVisible(visible),
})

function loadModel(text: string, label: string): void {
  const started = performance.now()
  try {
    const { model, pieces } = processObj(text, { analyzePieces: false })
    const mesh = buildSimMesh(model)
    view.setMesh(model, pieces, mesh)
    client?.dispose()
    client = new SimClient((frame) => {
      stepMs = frame.ms
      view.updatePositions(frame.positions)
      report()
    }, (message) => {
      status.textContent = message
      controls.setWarnings([message])
    })
    client.init(mesh, params)
    counts = {
      vertices: model.vertices.length,
      triangles: model.faces.length,
      seams: mesh.boundary.reduce((sum, flag) => sum + flag, 0) + mesh.stitches.length / 2,
    }
    name = label
    controls.setWarnings(mesh.warnings)
    status.textContent = `${label} parsed in ${Math.round(performance.now() - started)} ms`
    report()
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'The model could not be read.'
    controls.setWarnings([error instanceof Error ? error.message : 'Unknown import error.'])
  }
}

async function loadFile(file: File): Promise<void> {
  status.textContent = `Reading ${file.name}…`
  loadModel(await file.text(), file.name)
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0]
  if (file) void loadFile(file)
  fileInput.value = ''
})

sampleButton.addEventListener('click', () => {
  status.textContent = 'Fetching sample…'
  fetch(`${import.meta.env.BASE_URL}samples/sample-plush.obj`)
    .then((response) => {
      if (!response.ok) throw new Error(`Sample unavailable (${response.status}).`)
      return response.text()
    })
    .then((text) => loadModel(text, 'sample-plush.obj'))
    .catch((error: unknown) => { status.textContent = error instanceof Error ? error.message : 'Sample unavailable.' })
})

window.addEventListener('dragover', (event) => event.preventDefault())
window.addEventListener('drop', (event) => {
  event.preventDefault()
  const file = event.dataTransfer?.files?.[0]
  if (file) void loadFile(file)
})

let lastTick = 0
setInterval(() => {
  if (!client) return
  const now = performance.now()
  if (now - lastTick < 1000 / 30) return
  lastTick = now
  client.step(1 / 30, 4)
}, 1000 / 60)