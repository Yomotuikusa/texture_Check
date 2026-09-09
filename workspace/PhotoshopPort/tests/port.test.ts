import assert from 'node:assert/strict'
import test from 'node:test'
import type { DocumentSnapshot } from '../../AssetModel/types.ts'
import type { ExportItem, ExportPlan } from '../../ExportPlan/types.ts'
import type { FixProposal } from '../../Validation/types.ts'
import type { PackingRecipe } from '../../Profile/types.ts'
import { FakePhotoshop, applyFixes, runExport } from '../index.ts'
import type { SourceImage } from '../../Packing/types.ts'

const size = { width: 2, height: 2 }

function source(data: number[], components: 1 | 3 | 4 = 1, imageSize = size): SourceImage {
  return { ...imageSize, components, data: new Uint8Array(data) }
}

function fix(kind: FixProposal['kind']): FixProposal {
  switch (kind) {
    case 'exportResize': return { kind, label: 'resize', to: size }
    case 'exportRename': return { kind, label: 'rename', to: 'Rock_A' }
    case 'renameLayerGroup': return { kind, label: 'group', groupId: 3, to: 'Roughness' }
    case 'deleteAlphaChannel': return { kind, label: 'alpha', channelName: 'Alpha 1' }
    case 'flipGreenChannel': return { kind, label: 'green', groupId: 3 }
    case 'createLayerGroup': return { kind, label: 'create', groupName: 'BaseColor' }
    case 'manual': return { kind, label: 'manual', instruction: 'Do it manually' }
  }
}

function item(sourceValue: ExportItem['source'], overrides: Partial<ExportItem> = {}): ExportItem {
  return {
    outputKey: 'Output', fileName: 'Output.png', relativePath: 'Textures/Output.png',
    width: 2, height: 2, source: sourceValue, colorSpace: 'linear', embedProfile: false,
    resizedFrom: null, status: 'new', substituted: [], format: 'png', jpegQuality: 90, ...overrides,
  }
}

function plan(items: ExportItem[], blocked = false): ExportPlan {
  return { assetName: 'Rock_A', rootRelativeDir: 'Textures', items, excluded: [], blocked }
}

const recipe: PackingRecipe = {
  outputKey: 'ORM',
  r: { kind: 'map', map: 'AO', extract: 'luminance', invert: false, fallback: 255 },
  g: { kind: 'map', map: 'Roughness', extract: 'luminance', invert: true, fallback: 128 },
  b: { kind: 'constant', value: 0 },
  a: null,
}

test('FakePhotoshop has safe defaults, records calls, and stores files', async () => {
  const fake = new FakePhotoshop()
  assert.equal(await fake.getDocumentSnapshot(), null)
  await assert.rejects(() => fake.readGroupPixels(9, size), /No fake pixels for group 9/)
  assert.deepEqual(await fake.listExisting('Missing'), [])
  await fake.writeFile('out.png', new Uint8Array([1, 2]))
  assert.deepEqual(fake.written.get('out.png'), new Uint8Array([1, 2]))
  assert.deepEqual(fake.calls.map(({ method }) => method), [
    'getDocumentSnapshot', 'readGroupPixels', 'listExisting', 'writeFile',
  ])

  const image = { width: 1, height: 1, data: new Uint8Array([1, 2, 3, 4]) }
  const first = await fake.encodeImage(image, { format: 'png', quality: 90, embedProfile: false })
  const second = await fake.encodeImage(image, { format: 'png', quality: 90, embedProfile: false })
  assert.deepEqual(first, second)
})

test('FakePhotoshop records successful mutations and configured failures', async () => {
  const fake = new FakePhotoshop({ failOn: ['renameLayerGroup'] })
  await assert.rejects(() => fake.renameLayerGroup(3, 'Roughness'), /fail on renameLayerGroup/)
  await fake.deleteAlphaChannel('Alpha 1')
  await fake.flipGreenChannel(3)
  assert.deepEqual(fake.mutations, [
    { method: 'deleteAlphaChannel', args: ['Alpha 1'] },
    { method: 'flipGreenChannel', args: [3] },
  ])
  assert.deepEqual(fake.calls.map(({ method }) => method), [
    'renameLayerGroup', 'deleteAlphaChannel', 'flipGreenChannel',
  ])
})

test('FakePhotoshop records createLayerGroup calls and mutations', async () => {
  const fake = new FakePhotoshop()
  await fake.createLayerGroup('X')
  assert.deepEqual(fake.calls, [{ method: 'createLayerGroup', args: ['X'] }])
  assert.deepEqual(fake.mutations, [{ method: 'createLayerGroup', args: ['X'] }])
})

