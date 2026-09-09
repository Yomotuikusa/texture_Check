import type { ExportFormat, MapKind, PackingRecipe } from '../Profile/types.ts'

export interface ExistingFileInfo {
  fileName: string
  mtimeMs: number
}

export type ExportStatus = 'new' | 'overwriteOlder' | 'overwriteNewer' | 'overwriteUnknown'

/** 非破壊 Fix(exportResize / exportRename)の蓄積結果。 */
export interface ExportOverrides {
  /** null なら Profile 既定のサイズ解決を使う */
  size: { width: number; height: number } | null
  /** null なら snapshot 由来のアセット名を使う */
  assetName: string | null
}

export const NO_OVERRIDES: ExportOverrides = { size: null, assetName: null }

export type ItemSource =
  | { kind: 'map'; map: MapKind; groupId: number }
  | { kind: 'packed'; recipe: PackingRecipe; groupIds: Partial<Record<MapKind, number>> }

export interface ExportItem {
  outputKey: string
  /** 拡張子を含む。png なら '.png'、jpeg なら '.jpg' */
  fileName: string
  /** Export ルートからの相対パス。区切りは '/' */
  relativePath: string
  width: number
  height: number
  source: ItemSource
  colorSpace: 'sRGB' | 'linear'
  /** sRGB のときだけ true */
  embedProfile: boolean
  /** リサイズが起きる場合の元サイズ。起きなければ null */
  resizedFrom: { width: number; height: number } | null
  status: ExportStatus
  /** fallback で埋まる MapKind(パッキング出力のみ) */
  substituted: MapKind[]
  /** Profile.export.format をそのまま保持する */
  format: ExportFormat
  /** Profile.export.jpegQuality をそのまま保持する(png でも保持) */
  jpegQuality: number
}

export interface ExcludedItem {
  outputKey: string
  reason: string
}

export interface ExportPlan {
  assetName: string
  /** Export ルートからの相対ディレクトリ。空文字なら直下 */
  rootRelativeDir: string
  items: ExportItem[]
  excluded: ExcludedItem[]
  /** validation.canExport が false なら true。items は作るが書き出してはならない */
  blocked: boolean
}
