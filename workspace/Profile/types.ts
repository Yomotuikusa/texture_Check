export type MapKind =
  | 'BaseColor' | 'Normal' | 'Roughness' | 'Metallic' | 'AO' | 'Emissive' | 'Opacity'

/** MapKind の全要素。UI の選択肢・検査・並び替えはこの順序を使う */
export const MAP_KINDS: readonly MapKind[] = [
  'BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO', 'Emissive', 'Opacity',
]

export type RuleId =
  | 'resolution' | 'powerOfTwo' | 'documentFormat' | 'assetNaming'
  | 'layerNaming' | 'requiredMaps' | 'outputAlpha' | 'documentAlphaChannels'

/** RuleId の全要素。Validation の実行順・SETTINGS の表示順と一致させる */
export const RULE_IDS: readonly RuleId[] = [
  'resolution', 'powerOfTwo', 'documentFormat', 'requiredMaps',
  'assetNaming', 'layerNaming', 'outputAlpha', 'documentAlphaChannels',
]

export type RuleSeverity = 'error' | 'warning' | 'off'
export type ExportFormat = 'png' | 'jpeg'
export type OverwritePolicy = 'overwrite' | 'skip'

export type ExtractMode = 'luminance' | 'red'

/** パッキング1チャンネル分の入力。 */
export type ChannelSource =
  | { kind: 'map'; map: MapKind; extract: ExtractMode; invert: boolean; fallback: number }
  | { kind: 'constant'; value: number }

export interface PackingRecipe {
  outputKey: string
  r: ChannelSource
  g: ChannelSource
  b: ChannelSource
  /** null なら A を 255 で埋める(実質3チャンネル出力) */
  a: ChannelSource | null
}

/** 出力テクスチャ1枚の定義。 */
export type OutputDef =
  | { outputKey: string; source: { kind: 'map'; map: MapKind } }
  | { outputKey: string; source: { kind: 'packed'; recipeIndex: number } }

export type AlphaPolicy = 'forbidden' | 'allowed' | 'required'

export interface Profile {
  id: string
  displayName: string
  maxSize: number
  minSize: number
  /** null なら列挙しない(範囲のみ)。非 null なら各辺がこの中のいずれかであることを要求する。昇順・重複なし */
  allowedSizes: number[] | null
  requirePowerOfTwo: boolean
  powerOfTwoRounding: 'down' | 'up' | 'nearest'
  /** true なら width === height を要求する */
  requireSquare: boolean
  /** documentFormat ルールが期待するドキュメントのビット深度 */
  bitsPerChannel: 8 | 16
  requiredMaps: MapKind[]
  optionalMaps: MapKind[]
  /** normalizeMapName() を通した形のキー -> MapKind */
  mapAliases: Record<string, MapKind>
  /** MVP では表示のみに使う。判定には使わない */
  normalFormat: 'DirectX' | 'OpenGL'
  /** outputKey -> アルファ規則 */
  alphaPolicy: Record<string, AlphaPolicy>
  naming: {
    /** 例: '{Category}_{Name}_{Variant}' */
    assetPattern: string
    /** outputKey -> 例: '{Asset}_BC' */
    textureNames: Record<string, string>
  }
  export: {
    format: ExportFormat
    /** 1〜100 の整数。format が png のときも保持する(切り替え時に値を失わないため) */
    jpegQuality: number
    /** Export ルートからの相対サブパス。先頭・末尾に '/' を付けない。空文字可 */
    relativePath: string
    /** outputKey -> カラースペース */
    colorSpace: Record<string, 'sRGB' | 'linear'>
    /** 既存ファイルがあるとき: overwrite は上書き、skip は書き出し対象から除外 */
    overwritePolicy: OverwritePolicy
  }
  packing: PackingRecipe[]
  outputs: OutputDef[]
  /** 値はルールに適用する重大度の上限 */
  ruleSeverity: Record<RuleId, RuleSeverity>
}
