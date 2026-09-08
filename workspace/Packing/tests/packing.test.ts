import assert from 'node:assert/strict'
import test from 'node:test'
import type { PackingRecipe } from '../../Profile/types.ts'
import {
  constantPlane,
  extractPlane,
  packChannels,
  toRgba,
} from '../index.ts'
import type { Plane, SourceImage } from '../index.ts'

const map = (mapName: 'AO' | 'Roughness' | 'Metallic', fallback: number, invert = false) => ({
  kind: 'map' as const, map: mapName, extract: 'luminance' as const, invert, fallback,
})

const ormRecipe: PackingRecipe = {
  outputKey: 'ORM', r: map('AO', 255), g: map('Roughness', 128), b: map('Metallic', 0), a: null,
}

const maskRecipe: PackingRecipe = {
  outputKey: 'MaskMap', r: map('Metallic', 0), g: map('AO', 255),
  b: { kind: 'constant', value: 0 }, a: map('Roughness', 128, true),
}

function source(width: number, height: number, components: 1 | 3 | 4, data: number[]): SourceImage {
  return { width, height, components, data: Uint8Array.from(data) }
}

function plane(mapName: 'AO' | 'Roughness' | 'Metallic', data: number[], width = 1, height = 1): [string, Plane] {
  return [mapName, { width, height, data: Uint8Array.from(data) }]
}

test('extractPlane handles grayscale, red, luminance, alpha omission, and inversion', () => {
  assert.deepEqual(extractPlane(source(2, 1, 1, [10, 20]), 'luminance', false).data, Uint8Array.from([10, 20]))
  assert.deepEqual(extractPlane(source(2, 1, 1, [10, 20]), 'red', false).data, Uint8Array.from([10, 20]))
  assert.deepEqual(extractPlane(source(1, 1, 1, [10]), 'luminance', true).data, Uint8Array.from([245]))
  assert.deepEqual(extractPlane(source(1, 1, 3, [255, 0, 0]), 'luminance', false).data, Uint8Array.from([54]))
  assert.deepEqual(extractPlane(source(1, 1, 3, [0, 255, 0]), 'luminance', false).data, Uint8Array.from([182]))
  assert.deepEqual(extractPlane(source(1, 1, 3, [0, 0, 255]), 'luminance', false).data, Uint8Array.from([18]))
  assert.deepEqual(extractPlane(source(1, 1, 3, [255, 255, 255]), 'luminance', false).data, Uint8Array.from([255]))
  assert.deepEqual(extractPlane(source(1, 1, 3, [10, 20, 30]), 'red', false).data, Uint8Array.from([10]))
  assert.deepEqual(extractPlane(source(1, 1, 4, [10, 20, 30, 40]), 'red', false).data, Uint8Array.from([10]))
  assert.deepEqual(extractPlane(source(1, 1, 4, [255, 255, 255, 0]), 'luminance', false).data, Uint8Array.from([255]))
  const fourPixels = extractPlane(source(2, 2, 3, [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3]), 'red', false)
  assert.equal(fourPixels.width, 2)
  assert.equal(fourPixels.height, 2)
  assert.equal(fourPixels.data.length, 4)
})

test('extractPlane rejects an invalid source data length', () => {
  assert.throws(
    () => extractPlane(source(2, 1, 3, [1, 2]), 'red', false),
    RangeError,
  )
})

test('constantPlane creates a filled plane', () => {
  assert.deepEqual(constantPlane(2, 2, 128), { width: 2, height: 2, data: Uint8Array.from([128, 128, 128, 128]) })
  assert.deepEqual(constantPlane(2, 2, 0).data, Uint8Array.from([0, 0, 0, 0]))
})

