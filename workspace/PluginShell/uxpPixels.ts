import type { SourceImage } from '../Packing/types.ts'

/** PhotoshopImageData のうち、この層が使う部分だけの構造型。 */
export interface PixelDataLike {
  width?: unknown
  height?: unknown
  components?: unknown
  colorSpace?: unknown
  data?: unknown
  getData?: (options?: Record<string, unknown>) => Promise<ArrayBuffer | Uint8Array>
  dispose?: () => void
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

/** imaging.getPixels() の戻り値から PhotoshopImageData 本体を取り出す。 */
export function pixelData(result: unknown): PixelDataLike {
  if (!isObject(result)) throw new Error('Photoshop returned no image data')
  if ('imageData' in result) {
    if (!isObject(result.imageData)) throw new Error('Photoshop returned no image data')
    return result.imageData as PixelDataLike
  }
  if (typeof result.getData === 'function' || 'components' in result) {
    return result as PixelDataLike
  }
  throw new Error('Photoshop returned no image data')
}

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

function imageSize(
  data: PixelDataLike,
  fallbackSize: { width: number; height: number } | undefined,
): { width: number; height: number } {
  const width = positiveInteger(data.width)
    ? data.width
    : fallbackSize?.width
  const height = positiveInteger(data.height)
    ? data.height
    : fallbackSize?.height
  if (!positiveInteger(width) || !positiveInteger(height)) {
    throw new Error('Photoshop image data has no size')
  }
  return { width, height }
}

function pixelBuffer(raw: ArrayBuffer | Uint8Array): Uint8Array {
  return raw instanceof Uint8Array ? raw : new Uint8Array(raw)
}

async function readBuffer(data: PixelDataLike): Promise<Uint8Array> {
  if (typeof data.getData === 'function') {
    return pixelBuffer(await data.getData({ chunky: true }))
  }
  if (data.data instanceof Uint8Array) return data.data
  throw new Error('Photoshop image data has no pixel buffer')
}

/** PhotoshopImageData を SourceImage へ変換する。 */
export async function toSourceImage(
  data: PixelDataLike,
  fallbackSize?: { width: number; height: number },
): Promise<SourceImage> {
  const components = data.components
  if (components !== 1 && components !== 3 && components !== 4) {
    throw new Error(`Unsupported Photoshop pixel components: ${String(components)}`)
  }
  const size = imageSize(data, fallbackSize)
  const bytes = await readBuffer(data)
  const expected = size.width * size.height * components
  if (bytes.length !== expected) {
    throw new Error(`Photoshop image data length must be ${expected}, got ${bytes.length}`)
  }
  return { ...size, components, data: bytes }
}
