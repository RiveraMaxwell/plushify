import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { Box3, BoxGeometry, DoubleSide, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { applyCustomScales, applySceneShading, applySpotVisibility, configureSceneLoader, ScenePlushSpots, sceneUnitInModelUnits } from './SceneModel'
import type { SceneMarker } from './scenePackage'
import type { ReactElement } from 'react'

const heightOf = (node: Object3D) => new Box3().setFromObject(node).getSize(new Vector3()).y

/** Round-trips a prop through the same exporter/importer pair Blender's GLB goes through. */
async function loadProp(name: string, size: [number, number, number] = [1, 2, 1]) {
  const prop = new Object3D()
  prop.name = name
  prop.add(new Mesh(new BoxGeometry(...size), new MeshStandardMaterial()))
  const glb = await new Promise<ArrayBuffer>((resolve, reject) => new GLTFExporter()
    .parse(prop, (result) => resolve(result as ArrayBuffer), reject, { binary: true }))
  return await new Promise<Object3D>((resolve, reject) => new GLTFLoader()
    .parse(glb, '', (gltf) => resolve(gltf.scene), reject))
}

/** The prop node as the loader named it (the exporter's root becomes a child of the loaded scene). */
function propNode(scene: Object3D): Object3D {
  const found = scene.children[0]
  if (!found) throw new Error('the loaded scene has no root node')
  return found
}

describe('applyCustomScales', () => {
  it('renames marked props on the way through the loader, so markers are matched by node name', async () => {
    const scene = await loadProp('Mushroom.custom')
    // three's GLTFLoader runs every node name through PropertyBinding.sanitizeNodeName, which strips
    // [].:/ — the marker suffix never survives into node.name.
    expect(propNode(scene).name).toBe('Mushroomcustom')
  })

  it('sizes a marked prop to its requested size in centimetres, height by default', async () => {
    const scene = await loadProp('Mushroom.custom')
    const reportCustomBase = vi.fn()
    applyCustomScales(scene, { names: ['Mushroom.custom'], customSizes: { 'Mushroom.custom': 50 }, customAxes: {}, reportCustomBase, authoredScale: {}, centimetresPerUnit: 100 })
    expect(reportCustomBase).toHaveBeenCalledWith('Mushroom.custom', 200)
    expect(heightOf(propNode(scene))).toBeCloseTo(0.5, 5)
  })

  it('measures and resizes along the axis chosen for the prop', async () => {
    const scene = await loadProp('Mushroom.custom', [1, 2, 3])
    const reportCustomBase = vi.fn()
    applyCustomScales(scene, { names: ['Mushroom.custom'], customSizes: { 'Mushroom.custom': 50 }, customAxes: { 'Mushroom.custom': 'x' }, reportCustomBase, authoredScale: {}, centimetresPerUnit: 100 })
    // Authored 1 x 2 x 3 scene units: along X that is 100 cm, so 50 cm asks for half the prop.
    expect(reportCustomBase).toHaveBeenCalledWith('Mushroom.custom', 100)
    const size = new Box3().setFromObject(propNode(scene)).getSize(new Vector3())
    expect(size.x).toBeCloseTo(0.5, 5)
    expect(size.y).toBeCloseTo(1, 5)
  })

  it('measures in the plush model\'s centimetres, so a 180 cm prop matches a 180 cm plush', async () => {
    // The model here is calibrated so one model unit is 180 cm (a 1-unit-tall OBJ set to 180 cm tall).
    // The group carries the same conversion the viewport puts on the whole scene, so the world holds
    // scene metres turned into model units; a prop asked for 180 cm has to land at 180 / 180 = 1 model
    // unit, level with the plush — not 1.8, which is where it landed while one world held two units.
    const scene = await loadProp('Mushroom.custom')
    const group = new Object3D()
    group.scale.setScalar(sceneUnitInModelUnits(180))
    group.add(scene)
    group.updateMatrixWorld(true)
    const reportCustomBase = vi.fn()
    applyCustomScales(scene, { names: ['Mushroom.custom'], customSizes: { 'Mushroom.custom': 180 }, customAxes: {}, reportCustomBase, authoredScale: {}, centimetresPerUnit: 180 })
    // Authored 2 scene units tall: 200 cm of scene, whatever the model's own scale.
    expect(reportCustomBase).toHaveBeenCalledWith('Mushroom.custom', 200)
    expect(heightOf(propNode(scene))).toBeCloseTo(1, 5)
  })

  it('falls back to the authored size when the size control has no value yet', async () => {
    const scene = await loadProp('Mushroom.custom')
    applyCustomScales(scene, { names: ['Mushroom.custom'], customSizes: {}, customAxes: {}, reportCustomBase: vi.fn(), authoredScale: {}, centimetresPerUnit: 100 })
    expect(heightOf(propNode(scene))).toBeCloseTo(2, 5)
  })

  it('leaves unmarked props and unmarked tools alone', async () => {
    const scene = await loadProp('Table.custom')
    applyCustomScales(scene, { names: ['Chair.custom'], customSizes: { 'Chair.custom': 10 }, customAxes: {}, reportCustomBase: vi.fn(), authoredScale: {}, centimetresPerUnit: 100 })
    expect(heightOf(propNode(scene))).toBeCloseTo(2, 5)
  })

  it('scales a marked subtree once, not once per descendant', async () => {
    const scene = await loadProp('Mushroom.custom')
    // A marked node inside the first: the outer one already covers it.
    const prop = propNode(scene)
    const nested = new Object3D()
    nested.name = 'Cap.custom'
    nested.add(new Mesh(new BoxGeometry(1, 2, 1), new MeshStandardMaterial()))
    prop.add(nested)
    applyCustomScales(scene, { names: ['Mushroom.custom', 'Cap.custom'], customSizes: { 'Mushroom.custom': 50, 'Cap.custom': 999 }, customAxes: {}, reportCustomBase: vi.fn(), authoredScale: {}, centimetresPerUnit: 100 })
    expect(nested.scale.x).toBe(1)
    expect(prop.scale.x).toBeCloseTo(0.25, 5)
  })
})

/** A loaded scene holding marker objects only: a plush position and whatever else it is given. */
async function loadMarkers(names: string[]) {
  const root = new Object3D()
  for (const name of names) {
    const marker = new Object3D()
    marker.name = name
    marker.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()))
    root.add(marker)
  }
  const glb = await new Promise<ArrayBuffer>((resolve, reject) => new GLTFExporter()
    .parse(root, (result) => resolve(result as ArrayBuffer), reject, { binary: true }))
  return await new Promise<Object3D>((resolve, reject) => new GLTFLoader()
    .parse(glb, '', (gltf) => resolve(gltf.scene), reject))
}

