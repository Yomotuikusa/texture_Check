import assert from 'node:assert/strict'
import test from 'node:test'
import type { PackingRecipe } from '../../Profile/types.ts'
import { buildExportPlan, NO_OVERRIDES } from '../index.ts'
import { group, profile, snapshot, textureSet, validation } from './fixtures.ts'

function input(overrides: Partial<Parameters<typeof buildExportPlan>[0]> = {}) {
  return {
    snapshot: snapshot(),
    textureSet: textureSet({ resolved: {
      BaseColor: group('BaseColor', 3),
      AO: group('AO', 5),
      Roughness: group('Roughness', 6),
    } }),
    profile: profile(),
    validation: validation(),
    overrides: NO_OVERRIDES,
    existing: [],
    ...overrides,
  }
}

test('buildExportPlan resolves asset name, relative directory, names, and paths', () => {
  const result = buildExportPlan(input({ overrides: { size: null, assetName: 'Rock_Cliff_A' } }))
  assert.equal(result.assetName, 'Rock_Cliff_A')
  assert.equal(result.rootRelativeDir, 'Textures')
  assert.deepEqual(result.items.map((item) => [item.outputKey, item.fileName, item.relativePath]), [
    ['BaseColor', 'Rock_Cliff_A_BC.png', 'Textures/Rock_Cliff_A_BC.png'],
    ['ORM', 'Rock_Cliff_A_ORM.png', 'Textures/Rock_Cliff_A_ORM.png'],
  ])

  const root = buildExportPlan(input({
    profile: profile({ export: { ...profile().export, relativePath: '' } }),
    overrides: { size: null, assetName: 'Renamed' },
  }))
  assert.equal(root.assetName, 'Renamed')
  assert.equal(root.rootRelativeDir, '')
  assert.equal(root.items[0].relativePath, 'Renamed_BC.png')
})

test('uses texture set asset name when not overridden and marks missing files as new', () => {
  const result = buildExportPlan(input({
    textureSet: textureSet({
      assetName: 'Texture_Set_Name',
      resolved: {
        BaseColor: group('BaseColor', 3),
        AO: group('AO', 5),
        Roughness: group('Roughness', 6),
      },
    }),
    existing: [],
  }))

  assert.equal(result.assetName, 'Texture_Set_Name')
  assert.equal(result.items[0].fileName, 'Texture_Set_Name_BC.png')
  assert.equal(result.items[0].status, 'new')
})

test('buildExportPlan creates map and packed sources with resolved group ids', () => {
  const result = buildExportPlan(input())
  assert.deepEqual(result.items[0].source, { kind: 'map', map: 'BaseColor', groupId: 3 })
  assert.deepEqual(result.items[1].source, {
    kind: 'packed',
    recipe: profile().packing[0],
    groupIds: { AO: 5, Roughness: 6 },
  })
  assert.deepEqual(result.items[1].substituted, ['Metallic'])
})

test('packed output is included when any map resolves and excluded when all maps are absent', () => {
  const p = profile({
    outputs: [{ outputKey: 'Packed', source: { kind: 'packed', recipeIndex: 0 } }],
    packing: [{
      outputKey: 'Packed',
      r: { kind: 'map', map: 'AO', extract: 'luminance', invert: false, fallback: 255 },
      g: { kind: 'map', map: 'Roughness', extract: 'luminance', invert: false, fallback: 128 },
      b: { kind: 'map', map: 'Metallic', extract: 'luminance', invert: false, fallback: 0 },
      a: null,
    }],
    naming: { ...profile().naming, textureNames: { Packed: '{Asset}_Packed' } },
    export: { ...profile().export, colorSpace: { Packed: 'linear' } },
  })
  const partial = buildExportPlan(input({ profile: p, textureSet: textureSet({ resolved: { AO: group('AO', 5) } }) }))
  assert.equal(partial.items.length, 1)
  assert.deepEqual(partial.items[0].source, {
    kind: 'packed', recipe: p.packing[0], groupIds: { AO: 5 },
  })
  assert.deepEqual(partial.items[0].substituted, ['Roughness', 'Metallic'])

  const none = buildExportPlan(input({ profile: p, textureSet: textureSet() }))
  assert.equal(none.items.length, 0)
  assert.match(none.excluded[0].reason, /AO.*Roughness.*Metallic/)
})

