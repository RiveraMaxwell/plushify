import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { BufferAttribute, BufferGeometry, DoubleSide, Vector3 } from 'three'

import { getModelFrame } from './modelFrame'
import { standRotationFromFrame } from './standRotation'
import type { FabricColor, PatternPiece, ProjectModel, Vec3 } from '../../types/project'
import { coverMeshData } from './snapshotMesh'

const RENDER_SIZE = 900
// Matches the editor's default framing (CameraRig fallback direction + fov).
const DEFAULT_DIRECTION: Vec3 = [1, 0.65, 1]
const FOV = 42

/**
 * Renders the plush once, off-screen, from the editor's default camera and hands
 * back a PNG data URL. Unmounts itself from the DOM flow (moved far off-screen)
 * so it never affects layout or any host sheet. Reusable anywhere a still image
 * of the plush is needed (print cover, thumbnails, exports, etc.).
 */
export function ModelSnapshot({ model, pattern, fabrics, previewOrientation, onCapture }: {
  model: ProjectModel
  pattern: PatternPiece[]
  fabrics: FabricColor[]
  previewOrientation?: { up: Vec3; front: Vec3 }
  onCapture: (dataUrl: string) => void
}) {
  const frame = useMemo(() => getModelFrame(model), [model])
  const standRotation = useMemo(
    () => previewOrientation ? standRotationFromFrame(previewOrientation.up, previewOrientation.front) : undefined,
    [previewOrientation],
  )
  const distance = frame.radius / Math.sin((FOV / 2) * Math.PI / 180) * 1.2
  const length = Math.hypot(...DEFAULT_DIRECTION)
  const cameraPosition = frame.center.map((value, axis) => value + DEFAULT_DIRECTION[axis] / length * distance) as Vec3

  return <div aria-hidden="true" style={{ position: 'fixed', left: -99999, top: 0, width: RENDER_SIZE, height: RENDER_SIZE, pointerEvents: 'none' }}>
    <Canvas
      gl={{ preserveDrawingBuffer: true, alpha: true }}
      dpr={1}
      frameloop="demand"
      camera={{ position: cameraPosition, fov: FOV, near: Math.max(distance / 100, 0.001), far: distance * 100 }}
    >
      <group position={[0, frame.center[1], 0]} quaternion={standRotation} raycast={() => null}>
        <group position={[0, -frame.center[1], 0]}>
          <SnapshotMesh model={model} pattern={pattern} fabrics={fabrics} />
        </group>
      </group>
      <Capture target={frame.center} onCapture={onCapture} />
    </Canvas>
  </div>
}

function SnapshotMesh({ model, pattern, fabrics }: { model: ProjectModel; pattern: PatternPiece[]; fabrics: FabricColor[] }) {
  const geometry = useMemo(() => {
    const { positions, colors } = coverMeshData(model, pattern, fabrics)
    const built = new BufferGeometry()
    built.setAttribute('position', new BufferAttribute(positions, 3))
    built.setAttribute('color', new BufferAttribute(colors, 3))
    built.computeVertexNormals()
    return built
  }, [model, pattern, fabrics])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} raycast={() => null}>
    {/* Unlit, matching the editor viewport's flat plush shading (see Model in App.tsx). */}
    <meshBasicMaterial vertexColors side={DoubleSide} toneMapped={false} />
  </mesh>
}

/** Aims the camera at the model center, renders one frame, then reads the pixels. */
function Capture({ target, onCapture }: { target: Vec3; onCapture: (dataUrl: string) => void }) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const camera = useThree((state) => state.camera)
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    // Wait for the geometry to be in the scene, then draw + read once.
    const timer = requestAnimationFrame(() => {
      camera.lookAt(new Vector3(...target))
      camera.updateMatrixWorld()
      gl.render(scene, camera)
      onCapture(cropTransparent(gl.domElement))
    })

    return () => cancelAnimationFrame(timer)
  }, [camera, gl, scene, target, onCapture])
  return null
}

/**
 * Trims the fully-transparent margin around the rendered model so callers show
 * the plush filling the frame. Falls back to the untrimmed PNG if the source
 * canvas can't be read (e.g. tainted) or nothing opaque was drawn.
 */
function cropTransparent(source: HTMLCanvasElement, padding = 12): string {
  // WebGL canvases have a 'webgl' context, so re-read pixels via a 2D copy.

  const copy = document.createElement('canvas')
  copy.width = source.width
  copy.height = source.height
  const copyContext = copy.getContext('2d')
  if (!copyContext) return source.toDataURL('image/png')
  copyContext.drawImage(source, 0, 0)
  let pixels: Uint8ClampedArray
  try {
    pixels = copyContext.getImageData(0, 0, copy.width, copy.height).data
  } catch {
    return source.toDataURL('image/png')
  }
  let minX = copy.width, minY = copy.height, maxX = -1, maxY = -1

  for (let y = 0; y < copy.height; y++) {
    for (let x = 0; x < copy.width; x++) {
      if (pixels[(y * copy.width + x) * 4 + 3] === 0) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxX < minX || maxY < minY) return source.toDataURL('image/png') // nothing opaque drawn
  minX = Math.max(0, minX - padding); minY = Math.max(0, minY - padding)
  maxX = Math.min(copy.width - 1, maxX + padding); maxY = Math.min(copy.height - 1, maxY + padding)
  const width = maxX - minX + 1, height = maxY - minY + 1
  const cropped = document.createElement('canvas')
  cropped.width = width
  cropped.height = height
  cropped.getContext('2d')?.drawImage(copy, minX, minY, width, height, 0, 0, width, height)
  return cropped.toDataURL('image/png')
}
