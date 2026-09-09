import assert from 'node:assert/strict'
import test from 'node:test'
import { pixelData, toSourceImage, type PixelDataLike } from '../uxpPixels.ts'

test('pixelData unwraps the imageData member returned by getPixels', () => {
  const imageData = { components: 3 }
  assert.equal(pixelData({ imageData, sourceBounds: {} }), imageData)
})

test('pixelData accepts an image-data-shaped result for compatibility', () => {
  const withGetter = { getData: async () => new Uint8Array() }
  const withComponents = { components: 3 }
  assert.equal(pixelData(withGetter), withGetter)
  assert.equal(pixelData(withComponents), withComponents)
})

test('pixelData rejects results without image data', () => {
  for (const result of [null, undefined, {}, { imageData: null }]) {
    assert.throws(() => pixelData(result), new Error('Photoshop returned no image data'))
  }
})

test('toSourceImage reads chunky Uint8Array data', async () => {
  const bytes = new Uint8Array([1, 2, 3, 4, 5, 6])
  const calls: Record<string, unknown>[] = []
  const data: PixelDataLike = {
    width: 2,
    height: 1,
    components: 3,
    getData: async (options) => {
      calls.push(options ?? {})
      return bytes
    },
  }
  const image = await toSourceImage(data)
  assert.deepEqual(image, { width: 2, height: 1, components: 3, data: bytes })
  assert.deepEqual(calls, [{ chunky: true }])
})

test('toSourceImage wraps an ArrayBuffer in Uint8Array', async () => {
  const image = await toSourceImage({
    width: 2,
    height: 1,
    components: 3,
    getData: async () => new Uint8Array([1, 2, 3, 4, 5, 6]).buffer,
  })
  assert.deepEqual([...image.data], [1, 2, 3, 4, 5, 6])
  assert.ok(image.data instanceof Uint8Array)
})

test('toSourceImage uses a data property when getData is unavailable', async () => {
  const bytes = new Uint8Array([9, 8, 7])
  const image = await toSourceImage({ width: 1, height: 1, components: 3, data: bytes })
  assert.equal(image.data, bytes)
})

test('toSourceImage rejects a missing pixel buffer', async () => {
  await assert.rejects(
    toSourceImage({ width: 1, height: 1, components: 3 }),
    new Error('Photoshop image data has no pixel buffer'),
  )
})

test('toSourceImage accepts one, three, and four components', async () => {
  for (const components of [1, 3, 4] as const) {
    const image = await toSourceImage({
      width: 1,
      height: 1,
      components,
      data: new Uint8Array(components),
    })
    assert.equal(image.components, components)
  }
})

test('toSourceImage reports unsupported and missing components clearly', async () => {
  await assert.rejects(
    toSourceImage({ width: 1, height: 1, components: 2, data: new Uint8Array(2) }),
    new Error('Unsupported Photoshop pixel components: 2'),
  )
  await assert.rejects(
    toSourceImage({ width: 1, height: 1, data: new Uint8Array(3) }),
    new Error('Unsupported Photoshop pixel components: undefined'),
  )
})

test('toSourceImage uses fallback dimensions for invalid source dimensions', async () => {
  const image = await toSourceImage(
    { width: '2', height: undefined, components: 3, data: new Uint8Array(12) },
    { width: 2, height: 2 },
  )
  assert.deepEqual(image, {
    width: 2,
    height: 2,
    components: 3,
    data: new Uint8Array(12),
  })
})

test('toSourceImage rejects missing or non-positive dimensions', async () => {
  await assert.rejects(
    toSourceImage({ width: '2', height: 1, components: 3, data: new Uint8Array(3) }),
    new Error('Photoshop image data has no size'),
  )
  await assert.rejects(
    toSourceImage({ width: 0, height: 1, components: 3, data: new Uint8Array(3) }),
    new Error('Photoshop image data has no size'),
  )
})

test('toSourceImage reports a pixel-buffer length mismatch', async () => {
  await assert.rejects(
    toSourceImage({ width: 2, height: 1, components: 3, data: new Uint8Array(5) }),
    new Error('Photoshop image data length must be 6, got 5'),
  )
})
