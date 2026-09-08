import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import test from 'node:test'
import { encodeRgbaPng } from '../png.ts'

function chunks(bytes: Uint8Array): { type: string; data: Uint8Array }[] {
  const result: { type: string; data: Uint8Array }[] = []
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 8
  while (offset < bytes.length) {
    const length = view.getUint32(offset)
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
    result.push({ type, data: bytes.slice(offset + 8, offset + 8 + length) })
    offset += 12 + length
  }
  return result
}

test('PNG stores RGBA scanlines and optional sRGB marker', () => {
  const pixels = new Uint8Array([1, 2, 3, 4, 250, 251, 252, 253])
  const encoded = encodeRgbaPng({ width: 2, height: 1, data: pixels }, true)
  assert.deepEqual([...encoded.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
  const parsed = chunks(encoded)
  assert.deepEqual([...parsed.find((chunk) => chunk.type === 'sRGB')!.data], [0])
  const idat = parsed.filter((chunk) => chunk.type === 'IDAT').flatMap((chunk) => [...chunk.data])
  assert.deepEqual([...inflateSync(new Uint8Array(idat))], [0, ...pixels])
})

test('PNG is reversible for multiple rows and large stored input', () => {
  const pixels = new Uint8Array(256 * 256 * 4)
  for (let index = 0; index < pixels.length; index += 1) pixels[index] = index % 251
  const encoded = encodeRgbaPng({ width: 256, height: 256, data: pixels }, false)
  const parsed = chunks(encoded)
  assert.equal(parsed.some((chunk) => chunk.type === 'sRGB'), false)
  const idat = parsed.filter((chunk) => chunk.type === 'IDAT').flatMap((chunk) => [...chunk.data])
  const raw = inflateSync(new Uint8Array(idat))
  const expected: number[] = []
  for (let row = 0; row < 256; row += 1) expected.push(0, ...pixels.slice(row * 1024, (row + 1) * 1024))
  assert.deepEqual([...raw], expected)
})
