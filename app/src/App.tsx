import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { Environment, Html, OrbitControls } from '@react-three/drei'
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Matrix4, MOUSE, Quaternion, ShapeGeometry, SRGBColorSpace, Vector3 } from 'three'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import { createFurShell, shouldRenderFurShell, MAX_SHELLS, DEFAULT_SHELLS, FUR_PREVIEW_FLUFF, DEFAULT_SHADE_FLOOR } from './features/preview/furShell'
import { createFurMaterial, createFurUniforms } from './features/preview/furMaterial'
import { createFurNoiseTexture } from './features/preview/furNoise'
import { resolveFurNap } from './features/preview/furNapDirection'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useProjects } from './hooks/useProjects'
// CLOUD-SAVES: delete this line with app/src/cloud/.
import { CloudSavePanel } from './cloud/CloudSavePanel'
import { useImportDrafts } from './hooks/useImportDrafts'
import { PROJECT_MIME_TYPE, projectFileName } from './persistence/projectImport'
import { archiveSummary, createProjectArchive, ownedBuffer } from './persistence/riverifyArchive'
import { meshEdgeKey, representativePieceId, type CoordinateFrame, type FabricColor, type MarkingAsset, type PatternMarking, type PatternPiece, type ProjectModel, type StudioDocument, type Vec2, type Vec3 } from './types/project'
import { getModelFrame, getPieceFrame } from './features/preview/modelFrame'
import { previewWorldPoint, rotatePreviewVector } from './features/preview/previewTransform'
import { dimensionsFromFrameScale } from './features/size/sizeMath'
import { HumanReference } from './features/size/HumanReference'
import { createComparisonLayout } from './features/size/comparisonLayout'
import { displaySize, fromCentimeters, toCentimeters, unitLabel, type SizeUnit } from './features/size/sizeUnits'
import { createPrintLayout, createSparrowPrintLayout } from './features/print/printLayout'
import { modelIntersectionPoint } from './geometry/edgePicking'
import { mirroredUvMaps } from './geometry/uvMirror'
import { nearestFaceVertex } from './geometry/seamPath'
import { unfoldTargets } from './geometry/unfold'
import { computePieceInfoLabels, type PieceInfoMode } from './geometry/pieceInfoLabels'
import { LoadingScreen } from './features/loading/LoadingScreen'
import { RotateProvider, useRotateMode } from './features/workbench/rotateMode'
import { EMPTY_SCENE_LIBRARY, SceneProvider, useSceneMode } from './features/workbench/sceneMode'
import { SceneCustomScales, SceneModel, ScenePlushSpots, SceneShading, SceneSpotMarkers, sceneUnitInModelUnits } from './features/preview/SceneModel'
import { sceneMarkerDisplayName, type SceneAxis } from './features/preview/scenePackage'
import { PreparationWorkspace } from './features/preparation/PreparationWorkspace'
import { CREDITS_JSON_URL, parseCredits, type CreditsData } from './features/credits/credits'
import { WikiPage } from './features/wiki/WikiPage'
import { ProjectImportWorkspace } from './features/preparation/ProjectImportWorkspace'
import { Header } from './features/layout/Header'
import { confirmAction } from './features/layout/confirmAction'
import { filterByName } from './features/layout/filterProjects'
import { SaveStatus } from './features/layout/SaveStatus'
import { WorkbenchLayout } from './features/workbench/WorkbenchLayout'
import { WORKSPACE_TOOLS, toolForOldView, workspaceTool, type WorkspaceToolId } from './features/workbench/toolRegistry'
import { Lab } from './features/lab/Lab'
import { Lab2 } from './features/lab2/Lab2'
import { Lab3 } from './features/lab3/Lab3'
import { LabMarkingPage } from './features/labMarking/LabMarkingPage'
import { useEditorShortcuts } from './features/workbench/useEditorShortcuts'
import { KeyboardHelpOverlay } from './features/workbench/KeyboardHelpOverlay'
import { movePieceBlocks } from './features/layout/moveList'
import { InspectorHost, ViewportHost } from './features/workbench/ToolHosts'
import { DocumentToolInspector, DocumentToolViewport } from './features/workbench/tools/DocumentTool'
import { ProductionToolViewport } from './features/workbench/tools/ProductionTool'
import { MaterialsToolInspector, MaterialsToolViewport } from './features/workbench/tools/MaterialsTool'
import { useMaterialsToolController } from './features/workbench/tools/useMaterialsToolController'
import { DecorationToolInspector, DecorationToolWorkspace } from './features/workbench/tools/DecorationTool'
import { useDecorationToolController } from './features/workbench/tools/useDecorationToolController'
import { CalibrationToolInspector, CalibrationToolViewport, type CalibrationPreviewProps } from './features/workbench/tools/CalibrationTool'
import { useCalibrationToolController } from './features/workbench/tools/useCalibrationToolController'
import { CutToolInspector, CutToolViewport, CutToolWorkspace } from './features/workbench/tools/CutTool'
import { PiecesToolInspector, PiecesToolViewport, useDirectionOverlay } from './features/workbench/tools/PiecesTool'
import { piecesPatternLayout } from './features/workbench/tools/piecesPatternLayout'
import { usePiecesToolController, type PieceFocusRequest } from './features/workbench/tools/usePiecesToolController'
import { useCutToolController } from './features/workbench/tools/useCutToolController'
import { useDocumentSession } from './hooks/useDocumentSession'
import { useDocumentHistory } from './hooks/useDocumentHistory'
import { captureSnapshot } from './persistence/documentHistory'
import { useUnsavedChangesGuard } from './hooks/useUnsavedChangesGuard'
import './App.css'

type CameraView = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'
type CameraCommand = { id: number; view?: CameraView; target?: Vec3; direction?: Vec3; distance?: number }
type GizmoAxis = { view: CameraView; label: string; color: string; x: number; y: number; depth: number; positive: boolean }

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

