import type { Rule } from '../types.ts'

export const resolutionRule: Rule = ({ snapshot, profile }) => {
  const issues = []
  const { width, height } = snapshot
  const allowedSizes = profile.allowedSizes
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
  if (allowedSizes !== null
    && (allowedSizes.length === 0
      || !allowedSizes.includes(width)
      || !allowedSizes.includes(height))) {
    if (allowedSizes.length === 0) {
      issues.push({
        id: 'resolution:allowed',
        ruleId: 'resolution' as const,
        severity: 'error' as const,
        title: '許可解像度が設定されていません',
        detail: 'プロファイルの許可解像度が空です。プロファイルを確認してください。',
        target: 'allowed',
        blocksExport: true,
        fixes: [{
          kind: 'manual' as const,
          label: 'プロファイルを確認',
          instruction: 'プロファイルの許可解像度が空です。プロファイルを確認してください。',
        }],
      })
    } else {
      const roundDown = (size: number) => allowedSizes
        .filter((allowedSize) => allowedSize <= size).pop() ?? allowedSizes[0]
      issues.push({
        id: 'resolution:allowed',
        ruleId: 'resolution' as const,
        severity: 'warning' as const,
        title: '許可されていない解像度です',
        detail: `${width} × ${height} はプロファイルの許可解像度に含まれていません。`,
        target: 'allowed',
        blocksExport: false,
        fixes: [{
          kind: 'exportResize' as const,
          label: '許可解像度へ丸めて書き出す',
          to: { width: roundDown(width), height: roundDown(height) },
        }],
      })
    }
  }
  if (profile.requireSquare && width !== height) {
    issues.push({
      id: 'resolution:square',
      ruleId: 'resolution' as const,
      severity: 'error' as const,
      title: '解像度が正方形ではありません',
      detail: `現在の解像度は ${width} × ${height} です。正方形に変更してください。`,
      target: 'square',
      blocksExport: true,
      fixes: [{
        kind: 'manual' as const,
        label: 'ドキュメントを正方形に変更',
        instruction: `ドキュメントを ${width} × ${height} から正方形に変更してください。`,
      }],
    })
  }
  return issues
}
