import type { RuleId } from '../Profile/types.ts'
import type { TabId } from '../ViewModel/types.ts'

export type PanelAction =
  | { type: 'selectTab'; tab: TabId }
  | { type: 'validate' }
  | { type: 'fixSafe' }
  | { type: 'toggleIssue'; issueId: string }
  | { type: 'applyFix'; issueId: string; fixIndex: number }
  | { type: 'chooseExportRoot' }
  | { type: 'previewExport' }
  | { type: 'runExport' }
  | { type: 'selectProfile'; profileId: string }
  | { type: 'toggleRule'; ruleId: RuleId }
  | { type: 'duplicateProfile' }
  | { type: 'editProfile' }
  | { type: 'deleteProfile' }
  | { type: 'exportProfileJson' }
  | { type: 'importProfileJson' }
  | { type: 'editDraft'; field: string; value: string }
  | { type: 'saveDraft' }
  | { type: 'cancelDraft' }

export function serializeAction(action: PanelAction): string {
  return JSON.stringify(action)
}

const tabs: TabId[] = ['check', 'export', 'settings']
const ruleIds: RuleId[] = [
  'resolution', 'powerOfTwo', 'documentFormat', 'assetNaming',
  'layerNaming', 'requiredMaps', 'outputAlpha', 'documentAlphaChannels',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isTab(value: unknown): value is TabId {
  return isString(value) && tabs.includes(value as TabId)
}

function isRuleId(value: unknown): value is RuleId {
  return isString(value) && ruleIds.includes(value as RuleId)
}

function isFixIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function hasOnlyKeys(value: Record<string, unknown>, ...keys: string[]): boolean {
  const allowed = new Set(keys)
  return Object.keys(value).every((key) => allowed.has(key))
}

export function parseAction(raw: string): PanelAction | null {
  try {
    const value: unknown = JSON.parse(raw)
    if (!isRecord(value) || !isString(value.type)) return null

    switch (value.type) {
      case 'selectTab':
        return hasOnlyKeys(value, 'type', 'tab') && isTab(value.tab)
          ? { type: 'selectTab', tab: value.tab }
          : null
      case 'validate':
        return hasOnlyKeys(value, 'type') ? { type: 'validate' } : null
      case 'fixSafe':
        return hasOnlyKeys(value, 'type') ? { type: 'fixSafe' } : null
      case 'toggleIssue':
        return hasOnlyKeys(value, 'type', 'issueId') && isString(value.issueId)
          ? { type: 'toggleIssue', issueId: value.issueId }
          : null
      case 'applyFix':
        return hasOnlyKeys(value, 'type', 'issueId', 'fixIndex') && isString(value.issueId) && isFixIndex(value.fixIndex)
          ? { type: 'applyFix', issueId: value.issueId, fixIndex: value.fixIndex }
          : null
      case 'chooseExportRoot':
        return hasOnlyKeys(value, 'type') ? { type: 'chooseExportRoot' } : null
      case 'previewExport':
        return hasOnlyKeys(value, 'type') ? { type: 'previewExport' } : null
      case 'runExport':
        return hasOnlyKeys(value, 'type') ? { type: 'runExport' } : null
      case 'selectProfile':
        return hasOnlyKeys(value, 'type', 'profileId') && isString(value.profileId)
          ? { type: 'selectProfile', profileId: value.profileId }
          : null
      case 'toggleRule':
        return hasOnlyKeys(value, 'type', 'ruleId') && isRuleId(value.ruleId)
          ? { type: 'toggleRule', ruleId: value.ruleId }
          : null
      case 'duplicateProfile':
        return hasOnlyKeys(value, 'type') ? { type: 'duplicateProfile' } : null
      case 'editProfile':
        return hasOnlyKeys(value, 'type') ? { type: 'editProfile' } : null
      case 'deleteProfile':
        return hasOnlyKeys(value, 'type') ? { type: 'deleteProfile' } : null
      case 'exportProfileJson':
        return hasOnlyKeys(value, 'type') ? { type: 'exportProfileJson' } : null
      case 'importProfileJson':
        return hasOnlyKeys(value, 'type') ? { type: 'importProfileJson' } : null
      case 'editDraft':
        return hasOnlyKeys(value, 'type', 'field', 'value')
          && isString(value.field) && value.field.length > 0 && isString(value.value)
          ? { type: 'editDraft', field: value.field, value: value.value }
          : null
      case 'saveDraft':
        return hasOnlyKeys(value, 'type') ? { type: 'saveDraft' } : null
      case 'cancelDraft':
        return hasOnlyKeys(value, 'type') ? { type: 'cancelDraft' } : null
      default:
        return null
    }
  } catch {
    return null
  }
}
