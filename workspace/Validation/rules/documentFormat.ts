import type { Rule } from '../types.ts'

export const documentFormatRule: Rule = ({ snapshot, profile }) => {
  const issues = []
  if (snapshot.colorMode !== 'RGB') {
    issues.push({
      id: 'documentFormat:colorMode',
      ruleId: 'documentFormat' as const,
      severity: 'error' as const,
      title: 'カラーモードが RGB ではありません',
      detail: `現在のカラーモードは ${snapshot.colorMode} です。RGB に変更してください。`,
      target: 'colorMode',
      blocksExport: true,
      fixes: [{
        kind: 'manual' as const,
        label: 'カラーモードを変更',
        instruction: 'Photoshop のイメージメニューから RGB カラーへ変更してください。',
      }],
    })
  }
  if (snapshot.bitsPerChannel !== profile.bitsPerChannel) {
    issues.push({
      id: 'documentFormat:bitDepth',
      ruleId: 'documentFormat' as const,
      severity: 'warning' as const,
      title: `ビット深度が ${profile.bitsPerChannel} bit ではありません`,
      detail: `現在のビット深度は ${snapshot.bitsPerChannel} bit です。期待値は ${profile.bitsPerChannel} bit です。`,
      target: 'bitDepth',
      blocksExport: false,
      fixes: [],
    })
  }
  return issues
}
