import assert from 'node:assert/strict'
import test from 'node:test'
import { buildExportPlan, NO_OVERRIDES } from '../index.ts'
import { group, profile, snapshot, textureSet, validation } from './fixtures.ts'

function input(overrides: Partial<Parameters<typeof buildExportPlan>[0]> = {}) {
  return {
    snapshot: snapshot(),
    textureSet: textureSet({ resolved: {
      BaseColor: group('BaseColor', 3),
      Normal: group('Normal', 4),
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

test('default png policy is copied to every item', () => {
  const result = buildExportPlan(input())

  assert.equal(result.items.length, 3)
  for (const item of result.items) {
    assert.match(item.fileName, /\.png$/)
    assert.equal(item.format, 'png')
    assert.equal(item.jpegQuality, 90)
  }
})

test('jpeg policy uses jpg paths and copies quality to every item', () => {
  const p = profile({
    export: { ...profile().export, format: 'jpeg', jpegQuality: 75 },
  })
  const result = buildExportPlan(input({ profile: p }))

  assert.deepEqual(result.items.map((item) => [item.fileName, item.relativePath]), [
    ['Rock_Cliff_A_BC.jpg', 'Textures/Rock_Cliff_A_BC.jpg'],
    ['Rock_Cliff_A_N.jpg', 'Textures/Rock_Cliff_A_N.jpg'],
    ['Rock_Cliff_A_ORM.jpg', 'Textures/Rock_Cliff_A_ORM.jpg'],
  ])
  for (const item of result.items) {
    assert.equal(item.format, 'jpeg')
    assert.equal(item.jpegQuality, 75)
  }
})

test('jpeg output does not match an existing png file', () => {
  const p = profile({ export: { ...profile().export, format: 'jpeg' } })
  const result = buildExportPlan(input({
    profile: p,
    existing: [{ fileName: 'Rock_Cliff_A_BC.png', mtimeMs: 100 }],
  }))

  assert.equal(result.items[0].fileName, 'Rock_Cliff_A_BC.jpg')
  assert.equal(result.items[0].status, 'new')
})

test('overwrite policy keeps existing items and reports all overwrite statuses', () => {
  const olderAndNewer = buildExportPlan(input({
    snapshot: snapshot({ fileModifiedMs: 200 }),
    existing: [
      { fileName: 'Rock_Cliff_A_BC.png', mtimeMs: 100 },
      { fileName: 'Rock_Cliff_A_ORM.png', mtimeMs: 300 },
    ],
  }))
  assert.deepEqual(olderAndNewer.items.map((item) => item.status), [
    'overwriteOlder', 'new', 'overwriteNewer',
  ])

  const unknown = buildExportPlan(input({
    existing: [{ fileName: 'Rock_Cliff_A_BC.png', mtimeMs: 100 }],
  }))
  assert.equal(unknown.items[0].status, 'overwriteUnknown')
  assert.equal(unknown.items.length, 3)
  assert.deepEqual(unknown.excluded, [])
})

test('skip policy excludes only the output whose existing file is found', () => {
  const p = profile({ export: { ...profile().export, overwritePolicy: 'skip' } })
  const result = buildExportPlan(input({
    profile: p,
    existing: [{ fileName: 'Rock_Cliff_A_BC.png', mtimeMs: 100 }],
  }))

  assert.deepEqual(result.items.map((item) => item.outputKey), ['Normal', 'ORM'])
  assert.deepEqual(result.excluded, [{
    outputKey: 'BaseColor', reason: 'Existing file skipped: Rock_Cliff_A_BC.png',
  }])
})

test('skip policy keeps every output when no existing file is found', () => {
  const p = profile({ export: { ...profile().export, overwritePolicy: 'skip' } })
  const result = buildExportPlan(input({ profile: p }))

  assert.equal(result.items.length, 3)
  assert.deepEqual(result.items.map((item) => item.status), ['new', 'new', 'new'])
  assert.deepEqual(result.excluded, [])
})

test('missing source exclusion takes priority over skip exclusion', () => {
  const p = profile({ export: { ...profile().export, overwritePolicy: 'skip' } })
  const result = buildExportPlan(input({
    profile: p,
    textureSet: textureSet({ resolved: {
      Normal: group('Normal', 4), AO: group('AO', 5), Roughness: group('Roughness', 6),
    } }),
    existing: [{ fileName: 'Rock_Cliff_A_BC.png', mtimeMs: 100 }],
  }))

  assert.deepEqual(result.excluded, [{
    outputKey: 'BaseColor', reason: 'Missing resolved map: BaseColor',
  }])
  assert.deepEqual(result.items.map((item) => item.outputKey), ['Normal', 'ORM'])
})

test('skip policy excludes all existing outputs and does not change blocked policy', () => {
  const p = profile({ export: { ...profile().export, overwritePolicy: 'skip' } })
  const existing = [
    { fileName: 'Rock_Cliff_A_BC.png', mtimeMs: 100 },
    { fileName: 'Rock_Cliff_A_N.png', mtimeMs: 100 },
    { fileName: 'Rock_Cliff_A_ORM.png', mtimeMs: 100 },
  ]
  const allowed = buildExportPlan(input({ profile: p, existing }))
  assert.equal(allowed.items.length, 0)
  assert.deepEqual(allowed.excluded.map((item) => item.outputKey), ['BaseColor', 'Normal', 'ORM'])
  assert.equal(allowed.blocked, false)

  const blocked = buildExportPlan(input({ profile: p, existing, validation: validation(false) }))
  assert.equal(blocked.items.length, 0)
  assert.equal(blocked.excluded.length, 3)
  assert.equal(blocked.blocked, true)
})
