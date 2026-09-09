import assert from 'node:assert/strict'
import test from 'node:test'
import type { ExportItem, ExportPlan } from '../../ExportPlan/types.ts'
import type { PackingRecipe } from '../../Profile/types.ts'
import { FakePhotoshop, runExport } from '../index.ts'
import type { SourceImage } from '../../Packing/types.ts'

const size = { width: 2, height: 2 }

function source(data: number[], components: 1 | 3 | 4 = 1, imageSize = size): SourceImage {
  return { ...imageSize, components, data: new Uint8Array(data) }
}

function item(sourceValue: ExportItem['source'], overrides: Partial<ExportItem> = {}): ExportItem {
  return {
    outputKey: 'Output', fileName: 'Output.png', relativePath: 'Textures/Output.png',
    width: 2, height: 2, source: sourceValue, colorSpace: 'linear', embedProfile: false,
    resizedFrom: null, status: 'new', substituted: [], format: 'png', jpegQuality: 90,
    ...overrides,
  }
}

function plan(items: ExportItem[]): ExportPlan {
  return { assetName: 'Rock_A', rootRelativeDir: 'Textures', items, excluded: [], blocked: false }
}

const recipe: PackingRecipe = {
  outputKey: 'ORM',
  r: { kind: 'map', map: 'AO', extract: 'luminance', invert: false, fallback: 255 },
  g: { kind: 'map', map: 'Roughness', extract: 'luminance', invert: true, fallback: 128 },
  b: { kind: 'constant', value: 0 },
  a: null,
}

test('runExport forwards PNG format, quality, and profile options', async () => {
  const fake = new FakePhotoshop({ pixels: { 3: source([1, 2, 3, 4]) } })
  const output = item({ kind: 'map', map: 'BaseColor', groupId: 3 }, {
    colorSpace: 'sRGB', embedProfile: true, jpegQuality: 90,
  })

  await runExport(fake, plan([output]))

  assert.deepEqual(fake.calls.find(({ method }) => method === 'encodeImage')?.args[1], {
    format: 'png', quality: 90, embedProfile: true,
  })
})

test('runExport forwards JPEG format and quality', async () => {
  const fake = new FakePhotoshop({ pixels: { 3: source([1, 2, 3, 4]) } })
  const output = item({ kind: 'map', map: 'BaseColor', groupId: 3 }, {
    fileName: 'Output.jpg', relativePath: 'Textures/Output.jpg', format: 'jpeg', jpegQuality: 60,
  })

  const result = await runExport(fake, plan([output]))

  assert.deepEqual(result, [{ relativePath: output.relativePath, ok: true }])
  assert.deepEqual(fake.calls.find(({ method }) => method === 'encodeImage')?.args[1], {
    format: 'jpeg', quality: 60, embedProfile: false,
  })
})

test('runExport encodes packed JPEG output and writes its relative path', async () => {
  const fake = new FakePhotoshop({ pixels: {
    5: source([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255], 3),
    6: source([0, 255, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255], 3),
  } })
  const output = item({ kind: 'packed', recipe, groupIds: { AO: 5, Roughness: 6 } }, {
    fileName: 'ORM.jpg', relativePath: 'Textures/ORM.jpg', format: 'jpeg', jpegQuality: 75,
  })

  const result = await runExport(fake, plan([output]))

  assert.equal(result[0].ok, true)
  assert.deepEqual(fake.calls.find(({ method }) => method === 'encodeImage')?.args[1], {
    format: 'jpeg', quality: 75, embedProfile: false,
  })
  assert.ok(fake.written.has(output.relativePath))
})

test('FakePhotoshop encodeImage is deterministic and includes format and quality', async () => {
  const fake = new FakePhotoshop()
  const image = { width: 1, height: 1, data: new Uint8Array([1, 2, 3, 4]) }
  const png = await fake.encodeImage(image, { format: 'png', quality: 50, embedProfile: false })
  const samePng = await fake.encodeImage(image, { format: 'png', quality: 50, embedProfile: false })
  const jpeg = await fake.encodeImage(image, { format: 'jpeg', quality: 50, embedProfile: false })
  const highQualityJpeg = await fake.encodeImage(image, {
    format: 'jpeg', quality: 90, embedProfile: false,
  })

  assert.deepEqual(png, samePng)
  assert.deepEqual([...png.slice(0, 4)], [0x46, 0x50, 0x4e, 0x47])
  assert.deepEqual([...jpeg.slice(0, 4)], [0x46, 0x4a, 0x50, 0x47])
  assert.notDeepEqual(png.slice(4), jpeg.slice(4))
  assert.notDeepEqual(jpeg, highQualityJpeg)
})

test('runExport continues after encodeImage failures', async () => {
  const fake = new FakePhotoshop({ pixels: { 3: source([1, 2, 3, 4]) }, failOn: ['encodeImage'] })
  const outputs = [
    item({ kind: 'map', map: 'BaseColor', groupId: 3 }),
    item({ kind: 'map', map: 'Normal', groupId: 3 }, { relativePath: 'Textures/Normal.png' }),
  ]

  const result = await runExport(fake, plan(outputs))

  assert.deepEqual(result.map(({ ok }) => ok), [false, false])
  assert.deepEqual(fake.calls.map(({ method }) => method), [
    'readGroupPixels', 'encodeImage', 'readGroupPixels', 'encodeImage',
  ])
})

test('FakePhotoshop no longer exposes encodePng', () => {
  const fake = new FakePhotoshop()
  assert.equal('encodePng' in fake, false)
})
