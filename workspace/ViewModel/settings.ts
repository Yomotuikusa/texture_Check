import { destinationLine, packingSummaryLines } from './format.ts'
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
    enabled: state.profile.enabledRules[ruleId],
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
      ...option,
      selected: option.id === profile.id,
    })),
    ruleToggles: ruleToggles(state),
    maxSizeLine: `最大 ${profile.maxSize} / 最小 ${profile.minSize}`,
    powerOfTwoLine: profile.requirePowerOfTwo
      ? `必須 (${roundingLabel(profile.powerOfTwoRounding)})`
      : '任意',
    normalFormatLine: `Normal: ${profile.normalFormat}`,
    exportFormatLine: `出力形式: ${profile.export.format.toUpperCase()}`,
    destinationLine: destinationLine(state.exportRootLabel, relativeDir),
    packingSummaryLines: packingSummaryLines(profile.packing),
  }
}
