import assert from 'node:assert/strict'
import test from 'node:test'
import {
  TemplateError,
  checkAssetName,
  expandTemplate,
  suggestAssetName,
  templateTokens,
} from '../index.ts'

const assetPattern = '{Category}_{Name}_{Variant}'

test('expandTemplate replaces defined placeholders, including repeats and empty values', () => {
  assert.equal(expandTemplate('{Asset}_BC', { Asset: 'Rock' }), 'Rock_BC')
  assert.equal(expandTemplate('{A}{B}', { A: 'x', B: 'y' }), 'xy')
  assert.equal(expandTemplate('plain', {}), 'plain')
  assert.equal(expandTemplate('{Asset}_{Asset}', { Asset: 'x' }), 'x_x')
  assert.equal(expandTemplate('{Asset}', { Asset: '', Other: 'y' }), '')
})

test('expandTemplate rejects undefined variables and malformed braces', () => {
  assert.throws(() => expandTemplate('{Asset}', {}), TemplateError)
  assert.throws(() => expandTemplate('{Asset', { Asset: 'x' }), TemplateError)
  assert.throws(() => expandTemplate('Asset}', {}), TemplateError)
})

test('templateTokens returns unique placeholders in appearance order', () => {
  assert.deepEqual(templateTokens('{Category}_{Name}_{Variant}'), [
    'Category', 'Name', 'Variant',
  ])
  assert.deepEqual(templateTokens('{A}_{A}_{B}'), ['A', 'B'])
  assert.deepEqual(templateTokens('plain'), [])
  assert.throws(() => templateTokens('{A'), TemplateError)
})

test('suggestAssetName reports incomplete normalized names', () => {
  assert.deepEqual(suggestAssetName('Test_Hoge_hoge', assetPattern), {
    kind: 'incomplete', partial: 'Hoge_Hoge', missingTokens: ['Category'],
  })
  assert.deepEqual(suggestAssetName('Rock_v2_A', assetPattern), {
    kind: 'incomplete', partial: 'Rock_A', missingTokens: ['Name'],
  })
  assert.deepEqual(suggestAssetName('copy_test_Hoge', assetPattern), {
    kind: 'incomplete', partial: 'Hoge', missingTokens: ['Category', 'Name'],
  })
  assert.deepEqual(suggestAssetName('rock cliff final02', assetPattern), {
    kind: 'incomplete', partial: 'Rock_Cliff', missingTokens: ['Variant'],
  })
  assert.deepEqual(suggestAssetName('rock', assetPattern), {
    kind: 'incomplete', partial: 'Rock', missingTokens: ['Name', 'Variant'],
  })
  assert.deepEqual(suggestAssetName('final', assetPattern), {
    kind: 'incomplete', partial: 'Final', missingTokens: ['Name', 'Variant'],
  })
  assert.deepEqual(suggestAssetName('', assetPattern), {
    kind: 'incomplete', partial: '', missingTokens: ['Category', 'Name', 'Variant'],
  })
  assert.deepEqual(suggestAssetName('Test_v2_Hoge_Hoge', assetPattern), {
    kind: 'incomplete', partial: 'Hoge_Hoge', missingTokens: ['Variant'],
  })
})

test('suggestAssetName normalizes separators, case, and surplus tokens', () => {
  assert.deepEqual(suggestAssetName('Rock_Cliff_A', assetPattern), {
    kind: 'confident', name: 'Rock_Cliff_A',
  })
  assert.deepEqual(suggestAssetName('rock-cliff-a', assetPattern), {
    kind: 'confident', name: 'Rock_Cliff_A',
  })
  assert.deepEqual(suggestAssetName('Rock  Cliff  A', assetPattern), {
    kind: 'confident', name: 'Rock_Cliff_A',
  })
  assert.deepEqual(suggestAssetName('Rock_Cliff_A_v2', assetPattern), {
    kind: 'confident', name: 'Rock_Cliff_A',
  })
  assert.deepEqual(suggestAssetName('Rock_Cliff_A_B_C', assetPattern), {
    kind: 'confident', name: 'Rock_Cliff_A_B_C',
  })
  assert.deepEqual(suggestAssetName('rock@cliff#a', assetPattern), {
    kind: 'incomplete', partial: 'Rockcliffa',
    missingTokens: ['Name', 'Variant'],
  })
  assert.deepEqual(suggestAssetName('__rock__cliff__a__', assetPattern), {
    kind: 'confident', name: 'Rock_Cliff_A',
  })
  assert.deepEqual(suggestAssetName('AO_Mask_A', assetPattern), {
    kind: 'confident', name: 'AO_Mask_A',
  })
  assert.deepEqual(suggestAssetName('Test_Hoge_Hoge_Extra', assetPattern), {
    kind: 'confident', name: 'Hoge_Hoge_Extra',
  })
})

test('suggestAssetName maps removed positions for duplicate pattern tokens', () => {
  assert.deepEqual(suggestAssetName('test_Hoge', '{A}_{A}_{B}'), {
    kind: 'incomplete', partial: 'Hoge', missingTokens: ['A'],
  })
})

test('suggestAssetName supports one-token patterns', () => {
  assert.deepEqual(suggestAssetName('rock cliff', '{Asset}'), {
    kind: 'confident', name: 'Rock_Cliff',
  })
})

test('checkAssetName reports problems in contract order', () => {
  assert.deepEqual(checkAssetName('Rock_Cliff_A', assetPattern), [])
  assert.deepEqual(checkAssetName('rock cliff final02', assetPattern), [
    'illegalChar', 'case', 'tokenCount', 'workingSuffix',
  ])
  assert.deepEqual(checkAssetName('Rock_Cliff', assetPattern), ['tokenCount'])
  assert.deepEqual(checkAssetName('rock_cliff_a', assetPattern), ['case'])
  assert.deepEqual(checkAssetName('Rock_Cliff_A_v2', assetPattern), [
    'case', 'tokenCount', 'workingSuffix',
  ])
  assert.deepEqual(checkAssetName('Rock-Cliff-A', assetPattern), [
    'illegalChar', 'tokenCount',
  ])
  assert.deepEqual(checkAssetName('', assetPattern), ['tokenCount'])
  assert.deepEqual(checkAssetName('Test_Hoge_hoge', assetPattern), [
    'case', 'workingSuffix',
  ])
})
