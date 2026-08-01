import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { Environment, Html, OrbitControls } from '@react-three/drei'
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, MOUSE, Quaternion, ShapeGeometry, SRGBColorSpace, Vector3 } from 'three'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useProjects } from './hooks/useProjects'
import { useImportDrafts } from './hooks/useImportDrafts'
import { saveProject } from './persistence/database'
import { PROJECT_MIME_TYPE, projectFileName } from './persistence/projectImport'
import { archiveSummary, createProjectArchive, ownedBuffer, parseProjectData } from './persistence/stitchformArchive'
import { meshEdgeKey, representativePieceId, type CoordinateFrame, type FabricColor, type MarkingAsset, type PatternMarking, type PatternPiece, type ProjectModel, type StudioDocument, type Vec2, type Vec3 } from './types/project'
import { getModelFrame, getPieceFrame } from './features/preview/modelFrame'
import { dimensionsFromFrameScale } from './features/size/sizeMath'
import { HumanReference } from './features/size/HumanReference'
import { createComparisonLayout } from './features/size/comparisonLayout'
import { displaySize, fromCentimeters, toCentimeters, unitLabel, type SizeUnit } from './features/size/sizeUnits'
import { createPrintLayout } from './features/print/printLayout'
import { modelIntersectionPoint } from './geometry/edgePicking'
import { nearestFaceVertex } from './geometry/seamPath'
import { LoadingScreen } from './features/loading/LoadingScreen'
import { PreparationWorkspace } from './features/preparation/PreparationWorkspace'
import { Header } from './features/layout/Header'
import { WorkbenchLayout } from './features/workbench/WorkbenchLayout'
import { toolForOldView, workspaceTool, type WorkspaceToolId } from './features/workbench/toolRegistry'
import { InspectorHost, ViewportHost } from './features/workbench/ToolHosts'
import { DocumentToolInspector, DocumentToolViewport } from './features/workbench/tools/DocumentTool'
import { ProductionToolViewport } from './features/workbench/tools/ProductionTool'
import { MaterialsToolInspector } from './features/workbench/tools/MaterialsTool'
import { DecorationToolInspector, DecorationToolWorkspace } from './features/workbench/tools/DecorationTool'
import { useDecorationToolController } from './features/workbench/tools/useDecorationToolController'
import { CalibrationToolInspector, CalibrationToolViewport, type CalibrationPreviewProps } from './features/workbench/tools/CalibrationTool'
import { useCalibrationToolController } from './features/workbench/tools/useCalibrationToolController'
import { CutToolInspector, CutToolViewport, CutToolWorkspace } from './features/workbench/tools/CutTool'
import { PiecesToolInspector, PiecesToolViewport } from './features/workbench/tools/PiecesTool'
import { piecesPatternLayout } from './features/workbench/tools/piecesPatternLayout'
import { usePiecesToolController, type PieceFocusRequest } from './features/workbench/tools/usePiecesToolController'
import { useCutToolController } from './features/workbench/tools/useCutToolController'
import { useDocumentSession } from './hooks/useDocumentSession'
import './App.css'

type CameraView = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'
type CameraCommand = { id: number; view?: CameraView; target?: Vec3; direction?: Vec3; distance?: number }
type GizmoAxis = { view: CameraView; label: string; color: string; x: number; y: number; depth: number; positive: boolean }
type HeatmapMode = 'overall' | 'stretch' | 'compression' | 'shape'
type StretchDiagnostics = import('./geometry/obj').ImportDiagnostics['stretch']
type PieceInfoMode = 'id' | 'name'

const CAMERA_DIRECTIONS: Record<CameraView, Vec3> = {
  front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0], top: [0, 1, 0], bottom: [0, -1, 0],
}

const GIZMO_AXES: Array<Omit<GizmoAxis, 'x' | 'y' | 'depth'> & { direction: Vec3 }> = [
  { view: 'right', label: 'X', color: '#e84b5f', direction: [1, 0, 0], positive: true },
  { view: 'left', label: 'X', color: '#e84b5f', direction: [-1, 0, 0], positive: false },
  { view: 'top', label: 'Y', color: '#83c22b', direction: [0, 1, 0], positive: true },
  { view: 'bottom', label: 'Y', color: '#83c22b', direction: [0, -1, 0], positive: false },
  { view: 'front', label: 'Z', color: '#4b91db', direction: [0, 0, 1], positive: true },
  { view: 'back', label: 'Z', color: '#4b91db', direction: [0, 0, -1], positive: false },
]

function cameraGizmoAxes(rotation: Quaternion): GizmoAxis[] {
  const inverse = rotation.clone().invert()
  return GIZMO_AXES.map(({ direction, ...axis }) => {
    const projected = new Vector3(...direction).applyQuaternion(inverse)
    return { ...axis, x: projected.x, y: -projected.y, depth: projected.z }
  })
}

function NavigationGizmo({ axes, onChoose }: { axes: GizmoAxis[]; onChoose: (view: CameraView) => void }) {
  const center = 52
  const reach = 34
  const ordered = [...axes].sort((a, b) => a.depth - b.depth)
  const vectors = Object.fromEntries(axes.filter((axis) => axis.positive).map((axis) => [axis.label, axis])) as Record<'X' | 'Y' | 'Z', GizmoAxis>
  const cubeFaces = [
    { view: 'right' as CameraView, vertices: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]] },
    { view: 'left' as CameraView, vertices: [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]] },
    { view: 'top' as CameraView, vertices: [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]] },
    { view: 'bottom' as CameraView, vertices: [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]] },
    { view: 'front' as CameraView, vertices: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
    { view: 'back' as CameraView, vertices: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
  ].map((face) => {
    const points = face.vertices.map(([x, y, z]) => ({ x: center + (x * vectors.X.x + y * vectors.Y.x + z * vectors.Z.x) * 7, y: center + (x * vectors.X.y + y * vectors.Y.y + z * vectors.Z.y) * 7, depth: x * vectors.X.depth + y * vectors.Y.depth + z * vectors.Z.depth }))
    return { ...face, points: points.map((point) => `${point.x},${point.y}`).join(' '), depth: points.reduce((sum, point) => sum + point.depth, 0) / points.length }
  }).sort((a, b) => a.depth - b.depth)
  return <div className="navigation-gizmo" aria-label="Navigation gizmo">
    <svg viewBox="0 0 104 104">
      {axes.filter((axis) => axis.positive).map((axis) => <line key={axis.view} x1={center} y1={center} x2={center + axis.x * reach} y2={center + axis.y * reach} stroke={axis.color} opacity={.78} />)}
      <g className="gizmo-cube">
        {cubeFaces.map((face) => <polygon key={face.view} points={face.points} role="button" tabIndex={0} aria-label={`${face.view} view`} data-view={face.view} onClick={() => onChoose(face.view)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onChoose(face.view) }}><title>{`${face.view[0].toUpperCase()}${face.view.slice(1)} view`}</title></polygon>)}
      </g>
    </svg>
    {ordered.map((axis) => {
      const size = Math.round(16 + Math.max(-1, Math.min(1, axis.depth)) * 2)
      return <button key={axis.view} className={axis.positive ? 'gizmo-axis positive' : 'gizmo-axis negative'} style={{ left: center + axis.x * reach, top: center + axis.y * reach, width: size, height: size, borderColor: axis.color, backgroundColor: axis.positive ? axis.color : undefined }} type="button" aria-label={`${axis.view} view`} title={`${axis.view[0].toUpperCase()}${axis.view.slice(1)} view`} onClick={() => onChoose(axis.view)}>{axis.positive ? axis.label : ''}</button>
    })}
  </div>
}

