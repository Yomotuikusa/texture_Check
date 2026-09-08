import type { Rule } from '../types.ts'

export const layerNamingRule: Rule = ({ textureSet }) => {
  const issues = []
  for (const [kind, group] of Object.entries(textureSet.resolved)) {
    if (group === undefined || group.name === kind) continue
    issues.push({
      id: `layerNaming:${kind}`,
      ruleId: 'layerNaming' as const,
      severity: 'warning' as const,
      title: `${kind} のグループ名が一致しません`,
      detail: `グループ名「${group.name}」を標準名「${kind}」に揃えると判定しやすくなります。`,
      target: kind,
      blocksExport: false,
      fixes: [{
        kind: 'renameLayerGroup' as const,
        label: `${kind} にリネーム`,
        groupId: group.id,
        to: kind,
      }],
    })
  }
  for (const duplicate of textureSet.duplicates) {
    issues.push({
      id: `layerNaming:${duplicate.kind}`,
      ruleId: 'layerNaming' as const,
      severity: 'error' as const,
      title: `${duplicate.kind} が重複しています`,
      detail: `${duplicate.groups.length} 個のグループが ${duplicate.kind} として解決されています。1つに整理してください。`,
      target: duplicate.kind,
      blocksExport: false,
      fixes: [{
        kind: 'manual' as const,
        label: '重複グループを整理',
        instruction: `${duplicate.kind} のグループを1つに整理してください。`,
      }],
    })
  }
  for (const group of textureSet.unmatched) {
    issues.push({
      id: `layerNaming:group:${group.id}`,
      ruleId: 'layerNaming' as const,
      severity: 'info' as const,
      title: '未一致のレイヤーグループがあります',
      detail: `グループ「${group.name}」はマップ名に一致しません。`,
      target: `group:${group.id}`,
      blocksExport: false,
      fixes: [],
    })
  }
  return issues
}
