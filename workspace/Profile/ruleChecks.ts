import type { RuleId, RuleSeverity } from './types.ts'

const RULE_IDS: readonly RuleId[] = [
  'resolution', 'powerOfTwo', 'documentFormat', 'assetNaming',
  'layerNaming', 'requiredMaps', 'outputAlpha', 'documentAlphaChannels',
]
const RULE_SEVERITIES: readonly RuleSeverity[] = ['error', 'warning', 'off']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** ruleSeverity のキー集合と値を検査する。 */
export function checkRules(p: Record<string, unknown>): string[] {
  if (!isRecord(p.ruleSeverity)) return ['ruleSeverity must be an object']
  const errors: string[] = []
  const known = new Set<string>(RULE_IDS)
  for (const [key, value] of Object.entries(p.ruleSeverity)) {
    if (!known.has(key)) errors.push(`ruleSeverity contains unknown rule ${key}`)
    if (!RULE_SEVERITIES.includes(value as RuleSeverity)) {
      errors.push(`ruleSeverity.${key} must be error, warning, or off`)
    }
  }
  for (const key of RULE_IDS) if (!Object.hasOwn(p.ruleSeverity, key)) {
    errors.push(`ruleSeverity is missing rule ${key}`)
  }
  return errors
}
