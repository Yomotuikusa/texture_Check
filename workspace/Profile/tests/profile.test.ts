import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_MAP_ALIASES,
  getBuiltinProfile,
  listBuiltinProfiles,
  mergeProfile,
  normalizeMapName,
  parseProfile,
} from '../index.ts'

const profile = getBuiltinProfile('UE5_Default')!

function invalid(change: (value: Record<string, unknown>) => void): string[] {
  const value = structuredClone(profile) as unknown as Record<string, unknown>
  change(value)
  const result = parseProfile(value)
  assert.equal(result.ok, false)
  return result.errors
}

test('normalizeMapName removes separators and lowercases', () => {
  assert.equal(normalizeMapName('BaseColor'), 'basecolor')
  assert.equal(normalizeMapName('Base Color'), 'basecolor')
  assert.equal(normalizeMapName('Base_Color'), 'basecolor')
  assert.equal(normalizeMapName('AO'), 'ao')
  assert.equal(normalizeMapName('  rough  '), 'rough')
  assert.equal(normalizeMapName('Normal-Map 01'), 'normalmap01')
  assert.equal(normalizeMapName(''), '')
})

test('default aliases cover all documented names', () => {
  assert.equal(DEFAULT_MAP_ALIASES.basecolor, 'BaseColor')
  assert.equal(DEFAULT_MAP_ALIASES.normalmap, 'Normal')
  assert.equal(DEFAULT_MAP_ALIASES.rough, 'Roughness')
  assert.equal(DEFAULT_MAP_ALIASES.metalness, 'Metallic')
  assert.equal(DEFAULT_MAP_ALIASES.ambientocclusion, 'AO')
  assert.equal(DEFAULT_MAP_ALIASES.emission, 'Emissive')
  assert.equal(DEFAULT_MAP_ALIASES.alpha, 'Opacity')
})

test('builtins are valid and have the requested variants', () => {
  const profiles = listBuiltinProfiles()
  assert.deepEqual(profiles.map(({ id }) => id), ['UE5_Default', 'Unity_URP'])
  for (const item of profiles) assert.equal(parseProfile(item).ok, true)
  assert.equal(getBuiltinProfile('UE5_Default')?.normalFormat, 'DirectX')
  assert.equal(getBuiltinProfile('Unity_URP')?.normalFormat, 'OpenGL')
  assert.equal(getBuiltinProfile('nope'), undefined)
  assert.equal(profiles[1].packing[0].outputKey, 'MaskMap')
  assert.deepEqual(profiles[1].packing[0].a, {
    kind: 'map', map: 'Roughness', extract: 'luminance', invert: true, fallback: 128,
  })
})

test('builtin profiles are newly created on every call', () => {
  const first = listBuiltinProfiles()
  const second = listBuiltinProfiles()
  first[0].naming.textureNames.BaseColor = 'changed'
  first[0].requiredMaps.pop()
  assert.notEqual(second[0].naming.textureNames.BaseColor, 'changed')
  assert.equal(second[0].requiredMaps.length, 5)
})

test('valid edge cases are accepted', () => {
  const value = structuredClone(profile) as Record<string, unknown>
  value.optionalMaps = []
  value.packing = []
  value.outputs = (value.outputs as unknown[]).slice(0, 2)
  value.naming = { ...(value.naming as object), textureNames: {
    BaseColor: '{Asset}_BC', Normal: '{Asset}_N',
  } }
  value.export = { ...(value.export as object), relativePath: '', colorSpace: {
    BaseColor: 'sRGB', Normal: 'linear',
  } }
  value.alphaPolicy = { BaseColor: 'forbidden', Normal: 'forbidden' }
  assert.equal(parseProfile(value).ok, true)
})

test('parseProfile rejects malformed top-level input and keys', () => {
  for (const value of [null, [], 'profile']) {
    const result = parseProfile(value)
    assert.equal(result.ok, false)
    assert.match(result.errors[0], /object/)
  }
  const errors = invalid((value) => {
    delete value.outputs
    delete value.maxSize
    value.unknown = 1
  })
  assert.ok(errors.some((error) => error.includes('unknown')))
  assert.ok(errors.some((error) => error.includes('outputs')))
  assert.ok(errors.some((error) => error.includes('maxSize')))
})

test('parseProfile reports size, map, alias, and rule errors together', () => {
  const errors = invalid((value) => {
    value.maxSize = 100
    value.minSize = 128
    value.requiredMaps = ['BaseColor', 'BaseColor', 'Unknown']
    value.optionalMaps = ['BaseColor']
    value.mapAliases = { 'Not Normalized': 'Unknown' }
    value.ruleSeverity = { resolution: 'error', unknown: 'error' }
  })
  assert.ok(errors.some((error) => error.includes('maxSize')))
  assert.ok(errors.some((error) => error.includes('Unknown')))
  assert.ok(errors.some((error) => error.includes('BaseColor')))
  assert.ok(errors.some((error) => error.includes('Not Normalized')))
  assert.ok(errors.some((error) => error.includes('ruleSeverity')))
})

test('parseProfile reports output, channel, naming, and export errors', () => {
  const errors = invalid((value) => {
    value.naming = { assetPattern: 'Asset', textureNames: {} }
    value.export = { format: 'jpg', relativePath: '/a/../b/', colorSpace: {} }
    value.outputs = [
      { outputKey: 'ORM', source: { kind: 'packed', recipeIndex: 99 } },
      { outputKey: 'ORM', source: { kind: 'map', map: 'Bad' } },
    ]
    value.packing = [{
      outputKey: 'Missing',
      r: { kind: 'constant', value: 256 },
      g: { kind: 'map', map: 'AO', extract: 'luminance', invert: false, fallback: -1 },
      b: { kind: 'constant', value: 0 },
      a: null,
    }]
  })
  assert.ok(errors.some((error) => error.includes('recipeIndex')))
  assert.ok(errors.some((error) => error.includes('duplicate')))
  assert.ok(errors.some((error) => error.includes('fallback')))
  assert.ok(errors.some((error) => error.includes('value')))
  assert.ok(errors.some((error) => error.includes('relativePath')))
  assert.ok(errors.some((error) => error.includes('format')))
  assert.ok(errors.some((error) => error.includes('assetPattern')))
})

test('mergeProfile performs exactly one shallow merge', () => {
  const changed = mergeProfile(profile, { maxSize: 1024 })
  assert.equal(changed.ok, true)
  if (changed.ok) {
    assert.equal(changed.profile.maxSize, 1024)
    assert.deepEqual(changed.profile.outputs, profile.outputs)
  }
  assert.equal(mergeProfile(profile, { maxSize: 'x' }).ok, false)
  assert.equal(mergeProfile(profile, { unknownKey: 1 }).ok, false)
  assert.equal(mergeProfile(profile, null).ok, false)
  assert.equal(mergeProfile(profile, {}).ok, true)
  const shallow = mergeProfile(profile, { naming: { assetPattern: 'A' } })
  assert.equal(shallow.ok, false)
})
