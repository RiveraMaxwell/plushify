import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { BufferGeometry, DoubleSide, Float32BufferAttribute } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { getProject, listProjects } from '../../persistence/database'
import { meshEdgeKey, type ProjectModel, type StudioDocument, type Vec3 } from '../../types/project'
import { fixtureNames, fixtureSource, type LabSource } from '../lab/labFixtures'
import { buildFaceTables } from './lab2GeometryInput'
import { measure } from './lab2Measurement'
import { calibrate, calibratedArea } from './lab2Calibration'
import { heatmapColorForValue, badColor, CHANNEL_VIEW } from './lab2Heatmap'
import type { CalibrationDefinition, ChannelId, FaceClass, GroupMode } from './lab2Types'

/**
 * Stretch lab 2 â€” a clean-slate experimental lab, deliberately empty.
 *
 * A SECOND lab, fully separate from `/lab` (Stretch lab 1). Lab 1 carries the stretch-heatmap work:
 * its metric (`labStretch.ts`), heatmap (`labColor.ts`), sizes, and the seam rebuilds it scores. None
 * of that is imported here â€” Lab 2 starts blank so a new experiment can be built without touching or
 * regressing Lab 1.
 *
 * Deliberately NOT present (add only if the experiment needs it):
 * - No stretch metric / heatmap (`labStretch`, `labColor`).
 * - No seam rebuild scoring (`rebuildFromSeams`, `reprojectAll`, `flattenComponent`).
 * - No fabric-impact panel.
 *
 * What it DOES wire (shared, experiment-neutral plumbing):
 * - Document loading (real `test_file/*.riverify` fixtures or saved projects), reusing `labFixtures`.
 * - A plain 3D mesh viewport so you can see what you loaded.
 * - In-memory only: nothing is persisted, and the Cutter is untouched.
 */
