import assert from 'node:assert/strict'
import test from 'node:test'
import { ALL_RULES, validate } from '../index.ts'
import { allRules, group, profile, snapshot, textureSet } from './fixtures.ts'

test('ALL_RULES has the required execution order', () => {
  assert.deepEqual(ALL_RULES.map(({ id }) => id), [
    'resolution', 'powerOfTwo', 'documentFormat', 'requiredMaps',
    'assetNaming', 'layerNaming', 'outputAlpha', 'documentAlphaChannels',
  ])
})

test('validate skips off rules and aggregates severity counts', () => {
  const result = validate({
    snapshot: snapshot({ width: 1800, height: 2048 }),
    textureSet: textureSet(),
    profile: profile({ ruleSeverity: { ...allRules('error'), powerOfTwo: 'off' } }),
  })
  assert.equal(result.issues.some((issue) => issue.ruleId === 'powerOfTwo'), false)
  assert.equal(result.errorCount, 5)
  assert.equal(result.canExport, true)

  const empty = validate({
    snapshot: snapshot({ width: 1800, height: 2048 }),
    textureSet: textureSet(),
    profile: profile({ ruleSeverity: allRules('off') }),
  })
  assert.deepEqual(empty, {
    issues: [], errorCount: 0, warningCount: 0, infoCount: 0, canExport: true,
  })
})

test('validate preserves rule order and separates blocking from severity', () => {
  const result = validate({
    snapshot: snapshot({ width: 32, height: 1800, colorMode: 'CMYK', bitsPerChannel: 16 }),
    textureSet: textureSet({
      assetName: 'rock_cliff_a',
      resolved: { Roughness: group('rough', 3) },
      unmatched: [group('Notes', 7)],
    }),
    profile: profile(),
  })
  const ruleIndexes = result.issues.map((issue) => ALL_RULES.findIndex((rule) => rule.id === issue.ruleId))
  assert.deepEqual(ruleIndexes, [...ruleIndexes].sort((a, b) => a - b))
  assert.equal(result.canExport, false)
  assert.ok(result.errorCount > 0)
  assert.ok(result.warningCount > 0)
  assert.ok(result.infoCount > 0)
  assert.equal(new Set(result.issues.map((issue) => issue.id)).size, result.issues.length)
})

test('an error that does not block export still permits export', () => {
  const result = validate({
    snapshot: snapshot(),
    textureSet: textureSet({ duplicates: [{ kind: 'AO', groups: [group('AO', 1), group('ao', 2)] }] }),
    profile: profile({ ruleSeverity: {
      ...allRules('off'), layerNaming: 'error',
    } }),
  })
  assert.equal(result.errorCount, 1)
  assert.equal(result.canExport, true)
})

test('a clean document has no issues and can export', () => {
  const result = validate({
    snapshot: snapshot(),
    textureSet: textureSet({
      resolved: {
        BaseColor: group('BaseColor'), Normal: group('Normal', 2), Roughness: group('Roughness', 3),
        Metallic: group('Metallic', 4), AO: group('AO', 5),
      },
    }),
    profile: profile(),
  })
  assert.deepEqual(result, {
    issues: [], errorCount: 0, warningCount: 0, infoCount: 0, canExport: true,
  })
})