function Model({ model, pattern, fabrics, markingAssets = [], markings = [], selectedPieceId, blinkingPieceId, blinkOn, pieceInfoMode, qualityValues, seamEdges, pathStartVertex, pathPreviewEdges, pathPreviewRemove, neutralColor, onChoosePathVertex, onHoverPathVertex, onSelect, onSurfaceClick, onSurfaceMove, onQualityHover }: { model: ProjectModel; pattern?: PatternPiece[]; fabrics?: FabricColor[]; markingAssets?: MarkingAsset[]; markings?: PatternMarking[]; selectedPieceId?: number; blinkingPieceId?: number; blinkOn?: boolean; pieceInfoMode?: PieceInfoMode; qualityValues?: number[]; seamEdges?: string[]; pathStartVertex?: number; pathPreviewEdges?: string[]; pathPreviewRemove?: boolean; neutralColor?: string; onChoosePathVertex?: (vertexId: number) => void; onHoverPathVertex?: (vertexId?: number) => void; onSelect?: (id: number) => void; onSurfaceClick?: (pieceId: number, uv: Vec2, position: Vec3) => void; onSurfaceMove?: (pieceId: number, uv: Vec2, position: Vec3) => void; onQualityHover?: (faceId?: number) => void }) {
  const geometry = useMemo(() => {
    const positions = model.faces.flatMap((face) => face.vertices.flatMap((id) => model.vertices[id]))
    const built = new BufferGeometry()
    built.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    built.setAttribute('uv', new BufferAttribute(new Float32Array(model.faces.flatMap((face) => face.uvs.flatMap((id) => model.uvs[id]))), 2))
    built.computeVertexNormals()
    return built
  }, [model])
  useEffect(() => () => geometry.dispose(), [geometry])
  const fabricSignature = pattern
    ? pattern.map((piece) => `${piece.id}:${fabrics?.find((fabric) => fabric.id === piece.colorId)?.value ?? ''}`).join('|')
    : fabrics?.[0]?.value ?? ''
  const fabricValues = useMemo(() => new Map(fabricSignature.split('|').flatMap((entry) => {
    const separator = entry.indexOf(':')
    return separator < 0 ? [] : [[Number(entry.slice(0, separator)), entry.slice(separator + 1)] as const]
  })), [fabricSignature])
  const colors = useMemo(() => new Float32Array(model.faces.flatMap((face, faceId) => {
    if (qualityValues) {
      const quality = qualityValues[faceId] ?? 0
      const color = heatmapColor(quality)
      return [color.r, color.g, color.b, color.r, color.g, color.b, color.r, color.g, color.b]
    }
    const resolvedId = pattern ? representativePieceId(pattern, face.pieceId) : face.pieceId
    const value = (blinkOn && resolvedId === blinkingPieceId ? '#fff2a6' : neutralColor ?? fabricValues.get(resolvedId) ?? fabricSignature) || '#de543b'
    const fabricColor = new Color(value)
    const color = resolvedId === selectedPieceId ? [1, 0.74, 0.28] : [fabricColor.r, fabricColor.g, fabricColor.b]
    return [...color, ...color, ...color]
  })), [blinkOn, blinkingPieceId, fabricSignature, fabricValues, model, neutralColor, pattern, qualityValues, selectedPieceId])
  const colorAttribute = useMemo(() => new BufferAttribute(colors, 3), [colors])
  geometry.setAttribute('color', colorAttribute)
  const seamGeometry = useMemo(() => createSeamGeometry(model, pattern, selectedPieceId), [model, pattern, selectedPieceId])
  const editableEdges = useMemo(() => createEditableEdgeGeometries(model, new Set(seamEdges)), [model, seamEdges])
  const pathPreview = useMemo(() => createEdgeKeysGeometry(model, pathPreviewEdges ?? []), [model, pathPreviewEdges])
  const edgeColor = darkenHexColor(neutralColor ?? fabrics?.[0]?.value ?? '#de543b', .4)
  useEffect(() => () => { seamGeometry.regular.dispose(); seamGeometry.selected.dispose() }, [seamGeometry])
  useEffect(() => () => { editableEdges.regular.dispose(); editableEdges.seams.dispose() }, [editableEdges])
  useEffect(() => () => pathPreview.dispose(), [pathPreview])
  const markingTexture = useMarkingTexture(markingAssets, markings)
  const pieceLabels = useMemo(() => pieceInfoMode && pattern ? pattern.flatMap((piece) => {
    const vertexIds = [...new Set(piece.faceIds.flatMap((faceId) => model.faces[faceId]?.vertices ?? []))]
    if (!vertexIds.length) return []
    const center = [0, 1, 2].map((axis) => vertexIds.reduce((sum, vertexId) => sum + model.vertices[vertexId][axis], 0) / vertexIds.length) as Vec3
    return [{ id: piece.id, text: pieceInfoMode === 'id' ? `#${piece.displayId}` : piece.name, center }]
  }) : [], [model, pattern, pieceInfoMode])
  return <group>
    <mesh geometry={geometry} onPointerOut={() => { onHoverPathVertex?.(); onQualityHover?.() }} onPointerMove={(event) => { const faceId = Math.floor(event.faceIndex ?? 0); const face = model.faces[faceId]; if (!face) return; const localPoint = modelIntersectionPoint(event.object, event.point); onQualityHover?.(faceId); if (onChoosePathVertex) onHoverPathVertex?.(nearestFaceVertex(model, face, localPoint)); if (onSurfaceMove && event.uv) onSurfaceMove(face.pieceId, [event.uv.x, event.uv.y], event.point.toArray() as Vec3) }} onClick={(event) => { if (event.button !== 0 || event.delta > 4) return; event.stopPropagation(); const face = model.faces[Math.floor((event.faceIndex ?? 0))]; if (!face) return; const localPoint = modelIntersectionPoint(event.object, event.point); if (onChoosePathVertex) { onChoosePathVertex(nearestFaceVertex(model, face, localPoint)); return } const pieceId = pattern ? representativePieceId(pattern, face.pieceId) : face.pieceId; if (onSurfaceClick && event.uv) onSurfaceClick(face.pieceId, [event.uv.x, event.uv.y], event.point.toArray() as Vec3); else onSelect?.(pieceId) }}>
      {qualityValues ? <meshBasicMaterial vertexColors side={DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} /> : <meshStandardMaterial vertexColors roughness={0.78} side={DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />}
    </mesh>
    {!seamEdges && <><lineSegments geometry={seamGeometry.regular} renderOrder={2}><lineBasicMaterial color="#72b8aa" transparent opacity={0.78} depthWrite={false} toneMapped={false} /></lineSegments><lineSegments geometry={seamGeometry.selected} renderOrder={3}><lineBasicMaterial color="#ffd869" depthWrite={false} toneMapped={false} /></lineSegments></>}
    {seamEdges && <><lineSegments geometry={editableEdges.regular} renderOrder={3}><lineBasicMaterial color={edgeColor} transparent opacity={.72} depthWrite={false} toneMapped={false} /></lineSegments><lineSegments geometry={editableEdges.seams} renderOrder={4}><lineBasicMaterial color="#ff7b57" depthWrite={false} toneMapped={false} /></lineSegments></>}
    {pathStartVertex !== undefined && <mesh position={model.vertices[pathStartVertex]} renderOrder={7} raycast={() => null}><sphereGeometry args={[.005, 10, 10]} /><meshBasicMaterial color={edgeColor} depthTest={false} toneMapped={false} /></mesh>}
    {pathPreviewEdges?.length && <lineSegments geometry={pathPreview} renderOrder={6}><lineBasicMaterial color={pathPreviewRemove ? '#73d7ff' : edgeColor} depthTest={false} depthWrite={false} toneMapped={false} /></lineSegments>}
    {markingTexture && <mesh geometry={geometry} renderOrder={1} raycast={() => null}><meshStandardMaterial map={markingTexture} transparent alphaTest={.02} roughness={.72} side={DoubleSide} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} /></mesh>}
    {pieceLabels.map((label) => <Html key={label.id} position={label.center} center><span className={`piece-info-label ${pieceInfoMode}`}>{label.text}</span></Html>)}
  </group>
}

