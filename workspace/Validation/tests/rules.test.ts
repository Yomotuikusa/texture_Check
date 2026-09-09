import assert from 'node:assert/strict'
import test from 'node:test'
import { documentAlphaChannelsRule, outputAlphaRule } from '../rules/alpha.ts'
import { assetNamingRule } from '../rules/assetNaming.ts'
import { documentFormatRule } from '../rules/documentFormat.ts'
import { layerNamingRule } from '../rules/layerNaming.ts'
import { isPowerOfTwo, powerOfTwoRule, roundToPowerOfTwo } from '../rules/powerOfTwo.ts'
import { requiredMapsRule } from '../rules/requiredMaps.ts'
import { resolutionRule } from '../rules/resolution.ts'
import { isDestructive } from '../types.ts'
import { group, profile, snapshot, textureSet } from './fixtures.ts'

test('resolution reports max before min and clamps each edge independently', () => {
  const issues = resolutionRule({
    snapshot: snapshot({ width: 4096, height: 32 }),
    textureSet: textureSet(),
    profile: profile(),
  })
  assert.deepEqual(issues.map((issue) => issue.target), ['max', 'min'])
  assert.deepEqual(issues[0].fixes[0], {
    kind: 'exportResize',
    label: '上限に合わせて書き出す',
    to: { width: 2048, height: 32 },
  })
  assert.equal(issues[0].blocksExport, false)
  assert.equal(issues[1].blocksExport, true)
  assert.match(issues[0].detail, /4096 × 32\(上限 2048\)/)
})

test('power of two helpers and rule support rectangles and max clamping', () => {
  assert.equal(isPowerOfTwo(1), true)
  assert.equal(isPowerOfTwo(2048), true)
  assert.equal(isPowerOfTwo(0), false)
  assert.equal(isPowerOfTwo(-2), false)
  assert.equal(isPowerOfTwo(3), false)
  assert.equal(isPowerOfTwo(1800), false)
  assert.equal(roundToPowerOfTwo(1800, 'down'), 1024)
  assert.equal(roundToPowerOfTwo(1800, 'up'), 2048)
  assert.equal(roundToPowerOfTwo(1800, 'nearest'), 2048)
  assert.equal(roundToPowerOfTwo(1536, 'nearest'), 1024)
  assert.equal(roundToPowerOfTwo(0, 'down'), 1)
  assert.equal(roundToPowerOfTwo(-5, 'up'), 1)
  assert.equal(roundToPowerOfTwo(1, 'down'), 1)
  const issues = powerOfTwoRule({
    snapshot: snapshot({ width: 3000, height: 3000 }),
    textureSet: textureSet(),
    profile: profile({ powerOfTwoRounding: 'up' }),
  })
  assert.deepEqual(issues[0].fixes[0], {
    kind: 'exportResize',
    label: '2 の累乗へ丸めて書き出す',
    to: { width: 2048, height: 2048 },
  })
})

test('power of two can be disabled and valid rectangles produce no issue', () => {
  const input = {
    snapshot: snapshot({ width: 1800, height: 2048 }),
    textureSet: textureSet(),
    profile: profile({ requirePowerOfTwo: false }),
  }
  assert.deepEqual(powerOfTwoRule(input), [])
  assert.deepEqual(powerOfTwoRule({
    ...input,
    snapshot: snapshot({ width: 1024, height: 2048 }),
    profile: profile(),
  }), [])
})

test('document format orders color mode before bit depth', () => {
  const issues = documentFormatRule({
    snapshot: snapshot({ colorMode: 'Grayscale', bitsPerChannel: 16 }),
    textureSet: textureSet(),
    profile: profile(),
  })
  assert.deepEqual(issues.map((issue) => issue.target), ['colorMode', 'bitDepth'])
  assert.equal(issues[0].blocksExport, true)
  assert.equal(issues[1].blocksExport, false)
  assert.deepEqual(documentFormatRule({
    snapshot: snapshot(), textureSet: textureSet(), profile: profile(),
  }), [])
})

test('required maps follow profile order and do not block export', () => {
  const issues = requiredMapsRule({
    snapshot: snapshot(),
    textureSet: textureSet({ resolved: { BaseColor: group('BaseColor') } }),
    profile: profile({ requiredMaps: ['BaseColor', 'AO', 'Metallic'] }),
  })
  assert.deepEqual(issues.map((issue) => issue.target), ['AO', 'Metallic'])
  assert.equal(issues[0].blocksExport, false)
  assert.match(issues[0].detail, /このマップを使う出力は書き出しから除外されます/)
  assert.deepEqual(issues[0].fixes, [{
    kind: 'createLayerGroup', label: 'AO を追加', groupName: 'AO',
  }])
  assert.equal(issues[1].fixes[0].kind, 'createLayerGroup')
  if (issues[1].fixes[0].kind === 'createLayerGroup') {
    assert.equal(issues[1].fixes[0].groupName, 'Metallic')
  }
  assert.deepEqual(requiredMapsRule({
    snapshot: snapshot(),
    textureSet: textureSet(),
    profile: profile({ requiredMaps: ['BaseColor'] }),
  })[0].fixes, [{
    kind: 'createLayerGroup', label: 'BaseColor を追加', groupName: 'BaseColor',
  }])
  assert.deepEqual(requiredMapsRule({
    snapshot: snapshot(),
    textureSet: textureSet({ resolved: { AO: group('AO') } }),
    profile: profile({ requiredMaps: ['AO'] }),
  }), [])
})

