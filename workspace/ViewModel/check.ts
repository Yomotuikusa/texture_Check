import { isDestructive } from '../Validation/types.ts'
import type { MapKind } from '../Profile/types.ts'
import { badgeFor, toneForSeverity } from './badge.ts'
import { RULE_LABELS } from './ruleLabels.ts'
import type {
  AppState,
  CheckViewModel,
  IssueVM,
  TextureRowVM,
} from './types.ts'

const emptyDocumentMessage = 'ドキュメントが開かれていません'

function duplicateCount(state: AppState, map: MapKind): number | null {
  const duplicate = state.textureSet?.duplicates.find((item) => item.kind === map)
  return duplicate === undefined ? null : duplicate.groups.length
}

function textureRow(
  state: AppState,
  map: MapKind,
  required: boolean,
): TextureRowVM | null {
  const textureSet = state.textureSet
  if (textureSet === null) return null
  const duplicate = duplicateCount(state, map)
  if (duplicate !== null) {
    return { label: map, badge: badgeFor('error'), note: `重複 (${duplicate}件)` }
  }
  const group = textureSet.resolved[map]
  if (group !== undefined) {
    return { label: map, badge: badgeFor('pass'), note: group.name }
  }
  return required
    ? { label: map, badge: badgeFor('error'), note: '未検出' }
    : null
}

function textureRows(state: AppState): TextureRowVM[] {
  if (state.textureSet === null) return []
  const maps: [MapKind, boolean][] = [
    ...state.profile.requiredMaps.map((map): [MapKind, boolean] => [map, true]),
    ...state.profile.optionalMaps.map((map): [MapKind, boolean] => [map, false]),
  ]
  return maps.flatMap(([map, required]) => {
    const row = textureRow(state, map, required)
    return row === null ? [] : [row]
  })
}

function issueViews(state: AppState): IssueVM[] {
  if (state.snapshot === null) return []
  return state.validation?.issues.map((issue) => {
    const fixes: IssueVM['fixes'] = []
    const manualInstructions: string[] = []
    issue.fixes.forEach((fix, fixIndex) => {
      if (fix.kind === 'manual') {
        manualInstructions.push(fix.instruction)
      } else {
        fixes.push({
          label: fix.label,
          destructive: isDestructive(fix),
          issueId: issue.id,
          fixIndex,
        })
      }
    })
    return {
      id: issue.id,
      badge: badgeFor(toneForSeverity(issue.severity)),
      title: issue.title,
      detail: issue.detail,
      ruleLabel: RULE_LABELS[issue.ruleId] ?? issue.ruleId,
      blocksExport: issue.blocksExport,
      expanded: state.expandedIssueIds.includes(issue.id),
      fixes,
      manualInstructions,
    }
  }) ?? []
}

function headline(state: AppState): CheckViewModel['headline'] {
  const validation = state.validation
  if (validation === null) return { text: 'NOT VALIDATED', tone: 'info' }
  if (!validation.canExport) return { text: 'EXPORT BLOCKED', tone: 'error' }
  if (validation.errorCount > 0) return { text: 'NEEDS ATTENTION', tone: 'error' }
  if (validation.warningCount > 0) return { text: 'NEEDS ATTENTION', tone: 'warn' }
  return { text: 'READY TO EXPORT', tone: 'pass' }
}

function hasSafeFix(state: AppState): boolean {
  if (state.snapshot === null) return false
  return state.validation?.issues.some((issue) => issue.fixes.some((fix) => (
    fix.kind !== 'manual' && !isDestructive(fix)
  ))) ?? false
}

export function buildCheckView(state: AppState): CheckViewModel {
  const snapshot = state.snapshot
  const validation = state.validation
  return {
    emptyMessage: snapshot === null ? emptyDocumentMessage : null,
    profileLine: `プロファイル: ${state.profile.displayName}`,
    assetName: state.textureSet?.assetName ?? snapshot?.title ?? '',
    documentLine: snapshot === null ? '' : snapshot.fileName ?? '(未保存)',
    resolutionLine: snapshot === null ? '' : `${snapshot.width} × ${snapshot.height}`,
    textureSetRows: textureRows(state),
    headline: headline(state),
    summaryLine: validation === null
      ? ''
      : `Errors ${validation.errorCount} / Warnings ${validation.warningCount} / Info ${validation.infoCount}`,
    issues: issueViews(state),
    validateEnabled: snapshot !== null && state.busy === null,
    fixSafeEnabled: validation !== null && state.busy === null && hasSafeFix(state),
  }
}
