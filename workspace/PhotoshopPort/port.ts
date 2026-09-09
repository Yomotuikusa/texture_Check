import type { DocumentSnapshot } from '../AssetModel/types.ts'
import type { RgbaImage, SourceImage } from '../Packing/types.ts'
import type { ExistingFileInfo } from '../ExportPlan/types.ts'
import type { ExportFormat } from '../Profile/types.ts'

export interface EncodeOptions {
  format: ExportFormat
  /** 1〜100。png のときは無視してよい */
  quality: number
  /** sRGB のときだけ true(ICC プロファイル埋め込み) */
  embedProfile: boolean
}

export interface PhotoshopPort {
  /** 開いているドキュメントが無ければ null */
  getDocumentSnapshot(): Promise<DocumentSnapshot | null>

  /** グループを targetSize で合成して読む。 */
  readGroupPixels(
    groupId: number,
    targetSize: { width: number; height: number },
  ): Promise<SourceImage>

  /** RGBA を format のバイト列にする。 */
  encodeImage(image: RgbaImage, opts: EncodeOptions): Promise<Uint8Array>

  /** Export ルートからの相対ディレクトリの中身を返す。 */
  listExisting(relativeDir: string): Promise<ExistingFileInfo[]>

  /** Export ルートからの相対パスへ書き込む。 */
  writeFile(relativePath: string, bytes: Uint8Array): Promise<void>

  renameLayerGroup(groupId: number, to: string): Promise<void>
  deleteAlphaChannel(channelName: string): Promise<void>
  flipGreenChannel(groupId: number): Promise<void>
  createLayerGroup(name: string): Promise<void>
}
