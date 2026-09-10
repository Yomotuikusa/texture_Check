import { checkAssetName, suggestAssetName } from '../../Naming/assetName.ts'
import type { Rule } from '../types.ts'

export const assetNamingRule: Rule = ({ textureSet, profile }) => {
  const problems = checkAssetName(textureSet.assetName, profile.naming.assetPattern)
  if (problems.length === 0) return []

  const suggestion = suggestAssetName(textureSet.assetName, profile.naming.assetPattern)
  const fixes = suggestion.kind === 'confident'
    && suggestion.name !== textureSet.assetName
    && checkAssetName(suggestion.name, profile.naming.assetPattern).length === 0
    ? [{
      kind: 'exportRename' as const,
      label: '推奨名で書き出す',
      to: suggestion.name,
    }]
    : suggestion.kind === 'incomplete'
      ? [{
        kind: 'manual' as const,
        label: 'アセット名を手動で修正',
        instruction: `命名規則の ${suggestion.missingTokens.join(', ')} を補ってください。`,
      }]
      : [{
        kind: 'manual' as const,
        label: 'アセット名を手動で修正',
        instruction: `推奨名を自動生成できません。命名規則「${profile.naming.assetPattern}」に合わせてアセット名を修正してください。`,
      }]
  return [{
    id: 'assetNaming:-',
    ruleId: 'assetNaming',
    severity: 'warning',
    title: 'アセット名が命名規則に一致しません',
    detail: `現在名「${textureSet.assetName}」、規則「${profile.naming.assetPattern}」、問題種別: ${problems.join(', ')}。`,
    target: null,
    blocksExport: false,
    fixes,
  }]
}
