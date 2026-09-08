import type { RgbaImage } from '../Packing/types.ts'

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) === 0 ? 0 : 0xedb88320)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function adler32(bytes: Uint8Array): number {
  let a = 1
  let b = 0
  for (const byte of bytes) {
    a = (a + byte) % 65521
    b = (b + a) % 65521
  }
  return (((b << 16) | a) >>> 0)
}

function writeU32(target: Uint8Array, offset: number, value: number): void {
  target[offset] = (value >>> 24) & 255
  target[offset + 1] = (value >>> 16) & 255
  target[offset + 2] = (value >>> 8) & 255
  target[offset + 3] = value & 255
}

function ascii(value: string): Uint8Array {
  return new Uint8Array([...value].map((character) => character.charCodeAt(0)))
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = ascii(type)
  const crcInput = new Uint8Array(typeBytes.length + data.length)
  crcInput.set(typeBytes)
  crcInput.set(data, typeBytes.length)
  const result = new Uint8Array(12 + data.length)
  writeU32(result, 0, data.length)
  result.set(typeBytes, 4)
  result.set(data, 8)
  writeU32(result, 8 + data.length, crc32(crcInput))
  return result
}

function zlibStored(data: Uint8Array): Uint8Array {
  const blockCount = Math.max(1, Math.ceil(data.length / 65535))
  const result = new Uint8Array(2 + data.length + blockCount * 5 + 4)
  result[0] = 0x78
  result[1] = 0x01
  let sourceOffset = 0
  let outputOffset = 2
  for (let block = 0; block < blockCount; block += 1) {
    const length = Math.min(65535, data.length - sourceOffset)
    result[outputOffset] = block === blockCount - 1 ? 1 : 0
    result[outputOffset + 1] = length & 255
    result[outputOffset + 2] = (length >>> 8) & 255
    result[outputOffset + 3] = (~length) & 255
    result[outputOffset + 4] = ((~length) >>> 8) & 255
    result.set(data.subarray(sourceOffset, sourceOffset + length), outputOffset + 5)
    sourceOffset += length
    outputOffset += 5 + length
  }
  writeU32(result, outputOffset, adler32(data))
  return result
}

/** RGBA 8bit 画像を、stored Deflate ブロックだけで PNG にエンコードする。 */
export function encodeRgbaPng(image: RgbaImage, embedProfile: boolean): Uint8Array {
  if (!Number.isInteger(image.width) || image.width < 1
    || !Number.isInteger(image.height) || image.height < 1) {
    throw new RangeError('RGBA image dimensions must be positive integers')
  }
  const expected = image.width * image.height * 4
  if (image.data.length !== expected) {
    throw new RangeError(`RGBA image data length must be ${expected}, got ${image.data.length}`)
  }

  const scanlines = new Uint8Array(image.height * (image.width * 4 + 1))
  const rowLength = image.width * 4
  for (let row = 0; row < image.height; row += 1) {
    const scanlineOffset = row * (rowLength + 1)
    scanlines.set(image.data.subarray(row * rowLength, (row + 1) * rowLength), scanlineOffset + 1)
  }
  const header = new Uint8Array(13)
  writeU32(header, 0, image.width)
  writeU32(header, 4, image.height)
  header[8] = 8
  header[9] = 6
  const chunks = [chunk('IHDR', header)]
  if (embedProfile) chunks.push(chunk('sRGB', new Uint8Array([0])))
  chunks.push(chunk('IDAT', zlibStored(scanlines)))
  chunks.push(chunk('IEND', new Uint8Array()))

  const total = PNG_SIGNATURE.length + chunks.reduce((sum, value) => sum + value.length, 0)
  const result = new Uint8Array(total)
  result.set(PNG_SIGNATURE)
  let offset = PNG_SIGNATURE.length
  for (const value of chunks) {
    result.set(value, offset)
    offset += value.length
  }
  return result
}
