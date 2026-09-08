import type { DocumentSnapshot } from './types.ts'

/** 末尾の拡張子を1つだけ落とす。先頭ドットは拡張子として扱わない。 */
export function stripExtension(fileName: string): string {
  const extensionStart = fileName.lastIndexOf('.')
  return extensionStart > 0 ? fileName.slice(0, extensionStart) : fileName
}

/** 保存済みのファイル名を優先し、未保存ならタブ名からアセット名を作る。 */
export function deriveAssetName(snapshot: DocumentSnapshot): string {
  return stripExtension(snapshot.fileName ?? snapshot.title)
}
