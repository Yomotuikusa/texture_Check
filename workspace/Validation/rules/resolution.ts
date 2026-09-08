import type { Rule } from '../types.ts'

export const resolutionRule: Rule = ({ snapshot, profile }) => {
  const issues = []
  const { width, height } = snapshot
  if (width > profile.maxSize || height > profile.maxSize) {
    issues.push({
      id: 'resolution:max',
      ruleId: 'resolution' as const,
      severity: 'warning' as const,
      title: '解像度が上限を超えています',
      detail: `${width} × ${height}(上限 ${profile.maxSize}) のため、書き出し時に上限へ縮小できます。`,
      target: 'max',
      blocksExport: false,
      fixes: [{
        kind: 'exportResize' as const,
        label: '上限に合わせて書き出す',
        to: {
          width: Math.min(width, profile.maxSize),
          height: Math.min(height, profile.maxSize),
        },
      }],
    })
  }
  if (width < profile.minSize || height < profile.minSize) {
    issues.push({
      id: 'resolution:min',
      ruleId: 'resolution' as const,
      severity: 'error' as const,
      title: '解像度が下限を下回っています',
      detail: `${width} × ${height} は下限 ${profile.minSize} 未満です。元ドキュメントを確認してください。`,
      target: 'min',
      blocksExport: true,
      fixes: [{
        kind: 'manual' as const,
        label: 'ドキュメントを手動で確認',
        instruction: `ドキュメントを少なくとも ${profile.minSize} × ${profile.minSize} に変更してください。`,
      }],
    })
  }
  return issues
}
