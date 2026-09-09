import assert from 'node:assert/strict'
import test from 'node:test'
import { validate } from '../engine.ts'
import { documentFormatRule } from '../rules/documentFormat.ts'
import { resolutionRule } from '../rules/resolution.ts'
import { allRules, profile, snapshot, textureSet } from './fixtures.ts'

function input(
  snapshotOverrides: Parameters<typeof snapshot>[0] = {},
  profileOverrides: Parameters<typeof profile>[0] = {},
) {
  return {
    snapshot: snapshot(snapshotOverrides),
    textureSet: textureSet(),
    profile: profile(profileOverrides),
  }
}

function ruleSeverity(ruleId: keyof ReturnType<typeof allRules>, severity: ReturnType<typeof allRules>[keyof ReturnType<typeof allRules>]) {
  return { ...allRules('off'), [ruleId]: severity }
}

test('all rules off produces no issues and permits export', () => {
  assert.deepEqual(validate(input({}, { ruleSeverity: allRules('off') })), {
    issues: [], errorCount: 0, warningCount: 0, infoCount: 0, canExport: true,
  })
})

test('resolution off suppresses resolution issues independently', () => {
  const result = validate(input({ width: 1800, height: 2048 }, {
    ruleSeverity: { ...allRules('error'), resolution: 'off' },
  }))
  assert.deepEqual(result.issues.filter((issue) => issue.ruleId === 'resolution'), [])
})

test('warning policy demotes blocking resolution minimum issues', () => {
  const result = validate(input({ width: 32, height: 32 }, {
    ruleSeverity: ruleSeverity('resolution', 'warning'),
  }))
  assert.equal(result.issues.length, 1)
  assertIssue(result.issues[0], {
    id: 'resolution:min', severity: 'warning', blocksExport: false,
  })
  assert.equal(result.canExport, true)
})

test('error policy preserves blocking resolution minimum issues', () => {
  const result = validate(input({ width: 32, height: 32 }, {
    ruleSeverity: ruleSeverity('resolution', 'error'),
  }))
  assertIssue(result.issues[0], { id: 'resolution:min', severity: 'error', blocksExport: true })
  assert.equal(result.canExport, false)
})

test('warning policy demotes document format errors but preserves info issues', () => {
  const format = validate(input({ colorMode: 'CMYK' }, {
    ruleSeverity: ruleSeverity('documentFormat', 'warning'),
  }))
  assertIssue(format.issues[0], {
    id: 'documentFormat:colorMode', severity: 'warning', blocksExport: false,
  })

  const naming = validate({
    ...input(),
    textureSet: textureSet({ unmatched: [{
      id: 9, name: 'Notes', visible: true,
      bounds: { left: 0, top: 0, right: 1, bottom: 1 },
    }] }),
    profile: profile({ ruleSeverity: ruleSeverity('layerNaming', 'warning') }),
  })
  assertIssue(naming.issues[0], { id: 'layerNaming:group:9', severity: 'info', blocksExport: false })
})

test('counts use severities after rule policy demotion', () => {
  const result = validate(input({ width: 32, height: 32, colorMode: 'CMYK' }, {
    ruleSeverity: { ...allRules('off'), resolution: 'warning', documentFormat: 'warning' },
  }))
  assert.equal(result.errorCount, 0)
  assert.equal(result.warningCount, 2)
  assert.equal(result.canExport, true)
})

test('allowed resolution accepts null and listed square sizes', () => {
  assert.deepEqual(resolutionRule(input({ width: 1000, height: 1000 })), [])
  assert.deepEqual(resolutionRule(input({ width: 1024, height: 1024 }, {
    allowedSizes: [256, 512, 1024],
  })), [])
})

test('allowed resolution rounds each edge down independently', () => {
  const allowedSizes = [256, 512, 1024]
  const makeIssues = (width: number, height: number) => resolutionRule(input(
    { width, height }, { allowedSizes },
  ))

  const square = makeIssues(1000, 1000)[0]
  assertIssue(square, { id: 'resolution:allowed', severity: 'warning', blocksExport: false })
  assert.deepEqual(square.fixes[0], {
    kind: 'exportResize', label: '許可解像度へ丸めて書き出す', to: { width: 512, height: 512 },
  })

  const rectangle = makeIssues(1024, 700)[0]
  assert.deepEqual(rectangle.fixes[0], {
    kind: 'exportResize', label: '許可解像度へ丸めて書き出す', to: { width: 1024, height: 512 },
  })

  const belowMinimum = makeIssues(100, 100)[0]
  assert.deepEqual(belowMinimum.fixes[0], {
    kind: 'exportResize', label: '許可解像度へ丸めて書き出す', to: { width: 256, height: 256 },
  })
})

test('maximum and allowed resolution issues are returned in max then allowed order', () => {
  const issues = resolutionRule(input({ width: 1000, height: 1000 }, {
    maxSize: 512, allowedSizes: [256, 512, 1024],
  }))
  assert.deepEqual(issues.map((issue) => issue.id), ['resolution:max', 'resolution:allowed'])
})

test('empty allowed sizes block export with one manual fix', () => {
  const issue = resolutionRule(input({ width: 1000, height: 1000 }, { allowedSizes: [] }))[0]
  assertIssue(issue, { id: 'resolution:allowed', severity: 'error', blocksExport: true })
  assert.deepEqual(issue.fixes, [{
    kind: 'manual', label: 'プロファイルを確認',
    instruction: 'プロファイルの許可解像度が空です。プロファイルを確認してください。',
  }])
})

test('square policy reports only non-square documents with a manual fix', () => {
  assert.deepEqual(resolutionRule(input({ width: 1024, height: 512 }, { requireSquare: false })), [])
  assert.deepEqual(resolutionRule(input({ width: 1024, height: 1024 }, { requireSquare: true })), [])
  const issue = resolutionRule(input({ width: 1024, height: 512 }, { requireSquare: true }))[0]
  assertIssue(issue, { id: 'resolution:square', severity: 'error', blocksExport: true, target: 'square' })
  assert.equal(issue.fixes[0].kind, 'manual')
  if (issue.fixes[0].kind === 'manual') assert.match(issue.fixes[0].instruction, /1024.*512/)
})

test('bit depth follows the profile expectation and reports both values', () => {
  assertIssue(documentFormatRule(input({ bitsPerChannel: 16 }) )[0], {
    id: 'documentFormat:bitDepth', severity: 'warning', blocksExport: false,
  })
  assert.deepEqual(documentFormatRule(input({ bitsPerChannel: 16 }, { bitsPerChannel: 16 })), [])
  const issue = documentFormatRule(input({ bitsPerChannel: 8 }, { bitsPerChannel: 16 }))[0]
  assertIssue(issue, { id: 'documentFormat:bitDepth' })
  assert.match(issue.detail, /8.*16/)
})

function assertIssue(issue: unknown, expected: Record<string, unknown>) {
  assert.ok(issue && typeof issue === 'object')
  for (const [key, value] of Object.entries(expected)) {
    assert.equal((issue as Record<string, unknown>)[key], value)
  }
  return issue as {
    fixes: Array<{ kind: string; label?: string; to?: unknown; instruction?: string }>
    detail: string
  }
}
