import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCheckView } from '../check.ts'
import { RULE_LABELS } from '../ruleLabels.ts'
import type { RuleId } from '../../Profile/types.ts'
import { state } from './fixtures.ts'

const ruleIds = Object.keys(RULE_LABELS) as RuleId[]

test('buildCheckView exposes rule labels and export blocking flags for every rule', () => {
  const view = buildCheckView(state({
    validation: {
      issues: ruleIds.map((ruleId) => ({
        id: `issue-${ruleId}`,
        ruleId,
        severity: 'warning' as const,
        title: ruleId,
        detail: '詳細',
        target: null,
        blocksExport: ruleId === 'resolution',
        fixes: [],
      })),
      errorCount: 0,
      warningCount: ruleIds.length,
      infoCount: 0,
      canExport: false,
    },
  }))

  assert.deepEqual(view.issues.map(({ ruleLabel, blocksExport }) => ({ ruleLabel, blocksExport })), [
    ...ruleIds.map((ruleId) => ({ ruleLabel: RULE_LABELS[ruleId], blocksExport: ruleId === 'resolution' })),
  ])
  assert.equal(view.issues.find((issue) => issue.ruleLabel === 'レイヤー名')?.blocksExport, false)
  assert.equal(view.issues.find((issue) => issue.ruleLabel === '解像度')?.blocksExport, true)
})

test('buildCheckView falls back to an unknown rule id and keeps empty snapshots empty', () => {
  const unknown = buildCheckView(state({
    validation: {
      issues: [{
        id: 'unknown', ruleId: 'alpha' as never, severity: 'warning', title: '未知', detail: '詳細',
        target: null, blocksExport: true, fixes: [],
      }],
      errorCount: 0, warningCount: 1, infoCount: 0, canExport: true,
    },
  }))
  assert.equal(unknown.issues[0].ruleLabel, 'alpha')
  assert.equal(unknown.issues[0].blocksExport, true)

  const empty = buildCheckView(state({ snapshot: null, validation: unknownValidation() }))
  assert.deepEqual(empty.issues, [])
})

function unknownValidation() {
  return {
    issues: [{
      id: 'issue', ruleId: 'resolution' as const, severity: 'error' as const,
      title: '解像度', detail: '詳細', target: null, blocksExport: true, fixes: [],
    }],
    errorCount: 1,
    warningCount: 0,
    infoCount: 0,
    canExport: false,
  }
}
