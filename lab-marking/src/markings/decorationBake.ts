import type { DecorationAsset, DecorationElement, DecorationStroke } from '../types/project'

export type BakeMode = '3d' | 'pattern'
export type BakeOptions = {
  mode?: BakeMode
  viewBox?: string
  flipY?: number
  images?: Map<string, HTMLImageElement>
}

/** Bake ink first, then artwork in z-order. `viewBox` defaults to the 3D texture's 0..1 UV atlas. */
export function bakeDecorationCanvas(assets: DecorationAsset[], elements: DecorationElement[], strokes: DecorationStroke[], size: number, options: BakeOptions = {}): HTMLCanvasElement {
  const { mode = '3d', images, flipY = 1 } = options
  const [minX, minY, width, height] = (options.viewBox ?? '0 0 1 1').split(' ').map(Number)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const toCanvas = (u: number, v: number): [number, number] => [(u - minX) / width * size, (flipY - v - minY) / height * size]

  context.lineCap = context.lineJoin = 'round'
  strokes.filter((stroke) => mode === '3d' ? stroke.showIn3D !== false : stroke.showInPattern !== false).forEach((stroke) => {
    if (!stroke.points.length) return
    context.beginPath()
    stroke.points.forEach((point, index) => {
      const [x, y] = toCanvas(point[0], point[1])
      if (index === 0) context.moveTo(x, y)
      else context.lineTo(x, y)
    })
    context.strokeStyle = stroke.color
    context.lineWidth = stroke.size / 1000 * size
    context.stroke()
  })

  ;[...elements]
    .filter((element) => mode === '3d' ? element.showIn3D !== false : element.showInPattern !== false)
    .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))
    .forEach((element) => {
      const asset = assets.find((candidate) => candidate.id === element.assetId)
      const image = images?.get(element.assetId)
      if (!asset || !image) return
      const [x, y] = toCanvas(element.position[0], element.position[1])
      context.save()
      context.translate(x, y)
      context.rotate(-element.rotation * Math.PI / 180)
      context.scale(element.mirrored ? -1 : 1, 1)
      const w = asset.width * element.scale * size, h = asset.height * element.scale * size
      context.drawImage(image, -w / 2, -h / 2, w, h)
      context.restore()
    })
  return canvas
}

export function loadDecorationImages(assets: DecorationAsset[]): Promise<Map<string, HTMLImageElement>> {
  return Promise.all(assets.map((asset) => new Promise<[string, HTMLImageElement] | undefined>((resolve) => {
    const image = new Image()
    image.onload = () => resolve([asset.id, image])
    image.onerror = () => resolve(undefined)
    image.src = asset.image
  }))).then((entries) => new Map(entries.filter((entry): entry is [string, HTMLImageElement] => Boolean(entry))))
}
