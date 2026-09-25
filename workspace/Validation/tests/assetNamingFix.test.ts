import assert from 'node:assert/strict'
import test from 'node:test'
import { assetNamingRule } from '../rules/assetNaming.ts'
import { profile, snapshot, textureSet } from './fixtures.ts'

const valid = { snapshot: snapshot(), profile: profile() }

function fixesFor(assetName: string) {
  return assetNamingRule({
    ...valid,
    textureSet: textureSet({ assetName }),
  })[0]?.fixes ?? []
}

test('asset naming offers export rename only when the suggestion passes the rule', () => {
  assert.deepEqual(assetNamingRule({
    ...valid,
    textureSet: textureSet({ assetName: 'Rock_Cliff_A' }),
  }), [])
  assert.deepEqual(fixesFor('rock_cliff_a'), [{
    kind: 'exportRename', label: '推奨名で書き出す', to: 'Rock_Cliff_A',
  }])
  assert.deepEqual(fixesFor('rock-cliff-a'), [{
    kind: 'exportRename', label: '推奨名で書き出す', to: 'Rock_Cliff_A',
  }])
  assert.deepEqual(fixesFor('Rock_Cliff_A_v2'), [{
    kind: 'exportRename', label: '推奨名で書き出す', to: 'Rock_Cliff_A',
  }])
})

test('asset naming uses manual fixes when confident suggestions remain invalid', () => {
  const instruction = '推奨名を自動生成できません。命名規則「{Category}_{Name}_{Variant}」に合わせてアセット名を修正してください。'
  for (const assetName of ['Rock_Cliff_A_B_C', 'Rock_Cliff_A_Extra']) {
    assert.deepEqual(fixesFor(assetName), [{
      kind: 'manual', label: 'アセット名を手動で修正', instruction,
    }])
  }
})

test('asset naming keeps incomplete names manual and reports token problems', () => {
  const incomplete = fixesFor('rock cliff final02')
  assert.equal(incomplete[0]?.kind, 'manual')
  if (incomplete[0]?.kind === 'manual') assert.match(incomplete[0].instruction, /Variant/)

  const short = fixesFor('rock')
  assert.equal(short[0]?.kind, 'manual')
  if (short[0]?.kind === 'manual') assert.match(short[0].instruction, /Name, Variant/)

  for (const assetName of [
    'rock cliff final02', 'rock', 'Rock_Cliff_A_B_C', 'Rock_Cliff_A_Extra',
  ]) {
    const issue = assetNamingRule({
      ...valid,
      textureSet: textureSet({ assetName }),
    })[0]
    assert.ok(issue)
    assert.match(issue.detail, /tokenCount/)
    assert.equal(issue.fixes.some((fix) => fix.kind === 'exportRename'), false)
  }
})