export function Lab2() {
  const [sources, setSources] = useState<LabSource[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState('')
  const [document, setDocument] = useState<StudioDocument | undefined>()
  const [channel, setChannel] = useState<ChannelId>('area')
  const [groupMode, setGroupMode] = useState<GroupMode>('piece')
  // Default to per-group calibration: imported plush UVs are laid out at arbitrary per-island
  // scale (texture packing), so raw area ratios are dominated by chart layout, not stretch.
  const [calibDef, setCalibDef] = useState<CalibrationDefinition>('per-group-scale')
  const [showHeatmap, setShowHeatmap] = useState(true)
  // Calibration view: 'raw' shows unnormalized channel values, 'calibrated' shows per-group-normalized.
  // Both read the same stored measurement; only the display divides by the group scale (Phase 5 firewall).
  const [view, setView] = useState<'calibrated' | 'raw'>('calibrated')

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

  const reference = useMemo(() => ({
    kind: 'uv-chart' as const,
    id: `uv:${selectedId}`,
    basis: 'uv-chart' as const,
    calibration: calibDef === 'none' ? 'none' as const : 'similarity' as const,
  }), [selectedId, calibDef])

  const tables = useMemo(() => (model ? buildFaceTables(model, groupMode) : undefined), [model, groupMode])
  const measurements = useMemo(() => (tables && reference ? measure(tables, reference) : undefined), [tables, reference])
  const calibration = useMemo(() => (tables && measurements ? calibrate(tables, measurements, calibDef) : undefined), [tables, measurements, calibDef])
  const calibratedAreaValues = useMemo(() => (tables && measurements && calibration ? calibratedArea(tables, measurements, calibration) : undefined), [tables, measurements, calibration])

  // Which values drive the display. Calibration only applies to the area channel; other channels
  // are shape ratios already scale-invariant in dimensionless form. The toggle is display-only:
  // measurements.channels holds the raw values and is never rewritten (Phase 5 firewall).
  const channelValues = useMemo(() => {
    if (!measurements) return undefined
    if (channel === 'area' && calibDef === 'per-group-scale' && view === 'calibrated' && calibratedAreaValues) return calibratedAreaValues
    return measurements.channels[channel].values
  }, [measurements, channel, calibDef, view, calibratedAreaValues])

  // Per-island scale factors (group median area ratio). Surfaced so the calibration effect is
  // legible on screen: an island whose scale differs from 1 is laid out at a different chart
  // density, which is exactly the UV-layout noise the calibration removes.
  const islandScales = useMemo(() => {
    if (!calibration || calibration.mode !== 'per-group-scale' || !model) return []
    return [...calibration.scales.entries()]
      .map(([key, scale]) => ({ key, scale }))
      .sort((left, right) => right.scale - left.scale)
  }, [calibration, model])

  const coverage = measurements?.coverage

  return <main className="workspace lab lab2">
    <header className="lab-head">
      <Link className="lab-back" to="/">â† Projects</Link>
      <h1>Stretch lab 2</h1>
      <label>Document <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
        {(['test_file', 'Saved'] as const).map((group) => {
          const rows = sources.filter((source) => source.group === group)
          return rows.length ? <optgroup key={group} label={group === 'test_file' ? 'test_file (.riverify)' : 'Saved projects'}>
            {rows.map((source) => <option key={source.id} value={source.id}>{source.name}</option>)}
          </optgroup> : null
        })}
      </select></label>
      <label>Channel <select value={channel} onChange={(event) => setChannel(event.target.value as ChannelId)}>
        {Object.keys(CHANNEL_VIEW).map((id) => <option key={id} value={id}>{CHANNEL_VIEW[id as ChannelId].label}</option>)}
      </select></label>
      <label>Group <select value={groupMode} onChange={(event) => setGroupMode(event.target.value as GroupMode)}>
        <option value="piece">Piece (UV islands)</option>
        <option value="component">Component (cut graph)</option>
      </select></label>
      <label>Calibration <select value={calibDef} onChange={(event) => setCalibDef(event.target.value as CalibrationDefinition)}>
        <option value="none">None</option>
        <option value="per-group-scale">Per-group scale</option>
      </select></label>
      <label>View <select value={view} onChange={(event) => setView(event.target.value as 'calibrated' | 'raw')}>
        <option value="calibrated">Calibrated</option>
        <option value="raw">Raw</option>
      </select></label>
      <label><input type="checkbox" checked={showHeatmap} onChange={(event) => setShowHeatmap(event.target.checked)} /> Heatmap</label>
    </header>
    {error && <div className="error" role="alert">{error}</div>}
    {!model && <p className="lab-empty">Loading documentâ€¦</p>}
    {model && <div className="lab-cut">
      <div className="lab-stage">
        <div className="lab-pane lab-pane-3d">
          <span className="lab-pane-label">3D mesh</span>
          <Lab2Viewport model={model} channel={channel} showHeatmap={showHeatmap} values={channelValues} flags={measurements?.flags} />
        </div>
      </div>
    </div>}
    {measurements && coverage && <div className="lab-note" style={{ textAlign: 'left' }}>
      <strong>Prototype â€” Mode A (UV-calibrated)</strong><br />
      Faces: {measurements.faceCount} Â· measurable: {coverage.measurable} Â· flagged: {coverage.flagged} ({Object.entries(flagCounts(measurements.flags)).filter(([, count]) => count > 0).map(([cls, count]) => `${cls}: ${count}`).join(', ') || 'none'})<br />
      Channel: {channel} ({CHANNEL_VIEW[channel].kind}) Â· range shown: [{CHANNEL_VIEW[channel].min}, {CHANNEL_VIEW[channel].max}]<br />
      Calibration: {calibration?.definitionId ?? 'none'} ({calibration?.mode ?? 'none'})<br />
      Reference: {reference.kind} / {reference.id}
    {islandScales.length > 0 && <div className="lab-note" style={{ textAlign: 'left' }}>
      <strong>Per-island scale (group median area ratio)</strong> — the UV-layout noise calibration removes:<br />
      {islandScales.map(({ key, scale }) => (
        <span key={key} style={{ marginRight: '0.75em', whiteSpace: 'nowrap' }}>
          piece {key}: ×{scale.toFixed(2)}
        </span>
      ))}
      <br />
      <em>Scale ≠ 1 means that island sits at a different chart density — raw mode shows this as
      patchwork; calibrated mode normalizes each island by its own median. Toggle View to compare.</em>
    </div>}

    </div>}
    {measurements && <p className="lab-note">
      Prototype â€” per-face, per-triangle Jacobian C = Jáµ€ J (Mode A only). Channels: area, length, angle, directional, shear. No combined score (spec section 6.6). Display-only heatmap; calibration is per-group median scale and never rewrites stored values. In-memory â€” nothing saved.
    </p>}
    <p className="lab-note">
      Stretch lab 2 is a <strong>separate, empty lab</strong> â€” it loads a document and shows the mesh,
      and nothing else yet. It shares no stretch code with Stretch lab 1 (<code>/lab</code>) so
      experiments here cannot regress the stretch-heatmap work. In-memory â€” nothing is saved.
    </p>
  </main>
}

/** A minimal, standalone mesh viewport. No heatmap, no seam overlays â€” add only what the experiment needs. */
function Lab2Viewport({ model, channel, showHeatmap, values, flags }: {
  model: ProjectModel
  channel: ChannelId
  showHeatmap: boolean
  values?: number[]
  flags?: FaceClass[]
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

  // Heatmap display: per-face color attribute (Lab.tsx precedent), gated on showHeatmap + channel.
  const colors = useMemo(() => {
    if (!showHeatmap || !values || !flags) return undefined
    const out: number[] = []
    const view = CHANNEL_VIEW[channel]
    model.faces.forEach((_, faceId) => {
      const color = flags[faceId] !== 'measurable' ? badColor() : heatmapColorForValue(values[faceId], view.min, view.max)
      out.push(color.r, color.g, color.b)
    })
    return new Float32BufferAttribute(out, 3)
  }, [model, showHeatmap, values, flags, channel])

  useEffect(() => {
    if (colors) geometry.setAttribute('color', colors)
    else geometry.deleteAttribute('color')
  }, [geometry, colors])

  const handleMove = (event: ThreeEvent<PointerEvent>) => {
    const faceId = Math.floor(event.faceIndex ?? 0)
    setHoverFace(model.faces[faceId] ? faceId : undefined)
  }

  return <div className="lab-viewport">
    <div className="lab-hint">{hoverFace !== undefined ? `face ${hoverFace} Â· ` : ''}{model.faces.length} faces Â· {model.vertices.length} vertices</div>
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

/** Count faces by classification for the diagnostics readout. */
function flagCounts(flags: FaceClass[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const flag of flags) counts[flag] = (counts[flag] ?? 0) + 1
  return counts
}