test('asset naming uses export rename only for confident suggestions', () => {
  const valid = { snapshot: snapshot(), textureSet: textureSet(), profile: profile() }
  assert.deepEqual(assetNamingRule(valid), [])
  const renamed = assetNamingRule({
    ...valid, textureSet: textureSet({ assetName: 'rock_cliff_a' }),
  })
  assert.deepEqual(renamed[0].fixes, [{
    kind: 'exportRename', label: '推奨名で書き出す', to: 'Rock_Cliff_A',
  }])
  const incomplete = assetNamingRule({
    ...valid, textureSet: textureSet({ assetName: 'rock cliff final02' }),
  })
  assert.equal(incomplete[0].fixes[0].kind, 'manual')
  const manualFix = incomplete[0].fixes[0]
  if (manualFix.kind === 'manual') assert.match(manualFix.instruction, /Variant/)
  assert.match(incomplete[0].detail, /rock cliff final02.*Category.*Name.*Variant/s)
})

test('layer naming orders mismatches, duplicates, and unmatched groups', () => {
  const issues = layerNamingRule({
    snapshot: snapshot(),
    textureSet: textureSet({
      resolved: { Roughness: group('rough', 3) },
      duplicates: [{ kind: 'BaseColor', groups: [group('BC', 1), group('BaseColor', 2)] }],
      unmatched: [group('Notes', 7)],
    }),
    profile: profile(),
  })
  assert.deepEqual(issues.map((issue) => issue.target), ['Roughness', 'BaseColor', 'group:7'])
  assert.deepEqual(issues[0].fixes[0], {
    kind: 'renameLayerGroup', label: 'Roughness にリネーム', groupId: 3, to: 'Roughness',
  })
  assert.equal(issues[1].severity, 'error')
  assert.deepEqual(issues[2].fixes, [])
})

test('output alpha checks packed and map outputs according to policy', () => {
  const base = {
    snapshot: snapshot(),
    textureSet: textureSet({ resolved: { BaseColor: group('BaseColor', 1, {
      left: 1, top: 0, right: 2048, bottom: 2048,
    }) } }),
    profile: profile({
      outputs: [{ outputKey: 'BaseColor', source: { kind: 'map', map: 'BaseColor' } }],
      alphaPolicy: { BaseColor: 'forbidden' },
    }),
  }
  assert.equal(outputAlphaRule(base)[0].target, 'BaseColor')
  assert.equal(outputAlphaRule({ ...base, profile: profile({
    outputs: [{ outputKey: 'BaseColor', source: { kind: 'map', map: 'BaseColor' } }],
    alphaPolicy: { BaseColor: 'forbidden' },
  }), textureSet: textureSet({ resolved: { BaseColor: group('BaseColor') } }) }).length, 0)
  const packed = outputAlphaRule({
    ...base,
    profile: profile({
      outputs: [{ outputKey: 'Packed', source: { kind: 'packed', recipeIndex: 0 } }],
      packing: [{ outputKey: 'Packed', r: { kind: 'constant', value: 0 }, g: { kind: 'constant', value: 0 }, b: { kind: 'constant', value: 0 }, a: { kind: 'constant', value: 255 } }],
      alphaPolicy: { Packed: 'forbidden' },
    }),
  })
  assert.equal(packed[0].target, 'Packed')
  assert.match(packed[0].detail, /パッキング定義の A/)
  const required = outputAlphaRule({
    ...base,
    profile: profile({
      outputs: [{ outputKey: 'BaseColor', source: { kind: 'map', map: 'BaseColor' } }],
      alphaPolicy: { BaseColor: 'required' },
    }),
    textureSet: textureSet({ resolved: { BaseColor: group('BaseColor') } }),
  })
  assert.equal(required[0].severity, 'error')
})

test('document alpha channels propose deletion in input order', () => {
  const issues = documentAlphaChannelsRule({
    snapshot: snapshot({ alphaChannelNames: ['Alpha 1', 'Mask'] }),
    textureSet: textureSet(), profile: profile(),
  })
  assert.deepEqual(issues[0].fixes, [
    { kind: 'deleteAlphaChannel', label: 'Alpha 1 を削除', channelName: 'Alpha 1' },
    { kind: 'deleteAlphaChannel', label: 'Mask を削除', channelName: 'Mask' },
  ])
})

test('destructive fix classification matches the contract', () => {
  for (const kind of ['exportResize', 'exportRename', 'createLayerGroup', 'manual'] as const) {
    assert.equal(isDestructive(kind === 'exportResize'
      ? { kind, label: '', to: { width: 1, height: 1 } }
      : kind === 'exportRename'
        ? { kind, label: '', to: 'x' }
        : kind === 'createLayerGroup'
          ? { kind, label: '', groupName: 'BaseColor' }
          : { kind, label: '', instruction: 'x' }), false)
  }
  assert.equal(isDestructive({ kind: 'renameLayerGroup', label: '', groupId: 1, to: 'x' }), true)
  assert.equal(isDestructive({ kind: 'deleteAlphaChannel', label: '', channelName: 'A' }), true)
  assert.equal(isDestructive({ kind: 'flipGreenChannel', label: '', groupId: 1 }), true)
})
