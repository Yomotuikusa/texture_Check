import type { Rule } from '../types.ts'

export const requiredMapsRule: Rule = ({ textureSet, profile }) => {
  const issues = []
  for (const map of profile.requiredMaps) {
    if (textureSet.resolved[map] !== undefined) continue
    issues.push({
      id: `requiredMaps:${map}`,
      ruleId: 'requiredMaps' as const,
      severity: 'error' as const,
      title: `必須マップ ${map} がありません`,
      detail: `${map} が不足しています。このマップを使う出力は書き出しから除外されます。`,
      target: map,
      blocksExport: false,
      fixes: [{
        kind: 'createLayerGroup' as const,
        label: `${map} を追加`,
        groupName: map,
      }],
    })
  }
  return issues
}
