import type { MapKind } from '../Profile/types.ts'

export interface Bounds {
  left: number
  top: number
  right: number
  bottom: number
}

export interface LayerGroupInfo {
  id: number
  name: string
  visible: boolean
  /** グループの描画範囲。ドキュメント座標。空グループは4値すべて0 */
  bounds: Bounds
}

export type ColorMode =
  | 'RGB' | 'Grayscale' | 'CMYK' | 'Lab'
  | 'Indexed' | 'Bitmap' | 'Duotone' | 'Multichannel'

export interface DocumentSnapshot {
  documentId: number
  /** 保存済みならファイル名、未保存なら null */
  fileName: string | null
  /** 保存済みなら絶対パス、未保存なら null */
  filePath: string | null
  /** Photoshop のタブに表示される名前。未保存でも必ず入る */
  title: string
  /** PSD ファイルの最終更新時刻(ミリ秒)。未保存/取得不可なら null */
  fileModifiedMs: number | null
  width: number
  height: number
  bitsPerChannel: 8 | 16 | 32
  colorMode: ColorMode
  /** RGB 合成チャンネル以外のアルファ/スポットチャンネル名 */
  alphaChannelNames: string[]
  /** トップレベルのレイヤーグループのみ */
  topLevelGroups: LayerGroupInfo[]
}

export interface DuplicateMatch {
  kind: MapKind
  groups: LayerGroupInfo[]
}

export interface TextureSet {
  assetName: string
  /** 一意に解決できた MapKind だけが入る */
  resolved: Partial<Record<MapKind, LayerGroupInfo>>
  /** どの MapKind にも一致しなかったグループ */
  unmatched: LayerGroupInfo[]
  /** 同じ MapKind に一致した2つ以上のグループ */
  duplicates: DuplicateMatch[]
}