function heatmapColor(value: number): Color {
  if (!Number.isFinite(value)) return new Color('#f04fc4')
  if (value <= .05) return new Color('#287f68').lerp(new Color('#62b790'), value / .05)
  if (value <= .15) return new Color('#62b790').lerp(new Color('#e5c15c'), (value - .05) / .1)
  if (value <= .3) return new Color('#e5c15c').lerp(new Color('#ee884f'), (value - .15) / .15)
  return new Color('#ee884f').lerp(new Color('#d9363e'), Math.min(1, (value - .3) / .7))
}

function darkenHexColor(value: string, amount: number): string {
  return `#${new Color(value).multiplyScalar(1 - amount).getHexString()}`
}

function createEditableEdgeGeometries(model: ProjectModel, selected: Set<string>) {
  const regular: number[] = [], seams: number[] = [], seen = new Set<string>()
  model.faces.forEach((face) => face.vertices.forEach((vertexId, edge) => {
    const nextId = face.vertices[(edge + 1) % 3], key = meshEdgeKey(vertexId, nextId)
    if (seen.has(key)) return
    seen.add(key)
    const positions = selected.has(key) ? seams : regular
    positions.push(...model.vertices[vertexId], ...model.vertices[nextId])
  }))
  const build = (positions: number[]) => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    return geometry
  }
  return { regular: build(regular), seams: build(seams) }
}

