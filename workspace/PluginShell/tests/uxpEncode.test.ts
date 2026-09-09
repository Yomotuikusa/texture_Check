import assert from 'node:assert/strict'
import test from 'node:test'
import { encodeImage, stripAlpha, toBytes, type ImagingLike } from '../uxpEncode.ts'
import { encodeRgbaPng } from '../png.ts'
import { createUxpPort } from '../uxpPort.ts'

const image = {
  width: 2,
  height: 1,
  data: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]),
}

function options(format: 'png' | 'jpeg', embedProfile = false) {
  return { format, quality: 80, embedProfile }
}

function fakeImaging(encoded: ArrayBuffer | string = new ArrayBuffer(0)) {
  const calls = {
    create: [] as { buffer: ArrayBuffer; options: Record<string, unknown> }[],
    encode: [] as Record<string, unknown>[],
    disposed: 0,
  }
  const imageData = {
    dispose: () => { calls.disposed += 1 },
  }
  const imaging: ImagingLike = {
    createImageDataFromBuffer: async (buffer, createOptions) => {
      calls.create.push({ buffer, options: createOptions })
      return imageData
    },
    encodeImageData: async (encodeOptions) => {
      calls.encode.push(encodeOptions)
      return encoded
    },
  }
  return { calls, imaging }
}

test('stripAlpha removes every fourth byte', () => {
  assert.deepEqual([...stripAlpha(image)], [1, 2, 3, 5, 6, 7])
})

test('toBytes accepts ArrayBuffer and base64', () => {
  assert.deepEqual([...toBytes(new Uint8Array([1, 2, 3]).buffer)], [1, 2, 3])
  assert.deepEqual([...toBytes(btoa('\x01\x02\x03'))], [1, 2, 3])
})

test('PNG uses the local encoder and never calls imaging', async () => {
  const fake = fakeImaging()
  const encoded = await encodeImage(image, options('png', true), () => fake.imaging)
  assert.deepEqual(encoded, encodeRgbaPng(image, true))
  assert.deepEqual(fake.calls.create, [])
  assert.deepEqual(fake.calls.encode, [])
  assert.deepEqual([...encoded.slice(0, 4)], [137, 80, 78, 71])
})

test('JPEG creates RGB image data with the source dimensions', async () => {
  const fake = fakeImaging(new Uint8Array([9, 8, 7]).buffer)
  await encodeImage(image, options('jpeg'), () => fake.imaging)
  assert.equal(fake.calls.create.length, 1)
  assert.deepEqual([...new Uint8Array(fake.calls.create[0].buffer)], [1, 2, 3, 5, 6, 7])
  assert.equal(fake.calls.create[0].buffer.byteLength, image.width * image.height * 3)
  assert.equal(fake.calls.create[0].options.width, image.width)
  assert.equal(fake.calls.create[0].options.height, image.height)
  assert.equal(fake.calls.create[0].options.components, 3)
  assert.equal(fake.calls.create[0].options.chunky, true)
  assert.equal(fake.calls.create[0].options.colorSpace, 'RGB')
})

test('JPEG returns the encoded ArrayBuffer bytes', async () => {
  const output = new Uint8Array([9, 8, 7])
  const fake = fakeImaging(output.buffer)
  const encoded = await encodeImage(image, options('jpeg', true), () => fake.imaging)
  assert.deepEqual([...encoded], [...output])
  assert.equal(fake.calls.encode.length, 1)
  assert.equal(fake.calls.encode[0].base64, true)
  assert.equal(fake.calls.encode[0].imageData !== undefined, true)
  assert.equal(fake.calls.create[0].options.colorProfile, 'sRGB IEC61966-2.1')
})

test('JPEG decodes a base64 result and disposes image data', async () => {
  const fake = fakeImaging(btoa('\x01\x02\x03'))
  const encoded = await encodeImage(image, options('jpeg'), () => fake.imaging)
  assert.deepEqual([...encoded], [1, 2, 3])
  assert.equal(fake.calls.disposed, 1)
})

test('JPEG encoding propagates failures and still disposes image data', async () => {
  const fake = fakeImaging()
  fake.imaging.encodeImageData = async () => { throw new Error('encode failed') }
  await assert.rejects(encodeImage(image, options('jpeg'), () => fake.imaging), /encode failed/)
  assert.equal(fake.calls.disposed, 1)
})

test('createUxpPort exposes encodeImage but not encodePng', () => {
  const port = createUxpPort(() => null)
  assert.equal(typeof port.encodeImage, 'function')
  assert.equal('encodePng' in port, false)
})
