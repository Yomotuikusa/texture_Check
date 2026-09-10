import type { RuleId } from '../Profile/types.ts'

/** SETTINGS のトグル、プロファイル編集、CHECK の Issue で共通に使う日本語ラベル */
export const RULE_LABELS: Record<RuleId, string> = {
  resolution: '解像度',
  powerOfTwo: '2の累乗',
  documentFormat: 'ドキュメント形式',
  requiredMaps: '必須マップ',
  assetNaming: 'アセット名',
  layerNaming: 'レイヤー名',
  outputAlpha: '出力アルファ',
  documentAlphaChannels: 'ドキュメントアルファチャンネル',
}
