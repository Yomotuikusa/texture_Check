import type { DocumentSnapshot, TextureSet } from '../AssetModel/types.ts'
import type { ExportOverrides, ExportPlan } from '../ExportPlan/index.ts'
import { NO_OVERRIDES } from '../ExportPlan/index.ts'
import type { Profile, RuleId } from '../Profile/types.ts'
import type { ValidationResult } from '../Validation/types.ts'
import type { AppState, TabId } from '../ViewModel/types.ts'

export interface ProfileOption { id: string; displayName: string; builtin: boolean }

function overridesCopy(overrides: ExportOverrides): ExportOverrides {
  return {
    size: overrides.size === null ? null : { ...overrides.size },
    assetName: overrides.assetName,
  }
}

function initialOverrides(): ExportOverrides {
  return overridesCopy(NO_OVERRIDES)
}

/** 初回表示用の状態を作る。 */
export function initialState(
  profile: Profile,
  availableProfiles: ProfileOption[],
): AppState {
  return {
    activeTab: 'check',
    profile,
    availableProfiles: availableProfiles.map((item) => ({ ...item })),
    snapshot: null,
    textureSet: null,
    validation: null,
    plan: null,
    overrides: initialOverrides(),
    expandedIssueIds: [],
    exportRootLabel: null,
    busy: null,
    lastExport: null,
    draft: null,
    draftOriginalId: null,
    draftErrors: [],
  }
}

export function withSnapshot(
  state: AppState,
  snapshot: DocumentSnapshot | null,
  textureSet: TextureSet | null,
): AppState {
  return {
    ...state,
    snapshot,
    textureSet,
    validation: null,
    plan: null,
    overrides: snapshot === null && textureSet === null
      ? initialOverrides()
      : overridesCopy(state.overrides),
    expandedIssueIds: [],
    lastExport: null,
  }
}

export function withValidation(state: AppState, validation: ValidationResult): AppState {
  return { ...state, validation, plan: null }
}

export function withPlan(state: AppState, plan: ExportPlan): AppState {
  return { ...state, plan }
}

export function withOverrides(state: AppState, overrides: ExportOverrides): AppState {
  return { ...state, overrides: overridesCopy(overrides), plan: null }
}

export function withTab(state: AppState, tab: TabId): AppState {
  return { ...state, activeTab: tab }
}

export function withToggledIssue(state: AppState, issueId: string): AppState {
  const expanded = state.expandedIssueIds.includes(issueId)
    ? state.expandedIssueIds.filter((id) => id !== issueId)
    : [...state.expandedIssueIds, issueId]
  return { ...state, expandedIssueIds: expanded }
}

export function withBusy(state: AppState, busy: AppState['busy']): AppState {
  return { ...state, busy: busy === null ? null : { ...busy } }
}

export function withExportRoot(state: AppState, label: string | null): AppState {
  return { ...state, exportRootLabel: label }
}

export function withLastExport(state: AppState, last: AppState['lastExport']): AppState {
  return {
    ...state,
    lastExport: last === null ? null : {
      ...last,
      files: [...last.files],
      failures: [...last.failures],
    },
  }
}

export function withProfile(state: AppState, profile: Profile): AppState {
  return {
    ...state,
    profile,
    validation: null,
    plan: null,
    overrides: initialOverrides(),
  }
}

export function withToggledRule(state: AppState, ruleId: RuleId): AppState {
  const current = state.profile.ruleSeverity[ruleId]
  return {
    ...state,
    profile: {
      ...state.profile,
      ruleSeverity: {
        ...state.profile.ruleSeverity,
        [ruleId]: current === 'off' ? 'error' : 'off',
      },
    },
    validation: null,
    plan: null,
  }
}

export function withDraft(
  state: AppState,
  draft: Profile | null,
  originalId: string | null,
): AppState {
  return { ...state, draft, draftOriginalId: originalId, draftErrors: [] }
}

export function withDraftErrors(state: AppState, errors: string[]): AppState {
  return { ...state, draftErrors: [...errors] }
}

export function withAvailableProfiles(state: AppState, options: ProfileOption[]): AppState {
  return { ...state, availableProfiles: options.map((option) => ({ ...option })) }
}
