import { checkMaps, checkNamingAndExport, checkOutputs } from './checks.ts'
import { checkRules } from './ruleChecks.ts'
import { checkSizes } from './sizeChecks.ts'
import type { Profile } from './types.ts'

export type ProfileResult =
  | { ok: true; profile: Profile }
  | { ok: false; errors: string[] }

const PROFILE_KEYS = [
  'id', 'displayName', 'maxSize', 'minSize', 'allowedSizes', 'requirePowerOfTwo',
  'requireSquare', 'bitsPerChannel',
  'powerOfTwoRounding', 'requiredMaps', 'optionalMaps', 'mapAliases',
  'normalFormat', 'alphaPolicy', 'naming', 'export', 'packing', 'outputs',
  'ruleSeverity',
] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function checkScalarFields(p: Record<string, unknown>): string[] {
  const errors: string[] = []
  if (typeof p.id !== 'string' || p.id.length === 0) errors.push('id must be a non-empty string')
  if (typeof p.displayName !== 'string' || p.displayName.length === 0) {
    errors.push('displayName must be a non-empty string')
  }
  if (p.normalFormat !== 'DirectX' && p.normalFormat !== 'OpenGL') {
    errors.push('normalFormat must be DirectX or OpenGL')
  }
  if (p.bitsPerChannel !== 8 && p.bitsPerChannel !== 16) {
    errors.push('bitsPerChannel must be 8 or 16')
  }
  return errors
}

/** 未知の JSON を Profile として検証する。検出できるエラーは全部返す。 */
export function parseProfile(input: unknown): ProfileResult {
  if (!isRecord(input)) return { ok: false, errors: ['profile must be an object'] }
  const errors: string[] = []
  const known = new Set<string>(PROFILE_KEYS)
  for (const key of Object.keys(input)) if (!known.has(key)) errors.push(`unknown profile key ${key}`)
  for (const key of PROFILE_KEYS) if (!Object.hasOwn(input, key)) errors.push(`missing profile key ${key}`)
  errors.push(...checkScalarFields(input))
  errors.push(...checkSizes(input))
  errors.push(...checkMaps(input))
  errors.push(...checkOutputs(input))
  errors.push(...checkNamingAndExport(input))
  errors.push(...checkRules(input))
  return errors.length === 0
    ? { ok: true, profile: input as unknown as Profile }
    : { ok: false, errors }
}

/** base に overrides を1階層だけ浅くマージしてから parseProfile する。 */
export function mergeProfile(base: Profile, overrides: unknown): ProfileResult {
  if (!isRecord(overrides)) return { ok: false, errors: ['overrides must be an object'] }
  return parseProfile({ ...base, ...overrides })
}