test('constant-only packed output is included with no substitutions', () => {
  const recipe: PackingRecipe = {
    outputKey: 'Constant',
    r: { kind: 'constant', value: 1 },
    g: { kind: 'constant', value: 2 },
    b: { kind: 'constant', value: 3 },
    a: null,
  }
  const p = profile({
    outputs: [{ outputKey: 'Constant', source: { kind: 'packed', recipeIndex: 0 } }],
    packing: [recipe],
    naming: { ...profile().naming, textureNames: { Constant: '{Asset}_Constant' } },
    export: { ...profile().export, colorSpace: { Constant: 'linear' } },
  })
  const result = buildExportPlan(input({ profile: p, textureSet: textureSet() }))
  assert.equal(result.items.length, 1)
  assert.deepEqual(result.items[0].substituted, [])
})

test('map outputs and template errors are excluded in profile order', () => {
  const p = profile({
    outputs: [
      { outputKey: 'Normal', source: { kind: 'map', map: 'Normal' } },
      { outputKey: 'Broken', source: { kind: 'map', map: 'BaseColor' } },
      { outputKey: 'ORM', source: { kind: 'packed', recipeIndex: 0 } },
    ],
    naming: { ...profile().naming, textureNames: {
      Normal: '{Asset}_N', Broken: '{Asset', ORM: '{Asset}_ORM',
    } },
  })
  const result = buildExportPlan(input({ profile: p }))
  assert.deepEqual(result.excluded.map(({ outputKey }) => outputKey), ['Normal', 'Broken'])
  assert.match(result.excluded[0].reason, /Normal/)
  assert.match(result.excluded[1].reason, /Template expansion failed/)
})

test('color space and embed profile follow the output setting', () => {
  const p = profile({
    outputs: [
      { outputKey: 'BaseColor', source: { kind: 'map', map: 'BaseColor' } },
      { outputKey: 'Normal', source: { kind: 'map', map: 'BaseColor' } },
    ],
    export: { ...profile().export, colorSpace: { BaseColor: 'sRGB', Normal: 'linear' } },
  })
  const result = buildExportPlan(input({ profile: p }))
  assert.equal(result.items[0].embedProfile, true)
  assert.equal(result.items[0].colorSpace, 'sRGB')
  assert.equal(result.items[1].embedProfile, false)
  assert.equal(result.items[1].colorSpace, 'linear')
})

test('status compares matching existing file timestamps and size is shared by all items', () => {
  const result = buildExportPlan(input({
    snapshot: snapshot({ width: 4096, height: 1024, fileModifiedMs: 200 }),
    existing: [
      { fileName: 'Rock_Cliff_A_BC.png', mtimeMs: 100 },
      { fileName: 'Rock_Cliff_A_ORM.png', mtimeMs: 200 },
    ],
  }))
  assert.deepEqual(result.items.map(({ status, width, height, resizedFrom }) => ({
    status, width, height, resizedFrom,
  })), [
    { status: 'overwriteOlder', width: 2048, height: 1024, resizedFrom: { width: 4096, height: 1024 } },
    { status: 'overwriteNewer', width: 2048, height: 1024, resizedFrom: { width: 4096, height: 1024 } },
  ])
  const unknown = buildExportPlan(input({
    existing: [{ fileName: 'Rock_Cliff_A_BC.png', mtimeMs: 100 }],
  }))
  assert.equal(unknown.items[0].status, 'overwriteUnknown')
  assert.equal(unknown.items[1].status, 'new')
})

test('blocked validation still produces items but marks the plan blocked', () => {
  const result = buildExportPlan(input({ validation: validation(false) }))
  assert.equal(result.blocked, true)
  assert.equal(result.items.length, 2)
  assert.equal(buildExportPlan(input()).blocked, false)
})