function createEdgeKeysGeometry(model: ProjectModel, keys: string[]) {
  const positions = keys.flatMap((key) => {
    const [a, b] = key.split(':').map(Number)
    return model.vertices[a] && model.vertices[b] ? [...model.vertices[a], ...model.vertices[b]] : []
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  return geometry
}

function createSeamGeometry(model: ProjectModel, pattern?: PatternPiece[], selectedPieceId?: number) {
  const regular: number[] = []
  const selected: number[] = []
  model.faces.forEach((face) => {
    for (let edge = 0; edge < 3; edge++) {
      if ((face.seamMask & (1 << edge)) === 0) continue
      const target = (pattern ? representativePieceId(pattern, face.pieceId) : face.pieceId) === selectedPieceId ? selected : regular
      target.push(...model.vertices[face.vertices[edge]], ...model.vertices[face.vertices[(edge + 1) % 3]])
    }
  })
  const build = (positions: number[]) => {
    const result = new BufferGeometry()
    result.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    return result
  }
  return { regular: build(regular), selected: build(selected) }
}

function CameraRig({ autoRotate, enablePan, closeZoom = 1, command, frame, onInterrupt, onCameraChange }: { autoRotate: boolean; enablePan: boolean; closeZoom?: number; command?: CameraCommand; frame: ReturnType<typeof getModelFrame>; onInterrupt: () => void; onCameraChange: (axes: GizmoAxis[]) => void }) {
  const controls = useRef<React.ElementRef<typeof OrbitControls>>(null)
  const camera = useThree((state) => state.camera)
  const invalidate = useThree((state) => state.invalidate)
  const initialized = useRef(false)
  const transition = useRef<{ active: boolean; started: number; fromPosition: Vector3; toPosition: Vector3; fromTarget: Vector3; toTarget: Vector3 }>({ active: false, started: 0, fromPosition: new Vector3(), toPosition: new Vector3(), fromTarget: new Vector3(), toTarget: new Vector3() })

  useEffect(() => {
    const orbit = controls.current
    if (!orbit) return
    const target = command?.target ?? frame.center
    const direction: Vec3 = command?.direction ?? (command?.view ? CAMERA_DIRECTIONS[command.view] : [1, 0.65, 1])
    const length = Math.hypot(...direction)
    const distance = command?.distance ?? frame.radius / Math.sin(21 * Math.PI / 180) * 1.2
    const destination = new Vector3(...target.map((value, axis) => value + direction[axis] / length * distance) as Vec3)
    camera.near = Math.max(distance / 100, 0.001)
    camera.far = distance * 100
    camera.updateProjectionMatrix()
    if (!initialized.current) {
      initialized.current = true
      camera.position.copy(destination)
      orbit.target.set(...target)
      orbit.update()
      onCameraChange(cameraGizmoAxes(camera.quaternion))
      return
    }
    transition.current = {
      active: true,
      started: performance.now(),
      fromPosition: camera.position.clone(),
      toPosition: destination,
      fromTarget: orbit.target.clone(),
      toTarget: new Vector3(...target),
    }
    invalidate()
  }, [camera, command, frame, invalidate, onCameraChange])

  useFrame(() => {
    const orbit = controls.current, movement = transition.current
    if (!orbit || !movement.active) return
    const progress = Math.min(1, (performance.now() - movement.started) / 850)
    const eased = progress < .5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2
    camera.position.lerpVectors(movement.fromPosition, movement.toPosition, eased)
    orbit.target.lerpVectors(movement.fromTarget, movement.toTarget, eased)
    orbit.update()
    onCameraChange(cameraGizmoAxes(camera.quaternion))
    movement.active = progress < 1
    if (movement.active) invalidate()
  })

  return <OrbitControls ref={controls} makeDefault enablePan={enablePan} mouseButtons={{ LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }} autoRotate={autoRotate} autoRotateSpeed={1.8} minDistance={frame.radius * 1.1 / closeZoom} maxDistance={frame.radius * 12} onStart={() => { transition.current.active = false; onInterrupt() }} onChange={() => onCameraChange(cameraGizmoAxes(camera.quaternion))} />
}

function SceneReady({ onReady }: { onReady: () => void }) {
  const announced = useRef(false)
  useFrame(() => {
    if (announced.current) return
    announced.current = true
    requestAnimationFrame(onReady)
  })
  return null
}

function Preview({ model, pattern, fabrics, markingAssets, markings, selectedPieceId, focusRequest, stretchDiagnostics, seamEdges, pathStartVertex, pathPreviewEdges, pathPreviewRemove, neutralColor, orientationGuide, continuousRotate = false, hideCameraPanel = false, enablePan = false, showPieceInfoControl = false, onChoosePathVertex, onHoverPathVertex, onSelect, onSurfaceClick, onSurfaceMove, onReady, measurementPoints, compareScale, humanHeightCm = 180, onHumanHeightChange, boundsScale, coordinateFrame, sizeUnit = 'cm', roundedSize = false, hint }: { model?: ProjectModel; pattern?: PatternPiece[]; fabrics?: FabricColor[]; markingAssets?: MarkingAsset[]; markings?: PatternMarking[]; selectedPieceId?: number; focusRequest?: PieceFocusRequest; stretchDiagnostics?: StretchDiagnostics; seamEdges?: string[]; pathStartVertex?: number; pathPreviewEdges?: string[]; pathPreviewRemove?: boolean; neutralColor?: string; orientationGuide?: boolean; continuousRotate?: boolean; hideCameraPanel?: boolean; enablePan?: boolean; showPieceInfoControl?: boolean; onChoosePathVertex?: (vertexId: number) => void; onHoverPathVertex?: (vertexId?: number) => void; onSelect?: (id: number) => void; onSurfaceClick?: (pieceId: number, uv: Vec2, position: Vec3) => void; onSurfaceMove?: (pieceId: number, uv: Vec2, position: Vec3) => void; onReady?: () => void; measurementPoints?: Vec3[]; compareScale?: number; humanHeightCm?: number; onHumanHeightChange?: (height: number) => void; boundsScale?: number; coordinateFrame?: CoordinateFrame; sizeUnit?: SizeUnit; roundedSize?: boolean; hint?: string }) {
  const [autoRotate, setAutoRotate] = useState(false)
  const [showQuality, setShowQuality] = useState(false)
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('overall')
  const [hoveredQualityFace, setHoveredQualityFace] = useState<number>()
  const [showBounds, setShowBounds] = useState(true)
  const [showPieceInfo, setShowPieceInfo] = useState(false)
  const [pieceInfoMode, setPieceInfoMode] = useState<PieceInfoMode>('id')
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>()
  const [blink, setBlink] = useState<{ pieceId: number; on: boolean }>()
  const [gizmoAxes, setGizmoAxes] = useState(() => cameraGizmoAxes(new Quaternion()))
  const [showHumanSize, setShowHumanSize] = useState(false)
  const humanSizeControl = useRef<HTMLDivElement>(null)
  const modelFrame = useMemo(() => model ? getModelFrame(model) : undefined, [model])
  const pieceFrame = useMemo(() => model && pattern && focusRequest?.pieceId !== undefined ? getPieceFrame(model, pattern, focusRequest.pieceId) : undefined, [focusRequest, model, pattern])
  const modelSize = useMemo(() => model ? modelBoundsSize(model) : undefined, [model])
  const humanHeight = model && compareScale && compareScale > 0 ? humanHeightCm / compareScale : 0
  const comparison = useMemo(() => !modelFrame || !modelSize || !humanHeight ? undefined : createComparisonLayout(modelSize, humanHeight, modelFrame), [humanHeight, modelFrame, modelSize])
  const frame = comparison?.frame ?? modelFrame
  const plushX = comparison?.plushX ?? 0
  const humanX = comparison?.humanX ?? 0
  const updateHumanHeight = (raw: string) => {
    const centimeters = toCentimeters(Number(raw), sizeUnit)
    if (Number.isFinite(centimeters) && centimeters > 0) onHumanHeightChange?.(Math.min(250, Math.max(50, centimeters)))
  }
  const stepHumanHeight = (direction: -1 | 1) => updateHumanHeight(String(fromCentimeters(humanHeightCm, sizeUnit) + direction))
  useEffect(() => {
    if (!showHumanSize) return
    const close = (event: PointerEvent) => { if (!humanSizeControl.current?.contains(event.target as Node)) setShowHumanSize(false) }
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape') setShowHumanSize(false) }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', cancel)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', cancel) }
  }, [showHumanSize])
  const chooseView = (view: CameraView) => { setAutoRotate(false); setCameraCommand({ id: Date.now(), view }) }
  useEffect(() => {
    if (!focusRequest || !modelFrame) return
    setAutoRotate(false)
    if (!pieceFrame || focusRequest.pieceId === undefined) { setCameraCommand({ id: focusRequest.id }); setBlink(undefined); return }
    const focusedPieceId = focusRequest.pieceId
    const target = pieceFrame.center.map((value, axis) => value + modelFrame.offset[axis]) as Vec3
    const distance = Math.max(modelFrame.radius * .42, pieceFrame.radius / Math.sin(21 * Math.PI / 180) * 1.35)
    setCameraCommand({ id: focusRequest.id, target, direction: pieceFrame.direction, distance })
    setBlink({ pieceId: focusedPieceId, on: true })
    let visible = true
    const interval = window.setInterval(() => { visible = !visible; setBlink({ pieceId: focusedPieceId, on: visible }) }, 180)
    const timeout = window.setTimeout(() => { window.clearInterval(interval); setBlink(undefined) }, 2000)
    return () => { window.clearInterval(interval); window.clearTimeout(timeout) }
  }, [focusRequest, modelFrame, pieceFrame])
  const updateGizmo = useCallback((axes: GizmoAxis[]) => setGizmoAxes(axes), [])
  const modeValues = stretchDiagnostics && (heatmapMode === 'overall' ? stretchDiagnostics.perFace : heatmapMode === 'stretch' ? stretchDiagnostics.stretchPerFace : heatmapMode === 'compression' ? stretchDiagnostics.compressionPerFace : stretchDiagnostics.shapePerFace)
  const displayedQuality = showQuality ? modeValues : undefined
  const modeScore = stretchDiagnostics && (heatmapMode === 'overall' ? stretchDiagnostics.score : stretchDiagnostics.modeScores[heatmapMode])
  const inspectedFace = hoveredQualityFace ?? stretchDiagnostics?.worstFace
  const inspectedScales = inspectedFace === undefined ? undefined : stretchDiagnostics?.directionalScales[inspectedFace]

  return <section className={`viewport${compareScale ? ' size-preview' : ''}${onSurfaceClick || onChoosePathVertex ? ' surface-interactive' : ''}`} aria-label="3D model preview" onContextMenu={enablePan ? (event) => event.preventDefault() : undefined}>{model && frame && modelFrame ? <><Canvas dpr={[1, 1.5]} frameloop={continuousRotate || autoRotate ? 'always' : 'demand'} camera={{ position: [1.7, 1.2, 1.7], fov: 42 }}><color attach="background" args={['#050807']} /><fog attach="fog" args={['#050807', frame.floorSize * 1.2, frame.floorSize * 3]} /><ambientLight intensity={0.75} /><directionalLight position={[3, 5, 4]} intensity={3.4} color="#ffe5d2" /><directionalLight position={[-3, 1, -2]} intensity={1.2} color="#70a99c" /><group position={[modelFrame.offset[0] + plushX, modelFrame.offset[1], modelFrame.offset[2]]}><Model model={model} pattern={pattern} fabrics={fabrics} markingAssets={markingAssets} markings={markings} selectedPieceId={selectedPieceId} blinkingPieceId={blink?.pieceId} blinkOn={blink?.on} pieceInfoMode={showPieceInfoControl && showPieceInfo ? pieceInfoMode : undefined} qualityValues={displayedQuality} seamEdges={seamEdges} pathStartVertex={pathStartVertex} pathPreviewEdges={pathPreviewEdges} pathPreviewRemove={pathPreviewRemove} neutralColor={neutralColor} onChoosePathVertex={onChoosePathVertex} onHoverPathVertex={onHoverPathVertex} onSelect={onSelect} onSurfaceClick={onSurfaceClick} onSurfaceMove={onSurfaceMove} onQualityHover={showQuality ? setHoveredQualityFace : undefined} />{boundsScale && showBounds && <ModelBounds model={model} modelToPhysicalScale={boundsScale} coordinateFrame={coordinateFrame ?? { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] }} unit={sizeUnit} rounded={roundedSize} />}</group>{orientationGuide && <OrientationGuide size={frame.floorSize} />}{humanHeight > 0 && <HumanReference height={humanHeight} x={humanX} />}{measurementPoints && <MeasurementGuide points={measurementPoints} />}<mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><planeGeometry args={[frame.floorSize, frame.floorSize]} /><meshStandardMaterial color="#17201d" roughness={0.94} /></mesh><gridHelper args={[frame.floorSize, 20, '#40564f', '#24332e']} position={[0, 0.002, 0]} raycast={() => null} /><CameraRig autoRotate={continuousRotate || autoRotate} enablePan={enablePan} closeZoom={seamEdges ? 3 : 1} command={cameraCommand} frame={frame} onInterrupt={() => { if (!continuousRotate) setAutoRotate(false) }} onCameraChange={updateGizmo} />{onReady && <SceneReady onReady={onReady} />}<Environment preset="night" /></Canvas>{!hideCameraPanel && <div className="camera-panel" aria-label="Camera views"><span>Focus</span><NavigationGizmo axes={gizmoAxes} onChoose={chooseView} /><button className={autoRotate ? 'microwave active' : 'microwave'} type="button" aria-pressed={autoRotate} onClick={() => setAutoRotate((active) => !active)}><b>↻</b>{autoRotate ? 'Stop microwave' : 'Microwave'}</button>{showPieceInfoControl && <><button className={showPieceInfo ? 'piece-info-toggle active' : 'piece-info-toggle'} type="button" aria-pressed={showPieceInfo} onClick={() => setShowPieceInfo((visible) => !visible)}><b>i</b>Show info</button>{showPieceInfo && <div className="piece-info-modes" aria-label="Pattern information mode">{(['id', 'name'] as PieceInfoMode[]).map((mode) => <button key={mode} className={pieceInfoMode === mode ? 'active' : ''} type="button" aria-pressed={pieceInfoMode === mode} onClick={() => setPieceInfoMode(mode)}>{mode}</button>)}</div>}</>}{stretchDiagnostics && <><button className={showQuality ? 'heatmap-toggle active' : 'heatmap-toggle'} type="button" aria-pressed={showQuality} onClick={() => setShowQuality((visible) => !visible)}><b>◐</b>Stretch heatmap {showQuality ? 'on' : 'off'}</button>{showQuality && <div className="heatmap-modes">{(['overall', 'stretch', 'compression', 'shape'] as HeatmapMode[]).map((mode) => <button key={mode} className={heatmapMode === mode ? 'active' : ''} onClick={() => setHeatmapMode(mode)}>{mode}</button>)}</div>}</>}{boundsScale && <button className={showBounds ? 'bounds-toggle active' : 'bounds-toggle'} type="button" aria-pressed={showBounds} onClick={() => setShowBounds((visible) => !visible)}><b>□</b>Dimensions {showBounds ? 'on' : 'off'}</button>}</div>}{displayedQuality && stretchDiagnostics && <div className="quality-legend"><div className="quality-summary"><b>{heatmapMode}</b><strong>{formatPercent(modeScore)}</strong><small>area-weighted RMS / {formatPercent(stretchDiagnostics.affectedAreaRatio)} above 15%</small></div><div className="quality-scale"><span><i className="good" />0-5%</span><span><i className="warn" />15%</span><span><i className="hot" />30%</span><span><i className="bad" />High</span><span><i className="invalid" />Invalid</span></div>{inspectedScales && <div className="quality-face"><span>{hoveredQualityFace === undefined ? 'Worst' : 'Face'} #{(inspectedFace ?? 0) + 1}</span><b>stretch {formatPercent(Math.max(0, inspectedScales[0] - 1))}</b><b>compression {formatPercent(Math.max(0, 1 / inspectedScales[1] - 1))}</b></div>}</div>}{orientationGuide && <div className="orientation-label">Front of plushie <b>→ +Z</b></div>}{humanHeight > 0 && <div className="human-size-control" ref={humanSizeControl}><button className="human-label" type="button" aria-expanded={showHumanSize} aria-controls="human-size-popup" onClick={() => setShowHumanSize((visible) => !visible)}>Human reference <b>{formatDimension(fromCentimeters(humanHeightCm, sizeUnit))} {unitLabel(sizeUnit)}</b><span aria-hidden="true">{showHumanSize ? '×' : '↕'}</span></button>{showHumanSize && <div className="human-size-popup" id="human-size-popup"><small>Reference height</small><div className="dimension-spinbutton"><div className="dimension-spin-value"><input autoFocus aria-label={`Human height in ${sizeUnit === 'cm' ? 'centimeters' : 'inches'}`} type="number" min={sizeUnit === 'cm' ? 50 : 19.7} max={sizeUnit === 'cm' ? 250 : 98.4} step="1" value={displaySize(fromCentimeters(humanHeightCm, sizeUnit), roundedSize)} onChange={(event) => updateHumanHeight(event.target.value)} /><b>{unitLabel(sizeUnit)}</b></div><div className="dimension-spin-actions"><button type="button" aria-label="Decrease human height" onClick={() => stepHumanHeight(-1)}>−</button><button type="button" aria-label="Increase human height" onClick={() => stepHumanHeight(1)}>+</button></div></div></div>}</div>}</> : <div className="empty-preview"><div className="preview-orbit"><span /></div><p>Model preview</p><small>Your mesh will appear here after validation.</small></div>}{hint && <div className="viewport-hint">{hint}</div>}<div className="viewport-note">Left drag orbit{enablePan ? ' / Right drag pan' : ''} / Scroll zoom</div></section>
}

function OrientationGuide({ size }: { size: number }) {
  const svg = useLoader(SVGLoader, '/orientation-arrow.svg')
  const parts = useMemo(() => svg.paths.flatMap((path) => {
    const style = path.userData.style as Record<string, string> | undefined
    const fill = style?.fill
    if (!fill || fill === 'none') return []
    return SVGLoader.createShapes(path).map((shape) => {
      const geometry = new ShapeGeometry(shape)
      geometry.translate(-20, -40, 0)
      return { geometry, color: fill }
    })
  }), [svg])
  useEffect(() => () => parts.forEach(({ geometry }) => geometry.dispose()), [parts])
  const scale = size * .0042
  return <group position={[0, .006, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[scale, scale, scale]} renderOrder={2} raycast={() => null}>
    {parts.map(({ geometry, color }, index) => <mesh key={index} geometry={geometry}><meshBasicMaterial color={color} side={DoubleSide} transparent opacity={.9} depthWrite={false} toneMapped={false} /></mesh>)}
  </group>
}

function ModelBounds({ model, modelToPhysicalScale, coordinateFrame, unit, rounded }: { model: ProjectModel; modelToPhysicalScale: number; coordinateFrame: CoordinateFrame; unit: SizeUnit; rounded: boolean }) {
  const { geometry, arrows, arrowSize } = useMemo(() => {
    const min: Vec3 = [...model.vertices[0]], max: Vec3 = [...model.vertices[0]]
    model.vertices.forEach((vertex) => vertex.forEach((value, axis) => { min[axis] = Math.min(min[axis], value); max[axis] = Math.max(max[axis], value) }))
    const corners: Vec3[] = [[min[0], min[1], min[2]], [max[0], min[1], min[2]], [max[0], max[1], min[2]], [min[0], max[1], min[2]], [min[0], min[1], max[2]], [max[0], min[1], max[2]], [max[0], max[1], max[2]], [min[0], max[1], max[2]]]
    const edgeIds = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]
    const built = new BufferGeometry()
    built.setAttribute('position', new BufferAttribute(new Float32Array(edgeIds.flatMap(([a, b]) => [...corners[a], ...corners[b]])), 3))
    const dimensions = dimensionsFromFrameScale(model, { modelToPhysicalScale }, coordinateFrame)
    const largest = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2])
    const label = (value: number) => `${displaySize(fromCentimeters(value, unit), rounded).toLocaleString()} ${unitLabel(unit)}`
    const semanticArrow = (direction: Vec3, text: string) => {
      const length = Math.hypot(...direction)
      const unitDirection = direction.map((component) => component / length) as Vec3
      const projections = model.vertices.map((vertex) => vertex[0] * unitDirection[0] + vertex[1] * unitDirection[1] + vertex[2] * unitDirection[2])
      const anchor = model.vertices.reduce((best, _vertex, index) => projections[index] < projections[best] ? index : best, 0)
      const start = model.vertices[anchor]
      const span = Math.max(...projections) - Math.min(...projections)
      return { start, end: start.map((component, axis) => component + unitDirection[axis] * span) as Vec3, text }
    }
    return { geometry: built, arrowSize: largest * .035, arrows: [
      semanticArrow(coordinateFrame.right, `W ${label(dimensions.width)}`),
      semanticArrow(coordinateFrame.up, `H ${label(dimensions.height)}`),
      semanticArrow(coordinateFrame.front, `L ${label(dimensions.length)}`),
    ] }
  }, [coordinateFrame, model, modelToPhysicalScale, rounded, unit])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <group raycast={() => null} renderOrder={20}><lineSegments geometry={geometry} renderOrder={20}><lineBasicMaterial color="#f0c75e" transparent opacity={.82} depthTest={false} depthWrite={false} /></lineSegments>{arrows.map((arrow) => <DimensionArrow key={arrow.text} {...arrow} size={arrowSize} />)}</group>
}

function DimensionArrow({ start, end, text, size }: { start: Vec3; end: Vec3; text: string; size: number }) {
  const distance = Math.hypot(...end.map((value, index) => value - start[index]))
  const coneHeight = Math.min(size * 1.8, distance * .4)
  const coneRadius = coneHeight / 1.8 * .7
  const direction = end.map((value, index) => (value - start[index]) / distance) as Vec3
  const middle = start.map((value, index) => (value + end[index]) / 2) as Vec3
  const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...direction))
  return <group renderOrder={21}><group position={middle} quaternion={rotation} renderOrder={21}><mesh renderOrder={21}><cylinderGeometry args={[size * .09, size * .09, distance, 8]} /><meshBasicMaterial color="#42e4df" depthTest={false} depthWrite={false} /></mesh><mesh position={[0, -distance / 2 + coneHeight / 2, 0]} rotation={[Math.PI, 0, 0]} renderOrder={21}><coneGeometry args={[coneRadius, coneHeight, 8]} /><meshBasicMaterial color="#42e4df" depthTest={false} depthWrite={false} /></mesh><mesh position={[0, distance / 2 - coneHeight / 2, 0]} renderOrder={21}><coneGeometry args={[coneRadius, coneHeight, 8]} /><meshBasicMaterial color="#42e4df" depthTest={false} depthWrite={false} /></mesh></group><Html position={middle} center zIndexRange={[30, 20]}><span className="model-dimension-label">{text}</span></Html></group>
}

