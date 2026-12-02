import { useLoader } from '@react-three/fiber'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { useEffect, useMemo, useRef } from 'react'
import { Box3, PropertyBinding, type Material, type Mesh, type Object3D } from 'three'
import { REFERENCE_SHADING } from '../size/humanShading'
import type { SceneAxis, SceneMarker } from './scenePackage'

/**
 * `useLoader` runs this against the (memoised) loader before every load. Scene GLBs written by the
 * Blender add-on are plain glTF and need no decoder, but a package built by other tooling can carry
 * `EXT_meshopt_compression`, and three refuses to parse one of those unless a decoder is set first.
 */
export function configureSceneLoader(loader: GLTFLoader): void {
  loader.setMeshoptDecoder(MeshoptDecoder)
}

/**
 * Renders an imported backdrop scene. The caller owns the blob URL's lifetime (create it next to
 * the active scene, revoke it when the scene changes) — `useLoader` caches the parsed result by
 * URL, so revoking after the first parse costs nothing.
 */
export function SceneModel({ url }: { url: string }) {
  const { scene } = useLoader(GLTFLoader, url, configureSceneLoader)
  return <primitive object={scene} />
}

/**
 * The name a marked object's node carries inside the loaded GLB. Blender exports the object name
 * verbatim ("Mushroom.riverify:2"), but three runs every glTF node name through
 * `PropertyBinding.sanitizeNodeName`, which strips [].:/ — so the marker suffix is gone by the time
 * the node is in the scene graph, and matching the marker name as authored never hits.
 *
 * ponytail: the loader also appends `_1` if two nodes sanitise to the same name (Blender names
 * differing only in [].:/), which this cannot predict. Upgrade path: match on `node.userData.name`,
 * which the loader keeps unsanitised.
 */
export const sceneNodeName = (name: string) => PropertyBinding.sanitizeNodeName(name)

/**
 * Sizes the scene's marked props to a target extent in centimetres — the same input the human
 * reference takes, instead of a bare scale factor — measured along the axis chosen for that prop
 * (its height unless the Size workspace picked another). Each marker's world position and rotation
 * are already baked into the GLB by Blender; this writes scale and nothing else.
 *
 * A prop's authored extent is measured once from the loaded GLB, on whichever axis is chosen now, and
 * reported in the same centimetres the size controls use — the model's own `centimetresPerUnit`. The
 * scene is put into the model's units by `sceneUnitInModelUnits` before this runs, so a prop asked for
 * 180 cm is 180 cm beside a plush calibrated to 180 cm, whatever units the two files were drawn in.
 */
export function applyCustomScales(scene: Object3D, { names, customSizes, customAxes, reportCustomBase, authoredScale, centimetresPerUnit }: {
  names: string[]
  customSizes: Record<string, number>
  /** Marker name → the axis its size is measured along; height until a prop is given a choice. */
  customAxes: Record<string, SceneAxis>
  reportCustomBase: (name: string, centimetres: number) => void
  /** Marker name → authored scale, kept across runs so re-measuring never compounds. */
  authoredScale: Record<string, number>
  /** The plush model's scale, cm per model unit — what a world extent has to be multiplied by. */
  centimetresPerUnit: number
}) {
  // Keys are matched on the sanitised node name but reported/sized under the marker name, because
  // that is the key the reference-size controls use.
  const marked = new Map(names.map((name) => [sceneNodeName(name), name]))
  scene.traverse((node) => {
    const name = marked.get(node.name)
    if (!name || !('scale' in node)) return
    // A marked parent already covers this subtree; scaling both would compound.
    let ancestor = node.parent
    while (ancestor && !marked.has(ancestor.name)) ancestor = ancestor.parent
    if (ancestor) return
    if (!(name in authoredScale)) authoredScale[name] = node.scale.x
    node.scale.setScalar(authoredScale[name])
    const axis = customAxes[name] ?? 'y'
    const box = new Box3().setFromObject(node as Object3D)
    const base = (box.max[axis] - box.min[axis]) * centimetresPerUnit
    if (!Number.isFinite(base) || base <= 0) return
    reportCustomBase(name, base)
    const target = customSizes[name] ?? base
    node.scale.setScalar(authoredScale[name] * target / base)
  })
}

/** Blender's default unit is the metre, and the exporter writes metres, so one scene unit is 100 cm. */
const CENTIMETRES_PER_SCENE_UNIT = 100

/**
 * One scene unit expressed in the plush model's units — the factor that puts a scene into the world the
 * plush is drawn in. A scene is authored in metres (100 cm per scene unit) and the model's own scale is
 * `centimetresPerUnit` cm per unit, so 100 cm of scene is `100 / centimetresPerUnit` of model. Without
 * it the two share one world at different sizes: a prop asked for 180 cm reaches it as 1.8 units, while
 * a plush calibrated to 180 cm is `180 / centimetresPerUnit` units, and the pair only coincides when
 * the model happens to be metric.
 */
