import type { CheckViewModel, ExportViewModel, SettingsViewModel } from '../../ViewModel/types.ts'
import type { PanelViewModel } from '../shell.ts'

export function checkView(overrides: Partial<CheckViewModel> = {}): CheckViewModel {
  return {
    emptyMessage: null,
    profileLine: 'プロファイル: Test',
    assetName: 'Rock',
    documentLine: 'Rock.psd',
    resolutionLine: '2048 × 2048',
    textureSetRows: [],
    headline: { text: 'READY TO EXPORT', tone: 'pass' },
    summaryLine: 'Errors 0 / Warnings 0 / Info 0',
    issues: [],
    validateEnabled: true,
    fixSafeEnabled: false,
    ...overrides,
  }
}

export function exportView(overrides: Partial<ExportViewModel> = {}): ExportViewModel {
  return {
    emptyMessage: null,
    assetName: 'Rock',
    destinationLine: '書き出し先ルートが未選択です',
    rootChosen: false,
    packings: [],
    items: [],
    excluded: [],
    blockedMessage: null,
    countLine: '0 テクスチャ',
    previewEnabled: false,
    exportEnabled: false,
    progress: null,
    lastExportLines: [],
    lastExportFailures: [],
    ...overrides,
  }
}

export function settingsView(overrides: Partial<SettingsViewModel> = {}): SettingsViewModel {
  return {
    profileOptions: [],
    currentIsUser: false,
    editing: false,
    edit: null,
    ruleToggles: [],
    maxSizeLine: '最大 4096 / 最小 1',
    allowedSizesLine: '許可: 制限なし',
    powerOfTwoLine: '必須 (近い値)',
    squareLine: '正方形: 任意',
    bitDepthLine: 'ビット深度: 8 bit',
    normalFormatLine: 'Normal: DirectX',
    exportFormatLine: '出力形式: PNG',
    overwriteLine: '既存ファイル: 上書き',
    destinationLine: '書き出し先ルートが未選択です',
    packingSummaryLines: [],
    ...overrides,
  }
}

export function panelView(overrides: Partial<PanelViewModel> = {}): PanelViewModel {
  return {
    activeTab: 'check',
    check: checkView(),
    export: exportView(),
    settings: settingsView(),
    ...overrides,
  }
}
