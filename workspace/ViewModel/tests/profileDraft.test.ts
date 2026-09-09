import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeMapName } from '../../Profile/normalize.ts'
import { applyPackingEdit } from '../packingDraft.ts'
import { applyDraftEdit } from '../profileDraft.ts'
import { profile } from './fixtures.ts'

function succeeds(field: string, value: string, check: (draft: ReturnType<typeof profile>) => void): void {
  const original = profile()
  const result = applyDraftEdit(original, field, value)
  assert.equal(result.error, null)
  check(result.draft)
  assert.deepEqual(original, profile())
}

function fails(field: string, value: string, error: string, draft = profile()): void {
  const original = structuredClone(draft)
  const result = applyDraftEdit(draft, field, value)
  assert.equal(result.error, error)
  assert.deepEqual(result.draft, original)
  assert.deepEqual(draft, original)
}

test('scalar fields convert strings and preserve the source profile', () => {
  succeeds('maxSize', '4096', (next) => assert.equal(next.maxSize, 4096))
  succeeds('minSize', '-1', (next) => assert.equal(next.minSize, -1))
  succeeds('id', '', (next) => assert.equal(next.id, ''))
  succeeds('allowedSizes', '', (next) => assert.equal(next.allowedSizes, null))
  succeeds('allowedSizes', '  ', (next) => assert.equal(next.allowedSizes, null))
  succeeds('allowedSizes', '256, 512,1024', (next) => assert.deepEqual(next.allowedSizes, [256, 512, 1024]))
  succeeds('requireSquare', 'on', (next) => assert.equal(next.requireSquare, true))
  succeeds('requireSquare', 'off', (next) => assert.equal(next.requireSquare, false))
  succeeds('requirePowerOfTwo', 'off', (next) => assert.equal(next.requirePowerOfTwo, false))
  succeeds('bitsPerChannel', '16', (next) => assert.equal(next.bitsPerChannel, 16))
  succeeds('displayName', '', (next) => assert.equal(next.displayName, ''))
  succeeds('naming.assetPattern', '{Asset}', (next) => assert.equal(next.naming.assetPattern, '{Asset}'))
  succeeds('export.relativePath', '', (next) => assert.equal(next.export.relativePath, ''))
  fails('maxSize', '4k', 'maxSize must be an integer')
  fails('allowedSizes', '256,abc', 'allowedSizes must be a comma-separated list of integers')
  fails('requireSquare', 'yes', 'requireSquare must be on or off')
})

test('enum fields update only their selected value', () => {
  succeeds('powerOfTwoRounding', 'nearest', (next) => assert.equal(next.powerOfTwoRounding, 'nearest'))
  succeeds('normalFormat', 'OpenGL', (next) => assert.equal(next.normalFormat, 'OpenGL'))
  succeeds('export.format', 'jpeg', (next) => {
    assert.equal(next.export.format, 'jpeg')
    assert.equal(next.export.jpegQuality, 90)
  })
  succeeds('export.jpegQuality', '75', (next) => assert.equal(next.export.jpegQuality, 75))
  succeeds('export.overwritePolicy', 'skip', (next) => assert.equal(next.export.overwritePolicy, 'skip'))
  succeeds('ruleSeverity.resolution', 'warning', (next) => {
    assert.equal(next.ruleSeverity.resolution, 'warning')
    assert.equal(next.ruleSeverity.powerOfTwo, 'error')
  })
  succeeds('export.colorSpace.Normal', 'sRGB', (next) => assert.equal(next.export.colorSpace.Normal, 'sRGB'))
  succeeds('alphaPolicy.ORM', 'required', (next) => assert.equal(next.alphaPolicy.ORM, 'required'))
  fails('bitsPerChannel', '32', 'bitsPerChannel has an invalid value 32')
  fails('export.overwritePolicy', 'rename', 'export.overwritePolicy has an invalid value rename')
  fails('ruleSeverity.resolution', 'urgent', 'ruleSeverity.resolution has an invalid value urgent')
})