describe('applySpotVisibility', () => {
  it('hides the marker the plush stands on and leaves the other spots visible', async () => {
    const scene = await loadMarkers(['default.spot', '1.spot'])
    applySpotVisibility(scene, { names: ['default.spot', '1.spot'], occupied: '1.spot' })
    expect(scene.getObjectByName('1spot')?.visible).toBe(false)
    expect(scene.getObjectByName('defaultspot')?.visible).toBe(true)
  })

  it('hides nothing when the plush stands on none of them', async () => {
    const scene = await loadMarkers(['default.spot', '1.spot'])
    applySpotVisibility(scene, { names: ['default.spot', '1.spot'], occupied: null })
    expect(scene.getObjectByName('defaultspot')?.visible).toBe(true)
    expect(scene.getObjectByName('1spot')?.visible).toBe(true)
  })

  it('leaves scenery alone, and a marker named by no list with it', async () => {
    const scene = await loadMarkers(['Floor', 'Mushroom.custom'])
    applySpotVisibility(scene, { names: ['1.spot'], occupied: '1.spot' })
    expect(scene.getObjectByName('Floor')?.visible).toBe(true)
    expect(scene.getObjectByName('Mushroomcustom')?.visible).toBe(true)
  })
})

describe('ScenePlushSpots', () => {
  const marker = (name: string): SceneMarker => ({ name, position: [0, 0, 0], rotation: [0, 0, 0, 1] })

  it('shapes the click target like the marker it stands for', () => {
    // The add-on authors the default plush position from a sphere and every alternate from a cone,
    // so the layer the user clicks carries the shape of the marker the user sees.
    const tree = ScenePlushSpots({ markers: [marker('default.spot'), marker('1.spot')], onSelect: vi.fn(), radius: 1 }) as ReactElement<{ children: ReactElement<{ children: ReactElement<{ type?: unknown }>[] }>[] }>
    const shapes = tree.props.children.map((spot) => String(spot.props.children[0].type).toLowerCase())
    expect(shapes).toEqual(['spheregeometry', 'conegeometry'])
  })
})

