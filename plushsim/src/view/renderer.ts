import {
  AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, GridHelper,
  LineBasicMaterial, LineSegments, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { PatternPiece, ProjectModel } from '../import/types'
import type { SimMesh } from '../sim/build'
import { buildVertexColors } from './fabric'
import { buildSeamPairs, writeSeamPositions } from './seamLines'

const BACKGROUND = 0x101216
const SEAM_COLOR = 0x201a18

export class PlushView {
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(35, 1, 0.01, 100)
  private readonly controls: OrbitControls
  private readonly observer: ResizeObserver

  private mesh: Mesh | undefined
  private geometry: BufferGeometry | undefined
  private seams: LineSegments | undefined
  private seamPositions: Float32Array | undefined
  private seamPairs: Uint32Array | undefined
  private cornerVertex: Uint32Array | undefined
  private grid: GridHelper | undefined
  private meshMaterial: MeshLambertMaterial | undefined
  private seamMaterial: LineBasicMaterial | undefined
  private frameHandle = 0

  constructor(private readonly container: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.scene.background = new Color(BACKGROUND)
    this.container.appendChild(this.renderer.domElement)

    this.scene.add(new AmbientLight(0xffffff, 1.4))
    const key = new DirectionalLight(0xffffff, 2.2)
    key.position.set(1.2, 2, 1.6)
    const fill = new DirectionalLight(0xbfd4ff, 0.7)
    fill.position.set(-1.5, 0.6, -1.2)
    this.scene.add(key, fill)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.camera.position.set(1.6, 1.1, 1.9)

    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(this.container)
    this.resize()
    this.animate()
  }

  setMesh(model: ProjectModel, pattern: PatternPiece[], mesh: SimMesh): void {
    this.clearMesh()
    this.cornerVertex = mesh.indices
    const positions = new Float32Array(mesh.indices.length * 3)
    this.fillPositions(positions, mesh.positions)

    const pieceIds = new Uint32Array(model.faces.length * 3)
    model.faces.forEach((face, faceId) => {
      pieceIds[faceId * 3] = face.pieceId
      pieceIds[faceId * 3 + 1] = face.pieceId
      pieceIds[faceId * 3 + 2] = face.pieceId
    })

    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('color', new BufferAttribute(buildVertexColors(pieceIds, pattern), 3))
    geometry.computeVertexNormals()
    this.geometry = geometry
    this.meshMaterial = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
    this.mesh = new Mesh(geometry, this.meshMaterial)
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)

    this.seamPairs = buildSeamPairs(mesh)
    this.seamPositions = new Float32Array(this.seamPairs.length * 3)
    writeSeamPositions(this.seamPositions, this.seamPairs, mesh.positions)
    const seamGeometry = new BufferGeometry()
    seamGeometry.setAttribute('position', new BufferAttribute(this.seamPositions, 3))
    this.seams = new LineSegments(seamGeometry, this.seamMaterial = new LineBasicMaterial({ color: SEAM_COLOR, transparent: true, opacity: 0.6 }))
    this.seams.frustumCulled = false
    this.scene.add(this.seams)

    this.grid?.removeFromParent()
    this.grid?.dispose()
    this.grid = new GridHelper(4, 20, 0x2a3038, 0x1d2229)
    this.grid.position.y = mesh.floorY
    this.scene.add(this.grid)

    this.frameOn(model)
  }

  updatePositions(positions: Float32Array): void {
    if (!this.geometry || !this.seamPositions || !this.seamPairs || !this.seams) return
    const attribute = this.geometry.getAttribute('position') as BufferAttribute
    this.fillPositions(attribute.array as Float32Array, positions)
    attribute.needsUpdate = true
    this.geometry.computeVertexNormals()
    writeSeamPositions(this.seamPositions, this.seamPairs, positions)
    const seamAttribute = this.seams.geometry.getAttribute('position') as BufferAttribute
    seamAttribute.needsUpdate = true
  }

  setSeamsVisible(visible: boolean): void {
    if (this.seams) this.seams.visible = visible
  }

  private fillPositions(target: Float32Array, positions: Float32Array): void {
    const corner = this.cornerVertex!
    for (let index = 0; index < corner.length; index++) {
      const source = corner[index] * 3, destination = index * 3
      target[destination] = positions[source]
      target[destination + 1] = positions[source + 1]
      target[destination + 2] = positions[source + 2]
    }
  }

  private frameOn(model: ProjectModel): void {
    const min: number[] = [Infinity, Infinity, Infinity], max: number[] = [-Infinity, -Infinity, -Infinity]
    for (const vertex of model.vertices) {
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis], vertex[axis])
        max[axis] = Math.max(max[axis], vertex[axis])
      }
    }
    const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
    const radius = Math.max(Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2, 0.2)
    this.controls.target.set(center[0], center[1], center[2])
    this.camera.position.set(center[0] + radius * 1.9, center[1] + radius * 1.1, center[2] + radius * 2.2)
    this.camera.near = radius / 100
    this.camera.far = radius * 40
    this.camera.updateProjectionMatrix()
    this.controls.update()
  }

  private resize(): void {
    const width = this.container.clientWidth || 1
    const height = this.container.clientHeight || 1
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  private animate = (): void => {
    this.frameHandle = requestAnimationFrame(this.animate)
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  private clearMesh(): void {
    if (this.mesh) this.mesh.removeFromParent()
    this.meshMaterial?.dispose()
    this.geometry?.dispose()
    if (this.seams) { this.seams.removeFromParent(); this.seams.geometry.dispose() }
    this.seamMaterial?.dispose()
    this.mesh = undefined
    this.geometry = undefined
    this.seams = undefined
  }

  dispose(): void {
    cancelAnimationFrame(this.frameHandle)
    this.observer.disconnect()
    this.clearMesh()
    this.grid?.removeFromParent()
    this.grid?.dispose()
    this.controls.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
