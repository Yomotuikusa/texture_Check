import type { DocumentSnapshot, TextureSet } from '../AssetModel/types.ts'
import type { Profile, RuleId } from '../Profile/types.ts'

export type Severity = 'error' | 'warning' | 'info'

export type FixProposal =
  | { kind: 'exportResize'; label: string; to: { width: number; height: number } }
  | { kind: 'exportRename'; label: string; to: string }
  | { kind: 'renameLayerGroup'; label: string; groupId: number; to: string }
  | { kind: 'deleteAlphaChannel'; label: string; channelName: string }
  | { kind: 'flipGreenChannel'; label: string; groupId: number }
  | { kind: 'createLayerGroup'; label: string; groupName: string }
  | { kind: 'manual'; label: string; instruction: string }

/** exportResize / exportRename / createLayerGroup / manual 以外は Photoshop を破壊的に変更する提案。 */
export function isDestructive(fix: FixProposal): boolean {
  return fix.kind !== 'exportResize'
    && fix.kind !== 'exportRename'
    && fix.kind !== 'createLayerGroup'
    && fix.kind !== 'manual'
}

export interface Issue {
  id: string
  ruleId: RuleId
  severity: Severity
  title: string
  detail: string
  target: string | null
  blocksExport: boolean
  fixes: FixProposal[]
}

export interface ValidationInput {
  snapshot: DocumentSnapshot
  textureSet: TextureSet
  profile: Profile
}

export type Rule = (input: ValidationInput) => Issue[]

export interface ValidationResult {
  issues: Issue[]
  errorCount: number
  warningCount: number
  infoCount: number
  canExport: boolean
}
