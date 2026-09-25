import { resolveTextureSet } from '../AssetModel/index.ts'
import { buildExportPlan, type ExportPlan } from '../ExportPlan/index.ts'
import {
  applyFixes,
  runExport as exportPlan,
  type FixRunResult,
  type PhotoshopPort,
} from '../PhotoshopPort/index.ts'
import type { PanelAction } from '../PanelUI/index.ts'
import { isDestructive, validate, type FixProposal } from '../Validation/index.ts'
import type { AppState } from '../ViewModel/index.ts'
import {
  withBusy,
  withExportRoot,
  withLastExport,
  withOverrides,
  withPlan,
  withProfile,
  withSnapshot,
  withTab,
  withToggledIssue,
  withToggledRule,
  withValidation,
} from './state.ts'
import type { Profile } from '../Profile/types.ts'
import { applyProfileAction, isProfileAction } from './profileActions.ts'

export interface ActionContext {
  port: PhotoshopPort
  confirmDestructive: (message: string) => Promise<boolean>
  notify: (message: string) => void
  pickExportRoot: () => Promise<string | null>
  clearExportRoot: () => void
  reportProgress: (busy: AppState['busy']) => void
  /** 組み込みとユーザーの両方から探す */
  profileById: (profileId: string) => Profile | null
  profiles: {
    list: () => Profile[]
    save: (profiles: Profile[]) => void
    saveActiveId: (id: string) => void
  }
  pickProfileJson: () => Promise<string | null>
  saveProfileJson: (suggestedName: string, text: string) => Promise<boolean>
}