function Model({ model, pattern, fabrics, markingAssets = [], markings = [], markingCanvas, showDirections = false, selectedPieceId, blinkingPieceId, blinkOn, pieceInfoMode, seamEdges, pathStartVertex, pathPreviewEdges, pathPreviewRemove, neutralColor, modelToPhysicalScale, unfold = 0, knifeSegment, onKnifeClick, onKnifeHover, onChoosePathVertex, onHoverPathVertex, onSelect, onSurfaceClick, onSurfaceMove, furQuality = DEFAULT_SHELLS, showFur = true, furShadeFloor = DEFAULT_SHADE_FLOOR }: { model: ProjectModel; pattern?: PatternPiece[]; fabrics?: FabricColor[]; markingAssets?: MarkingAsset[]; markings?: PatternMarking[]; markingCanvas?: HTMLCanvasElement; showDirections?: boolean; selectedPieceId?: number; blinkingPieceId?: number; blinkOn?: boolean; pieceInfoMode?: PieceInfoMode; seamEdges?: string[]; pathStartVertex?: number; pathPreviewEdges?: string[]; pathPreviewRemove?: boolean; neutralColor?: string; modelToPhysicalScale?: number; unfold?: number; knifeSegment?: [Vec3, Vec3]; onKnifeClick?: (position: Vec3, faceId: number) => void; onKnifeHover?: (position?: Vec3) => void; onChoosePathVertex?: (vertexId: number) => void; onHoverPathVertex?: (vertexId?: number) => void; onSelect?: (id: number) => void; onSurfaceClick?: (pieceId: number, uv: Vec2, position: Vec3) => void; onSurfaceMove?: (pieceId: number, uv: Vec2, position: Vec3) => void; furQuality?: number; showFur?: boolean; furShadeFloor?: number }) {

  const basePositions = useMemo(() => new Float32Array(model.faces.flatMap((face) => face.vertices.flatMap((id) => model.vertices[id]))), [model])
  const unfoldTargetPositions = useMemo(() => unfoldTargets(model), [model])
  const geometry = useMemo(() => {
    const built = new BufferGeometry()
    built.setAttribute('position', new BufferAttribute(new Float32Array(basePositions), 3))
    built.setAttribute('uv', new BufferAttribute(new Float32Array(model.faces.flatMap((face) => face.uvs.flatMap((id) => model.uvs[id]))), 2))
    built.computeVertexNormals()
    return built
  }, [basePositions, model])
  useEffect(() => {
    const attribute = geometry.getAttribute('position') as BufferAttribute
    const array = attribute.array as Float32Array
    for (let index = 0; index < array.length; index++) array[index] = basePositions[index] + (unfoldTargetPositions[index] - basePositions[index]) * unfold
    attribute.needsUpdate = true
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
  }, [geometry, basePositions, unfoldTargetPositions, unfold])
  useEffect(() => () => geometry.dispose(), [geometry])

  const fabricSignature = pattern
    ? pattern.map((piece) => `${piece.id}:${fabrics?.find((fabric) => fabric.id === piece.colorId)?.value ?? ''}`).join('|')
    : fabrics?.[0]?.value ?? ''
  const fabricValues = useMemo(() => new Map(fabricSignature.split('|').flatMap((entry) => {
    const separator = entry.indexOf(':')
    return separator < 0 ? [] : [[Number(entry.slice(0, separator)), entry.slice(separator + 1)] as const]
  })), [fabricSignature])
  const furActive = showFur && !neutralColor && !seamEdges && shouldRenderFurShell(fabrics)
  const furShell = useMemo(() => furActive && modelToPhysicalScale ? createFurShell(model, pattern, fabrics, modelToPhysicalScale, FUR_PREVIEW_FLUFF, furShadeFloor) : undefined, [fabrics, furActive, model, modelToPhysicalScale, pattern, furShadeFloor])
  const furShells = Math.max(2, Math.min(MAX_SHELLS, Math.round(furQuality)))
  // One noise texture + one patched material per mounted Model; the shell count is a uniform write, not a rebuild.
  const furUniforms = useMemo(() => createFurUniforms(createFurNoiseTexture(), DEFAULT_SHELLS), [])
  const furMaterial = useMemo(() => createFurMaterial(furUniforms), [furUniforms])
  const colors = useMemo(() => new Float32Array(model.faces.flatMap((face) => {
    const resolvedId = pattern ? representativePieceId(pattern, face.pieceId) : face.pieceId
    const value = (blinkOn && resolvedId === blinkingPieceId ? '#fff2a6' : neutralColor ?? fabricValues.get(resolvedId) ?? fabricSignature) || '#de543b'
    const fabricColor = new Color(value)
    const color = resolvedId === selectedPieceId ? [1, 0.74, 0.28] : [fabricColor.r, fabricColor.g, fabricColor.b]
    return [...color, ...color, ...color]
  })), [blinkOn, blinkingPieceId, fabricSignature, fabricValues, model, neutralColor, pattern, selectedPieceId])
  const colorAttribute = useMemo(() => new BufferAttribute(colors, 3), [colors])
  geometry.setAttribute('color', colorAttribute)
  const seamGeometry = useMemo(() => createSeamGeometry(model, pattern, selectedPieceId), [model, pattern, selectedPieceId])
  const editableEdges = useMemo(() => createEditableEdgeGeometries(model, new Set(seamEdges)), [model, seamEdges])
  const pathPreview = useMemo(() => createEdgeKeysGeometry(model, pathPreviewEdges ?? []), [model, pathPreviewEdges])
  const knifePreview = useMemo(() => {
    const built = new BufferGeometry()
    if (knifeSegment) built.setAttribute('position', new BufferAttribute(new Float32Array([...knifeSegment[0], ...knifeSegment[1]]), 3))
    return built
  }, [knifeSegment])
  const edgeColor = darkenHexColor(neutralColor ?? fabrics?.[0]?.value ?? '#de543b', .4)
  useEffect(() => () => { seamGeometry.regular.dispose(); seamGeometry.selected.dispose() }, [seamGeometry])
  useEffect(() => () => { editableEdges.regular.dispose(); editableEdges.seams.dispose() }, [editableEdges])
  useEffect(() => () => pathPreview.dispose(), [pathPreview])
  useEffect(() => () => knifePreview.dispose(), [knifePreview])
  const invalidate = useThree((state) => state.invalidate)
  // Quality is a uniform write + an instance count, never a geometry rebuild; demand frameloop needs an explicit invalidate.
  useEffect(() => {
    furUniforms.uShellCount.value = furShells
    furUniforms.uNoiseJit.value = 0.5 / Math.max(1, furShells - 1)
    if (furShell) furShell.instanceCount = furShells
    invalidate()
  }, [furShell, furShells, furUniforms, invalidate])
  useEffect(() => () => { furShell?.dispose() }, [furShell])
  useEffect(() => () => { furUniforms.uNoiseTex.value.dispose(); furMaterial.dispose() }, [furUniforms, furMaterial])
  const markingTexture = useMarkingTexture(markingAssets, markings, markingCanvas)
  // The Pattern tool opts in through context, so the shared Preview needs no extra prop.
  const directionOverlay = useDirectionOverlay()
  const directionTexture = useDirectionTexture(model, pattern, showDirections || directionOverlay)
  const pieceInfoTexture = usePieceInfoTexture(model, pattern, pieceInfoMode)
  return <group>
    <mesh geometry={geometry} onPointerOut={() => { onKnifeHover?.(); onHoverPathVertex?.() }} onPointerMove={(event) => { const faceId = Math.floor(event.faceIndex ?? 0); const face = model.faces[faceId]; if (!face) return; const localPoint = modelIntersectionPoint(event.object, event.point); if (onKnifeHover) onKnifeHover(localPoint); if (onChoosePathVertex) onHoverPathVertex?.(nearestFaceVertex(model, face, localPoint)); if (onSurfaceMove && event.uv) onSurfaceMove(face.pieceId, [event.uv.x, event.uv.y], event.point.toArray() as Vec3) }} onClick={(event) => { if (event.button !== 0 || event.delta > 4) return; event.stopPropagation(); const face = model.faces[Math.floor((event.faceIndex ?? 0))]; if (!face) return; const localPoint = modelIntersectionPoint(event.object, event.point); if (onKnifeClick) { onKnifeClick(localPoint, Math.floor(event.faceIndex ?? 0)); return } if (onChoosePathVertex) { onChoosePathVertex(nearestFaceVertex(model, face, localPoint)); return } const pieceId = pattern ? representativePieceId(pattern, face.pieceId) : face.pieceId; if (onSurfaceClick && event.uv) onSurfaceClick(face.pieceId, [event.uv.x, event.uv.y], event.point.toArray() as Vec3); else onSelect?.(pieceId) }}>
      {/* Unlit on purpose: every side of the plush must read as the same flat fabric color with no lit/shadowed
          side, so scene lights must not touch it. toneMapped={false} keeps the rendered color equal to the
          chosen fabric/heatmap hex, and fog={false} stops the scene fog from shading it when zoomed out.
          Shape is conveyed by the seam and edge overlays instead of by shading. */}
      <meshBasicMaterial vertexColors side={DoubleSide} toneMapped={false} fog={false} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
    </mesh>
    {furShell && <mesh geometry={furShell} material={furMaterial} frustumCulled={false} raycast={() => null} />}
    {/* The sewn-seam overlay is a design aid for the flat fabric view. It sits under the coat: hidden
        whenever a fur shell is present, shown when there is no coat (or the viewport Show fur toggle
        is off). It depth-tests normally, so far-side seams stay occluded by the body â€” no x-ray. */}
    {!seamEdges && !furShell && <><lineSegments geometry={seamGeometry.regular} renderOrder={2}><lineBasicMaterial color="#FF6969" transparent opacity={0.78} depthWrite={false} toneMapped={false} /></lineSegments><lineSegments geometry={seamGeometry.selected} renderOrder={3}><lineBasicMaterial color="#ffd869" depthWrite={false} toneMapped={false} /></lineSegments></>}
    {seamEdges && <><lineSegments geometry={editableEdges.regular} renderOrder={3}><lineBasicMaterial color={edgeColor} transparent opacity={.72} depthWrite={false} toneMapped={false} /></lineSegments><lineSegments geometry={editableEdges.seams} renderOrder={4}><lineBasicMaterial color="#FF6969" depthWrite={false} toneMapped={false} /></lineSegments></>}
    {pathStartVertex !== undefined && <mesh position={model.vertices[pathStartVertex]} renderOrder={7} raycast={() => null}><sphereGeometry args={[.005, 10, 10]} /><meshBasicMaterial color="#00FF00" depthTest={false} toneMapped={false} /></mesh>}
    {pathPreviewEdges?.length && <lineSegments geometry={pathPreview} renderOrder={6}><lineBasicMaterial color={pathPreviewRemove ? '#FFB700' : '#00FF00'} depthTest={false} depthWrite={false} toneMapped={false} /></lineSegments>}
    {knifeSegment && <lineSegments geometry={knifePreview} renderOrder={7}><lineBasicMaterial color="#00FF00" depthTest={false} depthWrite={false} toneMapped={false} /></lineSegments>}
    {markingTexture && <mesh geometry={geometry} renderOrder={1} raycast={() => null}><meshBasicMaterial map={markingTexture} transparent alphaTest={.02} side={DoubleSide} toneMapped={false} fog={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} /></mesh>}
    {directionTexture && <mesh geometry={geometry} renderOrder={1} raycast={() => null}><meshBasicMaterial map={directionTexture} transparent alphaTest={.02} side={DoubleSide} toneMapped={false} fog={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} /></mesh>}
    {pieceInfoTexture && <mesh geometry={geometry} renderOrder={1} raycast={() => null}><meshBasicMaterial map={pieceInfoTexture} transparent alphaTest={.02} side={DoubleSide} toneMapped={false} fog={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} /></mesh>}
  </group>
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

/** The viewport runs frameloop="demand" when idle, so swapping the backdrop/fog colour (a value change, not a
 *  geometry rebuild) needs an explicit invalidate to repaint â€” same reason the fur-quality control invalidates. */
function BackdropSync({ color }: { color: string }) {
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => { invalidate() }, [color, invalidate])
  return null
}

/**
 * One icon-only viewport display toggle in the strip beside the camera panel.
 *
 * Icon-only by design, so the wording lives in a hover/focus tooltip and, for assistive tech, in
 * `aria-label`. The label carries on/off state because a single glyph cannot: dropping it would
 * leave screen-reader users without the state that sighted users read from the `active` styling.
 * `children` is an optional submenu flyout anchored to this button.
 */
export function ViewportTool({ icon, label, active, onClick, children }: { icon: string; label: string; active: boolean; onClick: () => void; children?: ReactNode }) {
  return <div className="viewport-tool">
    <button className={active ? 'viewport-tool-button active' : 'viewport-tool-button'} type="button" aria-label={label} aria-pressed={active} onClick={onClick}>
      <b aria-hidden="true">{icon}</b>
      <span className="viewport-tool-tip">{label}</span>
    </button>
    {children}
  </div>
}

/** The axes a marked prop can be measured along, in the order the reference control offers them. */
const SCENE_AXES: readonly SceneAxis[] = ['x', 'y', 'z']

/** Shell-count presets for the viewport Fur quality control; any other value is "Custom". */
const FUR_QUALITY_PRESETS = [{ name: 'Draft', shells: 8 }, { name: 'Normal', shells: DEFAULT_SHELLS }, { name: 'High', shells: 48 }] as const

/** Viewport backdrop options (a fur-evaluation aid): Dark is the product default; Grey/Light let a coat's
 *  silhouette read, since a dark coat vanishes against near-black. The fog follows the chosen colour so the
 *  ground fades into the horizon with no seam. Ephemeral (never persisted), like the grid toggle.
 *
 *  `shadeFloor` is the ambient term of the fur's baked NdotL (see furShell.ts) â€” a rough stand-in for
 *  environment bounce, so a coat on the Light backdrop reads as lit by a bright studio and one on Dark
 *  as lit by a dim black-box. Grey keeps today's hard-coded 0.42. */
const VIEWPORT_BACKDROPS = [
  { name: 'Dark', color: '#050807', shadeFloor: 0.30 },
  { name: 'Grey', color: '#23262c', shadeFloor: 0.42 },
  { name: 'Light', color: '#c9ccd1', shadeFloor: 0.70 },
] as const