export function sceneUnitInModelUnits(centimetresPerUnit: number): number {
  const perUnit = Number.isFinite(centimetresPerUnit) && centimetresPerUnit > 0 ? centimetresPerUnit : CENTIMETRES_PER_SCENE_UNIT
  return CENTIMETRES_PER_SCENE_UNIT / perUnit
}

export function SceneCustomScales({ url, names, customSizes, customAxes, reportCustomBase, centimetresPerUnit }: {
  url: string
  names: string[]
  customSizes: Record<string, number>
  customAxes: Record<string, SceneAxis>
  reportCustomBase: (name: string, centimetres: number) => void
  centimetresPerUnit: number
}) {
  const { scene } = useLoader(GLTFLoader, url)
  const authoredScale = useRef<Record<string, number>>({})
  useEffect(() => {
    applyCustomScales(scene, { names, customSizes, customAxes, reportCustomBase, authoredScale: authoredScale.current, centimetresPerUnit })
  }, [scene, names, customSizes, customAxes, reportCustomBase, centimetresPerUnit])
  return null
}

/**
 * Shades every mesh of the scene the way the app shades its own surfaces — see REFERENCE_SHADING.
 * The authored colour and any map stay as authored; what changes is how the surface answers the
 * light, so a custom scene and the human reference beside it read as the same material.
 */
export function applySceneShading(scene: Object3D) {
  const shared = new Map<Material, Material>()
  // One clone per source material: a scene's meshes share material instances, and a clone held per
  // mesh would be a shader program per mesh.
  const shade = (material: Material) => {
    const already = shared.get(material)
    if (already) return already
    const shaded = Object.assign(material.clone(), REFERENCE_SHADING)
    shared.set(material, shaded)
    return shaded
  }
  scene.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.isMesh) return
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(shade) : shade(mesh.material)
  })
}

export function SceneShading({ url }: { url: string }) {
  const { scene } = useLoader(GLTFLoader, url)
  useEffect(() => { applySceneShading(scene) }, [scene])
  return null
}

/**
 * Hides the marker object the plush is standing on. A marker is an ordinary object in the GLB — a
 * sphere for the scene's default plush position, a cone for each alternate — so a plush placed on
 * one would stand inside it. Every other marker stays visible: they are what shows where the plush
 * can go. Matched by node name for the same reason as applyCustomScales.
 */
export function applySpotVisibility(scene: Object3D, { names, occupied }: { names: string[]; occupied: string | null }) {
  const spots = new Set(names.map(sceneNodeName))
  const taken = occupied ? sceneNodeName(occupied) : null
  scene.traverse((node) => {
    if (spots.has(node.name)) node.visible = node.name !== taken
  })
}

export function SceneSpotMarkers({ url, markers, occupiedName }: {
  url: string
  markers: SceneMarker[]
  /** The marker the plush stands on, or null when it stands on none of them. */
  occupiedName: string | null
}) {
  const { scene } = useLoader(GLTFLoader, url)
  const names = useMemo(() => markers.flatMap((marker) => marker.name ? [marker.name] : []), [markers])
  useEffect(() => {
    applySpotVisibility(scene, { names, occupied: occupiedName })
  }, [scene, names, occupiedName])
  return null
}

/**
 * Where the plush can be clicked to. The spots are already visible as their own marker objects (see
 * SceneSpotMarkers), so this layer draws nothing — it is the click target, sized to the scene rather
 * than to the marker's own geometry but shaped like the marker it stands for: the scene's default
 * plush position is a sphere, every alternate a cone (that is what the add-on authors them from, and
 * what the plush stands on is hidden by SceneSpotMarkers). The default comes first in `markers`.
 */
export function ScenePlushSpots({ markers, onSelect, radius }: {
  markers: SceneMarker[]
  onSelect: (name: string) => void
  radius: number
}) {
  const spots = markers.flatMap((marker, index) => marker.name && marker.position ? [{ name: marker.name, position: marker.position, defaultSpot: index === 0 }] : [])
  return <>{spots.map((spot) => (
    <mesh key={spot.name} position={spot.position}
      onClick={(event) => { event.stopPropagation(); onSelect(spot.name) }}
      onPointerOver={() => { document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = 'auto' }}>
      {spot.defaultSpot ? <sphereGeometry args={[radius, 16, 16]} /> : <coneGeometry args={[radius, radius * 2, 16]} />}
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  ))}</>
}