function unchanged(state: AppState): AppState {
  return {
    ...state,
    availableProfiles: state.availableProfiles.map((item) => ({ ...item })),
    expandedIssueIds: [...state.expandedIssueIds],
    overrides: {
      size: state.overrides.size === null ? null : { ...state.overrides.size },
      assetName: state.overrides.assetName,
    },
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function hasPrefix(error: unknown, prefix: string): boolean {
  return errorMessage(error).startsWith(prefix)
}

async function existingFor(
  state: AppState,
  ctx: ActionContext,
): Promise<{ state: AppState; existing: Awaited<ReturnType<PhotoshopPort['listExisting']>> }> {
  try {
    return { state, existing: await ctx.port.listExisting(state.profile.export.relativePath) }
  } catch (error) {
    if (hasPrefix(error, 'ExportRootMissing:')) return { state, existing: [] }
    if (hasPrefix(error, 'ExportRootExpired:')) {
      ctx.clearExportRoot()
      ctx.notify('Export root has expired. Please choose the export root again.')
      return { state: withExportRoot(state, null), existing: [] }
    }
    ctx.notify(`Could not read the export root: ${errorMessage(error)}`)
    return { state, existing: [] }
  }
}

function planFor(
  state: AppState,
  existing: Awaited<ReturnType<PhotoshopPort['listExisting']>>,
): ExportPlan | null {
  if (state.snapshot === null || state.textureSet === null || state.validation === null) return null
  return buildExportPlan({
    snapshot: state.snapshot,
    textureSet: state.textureSet,
    profile: state.profile,
    validation: state.validation,
    overrides: state.overrides,
    existing,
  })
}

async function validateDocument(state: AppState, ctx: ActionContext): Promise<AppState> {
  let snapshot
  try {
    snapshot = await ctx.port.getDocumentSnapshot()
  } catch (error) {
    ctx.notify(`Could not read the document: ${errorMessage(error)}`)
    return unchanged(state)
  }
  if (snapshot === null) {
    ctx.notify('No Photoshop document is open.')
    return withSnapshot(state, null, null)
  }

  const textureSet = resolveTextureSet(snapshot, state.profile)
  const validation = validate({ snapshot, textureSet, profile: state.profile })
  let next = withValidation(withSnapshot(state, snapshot, textureSet), validation)
  const existingResult = await existingFor(next, ctx)
  next = existingResult.state
  const plan = planFor(next, existingResult.existing)
  return plan === null ? next : withPlan(next, plan)
}

function fixesForValidation(state: AppState, safeOnly: boolean): FixProposal[] {
  if (state.validation === null) return []
  return state.validation.issues.flatMap((issue) => issue.fixes)
    .filter((fix) => fix.kind !== 'manual' && (!safeOnly || !isDestructive(fix)))
}

async function settleFixes(
  state: AppState,
  result: FixRunResult,
  ctx: ActionContext,
): Promise<AppState> {
  const failed = result.outcomes.find((outcome) => outcome.result === 'failed')
  if (failed !== undefined) {
    ctx.notify(`修正に失敗しました: ${failed.fix.label}: ${failed.error ?? '不明なエラー'}`)
  }

  const next = withOverrides(state, result.overrides)
  const changedDocument = result.outcomes.some((outcome) => outcome.result === 'applied'
    && (isDestructive(outcome.fix) || outcome.fix.kind === 'createLayerGroup'))
  return changedDocument ? validateDocument(next, ctx) : next
}

async function applySelectedFix(
  state: AppState,
  action: Extract<PanelAction, { type: 'applyFix' }>,
  ctx: ActionContext,
): Promise<AppState> {
  const issue = state.validation?.issues.find((candidate) => candidate.id === action.issueId)
  const fix = issue?.fixes[action.fixIndex]
  if (fix === undefined) return unchanged(state)
  if (isDestructive(fix)) {
    const confirmed = await ctx.confirmDestructive(fix.label)
    if (!confirmed) return unchanged(state)
  }
  const result = await applyFixes(ctx.port, [fix], state.overrides, {
    allowDestructive: isDestructive(fix),
  })
  return settleFixes(state, result, ctx)
}

async function chooseRoot(state: AppState, ctx: ActionContext): Promise<AppState> {
  const label = await ctx.pickExportRoot()
  return label === null ? unchanged(state) : withExportRoot(state, label)
}

async function preview(state: AppState, ctx: ActionContext): Promise<AppState> {
  if (state.snapshot === null || state.textureSet === null || state.validation === null) return unchanged(state)
  const existingResult = await existingFor(state, ctx)
  const plan = planFor(existingResult.state, existingResult.existing)
  return plan === null ? unchanged(existingResult.state) : withPlan(existingResult.state, plan)
}

async function exportNow(state: AppState, ctx: ActionContext): Promise<AppState> {
  const plan = state.plan
  if (plan === null || plan.blocked) return unchanged(state)
  const progress = (done: number, total: number, label: string): void => {
    ctx.reportProgress({ label, done, total })
  }
  try {
    const outcomes = await exportPlan(ctx.port, plan, progress)
    const failures = outcomes
      .filter((outcome) => !outcome.ok)
      .map((outcome) => ({
        relativePath: outcome.relativePath,
        message: outcome.error ?? '不明なエラー',
      }))
    const expired = outcomes.find((outcome) => outcome.error?.startsWith('ExportRootExpired'))
    if (expired !== undefined) {
      ctx.clearExportRoot()
      ctx.notify('Export root has expired. Please choose the export root again.')
    } else if (outcomes.some((outcome) => outcome.error?.startsWith('ExportRootMissing'))) {
      ctx.notify('Choose an export root before exporting.')
    } else if (failures.length > 0) {
      ctx.notify(`書き出しに失敗しました: ${failures[0].message}`)
    }
    const last = {
      ok: outcomes.filter((outcome) => outcome.ok).length,
      failed: outcomes.filter((outcome) => !outcome.ok).length,
      files: outcomes.filter((outcome) => outcome.ok).map((outcome) => outcome.relativePath),
      failures,
    }
    const next = expired === undefined ? state : withExportRoot(state, null)
    return withBusy(withLastExport(next, last), null)
  } catch (error) {
    if (hasPrefix(error, 'ExportRootExpired:')) {
      ctx.clearExportRoot()
      ctx.notify('Export root has expired. Please choose the export root again.')
    } else {
      ctx.notify(`Export failed: ${errorMessage(error)}`)
    }
    const next = hasPrefix(error, 'ExportRootExpired:') ? withExportRoot(state, null) : state
    return withBusy(withLastExport(next, {
      ok: 0,
      failed: Math.max(1, plan.items.length),
      files: [],
      failures: [{ relativePath: '', message: errorMessage(error) }],
    }), null)
  }
}

/** PanelAction 一件を実行し、入力状態を変更せず次状態を返す。 */
export async function applyAction(
  state: AppState,
  action: PanelAction,
  ctx: ActionContext,
): Promise<AppState> {
  if (isProfileAction(action)) return applyProfileAction(state, action, ctx)
  switch (action.type) {
    case 'selectTab': return withTab(state, action.tab)
    case 'toggleIssue': return withToggledIssue(state, action.issueId)
    case 'toggleRule': return withToggledRule(state, action.ruleId)
    case 'selectProfile': {
      const profile = ctx.profileById(action.profileId)
      if (profile === null) return unchanged(state)
      ctx.profiles.saveActiveId(profile.id)
      return withProfile(state, profile)
    }
    case 'validate': return validateDocument(state, ctx)
    case 'fixSafe': {
      const fixes = fixesForValidation(state, true)
      if (fixes.length === 0) return unchanged(state)
      const result = await applyFixes(ctx.port, fixes, state.overrides, { allowDestructive: false })
      return settleFixes(state, result, ctx)
    }
    case 'applyFix': return applySelectedFix(state, action, ctx)
    case 'chooseExportRoot': return chooseRoot(state, ctx)
    case 'previewExport': return preview(state, ctx)
    case 'runExport': return exportNow(state, ctx)
  }
}