test('applyFixes accumulates non-destructive overrides and does not mutate base', async () => {
  const base = { size: { width: 64, height: 64 }, assetName: 'Original' }
  const fake = new FakePhotoshop()
  const result = await applyFixes(fake, [
    { kind: 'exportResize', label: 'A', to: { width: 512, height: 512 } },
    { kind: 'exportResize', label: 'B', to: { width: 1024, height: 1024 } },
    { kind: 'exportRename', label: 'name', to: 'Rock_A' },
  ], base, { allowDestructive: false })
  assert.deepEqual(result.overrides, { size: { width: 1024, height: 1024 }, assetName: 'Rock_A' })
  assert.deepEqual(base, { size: { width: 64, height: 64 }, assetName: 'Original' })
  assert.equal(fake.calls.length, 0)
})

test('applyFixes skips manual and destructive fixes when not allowed', async () => {
  const fake = new FakePhotoshop()
  const result = await applyFixes(fake, [fix('manual'), fix('renameLayerGroup')],
    { size: null, assetName: null }, { allowDestructive: false })
  assert.deepEqual(result.outcomes.map(({ result: outcome }) => outcome), ['skippedManual', 'skippedDestructive'])
  assert.deepEqual(result.overrides, { size: null, assetName: null })
  assert.equal(fake.mutations.length, 0)
})

test('applyFixes applies createLayerGroup regardless of destructive permission', async () => {
  const fixToCreate = fix('createLayerGroup')
  const withoutPermission = new FakePhotoshop()
  const allowed = await applyFixes(withoutPermission, [fixToCreate],
    { size: null, assetName: null }, { allowDestructive: false })
  assert.deepEqual(allowed.outcomes, [{ fix: fixToCreate, result: 'applied' }])
  assert.deepEqual(withoutPermission.calls, [{ method: 'createLayerGroup', args: ['BaseColor'] }])

  const withPermission = new FakePhotoshop()
  const result = await applyFixes(withPermission, [fixToCreate],
    { size: null, assetName: null }, { allowDestructive: true })
  assert.deepEqual(result.outcomes, [{ fix: fixToCreate, result: 'applied' }])
  assert.deepEqual(withPermission.mutations, [{ method: 'createLayerGroup', args: ['BaseColor'] }])
})

test('applyFixes reports createLayerGroup failures and preserves fix order', async () => {
  const create = { kind: 'createLayerGroup', label: '', groupName: 'BaseColor' } as const
  const resize = { kind: 'exportResize', label: '', to: { width: 4, height: 4 } } as const
  const fake = new FakePhotoshop({ failOn: ['createLayerGroup'] })
  const result = await applyFixes(fake, [create, resize],
    { size: null, assetName: null }, { allowDestructive: false })
  assert.deepEqual(result.outcomes.map(({ fix: outcomeFix, result: outcome }) => ({
    fix: outcomeFix,
    result: outcome,
  })), [
    { fix: create, result: 'failed' },
    { fix: resize, result: 'applied' },
  ])
  assert.match(result.outcomes[0].error ?? '', /fail on createLayerGroup/)
  assert.deepEqual(fake.calls.map(({ method, args }) => ({ method, args })), [
    { method: 'createLayerGroup', args: ['BaseColor'] },
  ])
  assert.deepEqual(result.overrides, { size: { width: 4, height: 4 }, assetName: null })
})

test('applyFixes leaves a fresh base-equivalent override for an empty list', async () => {
  const base = { size: null, assetName: null }
  const result = await applyFixes(new FakePhotoshop(), [], base, { allowDestructive: false })
  assert.deepEqual(result, { outcomes: [], overrides: base })
  assert.notEqual(result.overrides, base)
})

test('applyFixes applies all destructive kinds, continues after failure, and records error', async () => {
  const fake = new FakePhotoshop({ failOn: ['renameLayerGroup'] })
  const fixes = [fix('renameLayerGroup'), fix('deleteAlphaChannel'), fix('flipGreenChannel'), fix('exportRename')]
  const result = await applyFixes(fake, fixes, { size: null, assetName: null }, { allowDestructive: true })
  assert.deepEqual(result.outcomes.map(({ result: outcome }) => outcome), [
    'failed', 'applied', 'applied', 'applied',
  ])
  assert.match(result.outcomes[0].error ?? '', /fail on renameLayerGroup/)
  assert.deepEqual(fake.mutations.map(({ method }) => method), ['deleteAlphaChannel', 'flipGreenChannel'])
  assert.equal(result.overrides.assetName, 'Rock_A')
})

