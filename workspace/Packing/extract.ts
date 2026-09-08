import type { ExtractMode } from '../Profile/types.ts'
import type { Plane, SourceImage } from './types.ts'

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

/** src から1チャンネルを取り出す。 */
export function extractPlane(src: SourceImage, mode: ExtractMode, invert: boolean): Plane {
  const pixels = validateSource(src)
  const data = new Uint8Array(pixels)

  for (let pixel = 0; pixel < pixels; pixel += 1) {
    const offset = pixel * src.components
    let value: number
    if (src.components === 1 || mode === 'red') {
      value = src.data[offset]
    } else {
      value = Math.round(
        0.2126 * src.data[offset]
        + 0.7152 * src.data[offset + 1]
        + 0.0722 * src.data[offset + 2],
      )
    }
    data[pixel] = invert ? 255 - value : value
  }

  return { width: src.width, height: src.height, data }
}

/** 全画素が value の Plane を作る。 */
export function constantPlane(width: number, height: number, value: number): Plane {
  return { width, height, data: new Uint8Array(width * height).fill(value) }
}
