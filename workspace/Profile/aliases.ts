import type { MapKind } from './types.ts'

/** 既定のエイリアス表。キーは normalizeMapName() 済み。 */
export const DEFAULT_MAP_ALIASES: Record<string, MapKind> = {
  basecolor: 'BaseColor',
  albedo: 'BaseColor',
  diffuse: 'BaseColor',
  color: 'BaseColor',
  basemap: 'BaseColor',
  normal: 'Normal',
  norm: 'Normal',
  nrm: 'Normal',
  normalmap: 'Normal',
  roughness: 'Roughness',
  rough: 'Roughness',
  rgh: 'Roughness',
  metallic: 'Metallic',
  metal: 'Metallic',
  metalness: 'Metallic',
  ao: 'AO',
  occlusion: 'AO',
  ambientocclusion: 'AO',
  emissive: 'Emissive',
  emission: 'Emissive',
  opacity: 'Opacity',
  alpha: 'Opacity',
}
