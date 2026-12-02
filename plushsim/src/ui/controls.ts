import type { SimParams } from '../sim/solver'

export interface ControlHandlers {
  onParams: (params: SimParams) => void
  onSettle: () => void
  onReset: () => void
  onSeams: (visible: boolean) => void
}

export interface ControlSet {
  setStats: (text: string) => void
  setWarnings: (warnings: string[]) => void
}

interface SliderSpec {
  key: Exclude<keyof SimParams, never>
  label: string
  min: number
  max: number
  step: number
  hint: string
}

const SLIDERS: SliderSpec[] = [
  { key: 'stuffing', label: 'Stuffing', min: 0, max: 1, step: 0.01, hint: '0 = slack, 1 = as imported; the sewn pattern is the ceiling' },
  { key: 'seamPull', label: 'Seam pull', min: 0, max: 1, step: 0.01, hint: 'extra fabric gathered at each stitch' },
  { key: 'softness', label: 'Softness', min: 0, max: 1, step: 0.01, hint: 'low = crisp, high = saggy knit' },
  { key: 'gravity', label: 'Gravity', min: 0, max: 2, step: 0.01, hint: 'squash against the floor' },
]

export function createControls(container: HTMLElement, initial: SimParams, handlers: ControlHandlers): ControlSet {
  const params: SimParams = { ...initial }
  container.innerHTML = ''

  const title = document.createElement('h1')
  title.textContent = 'PlushSim'
  container.append(title)

  const subtitle = document.createElement('p')
  subtitle.className = 'subtitle'
  subtitle.textContent = 'Seam-aware stuffing preview'
  container.append(subtitle)

  for (const spec of SLIDERS) {
    const field = document.createElement('label')
    field.className = 'field'
    const row = document.createElement('span')
    row.className = 'field-row'
    const name = document.createElement('span')
    name.textContent = spec.label
    const value = document.createElement('output')
    value.textContent = params[spec.key].toFixed(2)
    row.append(name, value)

    const input = document.createElement('input')
    input.type = 'range'
    input.min = String(spec.min)
    input.max = String(spec.max)
    input.step = String(spec.step)
    input.value = String(params[spec.key])

    let scheduled = false
    input.addEventListener('input', () => {
      params[spec.key] = Number(input.value)
      value.textContent = params[spec.key].toFixed(2)
      if (scheduled) return
      scheduled = true
      requestAnimationFrame(() => { scheduled = false; handlers.onParams({ ...params }) })
    })

    const hint = document.createElement('span')
    hint.className = 'hint'
    hint.textContent = spec.hint
    field.append(row, input, hint)
    container.append(field)
  }

  const actions = document.createElement('div')
  actions.className = 'actions'
  const settle = document.createElement('button')
  settle.textContent = 'Settle'
  settle.addEventListener('click', () => handlers.onSettle())
  const reset = document.createElement('button')
  reset.textContent = 'Reset'
  reset.addEventListener('click', () => handlers.onReset())

  const seamsLabel = document.createElement('label')
  seamsLabel.className = 'toggle'
  const seams = document.createElement('input')
  seams.type = 'checkbox'
  seams.checked = true
  seams.addEventListener('change', () => handlers.onSeams(seams.checked))
  seamsLabel.append(seams, document.createTextNode(' Seam lines'))

  actions.append(settle, reset)
  container.append(actions, seamsLabel)

  const stats = document.createElement('p')
  stats.className = 'stats'
  stats.textContent = 'Load a model to begin.'
  const warnings = document.createElement('div')
  warnings.className = 'warnings'
  container.append(stats, warnings)

  return {
    setStats: (text) => { stats.textContent = text },
    setWarnings: (list) => {
      warnings.innerHTML = ''
      for (const message of list) {
        const item = document.createElement('p')
        item.textContent = message
        warnings.append(item)
      }
    },
  }
}
