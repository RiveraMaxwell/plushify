/**
 * Turns the plush render the print cover uses (`StudioDocument.thumbnail`, a transparent PNG data URL
 * written by ModelSnapshot) into bytes the cloud accepts: an opaque PNG, ≤ 512 KiB.
 *
 * The render is drawn onto white because that is how it appears on the printed cover — Telegram's
 * `sendPhoto` re-encodes to JPEG, and transparency would come back as black. Too large after that, it
 * is re-rasterised smaller. If the browser cannot do any of this (no canvas, no image decode) the
 * original bytes go instead; a missing preview must never fail a save.
 */
export const CLOUD_THUMBNAIL_BYTES = 512 * 1024
const PNG_PREFIX = 'data:image/png;base64,'
/** Telegram re-encodes anyway; 512 px keeps the upload well under the byte limit. */
const SIDES = [512, 320, 192]

export async function thumbnailBytes(dataUrl?: string): Promise<Uint8Array | undefined> {
  if (!dataUrl?.startsWith(PNG_PREFIX)) return undefined
  for (const side of SIDES) {
    const encoded = await flatten(dataUrl, side)
    if (encoded && encoded.byteLength <= CLOUD_THUMBNAIL_BYTES) return encoded
  }
  const original = base64Bytes(dataUrl.slice(PNG_PREFIX.length))
  return original.byteLength <= CLOUD_THUMBNAIL_BYTES ? original : undefined
}

function base64Bytes(value: string): Uint8Array {
  const binary = atob(value)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

async function flatten(dataUrl: string, maxSide: number): Promise<Uint8Array | undefined> {
  // No canvas (jsdom, hardened browsers) means no flattening: the caller falls back to the raw bytes
  // rather than hanging on an image that will never decode.
  let canvas: HTMLCanvasElement
  let context: CanvasRenderingContext2D | null
  try {
    canvas = document.createElement('canvas')
    context = canvas.getContext('2d')
  } catch { return undefined }
  if (!context) return undefined
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('The preview image could not be decoded.'))
      image.src = dataUrl
    })
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return base64Bytes(canvas.toDataURL('image/png').slice(PNG_PREFIX.length))
  } catch { return undefined }
}
