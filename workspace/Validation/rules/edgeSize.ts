import type { Profile } from '../../Profile/types.ts'
import { isPowerOfTwo, roundToPowerOfTwo } from './powerOfTwoMath.ts'

/**
 * Profile の解像度制約を満たす、書き出し時に推奨する1辺の長さを返す。
 */
export function recommendedEdge(value: number, profile: Profile): number {
  const allowedSizes = profile.allowedSizes
  if (allowedSizes !== null && allowedSizes.length > 0) {
    let candidates = allowedSizes
    if (profile.requirePowerOfTwo) {
      const powerOfTwoSizes = candidates.filter(isPowerOfTwo)
      if (powerOfTwoSizes.length > 0) candidates = powerOfTwoSizes
    }
    const sizesWithinMax = candidates.filter((size) => size <= profile.maxSize)
    if (sizesWithinMax.length > 0) candidates = sizesWithinMax
    return candidates.filter((size) => size <= value).pop() ?? candidates[0]
  }

  const clamped = Math.min(value, profile.maxSize)
  if (!profile.requirePowerOfTwo) return clamped

  const rounded = roundToPowerOfTwo(clamped, profile.powerOfTwoRounding)
  return rounded <= profile.maxSize
    ? rounded
    : roundToPowerOfTwo(profile.maxSize, 'down')
}
