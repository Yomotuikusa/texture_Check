import type { Rule } from '../types.ts'

export function isPowerOfTwo(v: number): boolean {
  return Number.isFinite(v)
    && Number.isInteger(v)
    && v > 0
    && Number.isInteger(Math.log2(v))
}

/** 2 の累乗への丸め。nearest の同距離は小さい値を選ぶ。 */
export function roundToPowerOfTwo(v: number, mode: 'down' | 'up' | 'nearest'): number {
  if (!Number.isFinite(v) || v <= 1) return 1
  const exponent = Math.floor(Math.log2(v))
  const down = 2 ** exponent
  if (mode === 'down' || down === v) return down
  const up = 2 ** (exponent + 1)
  if (mode === 'up') return up
  return v - down <= up - v ? down : up
}

export const powerOfTwoRule: Rule = ({ snapshot, profile }) => {
  if (!profile.requirePowerOfTwo) return []
  if (isPowerOfTwo(snapshot.width) && isPowerOfTwo(snapshot.height)) return []

  const width = Math.min(
    roundToPowerOfTwo(snapshot.width, profile.powerOfTwoRounding),
    profile.maxSize,
  )
  const height = Math.min(
    roundToPowerOfTwo(snapshot.height, profile.powerOfTwoRounding),
    profile.maxSize,
  )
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
