import type {
  ChannelSource,
  MapKind,
  PackingRecipe,
} from '../Profile/types.ts'
import type { Plane, RgbaImage } from './types.ts'

export type PackResult =
  | { ok: true; image: RgbaImage; substituted: MapKind[] }
  | { ok: false; errors: string[] }

interface ResolvedSource {
  source: ChannelSource
  plane?: Plane
}

function validDimension(value: number): boolean {
  return Number.isInteger(value) && value >= 1
}

function validByte(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 255
}

function validatePlane(
  map: MapKind,
  plane: Plane,
  size: { width: number; height: number },
  errors: string[],
): void {
  const expectedLength = plane.width * plane.height
  if (plane.data.length !== expectedLength) {
    errors.push(`${map} plane data length mismatch: expected ${expectedLength}, got ${plane.data.length}`)
  }
  if (plane.width !== size.width || plane.height !== size.height) {
    errors.push(
      `${map} plane size mismatch: expected ${size.width}x${size.height}, got ${plane.width}x${plane.height}`,
    )
  }
}

function resolveSource(
  channel: string,
  source: ChannelSource,
  planes: Partial<Record<MapKind, Plane>>,
  size: { width: number; height: number },
  errors: string[],
  substituted: MapKind[],
): ResolvedSource {
  if (source.kind === 'constant') {
    if (!validByte(source.value)) errors.push(`${channel} constant value must be an integer from 0 to 255`)
    return { source }
  }

  const plane = planes[source.map]
  if (plane === undefined) {
    if (!substituted.includes(source.map)) substituted.push(source.map)
    return { source }
  }
  validatePlane(source.map, plane, size, errors)
  return { source, plane }
}

function sourceValue(resolved: ResolvedSource, pixel: number): number {
  const { source } = resolved
  const value = source.kind === 'constant'
    ? source.value
    : resolved.plane?.data[pixel] ?? source.fallback
  return source.kind === 'map' && source.invert ? 255 - value : value
}

/** recipe に従って RGBA を組む。 */
export function packChannels(
  recipe: PackingRecipe,
  planes: Partial<Record<MapKind, Plane>>,
  size: { width: number; height: number },
): PackResult {
  const errors: string[] = []
  if (!validDimension(size.width) || !validDimension(size.height)) {
    errors.push('size is invalid: width and height must be positive integers')
  }

  const substituted: MapKind[] = []
  const resolved = [
    resolveSource('r', recipe.r, planes, size, errors, substituted),
    resolveSource('g', recipe.g, planes, size, errors, substituted),
    resolveSource('b', recipe.b, planes, size, errors, substituted),
    recipe.a === null
      ? { source: { kind: 'constant', value: 255 } as const }
      : resolveSource('a', recipe.a, planes, size, errors, substituted),
  ]

  if (errors.length > 0) return { ok: false, errors }

  const pixels = size.width * size.height
  const data = new Uint8Array(pixels * 4)
  for (let pixel = 0; pixel < pixels; pixel += 1) {
    const offset = pixel * 4
    data[offset] = sourceValue(resolved[0], pixel)
    data[offset + 1] = sourceValue(resolved[1], pixel)
    data[offset + 2] = sourceValue(resolved[2], pixel)
    data[offset + 3] = sourceValue(resolved[3], pixel)
  }

  return { ok: true, image: { width: size.width, height: size.height, data }, substituted }
}