/**
 * The tools that work in a custom scene. A scene is a physical-scale setting â€” the document showcase and
 * the scale calibration use it; the cut/pattern/material tools render against the plain backdrop, so
 * their viewports stay uncluttered and no package is fetched for them.
 */
const SCENE_TOOLS: readonly WorkspaceToolId[] = ['Showcase', 'Size']

export function Preview({ model, pattern, fabrics, markingAssets, markings, markingCanvas, selectedPieceId, focusRequest, seamEdges, pathStartVertex, pathPreviewEdges, pathPreviewRemove, neutralColor, orientationGuide, continuousRotate = false, hideCameraPanel = false, enablePan = false, showPieceInfoControl = false, showStretchHeatmap = false, showRotateMode = false, unfoldTrigger = 0, knifeSegment, cutMirrorEnabled, onToggleCutMirror, symmetricAssignment, onToggleSymmetry, onKnifeClick, onKnifeHover, onChoosePathVertex, onHoverPathVertex, onSelect, onSurfaceClick, onSurfaceMove, onReady, measurementPoints, compareScale, humanHeightCm = 180, onHumanHeightChange, modelToPhysicalScale, boundsScale, coordinateFrame, sizeUnit = 'cm', roundedSize = false, hint, standRotation }: { model?: ProjectModel; pattern?: PatternPiece[]; fabrics?: FabricColor[]; markingAssets?: MarkingAsset[]; markings?: PatternMarking[]; markingCanvas?: HTMLCanvasElement; selectedPieceId?: number; focusRequest?: PieceFocusRequest; seamEdges?: string[]; pathStartVertex?: number; pathPreviewEdges?: string[]; pathPreviewRemove?: boolean; neutralColor?: string; orientationGuide?: boolean; continuousRotate?: boolean; hideCameraPanel?: boolean; enablePan?: boolean; showPieceInfoControl?: boolean; showStretchHeatmap?: boolean; showRotateMode?: boolean; unfoldTrigger?: number; knifeSegment?: [Vec3, Vec3]; cutMirrorEnabled?: boolean; onToggleCutMirror?: () => void; symmetricAssignment?: boolean; onToggleSymmetry?: (enabled: boolean) => void; onKnifeClick?: (position: Vec3, faceId: number) => void; onKnifeHover?: (position?: Vec3) => void; onChoosePathVertex?: (vertexId: number) => void; onHoverPathVertex?: (vertexId?: number) => void; onSelect?: (id: number) => void; onSurfaceClick?: (pieceId: number, uv: Vec2, position: Vec3) => void; onSurfaceMove?: (pieceId: number, uv: Vec2, position: Vec3) => void; onReady?: () => void; measurementPoints?: Vec3[]; compareScale?: number; humanHeightCm?: number; onHumanHeightChange?: (height: number) => void; modelToPhysicalScale?: number; boundsScale?: number; coordinateFrame?: CoordinateFrame; sizeUnit?: SizeUnit; roundedSize?: boolean; hint?: string; standRotation?: [number, number, number, number] }) {
  const rotateMode = useRotateMode()
  const resolvedStandRotation = standRotation ?? rotateMode?.standRotation
  // Shift the stand pivot so the rotated model's lowest corner always touches the ground (y=0).
  const groundedStandPivotY = useMemo(() => {
    if (!model || !resolvedStandRotation) return 0
    const min: Vec3 = [...model.vertices[0]], max: Vec3 = [...model.vertices[0]]
    model.vertices.forEach((v) => v.forEach((c, a) => { min[a] = Math.min(min[a], c); max[a] = Math.max(max[a], c) }))
    const hw = (max[0] - min[0]) / 2, hd = (max[2] - min[2]) / 2
    const es = new Matrix4().makeRotationFromQuaternion(new Quaternion().fromArray(resolvedStandRotation)).elements
    let minY = min[1]
    for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) {
      const y = es[1] * (sx * hw) + es[5] * (min[1] + sy * (max[1] - min[1])) + es[9] * (sz * hd)
      if (y < minY) minY = y
    }
    return min[1] - minY
  }, [model, resolvedStandRotation])
  const [autoRotate, setAutoRotate] = useState(false)
  const [heatmapNoticeVisible, setHeatmapNoticeVisible] = useState(false)
  const [showBounds, setShowBounds] = useState(true)
  // Grid (ground plane + gridHelper) starts hidden: the plush is the subject, the floor is opt-in.
  const [showGrid, setShowGrid] = useState(false)
  // Backdrop + scene selection live in SceneProvider so they survive tool switches (Preview remounts
  // per tool via key={tool}). Built-in presets there are session-only previews; only imports are saved.
  const scene = useSceneMode() ?? EMPTY_SCENE_LIBRARY
  const { scenes, sceneId, importErrors, importScene, selectScene, choosePreset, presetId, deleteScene, setBackdropIndex, setCustomSize, setCustomAxis, customSizes, customAxes, customBases, reportCustomBase, plushPositionOverride, selectPlushPosition, scenesEnabled, centimetresPerUnit } = scene
  const activeScene = scene.activeScene
  const backdropIndex = scene.backdropIndex
  const backdrop = VIEWPORT_BACKDROPS[backdropIndex]
  const sceneActive = Boolean(activeScene)
  const sceneFileRef = useRef<HTMLInputElement>(null)
  // The provider owns the blob URL: it unzips the project's active scene once per selection, so the
  // viewport only ever sees a URL. Nothing here has to know a package is a zip.
  const sceneUrl = activeScene?.url ?? null
  // Grid + backdrop share one "Scene" flyout; this opens it. Both stay ephemeral (never persisted).
  const [sceneMenuOpen, setSceneMenuOpen] = useState(false)
  const [showPieceInfo, setShowPieceInfo] = useState(false)
  const [pieceInfoMode, setPieceInfoMode] = useState<PieceInfoMode>('id')
  // Fur shell quality is a global, ephemeral preview setting (like the grid toggle) - never persisted.
  const [furQuality, setFurQuality] = useState(DEFAULT_SHELLS)
  const [furQualityOpen, setFurQualityOpen] = useState(false)
  // Fur is one global display switch (like the grid): on renders the coat, off hides it and reveals
  // the sewn-seam overlay underneath. Per-fabric fur settings stay authored regardless.
  const [showFur, setShowFur] = useState(true)
  const furAvailable = shouldRenderFurShell(fabrics)
  const furQualityLabel = FUR_QUALITY_PRESETS.find((preset) => preset.shells === furQuality)?.name ?? 'Custom'
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>()
  const [blink, setBlink] = useState<{ pieceId: number; on: boolean }>()
  const [gizmoAxes, setGizmoAxes] = useState(() => cameraGizmoAxes(new Quaternion()))
  const [showHumanSize, setShowHumanSize] = useState(false)
  // Which custom object's reference-size popup is open, by marker name. The controls sit in the
  // viewport corner, a scene-active counterpart of the human reference control, not in the Scene
  // flyout â€” the flyout is the scene library's entry point and nothing else.
  const [openReference, setOpenReference] = useState<string | null>(null)
  const [unfold, setUnfold] = useState(0)
  const [hintVisible, setHintVisible] = useState(Boolean(hint))
  const humanSizeControl = useRef<HTMLDivElement>(null)
  const sizeControls = useRef<HTMLDivElement>(null)
  const modelFrame = useMemo(() => model ? getModelFrame(model) : undefined, [model])
  const pieceFrame = useMemo(() => model && pattern && focusRequest?.pieceId !== undefined ? getPieceFrame(model, pattern, focusRequest.pieceId) : undefined, [focusRequest, model, pattern])
  const modelSize = useMemo(() => model ? modelBoundsSize(model) : undefined, [model])
  const humanHeight = model && compareScale && compareScale > 0 ? humanHeightCm / compareScale : 0
  const comparison = useMemo(() => !modelFrame || !modelSize || !humanHeight ? undefined : createComparisonLayout(modelSize, humanHeight, modelFrame), [humanHeight, modelFrame, modelSize])
  const frame = comparison?.frame ?? modelFrame
  const plushX = comparison?.plushX ?? 0
  const humanX = comparison?.humanX ?? 0
  // The scene marker is the surface the plush stands on, so the anchor supplies the XZ + facing;
  // the model's own frame offset still has to lift its centre-origin base onto that surface (the
  // importer normalises every mesh around its centre), or the plush sinks half its height into the
  // marker, and the marker's own position is in scene units, so it is scaled into model units first.
  // ponytail: the comparison layout's plushX is still dropped while a scene is active, so
  // a custom scene plus compareScale (human reference) stays unsupported. Upgrade path: compose
  // plushX too instead of only the frame offset.
  // Every place the plush can stand: the scene's default plush position first, then its alternates.
  const plushSpots = activeScene ? [
    ...(activeScene.config.plush && !Array.isArray(activeScene.config.plush) ? [activeScene.config.plush] : []),
    ...(activeScene.config.plushPositions ?? []),
  ] : []
  // The plush stands on a clicked spot when there is one, otherwise on the scene's default.
  const plushAnchor = plushSpots.find((spot) => spot.name === plushPositionOverride) ?? plushSpots[0]
  // One control per name: a package may list the same marker twice, and the GLB holds one node for
  // it, so a second row would be a second React key driving the same prop.
  const customObjectNames = [...new Set(activeScene?.config.customObjects?.map((object) => object.name).filter((name): name is string => Boolean(name)) ?? [])]
  const modelOffset: Vec3 = modelFrame?.offset ?? [0, 0, 0]
  // The scene is authored in metres and the plush in the model's own units, both drawn in this one
  // world â€” this is the bridge, and it is applied to the scene as a whole (the group below) so prop
  // sizes, marker positions and radii all arrive in model units. A prop sized to 180 cm is then the
  // same physical size as a plush calibrated to 180 cm.
  const sceneUnit = sceneUnitInModelUnits(centimetresPerUnit)
  const modelGroupPosition: Vec3 = plushAnchor
    ? [plushAnchor.position[0] * sceneUnit + modelOffset[0], plushAnchor.position[1] * sceneUnit + modelOffset[1], plushAnchor.position[2] * sceneUnit + modelOffset[2]]
    : [modelOffset[0] + plushX, modelOffset[1], modelOffset[2]]
  const modelGroupQuaternion = plushAnchor ? plushAnchor.rotation : undefined
  useEffect(() => {
    setHintVisible(Boolean(hint))
    if (!hint) return
    const timeout = window.setTimeout(() => setHintVisible(false), 5000)
    return () => window.clearTimeout(timeout)
  }, [hint])
  const updateHumanHeight = (raw: string) => {
    const centimeters = toCentimeters(Number(raw), sizeUnit)
    if (Number.isFinite(centimeters) && centimeters > 0) onHumanHeightChange?.(Math.min(250, Math.max(50, centimeters)))
  }
  const stepHumanHeight = (direction: -1 | 1) => updateHumanHeight(String(fromCentimeters(humanHeightCm, sizeUnit) + direction))
  // Prop sizing takes the same input as the human reference: a size, along the prop's chosen axis,
  // in the project's unit.
  const updateCustomSize = (name: string, raw: string) => {
    const centimetres = toCentimeters(Number(raw), sizeUnit)
    if (Number.isFinite(centimetres) && centimetres > 0) setCustomSize(name, centimetres)
  }
  const stepCustomSize = (name: string, direction: -1 | 1) => {
    const current = customSizes[name] ?? customBases[name]
    if (current !== undefined) updateCustomSize(name, String(fromCentimeters(current, sizeUnit) + direction))
  }
  const [animating, setAnimating] = useState(false)
  // Each unfoldTrigger bump plays a one-shot round trip: 3D -> flat -> 3D.
  useEffect(() => {
    if (unfoldTrigger === 0) return
    setAnimating(true)
    const start = performance.now()
    const duration = 2600
    let frame = requestAnimationFrame(function tick(now) {
      const elapsed = Math.min(1, (now - start) / duration)
      // Triangle wave: rise to fully flat at the midpoint, then fold back.
      const wave = 1 - Math.abs(elapsed * 2 - 1)
      // Ease each leg so the fold accelerates and settles smoothly.
      setUnfold(wave < 0.5 ? 2 * wave * wave : 1 - Math.pow(-2 * wave + 2, 2) / 2)
      if (elapsed < 1) { frame = requestAnimationFrame(tick); return }
      setUnfold(0); setAnimating(false)
    })
    return () => { cancelAnimationFrame(frame); setUnfold(0); setAnimating(false) }
  }, [unfoldTrigger])
  useEffect(() => {
    if (!showHumanSize) return
    const close = (event: PointerEvent) => { if (!humanSizeControl.current?.contains(event.target as Node)) setShowHumanSize(false) }
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape') setShowHumanSize(false) }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', cancel)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', cancel) }
  }, [showHumanSize])
  useEffect(() => {
    if (!openReference) return
    const close = (event: PointerEvent) => { if (!sizeControls.current?.contains(event.target as Node)) setOpenReference(null) }
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpenReference(null) }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', cancel)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', cancel) }
  }, [openReference])
  const chooseView = (view: CameraView) => { setAutoRotate(false); setCameraCommand({ id: Date.now(), view }) }
  useEffect(() => {
    if (!focusRequest || !modelFrame) return
    setAutoRotate(false)
    if (!pieceFrame || focusRequest.pieceId === undefined) { setCameraCommand({ id: focusRequest.id }); setBlink(undefined); return }
    const focusedPieceId = focusRequest.pieceId
    const target = previewWorldPoint(pieceFrame.center, { offset: modelFrame.offset, center: modelFrame.center, groundedPivotY: groundedStandPivotY, plushX, rotation: resolvedStandRotation })
    const distance = Math.max(modelFrame.radius * .42, pieceFrame.radius / Math.sin(21 * Math.PI / 180) * 1.35)
    setCameraCommand({ id: focusRequest.id, target, direction: rotatePreviewVector(pieceFrame.direction, resolvedStandRotation), distance })
    setBlink({ pieceId: focusedPieceId, on: true })
    let visible = true
    const interval = window.setInterval(() => { visible = !visible; setBlink({ pieceId: focusedPieceId, on: visible }) }, 180)
    const timeout = window.setTimeout(() => { window.clearInterval(interval); setBlink(undefined) }, 2000)
    return () => { window.clearInterval(interval); window.clearTimeout(timeout) }
  }, [focusRequest, groundedStandPivotY, modelFrame, pieceFrame, plushX, resolvedStandRotation])
  const updateGizmo = useCallback((axes: GizmoAxis[]) => setGizmoAxes(axes), [])

  return <section className={`viewport${compareScale ? ' size-preview' : ''}${onSurfaceClick || onChoosePathVertex ? ' surface-interactive' : ''}`} aria-label="3D model preview" onContextMenu={enablePan ? (event) => event.preventDefault() : undefined}>{model && frame && modelFrame ? <><Canvas dpr={[1, 2]} frameloop={continuousRotate || autoRotate || animating ? 'always' : 'demand'} camera={{ position: [1.7, 1.2, 1.7], fov: 42 }}>{!sceneActive && <color attach="background" args={[backdrop.color]} />}{!sceneActive && <fog attach="fog" args={[backdrop.color, frame.floorSize * 1.2, frame.floorSize * 3]} />}{!sceneActive && <BackdropSync color={backdrop.color} />}{sceneActive && sceneUrl && <Suspense fallback={null}><group scale={sceneUnit}><SceneModel url={sceneUrl} /><SceneShading url={sceneUrl} /><SceneSpotMarkers url={sceneUrl} markers={plushSpots} occupiedName={plushAnchor?.name ?? null} /><SceneCustomScales url={sceneUrl} names={customObjectNames} customSizes={customSizes} customAxes={customAxes} reportCustomBase={reportCustomBase} centimetresPerUnit={centimetresPerUnit} />{plushSpots.length > 1 && <ScenePlushSpots markers={plushSpots} onSelect={selectPlushPosition} radius={frame.radius * 0.05 / sceneUnit} />}</group></Suspense>}<ambientLight intensity={0.75} /><directionalLight position={[3, 5, 4]} intensity={3.4} color="#ffe5d2" /><directionalLight position={[-3, 1, -2]} intensity={1.2} color="#70a99c" /><group position={modelGroupPosition} quaternion={modelGroupQuaternion}><group position={[modelFrame.center[0], groundedStandPivotY, modelFrame.center[2]]} quaternion={resolvedStandRotation}><group position={[-modelFrame.center[0], 0, -modelFrame.center[2]]}><Model model={model} pattern={pattern} fabrics={fabrics} markingAssets={markingAssets} markings={markings} markingCanvas={markingCanvas} selectedPieceId={selectedPieceId} blinkingPieceId={blink?.pieceId} blinkOn={blink?.on} pieceInfoMode={showPieceInfoControl && showPieceInfo ? pieceInfoMode : undefined} seamEdges={seamEdges} pathStartVertex={pathStartVertex} pathPreviewEdges={pathPreviewEdges} pathPreviewRemove={pathPreviewRemove} neutralColor={neutralColor} modelToPhysicalScale={modelToPhysicalScale} unfold={unfold} knifeSegment={knifeSegment} onKnifeClick={onKnifeClick} onKnifeHover={onKnifeHover} onChoosePathVertex={onChoosePathVertex} onHoverPathVertex={onHoverPathVertex} onSelect={onSelect} onSurfaceClick={onSurfaceClick} onSurfaceMove={onSurfaceMove} furQuality={furQuality} showFur={showFur} furShadeFloor={backdrop.shadeFloor} />{boundsScale && showBounds && <ModelBounds model={model} modelToPhysicalScale={boundsScale} coordinateFrame={coordinateFrame ?? { right: [1, 0, 0], up: [0, 1, 0], front: [0, 0, 1] }} unit={sizeUnit} rounded={roundedSize} />}</group></group></group>{orientationGuide && <OrientationGuide size={frame.floorSize} />}{!sceneActive && humanHeight > 0 && <HumanReference height={humanHeight} x={humanX} />}{measurementPoints && <MeasurementGuide points={measurementPoints} />}{showGrid && <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><planeGeometry args={[frame.floorSize, frame.floorSize]} /><meshStandardMaterial color="#17201d" roughness={0.94} /></mesh>}{showGrid && <gridHelper args={[frame.floorSize, 20, "#40564f", "#24332e"]} position={[0, 0.002, 0]} raycast={() => null} />}<CameraRig autoRotate={continuousRotate || autoRotate} enablePan={enablePan} closeZoom={seamEdges ? 3 : 1} command={cameraCommand} frame={frame} onInterrupt={() => { if (!continuousRotate) setAutoRotate(false) }} onCameraChange={updateGizmo} />{onReady && <SceneReady onReady={onReady} />}<Environment preset="night" /></Canvas>{!hideCameraPanel && <><div className="camera-panel" aria-label="Camera views"><span>Focus</span><NavigationGizmo axes={gizmoAxes} onChoose={chooseView} /><button className={autoRotate ? 'microwave active' : 'microwave'} type="button" aria-pressed={autoRotate} onClick={() => setAutoRotate((active) => !active)}><b>â†»</b>{autoRotate ? 'Stop microwave' : 'Microwave'}</button></div><div className="viewport-tools" aria-label="Viewport display options">{onToggleCutMirror && <ViewportTool icon="â‡‹" label={`Mirror: ${cutMirrorEnabled ? 'on' : 'off'}`} active={Boolean(cutMirrorEnabled)} onClick={onToggleCutMirror} />}{showPieceInfoControl && <ViewportTool icon="i" label="Show info" active={showPieceInfo} onClick={() => setShowPieceInfo((visible) => !visible)}>{showPieceInfo && <div className="viewport-tool-menu" aria-label="Pattern information mode">{(['id', 'name'] as PieceInfoMode[]).map((mode) => <button key={mode} className={pieceInfoMode === mode ? 'active' : ''} type="button" aria-pressed={pieceInfoMode === mode} onClick={() => setPieceInfoMode(mode)}>{mode}</button>)}</div>}</ViewportTool>}{showStretchHeatmap && <ViewportTool icon="â—" label="Stretch heatmap" active={heatmapNoticeVisible} onClick={() => setHeatmapNoticeVisible(true)}>{heatmapNoticeVisible && <div className="viewport-tool-menu" aria-label="Stretch heatmap notice"><span>currently heatmap doesn't available</span><button type="button" onClick={() => setHeatmapNoticeVisible(false)}>âœ•</button></div>}</ViewportTool>}<ViewportTool icon="â–¦" label={`Scene: grid ${showGrid ? 'on' : 'off'}, backdrop ${backdrop.name}${activeScene ? `, scene ${activeScene.name}` : ''}`} active={sceneMenuOpen || showGrid || backdropIndex !== 0 || Boolean(activeScene)} onClick={() => setSceneMenuOpen((open) => !open)}>{sceneMenuOpen && <div className="viewport-tool-menu scene" aria-label="Scene options"><button className={`scene-grid${showGrid ? ' active' : ''}`} type="button" aria-pressed={showGrid} onClick={() => setShowGrid((visible) => !visible)}>Grid {showGrid ? 'on' : 'off'}</button>{VIEWPORT_BACKDROPS.map((option, index) => <button key={option.name} className={backdropIndex === index && !activeScene ? 'active' : ''} type="button" aria-pressed={backdropIndex === index && !activeScene} onClick={() => { setBackdropIndex(index); choosePreset(null) }}>{option.name}</button>)}{scenesEnabled && <><span className="scene-section-label">Presets</span><button className={presetId === null ? 'active' : ''} type="button" aria-pressed={presetId === null} onClick={() => choosePreset(null)}>None</button>{scene.presets.map((preset) => <button key={preset.id} className={presetId === preset.id ? 'active' : ''} type="button" aria-pressed={presetId === preset.id} onClick={() => choosePreset(preset.id)}>{preset.name}</button>)}<span className="scene-section-label">Project scenes</span>{scenes.map((row) => <span key={row.id} className="scene-row"><button className={presetId === null && sceneId === row.id ? 'active' : ''} type="button" aria-pressed={presetId === null && sceneId === row.id} onClick={() => selectScene(row.id)}>{row.name}</button><button className="scene-delete" type="button" aria-label={`Remove ${row.name} from this project`} title={`Remove ${row.name} from this project`} onClick={() => deleteScene(row.id)}>âœ•</button></span>)}<button className="scene-import" type="button" onClick={() => sceneFileRef.current?.click()}>Importâ€¦</button><input ref={sceneFileRef} className="scene-file-input" type="file" accept=".zip" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importScene(file); event.target.value = '' }} />{importErrors.length > 0 && <span className="scene-import-error">{importErrors[0]}</span>}</>}</div>}</ViewportTool>{boundsScale && <ViewportTool icon="â–¡" label={`Dimensions ${showBounds ? 'on' : 'off'}`} active={showBounds} onClick={() => setShowBounds((visible) => !visible)} />}{showRotateMode && rotateMode && <ViewportTool icon="âŸ³" label="Rotate mode" active={rotateMode.rotateActive} onClick={rotateMode.toggleRotate}>{rotateMode.rotateActive && <div className="viewport-tool-menu axes" aria-label="Rotate model">{(['x', 'y', 'z'] as const).map((axis) => <button key={axis} type="button" className={`rotate-axis-btn rotate-axis-${axis}`} aria-label={`Rotate ${axis} +90Â°`} onClick={() => rotateMode.rotate(axis)}>{axis.toUpperCase()}</button>)}</div>}</ViewportTool>}{onToggleSymmetry && <ViewportTool icon="â—§" label={`Symmetry: ${symmetricAssignment !== false ? 'on' : 'off'}`} active={symmetricAssignment !== false} onClick={() => onToggleSymmetry(symmetricAssignment === false)} />}{furAvailable && <ViewportTool icon="â‰‹" label={`Fur quality: ${furQualityLabel}`} active={furQualityOpen} onClick={() => setFurQualityOpen((open) => !open)}>{furQualityOpen && <div className="viewport-tool-menu" aria-label="Fur quality"><button type="button" className="fur-show-toggle" aria-pressed={showFur} onClick={() => setShowFur((on) => !on)}>Show fur: {showFur ? 'on' : 'off'}</button>{FUR_QUALITY_PRESETS.map((preset) => <button key={preset.name} className={furQuality === preset.shells ? 'active' : ''} type="button" aria-pressed={furQuality === preset.shells} onClick={() => setFurQuality(preset.shells)}>{preset.name}</button>)}<label className="fur-quality-custom"><span>Custom</span><input type="number" min={2} max={MAX_SHELLS} step={1} value={furQuality} aria-label="Custom shell count" onChange={(event) => setFurQuality(Math.max(2, Math.min(MAX_SHELLS, Math.round(Number(event.target.value) || 2))))} /></label></div>}</ViewportTool>}</div></>}{orientationGuide && <div className="orientation-label">Front of plushie <b>â†’ +Z</b></div>}{!sceneActive && humanHeight > 0 && <div className="human-size-control" ref={humanSizeControl}><button className="human-label" type="button" aria-expanded={showHumanSize} aria-controls="human-size-popup" onClick={() => setShowHumanSize((visible) => !visible)}>Human reference <b>{formatDimension(fromCentimeters(humanHeightCm, sizeUnit))} {unitLabel(sizeUnit)}</b><span aria-hidden="true">{showHumanSize ? 'Ã—' : 'â†•'}</span></button>{showHumanSize && <div className="human-size-popup" id="human-size-popup"><small>Reference height</small><div className="dimension-spinbutton"><div className="dimension-spin-value"><input autoFocus aria-label={`Human height in ${sizeUnit === 'cm' ? 'centimeters' : 'inches'}`} type="number" min={sizeUnit === 'cm' ? 50 : 19.7} max={sizeUnit === 'cm' ? 250 : 98.4} step="1" value={displaySize(fromCentimeters(humanHeightCm, sizeUnit), roundedSize)} onChange={(event) => updateHumanHeight(event.target.value)} /><b>{unitLabel(sizeUnit)}</b></div><div className="dimension-spin-actions"><button type="button" aria-label="Decrease human height" onClick={() => stepHumanHeight(-1)}>âˆ’</button><button type="button" aria-label="Increase human height" onClick={() => stepHumanHeight(1)}>+</button></div></div></div>}</div>}{sceneActive && humanHeight > 0 && customObjectNames.length > 0 && <div className="scene-size-controls" ref={sizeControls}>{customObjectNames.map((name, index) => { const axis = customAxes[name] ?? 'y'; const centimetres = customSizes[name] ?? customBases[name]; const label = sceneMarkerDisplayName(name); const popupId = `scene-size-popup-${index}`; return <div key={name} className="scene-size-control"><button className="human-label" type="button" aria-expanded={openReference === name} aria-controls={popupId} onClick={() => setOpenReference((open) => (open === name ? null : name))}>{label} reference <b>{centimetres === undefined ? 'â€”' : `${formatDimension(fromCentimeters(centimetres, sizeUnit))} ${unitLabel(sizeUnit)}`}</b><span aria-hidden="true">{openReference === name ? 'Ã—' : 'â†•'}</span></button>{openReference === name && <div className="human-size-popup" id={popupId}><small>{label} reference</small><div className="scene-size-axis">{SCENE_AXES.map((option) => <button key={option} type="button" className={axis === option ? 'active' : ''} aria-pressed={axis === option} aria-label={`Size ${label} along ${option.toUpperCase()}`} onClick={() => setCustomAxis(name, option)}>{option.toUpperCase()}</button>)}</div><div className="dimension-spinbutton"><div className="dimension-spin-value"><input autoFocus type="number" min={0.1} step="1" value={centimetres === undefined ? '' : displaySize(fromCentimeters(centimetres, sizeUnit), roundedSize)} aria-label={`${label} size in ${sizeUnit === 'cm' ? 'centimeters' : 'inches'} along ${axis.toUpperCase()}`} onChange={(event) => updateCustomSize(name, event.target.value)} /><b>{unitLabel(sizeUnit)}</b></div><div className="dimension-spin-actions"><button type="button" aria-label={'Decrease ' + label} onClick={() => stepCustomSize(name, -1)}>âˆ’</button><button type="button" aria-label={'Increase ' + label} onClick={() => stepCustomSize(name, 1)}>+</button></div></div></div>}</div> })}</div>}</> : <div className="empty-preview"><div className="preview-orbit"><span /></div><p>Model preview</p><small>Your mesh will appear here after validation.</small></div>}{hint && hintVisible && <div className="viewport-hint">{hint}</div>}<div className="viewport-note">Left drag orbit{enablePan ? ' / Right drag pan' : ''} / Scroll zoom</div></section>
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
    const semanticArrow = (direction: Vec3, text: string, sideDirection?: Vec3) => {
      const length = Math.hypot(...direction)
      const unitDirection = direction.map((component) => component / length) as Vec3
      const dominantAxis = unitDirection.reduce((best, value, axis) => Math.abs(value) > Math.abs(unitDirection[best]) ? axis : best, 0)
      const corner = [0, 1, 2].map((axis) => unitDirection[axis] >= 0 ? min[axis] : max[axis]) as Vec3
      if (sideDirection) {
        const sideLength = Math.hypot(...sideDirection)
        const sideUnit = sideDirection.map((component) => component / sideLength) as Vec3
        const sideAxis = sideUnit.reduce((best, value, axis) => Math.abs(value) > Math.abs(sideUnit[best]) ? axis : best, 0)
        corner[sideAxis] = sideUnit[sideAxis] >= 0 ? max[sideAxis] : min[sideAxis]
      }
      const start = [...corner] as Vec3
      const end = [...corner] as Vec3
      end[dominantAxis] = unitDirection[dominantAxis] >= 0 ? max[dominantAxis] : min[dominantAxis]
      return { start, end, text }
    }
    return { geometry: built, arrowSize: largest * .035, arrows: [
      semanticArrow(coordinateFrame.right, `W ${label(dimensions.width)}`, coordinateFrame.front),
      semanticArrow(coordinateFrame.up, `H ${label(dimensions.height)}`),
      semanticArrow(coordinateFrame.front, `L ${label(dimensions.length)}`, coordinateFrame.right),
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

function useMarkingTexture(assets: MarkingAsset[], markings: PatternMarking[], baked?: HTMLCanvasElement) {
  const [texture, setTexture] = useState<CanvasTexture>()
  useEffect(() => {
    let cancelled = false
    if (baked) { const next = new CanvasTexture(baked); next.colorSpace = SRGBColorSpace; setTexture(next); return () => { cancelled = true } }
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
  }, [assets, markings, baked])
  useEffect(() => () => texture?.dispose(), [texture])
  return texture
}

/**
 * Paints every piece's grain field into a UV-space canvas so the 3D mesh shows the same
 * repeated arrows as the 2D piece preview. Pattern tool only (`enabled`). The nap is resolved via
 * `resolveFurNap` â€” the exact same function `createFurShell` uses to compute `aComb.xyz` â€” so the
 * arrows match the fur the shell bends, including on mirrored copies (the measured mirror map is
 * applied inside the helper). ponytail: fixed 1024Â² texture and per-piece bbox grid â€” same density
 * heuristic as the preview.
 */
function useDirectionTexture(model: ProjectModel, pattern: PatternPiece[] | undefined, enabled: boolean) {
  const [texture, setTexture] = useState<CanvasTexture>()
  // Redraw when a stored direction changes, or when mirroring is re-classified.
  const signature = enabled && pattern ? pattern.map((piece) => piece.direction ? `${piece.id}:${piece.direction.flat().join(',')}` : piece.mirrored ? `${piece.id}:m` : '').filter(Boolean).join('|') : ''
  useEffect(() => {
    if (!signature || !pattern) { setTexture(undefined); return }
    const piecesById = new Map(pattern.map((piece) => [piece.id, piece]))
    // A mirrored copy's grain is its template's, carried through the copy's own UV mirror map.
    // The mirror axis is auto-detected per mesh, so this must be measured, not assumed to be a u-flip.
    const uvMaps = mirroredUvMaps(model, pattern)

    const size = 1024, canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const context = canvas.getContext('2d')
    if (!context) return
    context.strokeStyle = '#4bc0ff'
    context.lineCap = 'round'
    context.lineJoin = 'round'
    pattern.forEach((piece) => {
      // Same nap resolution as the fur shell (which projects this through the face Jacobian into
      // world space and stores it in aComb.xyz). undefined = no arrow drawn (matches no bend).
      const nap = resolveFurNap(piece.id, piecesById, uvMaps)
      if (!nap) return

      const triangles = piece.faceIds.flatMap((faceId) => {
        const uvs = model.faces[faceId]?.uvs.map((uvId) => model.uvs[uvId])
        // UV -> texture pixels; v is flipped because canvas y grows downward.
        return uvs?.every(Boolean) ? [uvs.map(([u, v]) => [u * size, (1 - v) * size] as Vec2)] : []
      })
      if (!triangles.length) return
      const points = triangles.flat()
      const minX = Math.min(...points.map((point) => point[0])), maxX = Math.max(...points.map((point) => point[0]))
      const minY = Math.min(...points.map((point) => point[1])), maxY = Math.max(...points.map((point) => point[1]))
      const span = Math.max(maxX - minX, maxY - minY)
      if (span <= 0) return
      const step = span / 4.5, length = step * .6, head = length * .32
      // nap is unit length in the copy's own UV frame. Negate v because canvas y grows downward,
      // matching the UV -> pixel mapping above.
      const angle = Math.atan2(-nap[1], nap[0])
      const dx = Math.cos(angle), dy = Math.sin(angle)
      context.save()
      context.beginPath()
      triangles.forEach(([a, b, c]) => { context.moveTo(a[0], a[1]); context.lineTo(b[0], b[1]); context.lineTo(c[0], c[1]); context.closePath() })
      context.clip()
      context.lineWidth = Math.max(1, span * .016)
      context.beginPath()
      for (let y = minY; y <= maxY + step; y += step) for (let x = minX; x <= maxX + step; x += step) {
        const tip: Vec2 = [x + dx * length / 2, y + dy * length / 2]
        const wing = (offset: number): Vec2 => [tip[0] - head * Math.cos(angle - offset), tip[1] - head * Math.sin(angle - offset)]
        const [lx, ly] = wing(Math.PI / 6), [rx, ry] = wing(-Math.PI / 6)
        context.moveTo(x - dx * length / 2, y - dy * length / 2); context.lineTo(tip[0], tip[1])
        context.moveTo(lx, ly); context.lineTo(tip[0], tip[1]); context.lineTo(rx, ry)
      }
      context.stroke()
      context.restore()
    })
    const next = new CanvasTexture(canvas)
    next.colorSpace = SRGBColorSpace
    setTexture(next)
  }, [model, pattern, signature])
  useEffect(() => () => texture?.dispose(), [texture])
  return texture
}

/**
 * Bakes piece info labels (ids or names) into a UV-space canvas texture. Runs fresh on every
 * mount and whenever the model or pattern changes â€” a seam/cut edit therefore re-bakes both
 * modes (their placement depends on the piece footprints), so no result cache is kept.
 */
function usePieceInfoTexture(model: ProjectModel, pattern: PatternPiece[] | undefined, mode: PieceInfoMode | undefined) {
  const [texture, setTexture] = useState<CanvasTexture>()
  // Mirrored copies reuse their template's label placement through the measured UV mirror map,
  // so a piece set full of copy&flip pieces costs one placement search, not one per copy.
  // Computed only while the info overlay is on; off = zero cost.
  const mirrorMaps = useMemo(() => (mode && pattern ? mirroredUvMaps(model, pattern) : undefined), [model, pattern, mode])
  useEffect(() => {
    if (!mode || !pattern) { setTexture(undefined); return }
    const size = 2048
    const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size
    const context = canvas.getContext('2d'); if (!context) return
    const labels = computePieceInfoLabels(model, pattern, mode, size, (text, fontSize) => {
      context.font = `800 ${fontSize}px 'DM Mono', monospace`
      return context.measureText(text).width
    }, mirrorMaps)
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    labels.forEach((label) => {
      const { cx, cy, fontSize, rotation, triangles } = label
      context.save()
      context.beginPath()
      triangles.forEach((pts) => { context.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(([x, y]) => context.lineTo(x, y)); context.closePath() })
      context.clip()
      context.translate(cx, cy)
      context.rotate(rotation * Math.PI / 180)
      context.font = `800 ${fontSize}px 'DM Mono', monospace`
      context.lineJoin = 'round'
      context.lineWidth = Math.max(2, fontSize * .16)
      context.strokeStyle = '#000'
      context.strokeText(label.text, 0, 1)
      context.fillStyle = '#fff'
      context.fillText(label.text, 0, 1)
      context.restore()
    })
    const next = new CanvasTexture(canvas)
    next.colorSpace = SRGBColorSpace
    setTexture(next)
  }, [model, pattern, mode, mirrorMaps])
  useEffect(() => () => texture?.dispose(), [texture])
  return texture
}

function Metric({ value, label }: { value: string | number; label: string }) { return <div><strong>{value}</strong><span>{label}</span></div> }


function ExportProjectDialog({ project, busy, error, onCancel, onExport }: { project: StudioDocument; busy: boolean; error: string; onCancel: () => void; onExport: () => void }) {
  const summary = archiveSummary(project)
  return <div className="export-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel() }}><section className="export-dialog" role="dialog" aria-modal="true" aria-labelledby="export-dialog-title"><h2 id="export-dialog-title">Pack {project.name}</h2><div className="export-summary"><div><strong>{summary.pieces}</strong><span>unique pieces</span></div><div><strong>{summary.fabrics}</strong><span>fabrics</span></div><div><strong>{summary.markingImages}</strong><span>artwork</span></div><div><strong>{formatBytes(summary.estimatedBytes)}</strong><span>source size</span></div></div>{error && <div className="error" role="alert">{error}</div>}<div className="export-dialog-actions"><button type="button" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" type="button" disabled={busy} onClick={onExport}>{busy ? 'Packing project...' : 'Create .riverify'}<span>â†’</span></button></div></section></div>
}

function formatBytes(bytes: number): string { return bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB` }

function Credits() {
  const [data, setData] = useState<CreditsData>()
  useEffect(() => {
    let cancelled = false
    fetch(CREDITS_JSON_URL).then((response) => response.json()).then((json) => { if (!cancelled) setData(parseCredits(json)) }).catch(() => {})
    return () => { cancelled = true }
  }, [])
  if (!data) return <main className="app-shell"><Header backLabel="Back to dashboard" /><section className="workspace credits-page"><div className="credits-content"><h1>Credits</h1></div></section></main>
  return <main className="app-shell"><Header backLabel="Back to dashboard" /><section className="workspace credits-page"><div className="credits-content"><h1>{data.title}</h1>{data.sections.map((section, index) => <div className="credits-section" key={index}>{section.license && (section.licenseUrl ? <a className="credits-license" href={section.licenseUrl} target="_blank" rel="noopener noreferrer">{section.license}</a> : <span className="credits-license">{section.license}</span>)}{section.image && <img className="credits-thumb" src={section.image} alt="" />}<div><h2>{section.heading}</h2><p dangerouslySetInnerHTML={{ __html: section.text }} />{section.links?.map((link, linkIndex) => <p key={linkIndex}><a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a></p>)}</div></div>)}</div></section></main>
}

function Dashboard() {
  const navigate = useNavigate()
  const { projects, loading, remove, duplicate } = useProjects()
  const { drafts, loading: draftsLoading, remove: removeDraft } = useImportDrafts()
  const [projectQuery, setProjectQuery] = useState('')
  const visibleProjects = filterByName(projects, projectQuery)
  if (loading || draftsLoading) return <LoadingScreen />
  return <main className="app-shell"><Header /><section className="workspace dashboard"><div className="dashboard-head"><div><h1>Turn your 3D model into plush.</h1></div><div className="dashboard-actions"><Link className="project-import" to="/lab3">Stretch lab 3</Link><Link className="project-import" to="/lab2">Stretch lab 2</Link><Link className="project-import" to="/lab">Stretch lab</Link><Link className="project-import" to="/lab-marking">Marking lab</Link><Link className="project-import" to="/import">Import project</Link><button className="secondary" onClick={() => navigate('/new?sample=1')}>Load sample <span aria-hidden="true">âœ¦</span></button><button className="primary" onClick={() => navigate('/new')}>New project <span>+</span></button></div></div>{drafts.length > 0 && <div className="project-section"><div className="section-title"><h2>Preparation drafts</h2><span>{drafts.length} resumable</span></div><div className="project-grid">{drafts.map((draft) => <article className="project-card" key={draft.id}><Link to={`/prepare/${draft.id}`}><div className="project-thumb"><span>{draft.issueIds.length}</span><small>findings</small></div><div className="project-details"><h3>{draft.projectName}</h3><p>{draft.status.replace('-', ' ')}</p></div></Link><button className="delete-button" onClick={() => { if (confirmAction(`Delete the preparation draft â€œ${draft.projectName}â€? This cannot be undone.`)) void removeDraft(draft.id) }}>Delete</button></article>)}</div></div>}<div className="project-section"><div className="section-title"><h2>Recent projects</h2><label className="dashboard-search"><input type="search" placeholder="Filter by name" value={projectQuery} onChange={(event) => setProjectQuery(event.target.value)} aria-label="Filter projects by name" /></label><span>{projects.length} saved locally</span></div>{projects.length ? <div className="project-grid">{visibleProjects.length ? visibleProjects.map((project) => <article className="project-card" key={project.id}><Link to={`/workspace/${project.id}?tool=Showcase`}><div className="project-thumb">{project.thumbnail ? <img className="project-thumb-image" src={project.thumbnail} alt="" /> : <><span>{project.pieceSet?.pieces.filter((piece) => (piece.templateId ?? piece.id) === piece.id).length ?? 0}</span><small>pieces</small></>}</div><div className="project-details"><h3>{project.name}</h3><p>Updated {new Date(project.updatedAt).toLocaleDateString()}</p></div></Link><button className="delete-button" onClick={() => { void duplicate(project.id) }}>Duplicate</button><button className="delete-button" onClick={() => { if (confirmAction(`Delete â€œ${project.name}â€? This cannot be undone.`)) void remove(project.id) }}>Delete</button></article>) : <p className="support">No project matches â€œ{projectQuery}â€.</p>}</div> : <div className="empty-projects"><span>Nothing on the cutting table yet.</span><Link to="/new">Create a project</Link></div>}</div></section></main>
}

function Editor() {
  const { documentId } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTool = workspaceTool(searchParams.get('tool'))
  const tool = activeTool.id
  const location = useLocation()
  const importNotice = (location.state as { importNotice?: string } | null)?.importNotice
  const cutTool = tool === 'Cutter'
  const { document: project, dispatch, dispatchSoon, undo, redo, canUndo, canRedo, saveState, isDirty, loadSnapshotDocument } = useDocumentSession(documentId)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      if (!(event.metaKey || event.ctrlKey) || typing) return
      const key = event.key.toLowerCase()
      if (key === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
      } else if (key === 'y') {
        event.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])
  useUnsavedChangesGuard(isDirty)
  // Mounted above the early returns (rules of hooks): `project` may still be undefined while loading.
  const history = useDocumentHistory(project?.id, loadSnapshotDocument)
  const decoration = useDecorationToolController(project?.pieceSet?.pieces, project?.decorationLayer?.assets, project?.decorationLayer?.elements, dispatch, dispatchSoon)
  const materials = useMaterialsToolController(project?.materialPlan?.fabrics, project?.pieceSet?.pieces, dispatchSoon, project?.materialPlan?.symmetricAssignment !== false)
  const pieces = usePiecesToolController(project?.pieceSet?.pieces, dispatch)
  const cut = useCutToolController(project, cutTool, dispatch, pieces.resetSelection)
  const [sceneReady, setSceneReady] = useState(false)
  const calibration = useCalibrationToolController(project?.sourceMesh ?? undefined, dispatchSoon)
  const [editingProjectName, setEditingProjectName] = useState(false)
  const [projectNameDraft, setProjectNameDraft] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [exportError, setExportError] = useState('')
  const patternLayout = useMemo(() => piecesPatternLayout(project?.sourceMesh?.model, project?.pieceSet?.pieces), [project?.sourceMesh?.model, project?.pieceSet?.pieces])
  const overviewDimensions = useMemo(() => tool === 'Showcase' && project?.sourceMesh ? dimensionsFromFrameScale(project.sourceMesh.model, { modelToPhysicalScale: project.sourceMesh.modelToPhysicalScale }, project.sourceMesh.coordinateFrame) : undefined, [project, tool])
  // Showcase statistic. Deferred: sparrow is async, and a tab switch must not block on a 30 s solve.
  // Shows the shelf-pack count until the sparrow answer lands, then the real one.
  const [overviewPrintPages, setOverviewPrintPages] = useState(0)
  useEffect(() => {
    if (tool !== 'Showcase' || !project?.sourceMesh || !project.pieceSet || !project.materialPlan || !project.productionProfile) { setOverviewPrintPages(0); return }
    const source = { name: project.name, sourceMesh: project.sourceMesh, pieceSet: project.pieceSet, materialPlan: project.materialPlan, productionProfile: project.productionProfile }
    let active = true
    setOverviewPrintPages(createPrintLayout(source, project.productionProfile.paper).pages.length + 1)
    void createSparrowPrintLayout(source, project.productionProfile.paper)
      .then((layout) => { if (active) setOverviewPrintPages(layout.pages.length + 1) })
      .catch(() => {})
    return () => { active = false }
  }, [project, tool])
  // Changes only when appearance-affecting data changes; keys the off-screen thumbnail capture.
  const thumbnailSignature = useMemo(() => {
    if (!project?.sourceMesh || !project.pieceSet || !project.materialPlan) return undefined
    const orientation = project.sourceMesh.previewOrientation ? `${project.sourceMesh.previewOrientation.up.join('|')}/${project.sourceMesh.previewOrientation.front.join('|')}` : 'default'
    return `${project.sourceMesh.model.faces.length}:${project.pieceSet.pieces.length}:${project.materialPlan.fabrics.map((fabric) => `${fabric.id}=${fabric.value}`).join(',')}:${orientation}`
  }, [project])
  const [viewportFocused, setViewportFocused] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const chooseTool = (nextTool: WorkspaceToolId) => { if (nextTool === tool) return; setSceneReady(nextTool === 'Print'); setSearchParams({ tool: nextTool }) }
  useEditorShortcuts({
    toolCount: WORKSPACE_TOOLS.length,
    isTyping: () => false,
    // The help overlay covers the viewport, so a shortcut that acts on the editor has to dismiss it
    // first - otherwise pressing the `F` it just documented looks like a no-op.
    onTool: (index) => { setHelpOpen(false); chooseTool(WORKSPACE_TOOLS[index].id) },
    onFocusViewport: () => { setHelpOpen(false); setViewportFocused((value) => !value) },
    onToggleHelp: () => setHelpOpen((value) => !value),
  })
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
  /** Print and the lab own the whole viewport: no 3D scene, no inspector column, no HUD. */
  const outputView = tool === 'Print'
  // Custom scenes belong to the tools that work at physical scale â€” the document showcase and the scale
  // calibration. Everywhere else the viewport is the plain backdrop with the grid, and no package is
  // fetched or unzipped, so the scene list lives here rather than in the tool registry.
  const sceneTool = SCENE_TOOLS.includes(tool)
  const infoTitle = activeTool.inspectorTitle
  const overview = overviewDimensions && <section className="overview-statistics"><h3>Statistics</h3><div className="editor-stats"><Metric value={pieces.representatives.length} label="unique pieces" /><Metric value={activeProject.materialPlan?.fabrics.length ?? 0} label="colors" /><Metric value={`${formatDimension(overviewDimensions.length)} Ã— ${formatDimension(overviewDimensions.width)} Ã— ${formatDimension(overviewDimensions.height)} cm`} label="length Ã— width Ã— height" /><Metric value={overviewPrintPages} label={`pages (${activeProject.productionProfile.paper} + cover)`} /></div></section>
  const inspector = <InspectorHost tool={tool} nodes={{
    Showcase: <DocumentToolInspector documentName={activeProject.name} editingName={editingProjectName} nameDraft={projectNameDraft} importNotice={importNotice} overview={overview} onNameDraftChange={setProjectNameDraft} onBeginRename={() => { setProjectNameDraft(activeProject.name); setEditingProjectName(true) }} onSaveName={() => void saveProjectName()} onCancelRename={() => { setProjectNameDraft(activeProject.name); setEditingProjectName(false) }} onOpenExport={() => { setExportError(''); setExportOpen(true) }} cloud={<CloudSavePanel project={activeProject} />} history={{ snapshots: history.snapshots, busy: history.busy, onCapture: () => { void captureSnapshot(activeProject, 'manual').then(() => history.refresh()) }, onRestore: (id) => void history.restore(id), onRemove: (id) => void history.remove(id) }} />,
    Cutter: <><>{hasCutData && <CutToolWorkspace model={activeProject.sourceMesh!.model} pieces={activeProject.pieceSet!.pieces} selectedPieceId={pieces.selectedPieceId} onSelect={pieces.focusPiece} />}</><div className="editor-info-content">{hasCutData ? <CutToolInspector documentName={activeProject.name} model={activeProject.sourceMesh!.model} pieces={activeProject.pieceSet!.pieces} savedEdges={cut.savedEdges} draft={cut.draft!.edges} changed={cut.changed} canUndo={cut.canUndo} canRedo={cut.canRedo} applying={cut.applying} error={cut.error} onUndo={cut.undo} onRedo={cut.redo} onReset={cut.reset} onApply={() => void cut.apply()} playAnimation={cut.playAnimation} onTogglePlayAnimation={() => cut.setPlayAnimation((on) => !on)} knifeEnabled={cut.knifeEnabled} autoSeam={cut.autoSeam} onToggleKnife={cut.toggleKnife} onToggleAutoSeam={(checked) => cut.setAutoSeam(checked)} /> : <p className="support">Cut editing is unavailable until this compatibility document has been migrated to schema-3.</p>}</div></>,
    Pattern: <div className="editor-info-content pattern-info-content"><h2>{infoTitle}</h2><PiecesToolInspector pieces={activeProject.pieceSet!.pieces} openPieceId={pieces.openPieceId} previews={patternLayout?.pieces} flipY={patternLayout?.flipY} onToggle={pieces.togglePieceMenu} onChangeName={(name) => pieces.selectedPiece && pieces.updatePiece(pieces.selectedPiece.id, { name })} onChangeIncludeInPrint={(includeInPrint) => pieces.selectedPiece && pieces.updatePiece(pieces.selectedPiece.id, { includeInPrint })} onChangeCopyCount={pieces.updateCopyCount} onChangeDirection={(direction) => pieces.selectedPiece && pieces.updatePiece(pieces.selectedPiece.id, { direction })} onFinishName={pieces.finishPieceName} onMovePiece={(fromTemplateId, toTemplateId) => dispatch({ type: 'replace-pieces', pieces: movePieceBlocks(activeProject.pieceSet!.pieces, fromTemplateId, toTemplateId) })} onBulkUpdate={(templateIds, changes) => dispatch({ type: 'replace-pieces', pieces: activeProject.pieceSet!.pieces.map((piece) => (piece.templateId ?? piece.id) === piece.id && templateIds.includes(piece.id) ? { ...piece, ...changes } : piece) })} /></div>,

    Color: <div className="editor-info-content"><h2>{infoTitle}</h2>{hasMaterialData ? <MaterialsToolInspector colors={activeProject.materialPlan!.fabrics} pieces={activeProject.pieceSet!.pieces} activeColorId={materials.activeColorId} projectId={activeProject.id} onActivate={materials.setActiveColorId} dispatch={dispatch} dispatchSoon={dispatchSoon} /> : <p className="support">Materials are unavailable until this compatibility document has been migrated to schema-3.</p>}</div>,
    Marking: <><>{hasDecorationData && <DecorationToolWorkspace model={activeProject.sourceMesh!.model} pieces={activeProject.pieceSet!.pieces} assets={activeProject.decorationLayer!.assets} elements={activeProject.decorationLayer!.elements} selectedId={decoration.selectedId} onSelect={decoration.setSelectedId} onChange={decoration.change} onRemove={decoration.remove} />}</><div className="editor-info-content"><h2>{infoTitle}</h2>{hasDecorationData ? <DecorationToolInspector pieces={activeProject.pieceSet!.pieces} assets={activeProject.decorationLayer!.assets} elements={activeProject.decorationLayer!.elements} selectedId={decoration.selectedId} onUpload={decoration.upload} onInsert={decoration.insert} onRemoveAsset={decoration.removeAsset} onSelect={decoration.setSelectedId} onChange={decoration.change} onRemove={decoration.remove} /> : <p className="support">Decoration is unavailable until this compatibility document has been migrated to schema-3.</p>}</div></>,
    Size: <div className="editor-info-content"><CalibrationToolInspector project={project} measurement={calibration.measurement} measureActive={calibration.measureActive} measuring={calibration.measuring} unit={calibration.unit} rounded={calibration.rounded} onUnitChange={calibration.setUnit} onRoundedChange={calibration.setRounded} onToggleMeasurement={calibration.toggleMeasurement} onScaleChange={calibration.setScale} onFabricWidthChange={(fabricWidthCm) => { if (activeProject.productionProfile) dispatchSoon({ type: 'set-production-profile', profile: { ...activeProject.productionProfile, fabricWidthCm } }) }} /></div>,
  }} />
  const viewport = <ViewportHost tool={tool} nodes={{
Showcase: hasCalibrationData ? <DocumentToolViewport Preview={Preview} model={activeProject.sourceMesh!.model} pieces={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan!.fabrics} previewOrientation={activeProject.sourceMesh!.previewOrientation} thumbnailSignature={thumbnailSignature} onThumbnail={(thumbnail) => dispatchSoon({ type: 'set-thumbnail', thumbnail })} onReady={() => setSceneReady(true)} /> : null,
    Cutter: hasCutData ? <CutToolViewport Preview={Preview} model={cut.draft!.model} pieces={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan!.fabrics} focusRequest={pieces.focusRequest} seamEdges={cut.draft!.edges} pathStartVertex={cut.pathStartVertex} pathPreviewEdges={cut.pathPreviewEdges} pathPreviewRemove={cut.pathPreviewRemove} knifeEnabled={cut.knifeEnabled} knifePending={cut.knifePending} knifeSegment={cut.knifeSegment} cutMirrorEnabled={cut.mirrorEnabled} onToggleCutMirror={() => cut.setMirrorEnabled((enabled) => !enabled)} onChoosePathVertex={cut.choosePathVertex} onHoverPathVertex={(vertexId) => cut.setPathHoverVertex((current) => current === vertexId ? current : vertexId)} onKnifeClick={cut.confirmKnife} onKnifeHover={cut.hoverKnife} unfoldTrigger={cut.unfoldTrigger} onReady={() => setSceneReady(true)} /> : null,
    Pattern: hasCalibrationData ? <PiecesToolViewport Preview={Preview} model={activeProject.sourceMesh!.model} pieces={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan!.fabrics} selectedPieceId={pieces.selectedPieceId} focusRequest={pieces.focusRequest} onSelect={pieces.openPieceFromPreview} onReady={() => setSceneReady(true)} /> : null,
    Color: hasMaterialData ? <MaterialsToolViewport Preview={Preview} model={activeProject.sourceMesh!.model} pattern={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan!.fabrics} activeColorId={materials.activeColorId} paint={materials.paint} modelToPhysicalScale={activeProject.sourceMesh!.modelToPhysicalScale} symmetricAssignment={activeProject.materialPlan!.symmetricAssignment} onToggleSymmetry={(enabled) => dispatch({ type: 'set-material-symmetry', enabled })} onReady={() => setSceneReady(true)} /> : null,
    Marking: hasDecorationData && activeProject.materialPlan ? <Preview key={tool} onReady={() => setSceneReady(true)} model={activeProject.sourceMesh!.model} pattern={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan.fabrics} markingAssets={activeProject.decorationLayer!.assets} markings={activeProject.decorationLayer!.elements} enablePan hint="Compose artwork on the 2D piece map; 3D is a derived preview" /> : null,
    Size: hasCalibrationData ? <CalibrationToolViewport project={activeProject} controller={calibration} Preview={Preview as React.ComponentType<CalibrationPreviewProps>} onReady={() => setSceneReady(true)} /> : null,
    Print: hasProductionData ? <ProductionToolViewport project={{ name: activeProject.name, sourceMesh: activeProject.sourceMesh!, pieceSet: activeProject.pieceSet!, materialPlan: activeProject.materialPlan!, productionProfile: activeProject.productionProfile! }} onProfileChange={(profile) => dispatchSoon({ type: 'set-production-profile', profile })} /> : null,
  }} fallback={hasCalibrationData ? <Preview key={tool} onReady={() => setSceneReady(true)} model={activeProject.sourceMesh!.model} pattern={activeProject.pieceSet!.pieces} fabrics={activeProject.materialPlan!.fabrics} enablePan /> : <Preview key={tool} onReady={() => setSceneReady(true)} enablePan />} />
  return <RotateProvider orientation={activeProject.sourceMesh.previewOrientation} onOrientationChange={(previewOrientation) => dispatchSoon({ type: 'set-preview-orientation', previewOrientation })}><SceneProvider scenes={activeProject.scenes ?? []} sceneId={activeProject.sceneId ?? null} store={(selection) => dispatchSoon({ type: 'replace-scenes', ...selection })} enabled={sceneTool} centimetresPerUnit={activeProject.sourceMesh?.modelToPhysicalScale ?? 100}><>{!sceneReady && !outputView && <LoadingScreen />}<WorkbenchLayout activeTool={activeTool} onChooseTool={chooseTool} inspector={inspector} viewport={viewport} viewportFocus={viewportFocused} hud={!outputView ? <div className="editor-hud"><button className="hud-button" type="button" aria-label={viewportFocused ? 'Show inspector (F)' : 'Hide inspector (F)'} title={viewportFocused ? 'Show inspector (F)' : 'Hide inspector (F)'} aria-pressed={viewportFocused} onClick={() => setViewportFocused((value) => !value)}>â›¶</button><button className="hud-button" type="button" aria-label="Keyboard shortcuts (? or /)" title="Keyboard shortcuts (? or /)" onClick={() => setHelpOpen(true)}>?</button><button className="hud-button" type="button" aria-label="Undo (Ctrl/Cmd+Z)" title="Undo (Ctrl/Cmd+Z)" disabled={!canUndo} onClick={undo}>â†¶</button><button className="hud-button" type="button" aria-label="Redo (Ctrl/Cmd+Shift+Z)" title="Redo (Ctrl/Cmd+Shift+Z)" disabled={!canRedo} onClick={redo}>â†·</button><SaveStatus state={saveState} /></div> : undefined} />{helpOpen && <KeyboardHelpOverlay onClose={() => setHelpOpen(false)} />}{exportOpen && <ExportProjectDialog project={activeProject} busy={exportBusy} error={exportError} onCancel={() => setExportOpen(false)} onExport={() => void exportProject()} />}</></SceneProvider></RotateProvider>
}

function OldProjectRedirect() {
  const { id, view } = useParams()
  return <Navigate to={`/workspace/${id}?tool=${toolForOldView(view)}`} replace />
}

export default function App() { return <Routes><Route path="/" element={<Dashboard />} /><Route path="/credits" element={<Credits />} /><Route path="/wiki" element={<WikiPage />} /><Route path="/new" element={<PreparationWorkspace PreviewComponent={Preview} />} /><Route path="/import" element={<ProjectImportWorkspace PreviewComponent={Preview} />} /><Route path="/prepare/:draftId" element={<PreparationWorkspace PreviewComponent={Preview} />} /><Route path="/workspace/:documentId" element={<Editor />} /><Route path="/lab" element={<Lab />} /><Route path="/lab2" element={<Lab2 />} /><Route path="/lab3" element={<Lab3 />} /><Route path="/lab-marking" element={<LabMarkingPage />} /><Route path="/project/:id/:view?" element={<OldProjectRedirect />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes> }
