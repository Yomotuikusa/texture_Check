import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getBuiltinProfile,
  listBuiltinProfiles,
  mergeProfile,
  parseProfile,
} from '../index.ts'

const builtin = getBuiltinProfile('UE5_Default')!

function errors(change: (value: Record<string, unknown>) => void): string[] {
  const value = structuredClone(builtin) as unknown as Record<string, unknown>
  change(value)
  const result = parseProfile(value)
  assert.equal(result.ok, false)
  return result.errors
}

function expectError(change: (value: Record<string, unknown>) => void, expected: string): void {
  assert.ok(errors(change).some((error) => error.includes(expected)), expected)
}

test('every builtin profile parses and has policy defaults', () => {
  for (const profile of listBuiltinProfiles()) {
    assert.equal(parseProfile(profile).ok, true)
    assert.equal(profile.allowedSizes, null)
    assert.equal(profile.requireSquare, false)
    assert.equal(profile.bitsPerChannel, 8)
    assert.equal(profile.export.format, 'png')
    assert.equal(profile.export.jpegQuality, 90)
    assert.equal(profile.export.overwritePolicy, 'overwrite')
    assert.deepEqual(new Set(Object.values(profile.ruleSeverity)), new Set(['error']))
  }
})

test('old enabledRules profiles are rejected without migration', () => {
  expectError((value) => {
    value.enabledRules = { resolution: true }
    delete value.ruleSeverity
  }, 'unknown profile key enabledRules')
  expectError((value) => {
    value.enabledRules = { resolution: true }
    delete value.ruleSeverity
  }, 'missing profile key ruleSeverity')
})

test('allowedSizes accepts null, empty, valid values, and non-power-of-two values when disabled', () => {
  for (const allowedSizes of [null, [], [256, 512, 1024]]) {
    const value = structuredClone(builtin) as unknown as Record<string, unknown>
    value.allowedSizes = allowedSizes
    assert.equal(parseProfile(value).ok, true)
  }
  const value = structuredClone(builtin) as unknown as Record<string, unknown>
  value.allowedSizes = [300]
  value.requirePowerOfTwo = false
  assert.equal(parseProfile(value).ok, true)
})

test('allowedSizes validates order, values, bounds, and powers of two', () => {
  expectError((value) => { value.allowedSizes = [512, 256] }, 'allowedSizes must be strictly ascending')
  expectError((value) => { value.allowedSizes = [256, 256] }, 'allowedSizes must be strictly ascending')
  for (const allowedSizes of [[0], [1.5], ['256']]) {
    expectError((value) => { value.allowedSizes = allowedSizes }, 'allowedSizes must contain positive integers')
  }
  expectError((value) => { value.allowedSizes = [4096] }, 'allowedSizes must be within minSize and maxSize')
  expectError((value) => { value.allowedSizes = [32] }, 'allowedSizes must be within minSize and maxSize')
  expectError((value) => { value.allowedSizes = [300] },
    'allowedSizes must be powers of two when requirePowerOfTwo is true')
  expectError((value) => { value.allowedSizes = 'x' }, 'allowedSizes must be an array or null')
})

test('new scalar policy fields are validated', () => {
  expectError((value) => { value.requireSquare = 'yes' }, 'requireSquare must be a boolean')
  for (const bitsPerChannel of [32, '8']) {
    expectError((value) => { value.bitsPerChannel = bitsPerChannel }, 'bitsPerChannel must be 8 or 16')
  }
})

test('export format, quality, and overwrite policy are validated', () => {
  assert.equal(parseProfile({ ...builtin, export: { ...builtin.export, format: 'jpeg' } }).ok, true)
  for (const format of ['jpg', 'tiff']) {
    expectError((value) => {
      value.export = { ...(value.export as object), format }
    }, 'export.format must be png or jpeg')
  }
  for (const jpegQuality of [0, 101, 50.5, '90']) {
    expectError((value) => {
      value.export = { ...(value.export as object), jpegQuality }
    }, 'export.jpegQuality must be an integer from 1 to 100')
  }
  for (const jpegQuality of [1, 100]) {
    const value = structuredClone(builtin) as unknown as Record<string, unknown>
    value.export = { ...(value.export as object), jpegQuality }
    assert.equal(parseProfile(value).ok, true)
  }
  expectError((value) => {
    value.export = { ...(value.export as object), overwritePolicy: 'ask' }
  }, 'export.overwritePolicy must be overwrite or skip')
})

test('ruleSeverity validates values, keys, completeness, and shape', () => {
  expectError((value) => {
    value.ruleSeverity = { ...(value.ruleSeverity as object), resolution: true }
  }, 'ruleSeverity.resolution must be error, warning, or off')
  expectError((value) => {
    value.ruleSeverity = { ...(value.ruleSeverity as object), unknown: 'error' }
  }, 'ruleSeverity contains unknown rule unknown')
  expectError((value) => {
    const severity = { ...(value.ruleSeverity as object) }
    delete severity.layerNaming
    value.ruleSeverity = severity
  }, 'ruleSeverity is missing rule layerNaming')
  expectError((value) => { value.ruleSeverity = [] }, 'ruleSeverity must be an object')
})

test('mergeProfile shallow-merges a jpeg export policy', () => {
  const result = mergeProfile(builtin, { export: { ...builtin.export, format: 'jpeg' } })
  assert.equal(result.ok, true)
  if (result.ok) assert.equal(result.profile.export.format, 'jpeg')
})

test('parseProfile reports all policy errors once', () => {
  const result = errors((value) => {
    value.allowedSizes = [512, 256]
    value.requireSquare = 'yes'
    value.bitsPerChannel = 32
    value.export = {
      ...(value.export as object), format: 'tiff', jpegQuality: 101, overwritePolicy: 'ask',
    }
    value.ruleSeverity = { resolution: true, unknown: 'error' }
  })
  const expected = [
    'allowedSizes must be strictly ascending',
    'requireSquare must be a boolean',
    'bitsPerChannel must be 8 or 16',
    'export.format must be png or jpeg',
    'export.jpegQuality must be an integer from 1 to 100',
    'export.overwritePolicy must be overwrite or skip',
    'ruleSeverity.resolution must be error, warning, or off',
    'ruleSeverity contains unknown rule unknown',
    'ruleSeverity is missing rule powerOfTwo',
  ]
  for (const message of expected) assert.equal(result.filter((error) => error === message).length, 1, message)
})
