import type { EncodeOptions } from '../PhotoshopPort/port.ts'
import type { RgbaImage } from '../Packing/types.ts'
import { encodeRgbaPng } from './png.ts'

declare function require(moduleName: string): any

/** テストから差し替えるための Photoshop Imaging API 依存。 */
export interface ImagingLike {
  createImageDataFromBuffer(buffer: ArrayBuffer, options: Record<string, unknown>): Promise<unknown>
  encodeImageData(options: Record<string, unknown>): Promise<ArrayBuffer | string>
}

/** RGBA の interleave からアルファを除いた RGB の interleave を作る。 */
export function stripAlpha(image: RgbaImage): Uint8Array {
  const result = new Uint8Array(image.width * image.height * 3)
  for (let source = 0, target = 0; source < image.data.length; source += 4) {
    result[target] = image.data[source]
    result[target + 1] = image.data[source + 1]
    result[target + 2] = image.data[source + 2]
    target += 3
  }
  return result
}

/** Imaging API の base64 文字列または ArrayBuffer をバイト列へ変換する。 */
export function toBytes(encoded: ArrayBuffer | string): Uint8Array {
  if (typeof encoded !== 'string') return new Uint8Array(encoded)
  const binary = atob(encoded)
  const result = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    result[index] = binary.charCodeAt(index)
  }
  return result
}

/** UXP の Photoshop Imaging API を遅延取得する。 */
export function defaultImaging(): ImagingLike {
  return require('photoshop').imaging as ImagingLike
}

/** PNG は自前実装、JPEG は Photoshop Imaging API でエンコードする。 */
export async function encodeImage(
  image: RgbaImage,
  opts: EncodeOptions,
  imaging: () => ImagingLike = defaultImaging,
): Promise<Uint8Array> {
  if (opts.format === 'png') return encodeRgbaPng(image, opts.embedProfile)

  const api = imaging()
  const pixels = stripAlpha(image)
  const imageData = await api.createImageDataFromBuffer(pixels.buffer as ArrayBuffer, {
    width: image.width,
    height: image.height,
    components: 3,
    chunky: true,
    colorSpace: 'RGB',
    ...(opts.embedProfile ? { colorProfile: 'sRGB IEC61966-2.1' } : {}),
  })
  try {
    const encoded = await api.encodeImageData({ imageData, base64: true })
    return toBytes(encoded)
  } finally {
    ;(imageData as { dispose?: () => void }).dispose?.()
  }
}
