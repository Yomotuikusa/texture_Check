import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getBuiltinProfile,
  MAP_KINDS,
  parseProfile,
  RULE_IDS,
} from '../index.ts'

const builtin = getBuiltinProfile('UE5_Default')!

function parseChanged(change: (value: Record<string, unknown>) => void) {
  const value = structuredClone(builtin) as unknown as Record<string, unknown>
  change(value)
  return parseProfile(value)
}

test('Profile exports the canonical MapKind and RuleId arrays', () => {
  assert.deepEqual(MAP_KINDS, [
    'BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO', 'Emissive', 'Opacity',
  ])
  assert.deepEqual(RULE_IDS, [
    'resolution', 'powerOfTwo', 'documentFormat', 'requiredMaps',
    'assetNaming', 'layerNaming', 'outputAlpha', 'documentAlphaChannels',
  ])
})

test('RULE_IDS matches every builtin ruleSeverity key', () => {
  for (const profile of [getBuiltinProfile('UE5_Default')!, getBuiltinProfile('Unity_URP')!]) {
    assert.deepEqual(new Set(Object.keys(profile.ruleSeverity)), new Set(RULE_IDS))
  }
})

test('an unchanged builtin profile passes recipe correspondence checks', () => {
  assert.equal(parseProfile(builtin).ok, true)
})

test('a referenced recipe must use the output key of its output', () => {
  const result = parseChanged((value) => {
    ;(value.packing as Record<string, unknown>[])[0].outputKey = 'BaseColor'
  })
  assert.equal(result.ok, false)
  if (!result.ok) {
    assert.ok(result.errors.includes(
      'output ORM uses packing[0] whose outputKey is BaseColor',
    ))
    assert.equal(result.errors.some((error) => error.includes('has no matching output')), false)
  }
})

test('a recipe key with no output reports both correspondence errors', () => {
  const result = parseChanged((value) => {
    ;(value.packing as Record<string, unknown>[])[0].outputKey = 'Nope'
  })
  assert.equal(result.ok, false)
  if (!result.ok) {
    assert.ok(result.errors.includes('packing outputKey Nope has no matching output'))
    assert.ok(result.errors.includes('output ORM uses packing[0] whose outputKey is Nope'))
  }
})

test('only the recipe referenced by an output is checked', () => {
  const result = parseChanged((value) => {
    const packing = value.packing as Record<string, unknown>[]
    value.packing = [...packing, structuredClone(packing[0])]
    ;(value.outputs as Record<string, unknown>[])[2].source = {
      kind: 'packed', recipeIndex: 1,
    }
    packing[0].outputKey = 'ORM'
    ;(value.packing as Record<string, unknown>[])[1].outputKey = 'ORM'
  })
  assert.equal(result.ok, true)
})

test('out-of-range recipes do not produce correspondence errors', () => {
  const result = parseChanged((value) => {
    ;((value.outputs as Record<string, unknown>[])[2].source as Record<string, unknown>)
      .recipeIndex = 99
  })
  assert.equal(result.ok, false)
  if (!result.ok) {
    assert.ok(result.errors.some((error) => error.includes('out-of-range recipeIndex')))
    assert.equal(result.errors.some((error) => error.includes('uses packing[')), false)
  }
})

test('non-object recipes do not produce correspondence errors', () => {
  const result = parseChanged((value) => {
    ;(value.packing as unknown[])[0] = 'invalid'
  })
  assert.equal(result.ok, false)
  if (!result.ok) {
    assert.ok(result.errors.includes('packing[0] must be an object'))
    assert.equal(result.errors.some((error) => error.includes('uses packing[')), false)
  }
})
