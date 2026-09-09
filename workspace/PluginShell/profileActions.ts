import type { PanelAction } from '../PanelUI/index.ts'
import { applyDraftEdit } from '../ViewModel/profileDraft.ts'
import { parseProfile } from '../Profile/validate.ts'
import type { Profile } from '../Profile/types.ts'
import {
  allProfiles,
  deserializeProfile,
  duplicateProfile,
  isBuiltinId,
  removeUserProfile,
  serializeProfile,
  upsertUserProfile,
} from './profileStore.ts'
import {
  withAvailableProfiles,
  withDraft,
  withDraftErrors,
  withProfile,
  type ProfileOption,
} from './state.ts'
import type { AppState } from '../ViewModel/types.ts'
import type { ActionContext } from './actions.ts'

export type ProfileAction = Extract<PanelAction, { type:
  'duplicateProfile' | 'editProfile' | 'deleteProfile' | 'exportProfileJson'
  | 'importProfileJson' | 'editDraft' | 'saveDraft' | 'cancelDraft' }>

export function isProfileAction(action: PanelAction): action is ProfileAction {
  return action.type === 'duplicateProfile' || action.type === 'editProfile'
    || action.type === 'deleteProfile' || action.type === 'exportProfileJson'
    || action.type === 'importProfileJson' || action.type === 'editDraft'
    || action.type === 'saveDraft' || action.type === 'cancelDraft'
}

/** 組み込み → ユーザーの順の ProfileOption 列。 */
export function profileOptions(userProfiles: Profile[]): ProfileOption[] {
  return allProfiles(userProfiles).map(({ id, displayName }) => ({
    id,
    displayName,
    builtin: isBuiltinId(id),
  }))
}

function unchanged(state: AppState): AppState {
  return {
    ...state,
    availableProfiles: state.availableProfiles.map((option) => ({ ...option })),
    expandedIssueIds: [...state.expandedIssueIds],
    overrides: {
      size: state.overrides.size === null ? null : { ...state.overrides.size },
      assetName: state.overrides.assetName,
    },
    draftErrors: [...state.draftErrors],
  }
}

function copyProfile(profile: Profile): Profile {
  return JSON.parse(JSON.stringify(profile)) as Profile
}

function storedProfiles(ctx: ActionContext): Profile[] {
  return ctx.profiles.list()
}

async function duplicate(state: AppState, ctx: ActionContext): Promise<AppState> {
  const ids = allProfiles(storedProfiles(ctx)).map(({ id }) => id)
  return withDraft(state, duplicateProfile(state.profile, ids), null)
}

function edit(state: AppState, ctx: ActionContext): AppState {
  if (isBuiltinId(state.profile.id)) {
    ctx.notify('組み込みプロファイルは編集できません。複製してください。')
    return unchanged(state)
  }
  return withDraft(state, copyProfile(state.profile), state.profile.id)
}

async function remove(state: AppState, ctx: ActionContext): Promise<AppState> {
  if (isBuiltinId(state.profile.id)) {
    ctx.notify('組み込みプロファイルは削除できません。')
    return unchanged(state)
  }
  const confirmed = await ctx.confirmDestructive(`プロファイル「${state.profile.displayName}」を削除します。`)
  if (!confirmed) return unchanged(state)
  const profiles = removeUserProfile(storedProfiles(ctx), state.profile.id)
  ctx.profiles.save(profiles)
  let next = withAvailableProfiles(state, profileOptions(profiles))
  next = withProfile(next, allProfiles(profiles)[0])
  ctx.profiles.saveActiveId(next.profile.id)
  return next
}

async function exportJson(state: AppState, ctx: ActionContext): Promise<AppState> {
  await ctx.saveProfileJson(`${state.profile.id}.json`, serializeProfile(state.profile))
  return unchanged(state)
}

async function importJson(state: AppState, ctx: ActionContext): Promise<AppState> {
  const text = await ctx.pickProfileJson()
  if (text === null) return unchanged(state)
  const result = deserializeProfile(text)
  if (!result.ok) {
    ctx.notify('JSON の読み込みに失敗しました')
    return withDraftErrors(state, result.errors)
  }
  return withDraft(state, result.profile, null)
}

function editDraft(state: AppState, action: Extract<ProfileAction, { type: 'editDraft' }>): AppState {
  if (state.draft === null) return unchanged(state)
  const result = applyDraftEdit(state.draft, action.field, action.value)
  const next = withDraft(state, result.draft, state.draftOriginalId)
  return result.error === null ? next : withDraftErrors(next, [result.error])
}

function saveDraft(state: AppState, ctx: ActionContext): AppState {
  if (state.draft === null) return unchanged(state)
  const parsed = parseProfile(state.draft)
  if (!parsed.ok) return withDraftErrors(state, parsed.errors)
  const result = upsertUserProfile(storedProfiles(ctx), parsed.profile, state.draftOriginalId)
  if (!result.ok) return withDraftErrors(state, result.errors)
  ctx.profiles.save(result.profiles)
  let next = withAvailableProfiles(state, profileOptions(result.profiles))
  next = withProfile(next, parsed.profile)
  next = { ...next, draft: null, draftOriginalId: null, draftErrors: [] }
  ctx.profiles.saveActiveId(parsed.profile.id)
  return next
}

/** フォームイベントの実値を editDraft の value に反映する。 */
export function resolveInputValue(action: PanelAction, element: HTMLElement): PanelAction {
  if (action.type !== 'editDraft') return action
  const tagName = element.tagName.toUpperCase()
  if (tagName !== 'INPUT' && tagName !== 'SELECT') return action
  const input = element as HTMLElement & { checked?: boolean; type?: string; value?: string }
  if (tagName === 'INPUT' && input.type?.toLowerCase() === 'checkbox') {
    return { ...action, value: input.checked ? 'on' : 'off' }
  }
  return typeof input.value === 'string' ? { ...action, value: input.value } : action
}

export async function applyProfileAction(
  state: AppState,
  action: ProfileAction,
  ctx: ActionContext,
): Promise<AppState> {
  switch (action.type) {
    case 'duplicateProfile': return duplicate(state, ctx)
    case 'editProfile': return edit(state, ctx)
    case 'deleteProfile': return remove(state, ctx)
    case 'exportProfileJson': return exportJson(state, ctx)
    case 'importProfileJson': return importJson(state, ctx)
    case 'editDraft': return editDraft(state, action)
    case 'saveDraft': return saveDraft(state, ctx)
    case 'cancelDraft': return withDraft(state, null, null)
  }
}