function formatDimension(value: number) { return (Math.round(value * 10) / 10).toLocaleString() }
function formatPercent(value?: number) { return value === undefined || !Number.isFinite(value) ? 'invalid' : `${Math.round(value * 100)}%` }

function modelBoundsSize(model: ProjectModel): Vec3 {
  if (!model.vertices.length) return [1, 1, 1]
  const min: Vec3 = [...model.vertices[0]], max: Vec3 = [...model.vertices[0]]
  model.vertices.forEach((vertex) => vertex.forEach((value, axis) => {
    min[axis] = Math.min(min[axis], value)
    max[axis] = Math.max(max[axis], value)
  }))
  return max.map((value, axis) => Math.max(value - min[axis], 1e-9)) as Vec3
}

function MeasurementGuide({ points }: { points: Vec3[] }) {
  const geometry = useMemo(() => { const result = new BufferGeometry(); result.setAttribute('position', new BufferAttribute(new Float32Array(points.flat()), 3)); return result }, [points])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <group raycast={() => null}>{points.map((point, index) => <mesh key={index} position={point}><sphereGeometry args={[.015, 12, 12]} /><meshBasicMaterial color="#ffd869" depthTest={false} /></mesh>)}{points.length === 2 && <lineSegments geometry={geometry}><lineBasicMaterial color="#ffd869" depthTest={false} /></lineSegments>}</group>
}

