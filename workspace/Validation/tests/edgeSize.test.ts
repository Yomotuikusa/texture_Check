import assert from 'node:assert/strict'
import test from 'node:test'
import { validate } from '../engine.ts'
import { recommendedEdge } from '../rules/edgeSize.ts'
import { powerOfTwoRule } from '../rules/powerOfTwo.ts'
import { resolutionRule } from '../rules/resolution.ts'
import { profile, snapshot, textureSet } from './fixtures.ts'

const cases: Array<{
  name: string
  value: number
  overrides: Parameters<typeof profile>[0]
  expected: number
}> = [
  { name: 'clamps a large edge to the default maximum', value: 4096, overrides: {}, expected: 2048 },
  { name: 'keeps a small power of two edge', value: 32, overrides: {}, expected: 32 },
  { name: 'rounds up but stays within the default maximum', value: 3000, overrides: { powerOfTwoRounding: 'up' }, expected: 2048 },
  { name: 'rounds 1800 up', value: 1800, overrides: { powerOfTwoRounding: 'up' }, expected: 2048 },
  { name: 'rounds 1800 to the nearest power', value: 1800, overrides: { powerOfTwoRounding: 'nearest' }, expected: 2048 },
  { name: 'falls back below a non-power maximum after rounding up', value: 1800, overrides: { maxSize: 2000, powerOfTwoRounding: 'up' }, expected: 1024 },
  { name: 'rounds down below a non-power maximum', value: 3000, overrides: { maxSize: 2000 }, expected: 1024 },
  { name: 'uses only the maximum when power of two is disabled', value: 1000, overrides: { requirePowerOfTwo: false }, expected: 1000 },
  { name: 'clamps without power of two rounding', value: 3000, overrides: { requirePowerOfTwo: false }, expected: 2048 },
  { name: 'chooses the allowed size below 1000', value: 1000, overrides: { allowedSizes: [256, 512, 1024] }, expected: 512 },
  { name: 'chooses the allowed size below 700', value: 700, overrides: { allowedSizes: [256, 512, 1024] }, expected: 512 },
  { name: 'uses the smallest allowed size when below all candidates', value: 100, overrides: { allowedSizes: [256, 512, 1024] }, expected: 256 },
  { name: 'filters non-power allowed sizes', value: 2000, overrides: { maxSize: 4096, allowedSizes: [512, 1000, 1024, 4096] }, expected: 1024 },
  { name: 'keeps all allowed sizes when no power exists', value: 2000, overrides: { allowedSizes: [500, 1000, 1500] }, expected: 1500 },
  { name: 'filters allowed sizes above the maximum', value: 2000, overrides: { maxSize: 2048, allowedSizes: [512, 1024, 4096] }, expected: 1024 },
  { name: 'retains allowed sizes when maximum filtering is empty', value: 5000, overrides: { maxSize: 2048, allowedSizes: [4096] }, expected: 4096 },
  { name: 'does not use rounding for allowed sizes', value: 2000, overrides: { allowedSizes: [512, 1024, 4096], requirePowerOfTwo: false, powerOfTwoRounding: 'up' }, expected: 1024 },
]

for (const testCase of cases) {
  test(`recommendedEdge: ${testCase.name}`, () => {
    assert.equal(recommendedEdge(testCase.value, profile(testCase.overrides)), testCase.expected)
  })
}

test('all resolution export resize fixes agree on the allowed power-of-two size', () => {
  const input = {
    snapshot: snapshot({ width: 2000, height: 2000 }),
    textureSet: textureSet(),
    profile: profile({
      maxSize: 4096,
      allowedSizes: [512, 1024, 4096],
      powerOfTwoRounding: 'nearest',
    }),
  }
  const result = validate(input)
  const fixes = result.issues
    .filter((issue) => issue.id === 'resolution:allowed' || issue.id === 'powerOfTwo:-')
    .map((issue) => issue.fixes[0])
  assert.equal(fixes.length, 2)
  assert.deepEqual(fixes.map((fix) => fix.kind === 'exportResize' ? fix.to : null), [
    { width: 1024, height: 1024 },
    { width: 1024, height: 1024 },
  ])
})

test('max and power-of-two fixes agree for a rectangle', () => {
  const input = {
    snapshot: snapshot({ width: 3000, height: 1000 }),
    textureSet: textureSet(),
    profile: profile(),
  }
  const resolutionIssue = resolutionRule(input).find((issue) => issue.id === 'resolution:max')
  const powerIssue = powerOfTwoRule(input)[0]
  assert.deepEqual(resolutionIssue?.fixes[0], {
    kind: 'exportResize', label: '上限に合わせて書き出す',
    to: { width: 2048, height: 512 },
  })
  assert.deepEqual(powerIssue.fixes[0], {
    kind: 'exportResize', label: '2 の累乗へ丸めて書き出す',
    to: { width: 2048, height: 512 },
  })
})

test('power-of-two fixes remain powers of two below a non-power maximum', () => {
  const issue = powerOfTwoRule({
    snapshot: snapshot({ width: 3000, height: 3000 }),
    textureSet: textureSet(),
    profile: profile({ maxSize: 2000 }),
  })[0]
  assert.deepEqual(issue.fixes[0].kind === 'exportResize' ? issue.fixes[0].to : null, {
    width: 1024, height: 1024,
  })
})
