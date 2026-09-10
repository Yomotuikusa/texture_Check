import type { ExtractMode } from '../Profile/types.ts'
import type { Plane, SourceImage } from './types.ts'
import { validateSource } from './sourceImage.ts'

/** src から1チャンネルを取り出す。 */
export function extractPlane(src: SourceImage, mode: ExtractMode): Plane {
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
    data[pixel] = value
  }

  return { width: src.width, height: src.height, data }
}
