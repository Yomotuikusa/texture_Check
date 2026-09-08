import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getBuiltinProfile,
} from '../../Profile/index.ts'
import {
  coversDocument,
  deriveAssetName,
  resolveTextureSet,
  stripExtension,
  type DocumentSnapshot,
  type LayerGroupInfo,
  type TextureSet,
} from '../index.ts'

const profile = getBuiltinProfile('UE5_Default')!

function group(name: string, id = 1): LayerGroupInfo {
  return {
    id,
    name,
    visible: true,
    bounds: { left: 0, top: 0, right: 2048, bottom: 2048 },
  }
}

function snapshot(groups: LayerGroupInfo[] = [], fileName: string | null = 'Rock_Cliff_A.psd'):
  DocumentSnapshot {
  return {
    documentId: 7,
    fileName,
    filePath: fileName === null ? null : '/textures/Rock_Cliff_A.psd',
    title: '無題-1',
    fileModifiedMs: null,
    width: 2048,
    height: 2048,
    bitsPerChannel: 8,
    colorMode: 'RGB',
    alphaChannelNames: [],
    topLevelGroups: groups,
  }
}

function names(groups: LayerGroupInfo[]): string[] {
  return groups.map(({ name }) => name)
}

function assertEmptyResult(result: TextureSet): void {
  assert.deepEqual(result.resolved, {})
  assert.deepEqual(result.unmatched, [])
  assert.deepEqual(result.duplicates, [])
}

test('stripExtension removes one final extension and preserves leading dots', () => {
  assert.equal(stripExtension('Rock_Cliff_A.psd'), 'Rock_Cliff_A')
  assert.equal(stripExtension('Rock_Cliff_A'), 'Rock_Cliff_A')
  assert.equal(stripExtension('a.b.psd'), 'a.b')
  assert.equal(stripExtension('.gitignore'), '.gitignore')
  assert.equal(stripExtension('Rock.'), 'Rock')
  assert.equal(stripExtension(''), '')
})

test('deriveAssetName prefers fileName and falls back to title', () => {
  assert.equal(deriveAssetName(snapshot([], 'Rock.psd')), 'Rock')
  const unsaved = snapshot([], null)
  assert.equal(deriveAssetName(unsaved), '無題-1')
  assert.equal(deriveAssetName({ ...unsaved, title: '無題-1.psd' }), '無題-1')
})

test('resolveTextureSet resolves canonical map names', () => {
  const result = resolveTextureSet(snapshot([
    group('BaseColor', 1), group('Normal', 2), group('Roughness', 3),
    group('Metallic', 4), group('AO', 5),
  ]), profile)
  assert.deepEqual(Object.keys(result.resolved), ['BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO'])
  assert.deepEqual(result.unmatched, [])
  assert.deepEqual(result.duplicates, [])
})

test('resolveTextureSet resolves aliases and optional maps', () => {
  const result = resolveTextureSet(snapshot([
    group('color', 1), group('norm', 2), group('rough', 3),
    group('metal', 4), group('occlusion', 5), group('Emissive', 6),
  ]), profile)
  assert.deepEqual(Object.keys(result.resolved), [
    'BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO', 'Emissive',
  ])
  assert.deepEqual(result.unmatched, [])
  assert.deepEqual(result.duplicates, [])
})

test('resolveTextureSet reports duplicate kinds in first-seen order', () => {
  const groups = [
    group('Base Color', 1), group('base_color', 2), group('Normal', 3),
    group('nrm', 4), group('BASECOLOR', 5),
  ]
  const result = resolveTextureSet(snapshot(groups), profile)
  assert.deepEqual(result.resolved, {})
  assert.deepEqual(result.duplicates.map(({ kind }) => kind), ['BaseColor', 'Normal'])
  assert.deepEqual(names(result.duplicates[0].groups), ['Base Color', 'base_color', 'BASECOLOR'])
  assert.deepEqual(names(result.duplicates[1].groups), ['Normal', 'nrm'])
})

test('resolveTextureSet keeps unmatched groups in input order', () => {
  const result = resolveTextureSet(snapshot([group('BaseColor', 1), group('Notes', 2), group('Ref', 3)]), profile)
  assert.deepEqual(Object.keys(result.resolved), ['BaseColor'])
  assert.deepEqual(names(result.unmatched), ['Notes', 'Ref'])
  assert.deepEqual(result.duplicates, [])
})

test('resolveTextureSet ignores visibility and handles empty input', () => {
  const invisible = group('BaseColor')
  invisible.visible = false
  const result = resolveTextureSet(snapshot([invisible]), profile)
  assert.equal(result.resolved.BaseColor, invisible)
  assertEmptyResult(resolveTextureSet(snapshot([]), profile))
})

test('resolveTextureSet derives the asset name from fileName', () => {
  const result = resolveTextureSet(snapshot([], 'Rock_Cliff_A.psd'), profile)
  assert.equal(result.assetName, 'Rock_Cliff_A')
})

test('coversDocument requires every document edge to be covered', () => {
  const cases: [LayerGroupInfo['bounds'], boolean][] = [
    [{ left: 0, top: 0, right: 2048, bottom: 2048 }, true],
    [{ left: 0, top: 0, right: 2047, bottom: 2048 }, false],
    [{ left: 1, top: 0, right: 2048, bottom: 2048 }, false],
    [{ left: 0, top: 0, right: 0, bottom: 0 }, false],
    [{ left: -10, top: -10, right: 3000, bottom: 3000 }, true],
  ]
  for (const [bounds, expected] of cases) {
    assert.equal(coversDocument({ ...group('Map'), bounds }, snapshot()), expected)
  }
})
