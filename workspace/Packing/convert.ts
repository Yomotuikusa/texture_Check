import type { RgbaImage, SourceImage } from './types.ts'

function validateSource(src: SourceImage): number {
  const pixels = src.width * src.height
  const expected = pixels * src.components
  if (src.data.length !== expected) {
    throw new RangeError(
      `SourceImage data length must be ${expected}, got ${src.data.length}`,
    )
  }
  return pixels
}

/** SourceImage を RGBA へ広げる。 */
export function toRgba(src: SourceImage): RgbaImage {
  const pixels = validateSource(src)
  const data = new Uint8Array(pixels * 4)

  for (let pixel = 0; pixel < pixels; pixel += 1) {
    const sourceOffset = pixel * src.components
    const outputOffset = pixel * 4
    if (src.components === 1) {
      data[outputOffset] = src.data[sourceOffset]
      data[outputOffset + 1] = src.data[sourceOffset]
      data[outputOffset + 2] = src.data[sourceOffset]
      data[outputOffset + 3] = 255
    } else {
      data[outputOffset] = src.data[sourceOffset]
      data[outputOffset + 1] = src.data[sourceOffset + 1]
      data[outputOffset + 2] = src.data[sourceOffset + 2]
      data[outputOffset + 3] = src.components === 4 ? src.data[sourceOffset + 3] : 255
    }
  }

  return { width: src.width, height: src.height, data }
}
