import { MAP_KINDS } from '../Profile/types.ts'
import type { MapKind } from '../Profile/types.ts'
import type { FieldVM } from './types.ts'

export const MAP_LABELS: Record<MapKind, string> = {
  BaseColor: 'ベースカラー', Normal: 'ノーマル', Roughness: 'ラフネス', Metallic: 'メタリック',
  AO: 'AO', Emissive: 'エミッシブ', Opacity: '不透明度',
}

export const MAP_OPTIONS: { value: MapKind; label: string }[] =
  MAP_KINDS.map((value) => ({ value, label: MAP_LABELS[value] }))

export function field(
  name: string,
  label: string,
  kind: FieldVM['kind'],
  value: string,
  options?: { value: string; label: string }[],
): FieldVM {
  return options === undefined ? { field: name, label, kind, value } : {
    field: name, label, kind, value, options,
  }
}
