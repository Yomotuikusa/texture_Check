import type { RuleId } from '../Profile/types.ts'
import { documentAlphaChannelsRule, outputAlphaRule } from './rules/alpha.ts'
import { assetNamingRule } from './rules/assetNaming.ts'
import { documentFormatRule } from './rules/documentFormat.ts'
import { layerNamingRule } from './rules/layerNaming.ts'
import { powerOfTwoRule } from './rules/powerOfTwo.ts'
import { requiredMapsRule } from './rules/requiredMaps.ts'
import { resolutionRule } from './rules/resolution.ts'
import type { Issue, Rule, ValidationInput, ValidationResult } from './types.ts'

export const ALL_RULES: { id: RuleId; run: Rule }[] = [
  { id: 'resolution', run: resolutionRule },
  { id: 'powerOfTwo', run: powerOfTwoRule },
  { id: 'documentFormat', run: documentFormatRule },
  { id: 'requiredMaps', run: requiredMapsRule },
  { id: 'assetNaming', run: assetNamingRule },
  { id: 'layerNaming', run: layerNamingRule },
  { id: 'outputAlpha', run: outputAlphaRule },
  { id: 'documentAlphaChannels', run: documentAlphaChannelsRule },
]

export function validate(input: ValidationInput): ValidationResult {
  const issues: Issue[] = []
  for (const rule of ALL_RULES) {
    if (!input.profile.enabledRules[rule.id]) continue
    issues.push(...rule.run(input))
  }
  return {
    issues,
    errorCount: issues.filter((issue) => issue.severity === 'error').length,
    warningCount: issues.filter((issue) => issue.severity === 'warning').length,
    infoCount: issues.filter((issue) => issue.severity === 'info').length,
    canExport: !issues.some((issue) => issue.blocksExport),
  }
}
