import type { SourceImage } from './types.ts'

/** data.length が width * height * components と一致しなければ RangeError。画素数を返す。 */
export function validateSource(src: SourceImage): number {
  const pixels = src.width * src.height
  const expected = pixels * src.components
  if (src.data.length !== expected) {
    throw new RangeError(
      `SourceImage data length must be ${expected}, got ${src.data.length}`,
    )
  }
  return pixels
}
