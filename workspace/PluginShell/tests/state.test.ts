import assert from 'node:assert/strict'
import test from 'node:test'
import { getBuiltinProfile } from '../../Profile/index.ts'
import type { AppState } from '../../ViewModel/types.ts'
import {
  initialState, withOverrides, withPlan, withProfile, withSnapshot, withTab,
  withToggledIssue, withToggledRule, withValidation,
} from '../state.ts'

function state(): AppState {
  const profile = getBuiltinProfile('UE5_Default')!
  return initialState(profile, [{ id: profile.id, displayName: profile.displayName }])
}

test('state transitions reset dependent data and preserve input', () => {
  const original = state()
  const snapshot = { documentId: 1, fileName: null, filePath: null, title: 'Doc', fileModifiedMs: null, width: 1, height: 1, bitsPerChannel: 8 as const, colorMode: 'RGB' as const, alphaChannelNames: [], topLevelGroups: [] }
  const textureSet = { assetName: 'Doc', resolved: {}, unmatched: [], duplicates: [] }
  const validation = { issues: [], errorCount: 0, warningCount: 0, infoCount: 0, canExport: true }
  const next = withPlan(withValidation(withSnapshot(original, snapshot, textureSet), validation), { assetName: 'Doc', rootRelativeDir: '', items: [], excluded: [], blocked: false })
  assert.notEqual(next, original)
  assert.equal(next.snapshot, snapshot)
  assert.equal(next.textureSet, textureSet)
  assert.notEqual(withSnapshot(next, null, null).overrides, next.overrides)
  assert.equal(withSnapshot(next, null, null).snapshot, null)
  assert.equal(withValidation(next, validation).plan, null)
  assert.equal(withOverrides(next, { size: { width: 2, height: 2 }, assetName: 'x' }).plan, null)
})

test('tab, issue, profile, and rule transitions are immutable', () => {
  const original = state()
  const tab = withTab(original, 'export')
  const issue = withToggledIssue(tab, 'a')
  assert.deepEqual(issue.expandedIssueIds, ['a'])
  assert.deepEqual(withToggledIssue(issue, 'a').expandedIssueIds, [])
  const profile = withProfile(original, getBuiltinProfile('Unity_URP')!)
  assert.equal(profile.validation, null)
  const toggled = withToggledRule(original, 'powerOfTwo')
  assert.equal(toggled.profile.enabledRules.powerOfTwo, false)
  assert.equal(original.profile.enabledRules.powerOfTwo, true)
  assert.equal(original.activeTab, 'check')
})