test('runExport writes a map after converting it to RGBA', async () => {
  const fake = new FakePhotoshop({ pixels: { 3: source([10, 20, 30, 40]) } })
  const output = item({ kind: 'map', map: 'BaseColor', groupId: 3 })
  const result = await runExport(fake, plan([output]))
  assert.deepEqual(result, [{ relativePath: output.relativePath, ok: true }])
  assert.deepEqual(fake.calls.map(({ method }) => method), [
    'readGroupPixels', 'encodeImage', 'writeFile',
  ])
  const encoded = fake.calls[1].args[0] as { width: number; height: number; data: Uint8Array }
  assert.deepEqual(encoded.data, new Uint8Array([
    10, 10, 10, 255, 20, 20, 20, 255, 30, 30, 30, 255, 40, 40, 40, 255,
  ]))
  assert.ok(fake.written.has(output.relativePath))
})

test('runExport passes color-space profile embedding to PNG encoding', async () => {
  const fake = new FakePhotoshop({ pixels: { 3: source([1, 2, 3, 4]) } })
  await runExport(fake, plan([
    item({ kind: 'map', map: 'BaseColor', groupId: 3 }, { colorSpace: 'sRGB', embedProfile: true }),
    item({ kind: 'map', map: 'Normal', groupId: 3 }, { relativePath: 'Normal.png' }),
  ]))
  assert.deepEqual(fake.calls.filter(({ method }) => method === 'encodeImage').map((call) => call.args[1]), [
    { format: 'png', quality: 90, embedProfile: true },
    { format: 'png', quality: 90, embedProfile: false },
  ])
})

test('runExport reads packed map groups once and delegates inversion to packChannels', async () => {
  const fake = new FakePhotoshop({ pixels: {
    5: source([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255], 3),
    6: source([0, 255, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255], 3),
  } })
  const output = item({ kind: 'packed', recipe, groupIds: { AO: 5, Roughness: 6 } })
  const result = await runExport(fake, plan([output]))
  assert.equal(result[0].ok, true)
  assert.deepEqual(fake.calls.filter(({ method }) => method === 'readGroupPixels')
    .map((call) => call.args[0]), [5, 6])
  const encoded = fake.calls.find(({ method }) => method === 'encodeImage')!.args[0] as { data: Uint8Array }
  assert.deepEqual([...encoded.data.slice(0, 8)], [54, 73, 0, 255, 182, 73, 0, 255])
})

test('runExport reports pack errors and continues with later items', async () => {
  const fake = new FakePhotoshop({ pixels: { 5: source([10], 1, { width: 1, height: 1 }) } })
  const bad = item({ kind: 'packed', recipe, groupIds: { AO: 5 } })
  const good = item({ kind: 'map', map: 'BaseColor', groupId: 5 }, { relativePath: 'good.png' })
  const result = await runExport(fake, plan([bad, good]))
  assert.equal(result[0].ok, false)
  assert.match(result[0].error ?? '', /size mismatch/)
  assert.equal(result[1].ok, true)
  assert.ok(fake.written.has('good.png'))
})

test('runExport handles blocked and empty plans without port calls', async () => {
  const fake = new FakePhotoshop()
  assert.deepEqual(await runExport(fake, plan([], true)), [])
  assert.deepEqual(await runExport(fake, plan([])), [])
  assert.equal(fake.calls.length, 0)
})

test('runExport continues after write failure and reports progress for every item', async () => {
  const fake = new FakePhotoshop({
    pixels: { 3: source([1, 2, 3, 4]) },
    failOn: ['writeFile'],
  })
  const items = [
    item({ kind: 'map', map: 'BaseColor', groupId: 3 }),
    item({ kind: 'map', map: 'Normal', groupId: 3 }, { relativePath: 'second.png' }),
  ]
  const progress: [number, number, string][] = []
  const result = await runExport(fake, plan(items), (done, total, label) => {
    progress.push([done, total, label])
  })
  assert.deepEqual(result.map(({ ok }) => ok), [false, false])
  assert.deepEqual(progress, [[1, 2, 'Output.png'], [2, 2, 'Output.png']])
})

test('FakePhotoshop returns a configured snapshot', async () => {
  const snapshot: DocumentSnapshot = {
    documentId: 1, fileName: null, filePath: null, title: 'Doc', fileModifiedMs: null,
    width: 2, height: 2, bitsPerChannel: 8, colorMode: 'RGB',
    alphaChannelNames: [], topLevelGroups: [],
  }
  const fake = new FakePhotoshop({ snapshot })
  assert.equal(await fake.getDocumentSnapshot(), snapshot)
})