/** The mesh a loaded scene holds under this node: the wrapper, with the geometry itself inside it. */
function meshOf(scene: Object3D, name: string): Mesh {
  const mesh = scene.getObjectByName(name)?.children[0]
  if (!mesh || !('isMesh' in mesh)) throw new Error(`no mesh under ${name}`)
  return mesh as Mesh
}

describe('applySceneShading', () => {
  it('shades a scene mesh the way the human size reference is shaded', async () => {
    const scene = await loadMarkers(['Floor'])
    const mesh = meshOf(scene, 'Floor')
    const authored = mesh.material as MeshStandardMaterial
    applySceneShading(scene)
    const shaded = mesh.material as MeshStandardMaterial
    expect(shaded).not.toBe(authored)
    expect(shaded.roughness).toBe(0.78)
    expect(shaded.metalness).toBe(0)
    expect(shaded.side).toBe(DoubleSide)
    expect(shaded.polygonOffset).toBe(true)
    // What the author chose — the colour, and any map with it — survives; only the way the surface
    // takes light is the app's.
    expect(shaded.color.getHexString()).toBe(authored.color.getHexString())
  })

  it('clones a material the scene shares once, not once per mesh', async () => {
    const scene = await loadMarkers(['Floor', '1.spot'])
    const floor = meshOf(scene, 'Floor')
    const spot = meshOf(scene, '1spot')
    spot.material = floor.material
    const authored = floor.material
    applySceneShading(scene)
    expect(spot.material).toBe(floor.material)
    expect(floor.material).not.toBe(authored)
  })
})

/**
 * A real Meshopt-compressed scene GLB: a box exported through three's exporter, then run through
 * `gltf-transform meshopt`, so every bufferView carries `EXT_meshopt_compression` and the file lists
 * it as *required*. It cannot be built here — three's exporter writes plain glTF — so it is committed
 * and read from disk the way `sampleProject.test.ts` reads the shipped OBJ. This is the file three
 * refuses to parse at all until a decoder is set.
 */
const meshoptScene = (() => {
  const bytes = readFileSync(join(process.cwd(), 'src', 'features', 'preview', 'fixtures', 'meshopt-box.glb'))
  // Copied into this realm: node's Buffer comes from another one, and GLTFLoader recognises a GLB by
  // `data instanceof ArrayBuffer`, which is false for an ArrayBuffer from the node realm under jsdom.
  return new Uint8Array(bytes).buffer
})()

/** What `useLoader` does with its third argument: the loader is configured, then asked to parse. */
function parseScene(loader: GLTFLoader): Promise<Object3D> {
  return new Promise((resolve, reject) => loader.parse(meshoptScene, '', (gltf) => resolve(gltf.scene), reject))
}

describe('configureSceneLoader', () => {
  it('loads a scene GLB compressed with EXT_meshopt_compression', async () => {
    const loader = new GLTFLoader()
    configureSceneLoader(loader)
    const scene = await parseScene(loader)
    // The compressed buffers really decoded: one mesh, the box's 24 vertices.
    const meshes: Mesh[] = []
    scene.traverse((node) => { if ((node as Mesh).isMesh) meshes.push(node as Mesh) })
    expect(meshes).toHaveLength(1)
    expect(meshes[0].geometry.getAttribute('position').count).toBe(24)
    // And the authored marker name survives compression, which is what prop sizing matches on.
    expect(scene.getObjectByName('Boxriverify1')).toBeInstanceOf(Object3D)
  })

  it('is the difference for that file: without it the same bytes cannot be read', async () => {
    await expect(parseScene(new GLTFLoader())).rejects.toThrow('setMeshoptDecoder')
  })
})
