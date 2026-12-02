import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { BufferGeometry, DoubleSide, Float32BufferAttribute } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { getProject, listProjects } from '../../persistence/database'
import { meshEdgeKey, type ProjectModel, type StudioDocument, type Vec3 } from '../../types/project'
import { fixtureNames, fixtureSource, type LabSource } from '../lab/labFixtures'
import { calculateLab3Stretch } from './lab3Stretch'
import { lab3Color, defaultRange, type Lab3ColorRange } from './lab3Color'

/**
 * Stretch lab 3 — a self-contained stretch-heatmap experiment.
 *
 * A THIRD lab, fully separate from `/lab` (Stretch lab 1) and `/lab2` (Stretch lab 2). It shares no
 * stretch code with either: nothing from `features/lab/` or `features/lab2/` is imported here beyond
 * the neutral `labFixtures` loader, so an experiment in this folder can be built, thrown away, or
 * iterated on without ever touching or regressing Lab 1 or Lab 2.
 *
 * What it wires:
 * - Document loading (real `test_file/*.riverify` fixtures or saved projects), reusing `labFixtures`.
 * - A stretch heatmap (`lab3Stretch` + `lab3Color`): per-face principal-stretch metric, normalized
 *   green→red gradient driven by a per-document range (autoscaled, user-overridable).
 * - A standalone 3D mesh viewport with the heatmap rendered as a per-face vertex-color attribute.
 * - In-memory only: nothing is persisted, and the Cutter is untouched.
 */
