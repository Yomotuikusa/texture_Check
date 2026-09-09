import { destinationLine, packingSummaryLines } from './format.ts'
import { buildProfileEditView } from './profileEdit.ts'
import type { RuleId } from '../Profile/types.ts'
import type { AppState, RuleToggleVM, SettingsViewModel } from './types.ts'

const ruleLabels: Record<RuleId, string> = {
  resolution: '解像度',
  powerOfTwo: '2の累乗',
  documentFormat: 'ドキュメント形式',
  requiredMaps: '必須マップ',
  assetNaming: 'アセット名',
  layerNaming: 'レイヤー名',
  outputAlpha: '出力アルファ',
  documentAlphaChannels: 'ドキュメントアルファチャンネル',
}

const ruleOrder: RuleId[] = [
  'resolution', 'powerOfTwo', 'documentFormat', 'requiredMaps',
  'assetNaming', 'layerNaming', 'outputAlpha', 'documentAlphaChannels',
]

function ruleToggles(state: AppState): RuleToggleVM[] {
  return ruleOrder.map((ruleId) => ({
    ruleId,
    label: ruleLabels[ruleId],
    severity: state.profile.ruleSeverity[ruleId],
    enabled: state.profile.ruleSeverity[ruleId] !== 'off',
  }))
}

function roundingLabel(rounding: AppState['profile']['powerOfTwoRounding']): string {
  return rounding === 'down' ? '切り下げ' : rounding === 'up' ? '切り上げ' : '近い値'
}

export function buildSettingsView(state: AppState): SettingsViewModel {
  const profile = state.profile
  const relativeDir = state.plan?.rootRelativeDir ?? profile.export.relativePath
  return {
    profileOptions: state.availableProfiles.map((option) => ({
      id: option.id,
      displayName: option.displayName,
      selected: option.id === profile.id,
    })),
    currentIsUser: state.availableProfiles.some(
      (option) => option.id === profile.id && option.builtin === false,
    ),
    editing: state.draft !== null,
    edit: state.draft === null
      ? null
      : buildProfileEditView(state.draft, state.draftOriginalId, state.draftErrors),
    ruleToggles: ruleToggles(state),
    maxSizeLine: `最大 ${profile.maxSize} / 最小 ${profile.minSize}`,
    allowedSizesLine: profile.allowedSizes === null
      ? '許可: 制限なし'
      : `許可: ${profile.allowedSizes.join(' / ')}`,
    powerOfTwoLine: profile.requirePowerOfTwo
      ? `必須 (${roundingLabel(profile.powerOfTwoRounding)})`
      : '任意',
    squareLine: `正方形: ${profile.requireSquare ? '必須' : '任意'}`,
    bitDepthLine: `ビット深度: ${profile.bitsPerChannel} bit`,
    normalFormatLine: `Normal: ${profile.normalFormat}`,
    exportFormatLine: profile.export.format === 'jpeg'
      ? `出力形式: JPEG (品質 ${profile.export.jpegQuality})`
      : '出力形式: PNG',
    overwriteLine: `既存ファイル: ${profile.export.overwritePolicy === 'skip' ? 'スキップ' : '上書き'}`,
    destinationLine: destinationLine(state.exportRootLabel, relativeDir),
    packingSummaryLines: packingSummaryLines(profile.packing),
  }
}