test('toRgba expands grayscale and RGB and copies RGBA', () => {
  assert.deepEqual(toRgba(source(1, 1, 1, [10])).data, Uint8Array.from([10, 10, 10, 255]))
  assert.deepEqual(toRgba(source(1, 1, 3, [10, 20, 30])).data, Uint8Array.from([10, 20, 30, 255]))
  assert.deepEqual(toRgba(source(1, 1, 4, [10, 20, 30, 40])).data, Uint8Array.from([10, 20, 30, 40]))
})

test('packChannels packs ORM planes and uses ordered unique substitutions', () => {
  const all = Object.fromEntries([
    plane('AO', [200]), plane('Roughness', [100]), plane('Metallic', [50]),
  ])
  const packed = packChannels(ormRecipe, all, { width: 1, height: 1 })
  assert.equal(packed.ok, true)
  if (packed.ok) {
    assert.deepEqual(packed.image.data, Uint8Array.from([200, 100, 50, 255]))
    assert.deepEqual(packed.substituted, [])
  }

  const missingMetallic = packChannels(ormRecipe, Object.fromEntries([
    plane('AO', [200]), plane('Roughness', [100]),
  ]), { width: 1, height: 1 })
  assert.equal(missingMetallic.ok, true)
  if (missingMetallic.ok) {
    assert.deepEqual(missingMetallic.image.data, Uint8Array.from([200, 100, 0, 255]))
    assert.deepEqual(missingMetallic.substituted, ['Metallic'])
  }

  const none = packChannels(ormRecipe, {}, { width: 1, height: 1 })
  assert.equal(none.ok, true)
  if (none.ok) {
    assert.deepEqual(none.image.data, Uint8Array.from([255, 128, 0, 255]))
    assert.deepEqual(none.substituted, ['AO', 'Roughness', 'Metallic'])
  }
})

test('packChannels applies map inversion in the packer, including fallback', () => {
  const packed = packChannels(maskRecipe, Object.fromEntries([
    plane('Metallic', [10]), plane('AO', [20]), plane('Roughness', [30]),
  ]), { width: 1, height: 1 })
  assert.equal(packed.ok, true)
  if (packed.ok) assert.deepEqual(packed.image.data, Uint8Array.from([10, 20, 0, 225]))

  const missing = packChannels(maskRecipe, {}, { width: 1, height: 1 })
  assert.equal(missing.ok, true)
  if (missing.ok) {
    assert.deepEqual(missing.image.data, Uint8Array.from([0, 255, 0, 127]))
    assert.deepEqual(missing.substituted, ['Metallic', 'AO', 'Roughness'])
  }
})

test('packChannels returns the requested output size', () => {
  const result = packChannels({ ...ormRecipe, r: { kind: 'constant', value: 1 }, g: { kind: 'constant', value: 2 }, b: { kind: 'constant', value: 3 } }, {}, { width: 4, height: 4 })
  assert.equal(result.ok, true)
  if (result.ok) {
    assert.equal(result.image.width, 4)
    assert.equal(result.image.height, 4)
    assert.equal(result.image.data.length, 64)
  }
})

test('packChannels reports invalid size, plane shape, and constant values together', () => {
  const invalidPlane: Plane = { width: 2, height: 2, data: Uint8Array.from([1, 2, 3]) }
  const result = packChannels({
    ...ormRecipe,
    r: map('AO', 0),
    g: { kind: 'constant', value: 256 },
    a: { kind: 'constant', value: 1.5 },
  }, { AO: invalidPlane }, { width: 1, height: 0 })
  assert.equal(result.ok, false)
  if (!result.ok) {
    assert.ok(result.errors.some((error) => error.includes('size is invalid')))
    assert.ok(result.errors.some((error) => error.includes('AO') && error.includes('expected 4')))
    assert.ok(result.errors.some((error) => error.includes('AO') && error.includes('expected 1x0')))
    assert.ok(result.errors.some((error) => error.includes("r") && error.includes('constant')))
    assert.ok(result.errors.some((error) => error.includes("a") && error.includes('constant')))
  }
})
