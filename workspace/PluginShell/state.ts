import type { DocumentSnapshot, TextureSet } from '../AssetModel/types.ts'
import type { ExportOverrides, ExportPlan } from '../ExportPlan/index.ts'
import { NO_OVERRIDES } from '../ExportPlan/index.ts'
import type { Profile, RuleId } from '../Profile/types.ts'
import type { ValidationResult } from '../Validation/types.ts'
import type { AppState, TabId } from '../ViewModel/types.ts'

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
  availableProfiles: { id: string; displayName: string }[],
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
    lastExport: last === null ? null : { ...last, files: [...last.files] },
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
  return {
    ...state,
    profile: {
      ...state.profile,
      enabledRules: {
        ...state.profile.enabledRules,
        [ruleId]: !state.profile.enabledRules[ruleId],
      },
    },
    validation: null,
    plan: null,
  }
}
