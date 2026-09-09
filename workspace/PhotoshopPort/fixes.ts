import { isDestructive } from '../Validation/types.ts'
import type { FixProposal } from '../Validation/types.ts'
import type { ExportOverrides } from '../ExportPlan/types.ts'
import type { PhotoshopPort } from './port.ts'

export interface FixOutcome {
  fix: FixProposal
  result: 'applied' | 'skippedManual' | 'skippedDestructive' | 'failed'
  error?: string
}

export interface FixRunResult {
  outcomes: FixOutcome[]
  overrides: ExportOverrides
}

function copyOverrides(base: ExportOverrides): ExportOverrides {
  return {
    size: base.size === null ? null : { ...base.size },
    assetName: base.assetName,
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function applyDestructive(port: PhotoshopPort, fix: FixProposal): Promise<void> {
  switch (fix.kind) {
    case 'renameLayerGroup':
      await port.renameLayerGroup(fix.groupId, fix.to)
      return
    case 'deleteAlphaChannel':
      await port.deleteAlphaChannel(fix.channelName)
      return
    case 'flipGreenChannel':
      await port.flipGreenChannel(fix.groupId)
      return
    default:
      return
  }
}

/** 非破壊上書きを蓄積し、許可された Photoshop 変更だけを順に適用する。 */
export async function applyFixes(
  port: PhotoshopPort,
  fixes: FixProposal[],
  base: ExportOverrides,
  opts: { allowDestructive: boolean },
): Promise<FixRunResult> {
  const overrides = copyOverrides(base)
  const outcomes: FixOutcome[] = []

  for (const fix of fixes) {
    if (fix.kind === 'exportResize') {
      overrides.size = { ...fix.to }
      outcomes.push({ fix, result: 'applied' })
      continue
    }
    if (fix.kind === 'exportRename') {
      overrides.assetName = fix.to
      outcomes.push({ fix, result: 'applied' })
      continue
    }
    if (fix.kind === 'manual') {
      outcomes.push({ fix, result: 'skippedManual' })
      continue
    }
    if (fix.kind === 'createLayerGroup') {
      try {
        await port.createLayerGroup(fix.groupName)
        outcomes.push({ fix, result: 'applied' })
      } catch (error) {
        outcomes.push({ fix, result: 'failed', error: errorMessage(error) })
      }
      continue
    }
    if (!isDestructive(fix) || !opts.allowDestructive) {
      outcomes.push({ fix, result: 'skippedDestructive' })
      continue
    }
    try {
      await applyDestructive(port, fix)
      outcomes.push({ fix, result: 'applied' })
    } catch (error) {
      outcomes.push({ fix, result: 'failed', error: errorMessage(error) })
    }
  }

  return { outcomes, overrides }
}
