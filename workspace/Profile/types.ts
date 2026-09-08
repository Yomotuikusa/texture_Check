export type MapKind =
  | 'BaseColor' | 'Normal' | 'Roughness' | 'Metallic' | 'AO' | 'Emissive' | 'Opacity'

export type RuleId =
  | 'resolution' | 'powerOfTwo' | 'documentFormat' | 'assetNaming'
  | 'layerNaming' | 'requiredMaps' | 'outputAlpha' | 'documentAlphaChannels'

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
  requirePowerOfTwo: boolean
  powerOfTwoRounding: 'down' | 'up' | 'nearest'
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
    format: 'png'
    /** Export ルートからの相対サブパス。先頭・末尾に '/' を付けない。空文字可 */
    relativePath: string
    /** outputKey -> カラースペース */
    colorSpace: Record<string, 'sRGB' | 'linear'>
  }
  packing: PackingRecipe[]
  outputs: OutputDef[]
  enabledRules: Record<RuleId, boolean>
}
