import type { MapKind, PackingRecipe } from '../Profile/types.ts'
import { channelDescription } from './format.ts'
import type { ChannelEditVM, FieldVM, PackingEditVM } from './types.ts'

const MAP_KINDS: readonly MapKind[] = [
  'BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO', 'Emissive', 'Opacity',
]
const MAP_LABELS: Record<MapKind, string> = {
  BaseColor: 'ベースカラー', Normal: 'ノーマル', Roughness: 'ラフネス', Metallic: 'メタリック',
  AO: 'AO', Emissive: 'エミッシブ', Opacity: '不透明度',
}
const CHANNELS = ['r', 'g', 'b', 'a'] as const
const MAP_OPTIONS = MAP_KINDS.map((value) => ({ value, label: MAP_LABELS[value] }))
const EXTRACT_OPTIONS = [
  { value: 'luminance', label: '輝度' },
  { value: 'red', label: 'R' },
]

function field(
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

function kindOptions(includeNone: boolean): { value: string; label: string }[] {
  const options = [
    { value: 'map', label: 'マップ' },
    { value: 'constant', label: '定数' },
  ]
  if (includeNone) options.push({ value: 'none', label: 'なし' })
  return options
}

function channelFields(
  recipeIndex: number,
  channel: (typeof CHANNELS)[number],
  source: PackingRecipe[typeof channel],
): FieldVM[] {
  const prefix = `packing.${recipeIndex}.${channel}`
  const isAlpha = channel === 'a'
  const kind = source === null ? 'none' : source.kind
  const fields = [field(
    `${prefix}.kind`, '種別', 'select', kind, kindOptions(isAlpha),
  )]
  if (source === null) return fields
  if (source.kind === 'constant') {
    fields.push(field(`${prefix}.value`, '値', 'number', String(source.value)))
    return fields
  }
  fields.push(
    field(`${prefix}.map`, 'マップ', 'select', source.map, MAP_OPTIONS.map((option) => ({ ...option }))),
    field(`${prefix}.extract`, '抽出', 'select', source.extract, EXTRACT_OPTIONS.map((option) => ({ ...option }))),
    field(`${prefix}.invert`, '反転', 'checkbox', source.invert ? 'on' : 'off'),
    field(`${prefix}.fallback`, 'フォールバック', 'number', String(source.fallback)),
  )
  return fields
}

export function buildPackingEditViews(recipes: PackingRecipe[]): PackingEditVM[] {
  return recipes.map((recipe, index) => ({
    outputKey: recipe.outputKey,
    channels: CHANNELS.map((channel) => ({
      channel: channel.toUpperCase() as ChannelEditVM['channel'],
      summary: channelDescription(recipe[channel]),
      fields: channelFields(index, channel, recipe[channel]),
    })),
  }))
}
