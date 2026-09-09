import type { MapKind, Profile, RuleId } from '../Profile/types.ts'
import { buildPackingEditViews } from './packingEdit.ts'
import type { FieldVM, ProfileEditViewModel } from './types.ts'

const MAP_KINDS: readonly MapKind[] = [
  'BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO', 'Emissive', 'Opacity',
]
const RULE_IDS: readonly RuleId[] = [
  'resolution', 'powerOfTwo', 'documentFormat', 'requiredMaps',
  'assetNaming', 'layerNaming', 'outputAlpha', 'documentAlphaChannels',
]
const RULE_LABELS: Record<RuleId, string> = {
  resolution: '解像度',
  powerOfTwo: '2の累乗',
  documentFormat: 'ドキュメント形式',
  requiredMaps: '必須マップ',
  assetNaming: 'アセット名',
  layerNaming: 'レイヤー名',
  outputAlpha: '出力アルファ',
  documentAlphaChannels: 'ドキュメントアルファチャンネル',
}
const MAP_LABELS: Record<MapKind, string> = {
  BaseColor: 'ベースカラー', Normal: 'ノーマル', Roughness: 'ラフネス', Metallic: 'メタリック',
  AO: 'AO', Emissive: 'エミッシブ', Opacity: '不透明度',
}

const MAP_OPTIONS = MAP_KINDS.map((value) => ({ value, label: MAP_LABELS[value] }))
const MAP_STATUS_OPTIONS = [
  { value: 'required', label: '必須' },
  { value: 'optional', label: '任意' },
  { value: 'ignored', label: '無視' },
]
const RULE_OPTIONS = [
  { value: 'error', label: 'エラー' },
  { value: 'warning', label: '警告' },
  { value: 'off', label: '無効' },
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

function selectOptions(values: { value: string; label: string }[]): { value: string; label: string }[] {
  return values.map((option) => ({ ...option }))
}

function generalFields(draft: Profile): FieldVM[] {
  return [
    field('id', 'ID', 'text', draft.id),
    field('displayName', '表示名', 'text', draft.displayName),
    field('maxSize', '最大サイズ', 'number', String(draft.maxSize)),
    field('minSize', '最小サイズ', 'number', String(draft.minSize)),
    field('allowedSizes', '許可サイズ', 'text', draft.allowedSizes === null ? '' : draft.allowedSizes.join(',')),
    field('requirePowerOfTwo', '2の累乗', 'checkbox', draft.requirePowerOfTwo ? 'on' : 'off'),
    field('powerOfTwoRounding', '丸め', 'select', draft.powerOfTwoRounding, selectOptions([
      { value: 'down', label: '切り下げ' },
      { value: 'up', label: '切り上げ' },
      { value: 'nearest', label: '近い値' },
    ])),
    field('requireSquare', '正方形', 'checkbox', draft.requireSquare ? 'on' : 'off'),
    field('bitsPerChannel', 'ビット深度', 'select', String(draft.bitsPerChannel), selectOptions([
      { value: '8', label: '8 bit' },
      { value: '16', label: '16 bit' },
    ])),
    field('normalFormat', 'Normal形式', 'select', draft.normalFormat, selectOptions([
      { value: 'DirectX', label: 'DirectX' },
      { value: 'OpenGL', label: 'OpenGL' },
    ])),
    field('naming.assetPattern', 'アセット名パターン', 'text', draft.naming.assetPattern),
  ]
}

function mapFields(draft: Profile): FieldVM[] {
  return MAP_KINDS.map((map) => field(
    `maps.${map}`,
    MAP_LABELS[map],
    'select',
    draft.requiredMaps.includes(map) ? 'required'
      : draft.optionalMaps.includes(map) ? 'optional' : 'ignored',
    selectOptions(MAP_STATUS_OPTIONS),
  ))
}

function ruleFields(draft: Profile): FieldVM[] {
  return RULE_IDS.map((ruleId) => field(
    `ruleSeverity.${ruleId}`,
    RULE_LABELS[ruleId],
    'select',
    draft.ruleSeverity[ruleId],
    selectOptions(RULE_OPTIONS),
  ))
}

function exportFields(draft: Profile): FieldVM[] {
  return [
    field('export.format', '出力形式', 'select', draft.export.format, selectOptions([
      { value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' },
    ])),
    field('export.jpegQuality', 'JPEG品質', 'number', String(draft.export.jpegQuality)),
    field('export.relativePath', '相対パス', 'text', draft.export.relativePath),
    field('export.overwritePolicy', '上書きポリシー', 'select', draft.export.overwritePolicy, selectOptions([
      { value: 'overwrite', label: '上書き' }, { value: 'skip', label: 'スキップ' },
    ])),
  ]
}

function outputFields(draft: Profile, outputKey: string): FieldVM[] {
  return [
    field(`naming.textureNames.${outputKey}`, 'テクスチャ名', 'text', draft.naming.textureNames[outputKey] ?? ''),
    field(`export.colorSpace.${outputKey}`, 'カラースペース', 'select', draft.export.colorSpace[outputKey] ?? 'sRGB', selectOptions([
      { value: 'sRGB', label: 'sRGB' }, { value: 'linear', label: 'linear' },
    ])),
    field(`alphaPolicy.${outputKey}`, 'アルファポリシー', 'select', draft.alphaPolicy[outputKey] ?? 'forbidden', selectOptions([
      { value: 'forbidden', label: '禁止' },
      { value: 'allowed', label: '許可' },
      { value: 'required', label: '必須' },
    ])),
  ]
}

function outputViews(draft: Profile) {
  return draft.outputs.map(({ outputKey }) => ({ outputKey, fields: outputFields(draft, outputKey) }))
}

function aliasViews(draft: Profile) {
  return Object.keys(draft.mapAliases).sort().map((key) => ({
    key,
    mapField: field(`mapAliases.set.${key}`, 'マップ', 'select', draft.mapAliases[key], selectOptions(MAP_OPTIONS)),
    removeField: `mapAliases.remove.${key}`,
  }))
}

export function buildProfileEditView(
  draft: Profile,
  draftOriginalId: string | null,
  errors: string[],
): ProfileEditViewModel {
  return {
    title: draftOriginalId === null ? '新規プロファイル' : `編集: ${draft.displayName}`,
    general: generalFields(draft),
    maps: mapFields(draft),
    rules: ruleFields(draft),
    exportFields: exportFields(draft),
    outputs: outputViews(draft),
    aliases: aliasViews(draft),
    addAliasField: field('mapAliases.add', '別名を追加', 'text', ''),
    packing: buildPackingEditViews(draft.packing),
    errors: errors.slice(),
  }
}
