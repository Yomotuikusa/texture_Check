import { destinationLine, packingViews } from './format.ts'
import type { ExportStatus } from '../ExportPlan/types.ts'
import type { AppState, ExportRowVM, ExportViewModel } from './types.ts'

const emptyDocumentMessage = 'ドキュメントが開かれていません'

function statusView(status: ExportStatus): Pick<ExportRowVM, 'statusLabel' | 'statusTone'> {
  switch (status) {
    case 'new': return { statusLabel: '新規', statusTone: 'info' }
    case 'overwriteOlder': return { statusLabel: '上書き(書き出しが古い)', statusTone: 'warn' }
    case 'overwriteNewer': return { statusLabel: '上書き(書き出しが新しい)', statusTone: 'warn' }
    case 'overwriteUnknown': return { statusLabel: '上書き(更新時刻不明)', statusTone: 'warn' }
  }
}

function rowView(item: NonNullable<AppState['plan']>['items'][number]): ExportRowVM {
  const notes: string[] = []
  if (item.resizedFrom !== null) {
    notes.push(`${item.resizedFrom.width} × ${item.resizedFrom.height} から縮小`)
  }
  if (item.substituted.length > 0) {
    notes.push(`既定値で補完: ${item.substituted.join(', ')}`)
  }
  return {
    outputKey: item.outputKey,
    fileName: item.fileName,
    sizeLine: `${item.width} × ${item.height}`,
    colorSpaceLine: item.colorSpace === 'sRGB'
      ? 'sRGB(プロファイル埋め込み)'
      : 'Linear(埋め込みなし)',
    ...statusView(item.status),
    noteLines: notes,
  }
}

function lastExportLines(lastExport: AppState['lastExport']): string[] {
  if (lastExport === null) return []
  const lines: string[] = [`${lastExport.ok} 件を書き出しました`]
  if (lastExport.failed > 0) {
    lines.push(`${lastExport.failed} 件の書き出しに失敗しました`)
  }
  lines.push(...lastExport.files)
  return lines
}

function lastExportFailures(lastExport: AppState['lastExport']): ExportViewModel['lastExportFailures'] {
  if (lastExport === null) return []
  return lastExport.failures.map((failure) => ({ ...failure }))
}

export function buildExportView(state: AppState): ExportViewModel {
  const snapshot = state.snapshot
  const plan = state.plan
  const rootChosen = state.exportRootLabel !== null
  const relativeDir = plan?.rootRelativeDir ?? state.profile.export.relativePath
  const items = snapshot === null || plan === null ? [] : plan.items.map(rowView)
  const planItems = snapshot === null || plan === null ? [] : plan.items
  const hasPlanItems = planItems.length > 0
  const notBusy = state.busy === null
  return {
    emptyMessage: snapshot === null ? emptyDocumentMessage : null,
    assetName: snapshot === null ? '' : plan?.assetName ?? state.textureSet?.assetName ?? snapshot.title,
    destinationLine: destinationLine(state.exportRootLabel, relativeDir),
    rootChosen,
    packings: packingViews(state.profile.packing),
    items,
    excluded: snapshot === null || plan === null ? [] : plan.excluded.map((item) => ({ ...item })),
    blockedMessage: plan?.blocked === true ? 'Error があるため CHECK を確認してください' : null,
    countLine: `${planItems.length} テクスチャ`,
    previewEnabled: snapshot !== null && plan !== null && hasPlanItems && notBusy,
    exportEnabled: snapshot !== null && plan !== null && !plan.blocked
      && hasPlanItems && rootChosen && notBusy,
    progress: state.busy === null ? null : { ...state.busy },
    lastExportLines: lastExportLines(state.lastExport),
    lastExportFailures: lastExportFailures(state.lastExport),
  }
}
