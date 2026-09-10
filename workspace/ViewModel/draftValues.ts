import type { MapKind, Profile } from '../Profile/types.ts'
import type { DraftEditResult } from './profileDraft.ts'
import { MAP_KINDS } from '../Profile/types.ts'

/** 編集を拒否し、draft をそのまま返す。 */
export function invalid(draft: Profile, error: string): DraftEditResult {
  return { draft, error }
}

/** 10進整数なら number、それ以外はフィールド名付きのエラーを返す。 */
export function integer(field: string, value: string): number | string {
  return /^-?\d+$/.test(value) ? Number(value) : `${field} must be an integer`
}

export function isMapKind(value: string): value is MapKind {
  return MAP_KINDS.includes(value as MapKind)
}
