function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

/** maxSize / minSize / requirePowerOfTwo / powerOfTwoRounding / allowedSizes / requireSquare を検査する。 */
export function checkSizes(p: Record<string, unknown>): string[] {
  const errors: string[] = []
  const max = p.maxSize
  const min = p.minSize
  for (const [key, value] of [['maxSize', max], ['minSize', min]] as const) {
    if (!isPositiveInteger(value)) errors.push(`${key} must be a positive integer`)
  }
  if (typeof max === 'number' && typeof min === 'number' && max < min) {
    errors.push('maxSize must be greater than or equal to minSize')
  }
  if (typeof p.requirePowerOfTwo !== 'boolean') {
    errors.push('requirePowerOfTwo must be a boolean')
  } else if (p.requirePowerOfTwo && typeof max === 'number' && Number.isInteger(max)
    && max > 0 && !Number.isInteger(Math.log2(max))) {
    errors.push('maxSize must be a power of two when requirePowerOfTwo is true')
  }
  if (p.powerOfTwoRounding !== 'down' && p.powerOfTwoRounding !== 'up'
    && p.powerOfTwoRounding !== 'nearest') {
    errors.push('powerOfTwoRounding must be down, up, or nearest')
  }
  if (typeof p.requireSquare !== 'boolean') errors.push('requireSquare must be a boolean')

  const allowed = p.allowedSizes
  if (allowed !== null && !Array.isArray(allowed)) {
    errors.push('allowedSizes must be an array or null')
  } else if (Array.isArray(allowed)) {
    const hasPositiveIntegers = allowed.every(isPositiveInteger)
    if (!hasPositiveIntegers) {
      errors.push('allowedSizes must contain positive integers')
    } else {
      const isAscending = allowed.every((size, index) => index === 0 || size > allowed[index - 1])
      if (!isAscending) errors.push('allowedSizes must be strictly ascending')
      if (isPositiveInteger(min) && isPositiveInteger(max)
        && allowed.some((size) => size < min || size > max)) {
        errors.push('allowedSizes must be within minSize and maxSize')
      }
      if (p.requirePowerOfTwo === true
        && allowed.some((size) => !Number.isInteger(Math.log2(size)))) {
        errors.push('allowedSizes must be powers of two when requirePowerOfTwo is true')
      }
    }
  }
  return errors
}
