/** レイヤー名/マップ名の照合キーを作る。 */
export function normalizeMapName(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '')
}