function useMarkingTexture(assets: MarkingAsset[], markings: PatternMarking[]) {
  const [texture, setTexture] = useState<CanvasTexture>()
  useEffect(() => {
    let cancelled = false
    if (!markings.length) { setTexture(undefined); return }
    const images = new Map<string, HTMLImageElement>()
    Promise.all(assets.map((asset) => new Promise<void>((resolve) => { const image = new Image(); image.onload = () => { images.set(asset.id, image); resolve() }; image.onerror = () => resolve(); image.src = asset.image }))).then(() => {
      if (cancelled) return
      const size = 2048, canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size
      const context = canvas.getContext('2d'); if (!context) return
      markings.forEach((marking) => { const asset = assets.find((candidate) => candidate.id === marking.assetId), image = images.get(marking.assetId); if (!asset || !image) return; context.save(); context.translate(marking.position[0] * size, (1 - marking.position[1]) * size); context.rotate(-marking.rotation * Math.PI / 180); context.scale(marking.mirrored ? -1 : 1, 1); const width = asset.width * marking.scale * size, height = asset.height * marking.scale * size; context.drawImage(image, -width / 2, -height / 2, width, height); context.restore() })
      const next = new CanvasTexture(canvas); next.colorSpace = SRGBColorSpace; setTexture(next)
    })
    return () => { cancelled = true }
  }, [assets, markings])
  useEffect(() => () => texture?.dispose(), [texture])
  return texture
}

function Metric({ value, label }: { value: string | number; label: string }) { return <div><strong>{value}</strong><span>{label}</span></div> }

function ExportProjectDialog({ project, busy, error, onCancel, onExport }: { project: StudioDocument; busy: boolean; error: string; onCancel: () => void; onExport: () => void }) {
  const summary = archiveSummary(project)
  return <div className="export-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel() }}><section className="export-dialog" role="dialog" aria-modal="true" aria-labelledby="export-dialog-title"><span className="eyebrow">Portable project archive</span><h2 id="export-dialog-title">Pack {project.name}</h2><p>Project data is split by function, marking artwork becomes separate files, and integrity hashes detect damaged entries.</p><div className="export-summary"><div><strong>{summary.vertices.toLocaleString()}</strong><span>vertices</span></div><div><strong>{summary.faces.toLocaleString()}</strong><span>faces</span></div><div><strong>{summary.pieces}</strong><span>pieces</span></div><div><strong>{summary.fabrics}</strong><span>fabrics</span></div><div><strong>{summary.markingImages}</strong><span>images</span></div><div><strong>{formatBytes(summary.estimatedBytes)}</strong><span>source size</span></div></div><div className="archive-map"><b>Portable archive contents</b><code>manifest.json</code><code>project/*.json</code><code>assets/markings/*</code><small>Versioned ZIP · SHA-256 integrity checks · no bundled secret</small></div>{error && <div className="error" role="alert">{error}</div>}<div className="export-dialog-actions"><button type="button" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" type="button" disabled={busy} onClick={onExport}>{busy ? 'Packing project...' : 'Create .stitchform'}<span>→</span></button></div></section></div>
}

