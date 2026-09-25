import type { Rule } from '../types.ts'
import { recommendedEdge } from './edgeSize.ts'
import { isPowerOfTwo, roundToPowerOfTwo } from './powerOfTwoMath.ts'

export { isPowerOfTwo, roundToPowerOfTwo } from './powerOfTwoMath.ts'

export const powerOfTwoRule: Rule = ({ snapshot, profile }) => {
  if (!profile.requirePowerOfTwo) return []
  if (isPowerOfTwo(snapshot.width) && isPowerOfTwo(snapshot.height)) return []

  const width = recommendedEdge(snapshot.width, profile)
  const height = recommendedEdge(snapshot.height, profile)
  return [{
    id: 'powerOfTwo:-',
    ruleId: 'powerOfTwo',
    severity: 'warning',
    title: '解像度が 2 の累乗ではありません',
    detail: `${snapshot.width} × ${snapshot.height} の各辺を 2 の累乗へ丸めて書き出せます。`,
    target: null,
    blocksExport: false,
    fixes: [{
      kind: 'exportResize',
      label: '2 の累乗へ丸めて書き出す',
      to: { width, height },
    }],
  }]
}