test('map status is exclusive and ordered', () => {
  succeeds('maps.Emissive', 'required', (next) => {
    assert.deepEqual(next.requiredMaps, ['BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO', 'Emissive'])
    assert.deepEqual(next.optionalMaps, ['Opacity'])
  })
  succeeds('maps.Normal', 'ignored', (next) => {
    assert.equal(next.requiredMaps.includes('Normal'), false)
    assert.equal(next.optionalMaps.includes('Normal'), false)
  })
  fails('maps.Normal', 'both', 'maps.Normal has an invalid value both')
})

test('aliases normalize additions and edit existing entries immutably', () => {
  const aliasKey = normalizeMapName('Diffuse Map')
  succeeds('mapAliases.add', 'Diffuse Map', (next) => assert.equal(next.mapAliases[aliasKey], 'BaseColor'))
  fails('mapAliases.add', '!!!', 'alias must not be empty')
  fails('mapAliases.add', 'Diffuse', 'alias diffuse already exists')
  succeeds('mapAliases.set.diffuse', 'Roughness', (next) => assert.equal(next.mapAliases.diffuse, 'Roughness'))
  succeeds('mapAliases.remove.diffuse', '', (next) => assert.equal(next.mapAliases.diffuse, undefined))
  fails('mapAliases.remove.nope', '', 'alias nope does not exist')
})

test('output fields reject unknown output keys', () => {
  succeeds('naming.textureNames.BaseColor', '{Asset}_D', (next) => {
    assert.equal(next.naming.textureNames.BaseColor, '{Asset}_D')
    assert.equal(next.naming.textureNames.Normal, '{Asset}_N')
  })
  succeeds('export.colorSpace.Normal', 'linear', (next) => assert.equal(next.export.colorSpace.Normal, 'linear'))
  fails('naming.textureNames.Nope', 'x', 'unknown output Nope')
  fails('alphaPolicy.Nope', 'required', 'unknown output Nope')
})

test('packing fields update channels and enforce source kinds', () => {
  succeeds('packing.0.r.map', 'Metallic', (next) => assert.equal(next.packing[0].r.map, 'Metallic'))
  succeeds('packing.0.r.invert', 'on', (next) => assert.equal(next.packing[0].r.invert, true))
  succeeds('packing.0.r.fallback', '300', (next) => assert.equal(next.packing[0].r.fallback, 300))
  const constant = applyDraftEdit(profile(), 'packing.0.b.kind', 'constant')
  assert.equal(constant.error, null)
  assert.deepEqual(constant.draft.packing[0].b, { kind: 'constant', value: 0 })
  const value = applyDraftEdit(constant.draft, 'packing.0.b.value', '128')
  assert.equal(value.error, null)
  assert.deepEqual(value.draft.packing[0].b, { kind: 'constant', value: 128 })
  const reset = applyDraftEdit(value.draft, 'packing.0.b.kind', 'constant')
  assert.equal(reset.error, null)
  assert.deepEqual(reset.draft.packing[0].b, { kind: 'constant', value: 0 })
  assert.equal(applyDraftEdit(constant.draft, 'packing.0.b.map', 'AO').error, 'channel b is not a map source')
  succeeds('packing.0.a.kind', 'none', (next) => assert.equal(next.packing[0].a, null))
  succeeds('packing.0.a.kind', 'map', (next) => assert.deepEqual(next.packing[0].a, {
    kind: 'map', map: 'BaseColor', extract: 'luminance', invert: false, fallback: 0,
  }))
  fails('packing.0.r.kind', 'none', 'channel r cannot be none')
  fails('packing.5.r.map', 'AO', 'packing index 5 is out of range')
  assert.equal(applyPackingEdit(profile(), '0.r.map', 'AO').error, null)
})

test('unknown fields return an unchanged draft', () => {
  fails('nonsense', 'x', 'unknown draft field nonsense')
})