function formatBytes(bytes: number): string { return bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB` }

function Dashboard() {
  const navigate = useNavigate()
  const { projects, loading, remove } = useProjects()
  const { drafts, loading: draftsLoading, remove: removeDraft } = useImportDrafts()
  const [importError, setImportError] = useState('')
  const [importing, setImporting] = useState(false)
  async function importProject(file?: File) {
    if (!file) return
    setImportError(''); setImporting(true)
    try {
      if (!/\.(stitchform|plush)$/i.test(file.name)) throw new Error('Choose a .stitchform or original .plush project file.')
      const imported = await parseProjectData(await file.arrayBuffer())
      await saveProject(imported.project)
      navigate(`/workspace/${imported.project.id}?tool=document`, { state: { importNotice: imported.source === 'plushify' ? `Imported from original Plushify.${imported.warnings.length ? ` ${imported.warnings.join(' ')}` : ''}` : imported.warnings.join(' ') } })
    } catch (reason) { setImportError(reason instanceof Error ? reason.message : 'The project could not be imported.') } finally { setImporting(false) }
  }
  if (loading || draftsLoading) return <LoadingScreen />
  return <main className="app-shell"><Header /><section className="workspace dashboard"><div className="dashboard-head"><div><span className="eyebrow">Your workshop</span><h1>Patterns begin with a shape.</h1></div><div className="dashboard-actions"><label className="project-import">{importing ? 'Importing...' : 'Import project'}<input type="file" accept=".stitchform,.plush" disabled={importing} onChange={(event) => { void importProject(event.target.files?.[0]); event.currentTarget.value = '' }} /></label><button className="primary" onClick={() => navigate('/new')}>New project <span>+</span></button></div></div>{importError && <div className="error dashboard-error" role="alert">{importError}</div>}{drafts.length > 0 && <div className="project-section"><div className="section-title"><h2>Preparation drafts</h2><span>{drafts.length} resumable</span></div><div className="project-grid">{drafts.map((draft) => <article className="project-card" key={draft.id}><Link to={`/prepare/${draft.id}`}><div className="project-thumb"><span>{draft.issueIds.length}</span><small>findings</small></div><div className="project-details"><h3>{draft.projectName}</h3><p>{draft.status.replace('-', ' ')}</p></div></Link><button className="delete-button" onClick={() => void removeDraft(draft.id)}>Delete</button></article>)}</div></div>}<div className="project-section"><div className="section-title"><h2>Recent projects</h2><span>{projects.length} saved locally</span></div>{projects.length ? <div className="project-grid">{projects.map((project) => <article className="project-card" key={project.id}><Link to={`/workspace/${project.id}?tool=document`}><div className="project-thumb"><span>{project.pieceSet?.pieces.filter((piece) => (piece.templateId ?? piece.id) === piece.id).length ?? 0}</span><small>pieces</small></div><div className="project-details"><h3>{project.name}</h3><p>Updated {new Date(project.updatedAt).toLocaleDateString()}</p></div></Link><button className="delete-button" onClick={() => void remove(project.id)}>Delete</button></article>)}</div> : <div className="empty-projects"><span>Nothing on the cutting table yet.</span><p>Import an OBJ or restore a Stitchform project backup.</p><Link to="/new">Create a project</Link></div>}</div></section></main>
}

function Editor() {
  const { documentId } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTool = workspaceTool(searchParams.get('tool'))
  const tool = activeTool.id
  const location = useLocation()
  const importNotice = (location.state as { importNotice?: string } | null)?.importNotice
  const cutTool = tool === 'cut'
  const { document: project, dispatch, dispatchSoon } = useDocumentSession(documentId)
  const decoration = useDecorationToolController(project?.pieceSet?.pieces, project?.decorationLayer?.assets, project?.decorationLayer?.elements, dispatch, dispatchSoon)
  const pieces = usePiecesToolController(project?.pieceSet?.pieces, dispatch)
  const cut = useCutToolController(project, cutTool, dispatch, pieces.resetSelection)
  const [sceneReady, setSceneReady] = useState(false)
  const calibration = useCalibrationToolController(project?.sourceMesh ?? undefined, dispatchSoon)
  const [editingProjectName, setEditingProjectName] = useState(false)
  const [projectNameDraft, setProjectNameDraft] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [exportError, setExportError] = useState('')
  const patternLayout = piecesPatternLayout(project?.sourceMesh?.model, project?.pieceSet?.pieces)
  const overviewDimensions = useMemo(() => tool === 'document' && project?.sourceMesh ? dimensionsFromFrameScale(project.sourceMesh.model, { modelToPhysicalScale: project.sourceMesh.modelToPhysicalScale }, project.sourceMesh.coordinateFrame) : undefined, [project, tool])
  const overviewPrintPages = useMemo(() => tool === 'document' && project?.sourceMesh && project.pieceSet && project.materialPlan && project.productionProfile ? createPrintLayout({ name: project.name, sourceMesh: project.sourceMesh, pieceSet: project.pieceSet, materialPlan: project.materialPlan, productionProfile: project.productionProfile }, 'A4').pages.length + 1 : 0, [project, tool])
  if (project === undefined) return <LoadingScreen />
  if (project === null) return <Navigate to="/" replace />
  const activeProject = project
  const hasDecorationData = Boolean(activeProject.sourceMesh && activeProject.pieceSet && activeProject.decorationLayer)
  const hasMaterialData = Boolean(activeProject.pieceSet && activeProject.materialPlan)
  const hasCalibrationData = Boolean(activeProject.sourceMesh && activeProject.pieceSet && activeProject.materialPlan)
  const hasCutData = Boolean(activeProject.sourceMesh && activeProject.pieceSet && activeProject.cutGraph && activeProject.materialPlan && activeProject.decorationLayer)
  const hasProductionData = Boolean(activeProject.sourceMesh && activeProject.pieceSet && activeProject.materialPlan && activeProject.productionProfile)
  async function saveProjectName() {
    const name = projectNameDraft.trim()
    setEditingProjectName(false)
    if (!name || name === activeProject.name) { setProjectNameDraft(activeProject.name); return }
    dispatch({ type: 'rename-document', name })
  }
  async function exportProject() {
    setExportBusy(true); setExportError('')
    try {
      const archive = await createProjectArchive(activeProject, '0.0.0')
      const blob = new Blob([ownedBuffer(archive)], { type: PROJECT_MIME_TYPE })
      const url = URL.createObjectURL(blob), anchor = document.createElement('a')
      anchor.href = url; anchor.download = projectFileName(activeProject.name); anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 0)
      setExportOpen(false)
    } catch (reason) { setExportError(reason instanceof Error ? reason.message : 'The project archive could not be created.') } finally { setExportBusy(false) }
  }
  const printView = tool === 'produce'
  const infoTitle = activeTool.inspectorTitle
  const overview = overviewDimensions && <section className="overview-statistics"><h3>Statistics</h3><div className="editor-stats"><Metric value={pieces.representatives.length} label="unique pieces" /><Metric value={activeProject.materialPlan?.fabrics.length ?? 0} label="colors" /><Metric value={`${formatDimension(overviewDimensions.length)} × ${formatDimension(overviewDimensions.width)} × ${formatDimension(overviewDimensions.height)} cm`} label="length × width × height" /><Metric value={overviewPrintPages} label="pages (A4 + cover)" /></div></section>
  const chooseTool = (nextTool: WorkspaceToolId) => { setSceneReady(nextTool === 'produce'); setSearchParams({ tool: nextTool }) }
  const inspector = <InspectorHost tool={tool} nodes={{
    document: <DocumentToolInspector documentName={activeProject.name} editingName={editingProjectName} nameDraft={projectNameDraft} importNotice={importNotice} overview={overview} onNameDraftChange={setProjectNameDraft} onBeginRename={() => { setProjectNameDraft(activeProject.name); setEditingProjectName(true) }} onSaveName={() => void saveProjectName()} onCancelRename={() => { setProjectNameDraft(activeProject.name); setEditingProjectName(false) }} onOpenExport={() => { setExportError(''); setExportOpen(true) }} />,
    cut: <><>{hasCutData && <CutToolWorkspace model={activeProject.sourceMesh!.model} pieces={activeProject.pieceSet!.pieces} selectedPieceId={pieces.selectedPieceId} onSelect={pieces.focusPiece} />}</><div className="editor-info-content"><h2>{infoTitle}</h2>{hasCutData ? <CutToolInspector documentName={activeProject.name} model={activeProject.sourceMesh!.model} pieces={activeProject.pieceSet!.pieces} savedEdges={cut.savedEdges} draft={cut.draft} canUndo={cut.canUndo} canRedo={cut.canRedo} applying={cut.applying} mirrorEnabled={cut.mirrorEnabled} unmatchedMirrorEdges={cut.mirrorMap?.unmatchedEdgeCount ?? 0} pathStarted={cut.pathStartVertex !== undefined} pathStatus={cut.pathStatus} error={cut.error} onUndo={cut.undo} onRedo={cut.redo} onReset={cut.reset} onApply={() => void cut.apply()} onToggleMirror={() => cut.setMirrorEnabled((enabled) => !enabled)} onCancelPath={cut.cancelPath} /> : <p className="support">Cut editing is unavailable until this compatibility document has been migrated to schema-3.</p>}</div></>,
    pieces: <div className="editor-info-content pattern-info-content"><h2>{infoTitle}</h2><PiecesToolInspector pieces={pieces.representatives} openPieceId={pieces.openPieceId} previews={patternLayout?.pieces} onToggle={pieces.togglePieceMenu} onChangeName={(name) => pieces.selectedPiece && pieces.updatePiece(pieces.selectedPiece.id, { name })} onFinishName={pieces.finishPieceName} /></div>,
    materials: <div className="editor-info-content"><h2>{infoTitle}</h2>{hasMaterialData ? <MaterialsToolInspector colors={activeProject.materialPlan!.fabrics} pieces={activeProject.pieceSet!.pieces} dispatch={dispatch} dispatchSoon={dispatchSoon} /> : <p className="support">Materials are unavailable until this compatibility document has been migrated to schema-3.</p>}</div>,
    decorate: <><>{hasDecorationData && <DecorationToolWorkspace model={activeProject.sourceMesh!.model} pieces={activeProject.pieceSet!.pieces} assets={activeProject.decorationLayer!.assets} elements={activeProject.decorationLayer!.elements} selectedId={decoration.selectedId} onSelect={decoration.setSelectedId} onChange={decoration.change} onRemove={decoration.remove} />}</><div className="editor-info-content"><h2>{infoTitle}</h2>{hasDecorationData ? <DecorationToolInspector pieces={activeProject.pieceSet!.pieces} assets={activeProject.decorationLayer!.assets} elements={activeProject.decorationLayer!.elements} selectedId={decoration.selectedId} onUpload={decoration.upload} onInsert={decoration.insert} onRemoveAsset={decoration.removeAsset} onSelect={decoration.setSelectedId} onChange={decoration.change} onRemove={decoration.remove} /> : <p className="support">Decoration is unavailable until this compatibility document has been migrated to schema-3.</p>}</div></>,
    calibrate: <div className="editor-info-content"><h2>{infoTitle}</h2><CalibrationToolInspector project={project} measurement={calibration.measurement} measureActive={calibration.measureActive} measuring={calibration.measuring} unit={calibration.unit} rounded={calibration.rounded} onUnitChange={calibration.setUnit} onRoundedChange={calibration.setRounded} onToggleMeasurement={calibration.toggleMeasurement} onClearMeasurement={calibration.clearMeasurement} onScaleChange={calibration.setScale} /></div>,
  }} />
  const viewport = <ViewportHost tool={tool} nodes={{
    document: hasCalibrationData ? <DocumentToolViewport Preview={Preview} model={activeProject.sourceMesh!.model} pieces={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan!.fabrics} onReady={() => setSceneReady(true)} /> : null,
    cut: hasCutData ? <CutToolViewport Preview={Preview} model={activeProject.sourceMesh!.model} pieces={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan!.fabrics} focusRequest={pieces.focusRequest} stretchDiagnostics={cut.stretchDiagnostics} seamEdges={cut.draft} pathStartVertex={cut.pathStartVertex} pathPreviewEdges={cut.pathPreviewEdges} pathPreviewRemove={cut.pathPreviewRemove} onChoosePathVertex={cut.choosePathVertex} onHoverPathVertex={(vertexId) => cut.setPathHoverVertex((current) => current === vertexId ? current : vertexId)} onReady={() => setSceneReady(true)} /> : null,
    pieces: hasCalibrationData ? <PiecesToolViewport Preview={Preview} model={activeProject.sourceMesh!.model} pieces={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan!.fabrics} selectedPieceId={pieces.selectedPieceId} focusRequest={pieces.focusRequest} onSelect={pieces.openPieceFromPreview} onReady={() => setSceneReady(true)} /> : null,
    materials: hasMaterialData ? <Preview key={tool} onReady={() => setSceneReady(true)} model={activeProject.sourceMesh?.model} pattern={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan!.fabrics} enablePan hint="Select a fabric in the material plan to paint pieces" /> : null,
    decorate: hasDecorationData && activeProject.materialPlan ? <Preview key={tool} onReady={() => setSceneReady(true)} model={activeProject.sourceMesh!.model} pattern={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan.fabrics} markingAssets={activeProject.decorationLayer!.assets} markings={activeProject.decorationLayer!.elements} enablePan hint="Compose artwork on the 2D piece map; 3D is a derived preview" /> : null,
    calibrate: hasCalibrationData ? <CalibrationToolViewport project={activeProject} controller={calibration} Preview={Preview as React.ComponentType<CalibrationPreviewProps>} onReady={() => setSceneReady(true)} /> : null,
    produce: hasProductionData ? <ProductionToolViewport project={{ name: activeProject.name, sourceMesh: activeProject.sourceMesh!, pieceSet: activeProject.pieceSet!, materialPlan: activeProject.materialPlan!, productionProfile: activeProject.productionProfile! }} onProfileChange={(profile) => dispatchSoon({ type: 'set-production-profile', profile })} /> : null,
  }} fallback={hasCalibrationData ? <Preview key={tool} onReady={() => setSceneReady(true)} model={activeProject.sourceMesh!.model} pattern={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan!.fabrics} enablePan /> : <Preview key={tool} onReady={() => setSceneReady(true)} enablePan />} />
  return <>{!sceneReady && !printView && <LoadingScreen />}<WorkbenchLayout activeTool={activeTool} onChooseTool={chooseTool} inspector={inspector} viewport={viewport} />{exportOpen && <ExportProjectDialog project={activeProject} busy={exportBusy} error={exportError} onCancel={() => setExportOpen(false)} onExport={() => void exportProject()} />}</>
}

function OldProjectRedirect() {
  const { id, view } = useParams()
  return <Navigate to={`/workspace/${id}?tool=${toolForOldView(view)}`} replace />
}

export default function App() { return <Routes><Route path="/" element={<Dashboard />} /><Route path="/new" element={<PreparationWorkspace PreviewComponent={Preview} />} /><Route path="/prepare/:draftId" element={<PreparationWorkspace PreviewComponent={Preview} />} /><Route path="/workspace/:documentId" element={<Editor />} /><Route path="/project/:id/:view?" element={<OldProjectRedirect />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes> }