export function Lab3() {
  const [sources, setSources] = useState<LabSource[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState('')
  const [document, setDocument] = useState<StudioDocument | undefined>()
  const [showHeatmap, setShowHeatmap] = useState(true)
  const [range, setRange] = useState<Lab3ColorRange>({ min: 1, max: 2 })

  useEffect(() => {
    let cancelled = false
    Promise.all([fixtureNames(), listProjects().catch(() => [])])
      .then(([fixtures, saved]) => {
        if (cancelled) return
        const rows = [...fixtures.map(fixtureSource), ...saved.map((project) => ({
          id: project.id, name: project.name, group: 'Saved' as const,
          load: async () => {
            const loaded = await getProject(project.id)
            if (!loaded) throw new Error('No longer saved in this browser.')
            return loaded
          },
        }))]
        setSources(rows)
        setSelectedId((current) => current || rows[0]?.id || '')
      })
      .catch(() => { if (!cancelled) setError('Could not list documents.') })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    const source = sources.find((candidate) => candidate.id === selectedId)
    if (!source) return
    let cancelled = false
    setError('')
    source.load()
      .then((loaded) => { if (!cancelled) setDocument(loaded) })
      .catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load that document.') })
    return () => { cancelled = true }
  }, [sources, selectedId])

  const model = document?.sourceMesh?.model
  const stretch = useMemo(() => (model ? calculateLab3Stretch(model) : undefined), [model])

  // Autoscale the display range from the loaded mesh's stretch distribution (90th percentile as red
  // ceiling) so outliers don't redden everything. User min/max inputs below override this.
  useEffect(() => {
    if (!stretch) return
    setRange(defaultRange(stretch.perFace))
  }, [stretch])

  return <main className="workspace lab lab3">
    <header className="lab-head">
      <Link className="lab-back" to="/">← Projects</Link>
      <h1>Stretch lab 3</h1>
      <label>Heatmap <input type="checkbox" checked={showHeatmap} onChange={(event) => setShowHeatmap(event.target.checked)} /></label>
      <label>Range min <input type="number" value={range.min} step="0.1" min="1" onChange={(event) => setRange({ ...range, min: Number(event.target.value) })} /></label>
      <label>Range max <input type="number" value={range.max} step="0.1" onChange={(event) => setRange({ ...range, max: Number(event.target.value) })} /></label>
      <label>Document <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
        {(['test_file', 'Saved'] as const).map((group) => {
          const rows = sources.filter((source) => source.group === group)
          return rows.length ? <optgroup key={group} label={group === 'test_file' ? 'test_file (.riverify)' : 'Saved projects'}>
            {rows.map((source) => <option key={source.id} value={source.id}>{source.name}</option>)}
          </optgroup> : null
        })}
      </select></label>
    </header>
    {error && <div className="error" role="alert">{error}</div>}
    {!model && <p className="lab-empty">Loading document…</p>}
    {model && <div className="lab-cut">
      <div className="lab-stage">
        <div className="lab-pane lab-pane-3d">
          <span className="lab-pane-label">3D mesh</span>
          <Lab3Viewport model={model} showHeatmap={showHeatmap} values={stretch?.perFace} range={range} />
        </div>
      </div>
    </div>}
    {stretch && <p className="lab-note">
      faces: {stretch.faceCount} · measurable: {stretch.measurable} · area-weighted RMS stretch: {Number.isFinite(stretch.score) ? stretch.score.toFixed(3) : '∞'} · worst face: {stretch.worstFace}
    </p>}
    <p className="lab-note">
      Stretch lab 3 measures per-face stretch as <code>max(s1, 1/s2)</code> from <code>C = Jᵀ J</code>
      (principal stretches of the 3D-vs-UV deformation gradient) — the same local metric Blender's UV
      stretch view uses. Color range autoscales per document. In-memory — nothing is saved. It shares
      no stretch code with Stretch lab 1 (<code>/lab</code>) or Stretch lab 2 (<code>/lab2</code>).
    </p>
  </main>
}

/** Standalone mesh viewport with per-face heatmap vertex colors. */
function Lab3Viewport({ model, showHeatmap, values, range }: {
  model: ProjectModel
  showHeatmap: boolean
  values?: number[]
  range: Lab3ColorRange
}) {
  const [hoverFace, setHoverFace] = useState<number>()
  const geometry = useMemo(() => {
    const positions: number[] = []
    model.faces.forEach((face) => {
      for (const corner of [0, 1, 2]) {
        const vertex = model.vertices[face.vertices[corner]]
        positions.push(vertex[0], vertex[1], vertex[2])
      }
    })
    const built = new BufferGeometry()
    built.setAttribute('position', new Float32BufferAttribute(positions, 3))
    built.computeVertexNormals()
    return built
  }, [model])
  const edges = useMemo(() => {
    const positions: number[] = []
    const seen = new Set<string>()
    model.faces.forEach((face) => face.vertices.forEach((vertexId, slot) => {
      const next = face.vertices[(slot + 1) % 3], key = meshEdgeKey(vertexId, next)
      if (seen.has(key)) return
      seen.add(key)
      positions.push(...(model.vertices[vertexId] as Vec3), ...(model.vertices[next] as Vec3))
    }))
    const built = new BufferGeometry()
    built.setAttribute('position', new Float32BufferAttribute(positions, 3))
    return built
  }, [model])

  useEffect(() => () => { geometry.dispose(); edges.dispose() }, [geometry, edges])

  const colors = useMemo(() => {
    if (!showHeatmap || !values) return undefined
    const out: number[] = []
    model.faces.forEach((_, faceId) => {
      const color = lab3Color(values[faceId] ?? 0, range)
      out.push(color.r, color.g, color.b)
    })
    return new Float32BufferAttribute(out, 3)
  }, [model, showHeatmap, values, range])

  useEffect(() => {
    if (colors) geometry.setAttribute('color', colors)
    else geometry.deleteAttribute('color')
  }, [geometry, colors])

  const handleMove = (event: ThreeEvent<PointerEvent>) => {
    const faceId = Math.floor(event.faceIndex ?? 0)
    setHoverFace(model.faces[faceId] ? faceId : undefined)
  }

  return <div className="lab-viewport">
    <div className="lab-hint">{hoverFace !== undefined ? `face ${hoverFace} · ` : ''}{model.faces.length} faces · {model.vertices.length} vertices</div>
    <Canvas dpr={[1, 2]} camera={{ position: [1.7, 1.2, 1.7], fov: 42 }}>
      <color attach="background" args={['#050807']} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[3, 5, 4]} intensity={3.4} />
      <directionalLight position={[-3, 1, -2]} intensity={1.2} />
      <mesh geometry={geometry} onPointerMove={handleMove}>
        <meshStandardMaterial color="#c9c9c9" side={DoubleSide} vertexColors={showHeatmap && !!values} />
      </mesh>
      <lineSegments geometry={edges} renderOrder={3}><lineBasicMaterial color="#7a8a85" transparent opacity={0.55} depthWrite={false} /></lineSegments>
      <OrbitControls enablePan />
    </Canvas>
  </div>
}