import assert from 'node:assert/strict'
import test from 'node:test'
import { getBuiltinProfile } from '../../Profile/index.ts'
import type { AppState } from '../../ViewModel/types.ts'
import {
  initialState, withBusy, withExportRoot, withLastExport, withOverrides, withPlan,
  withProfile, withSnapshot, withTab, withToggledIssue, withToggledRule, withValidation,
} from '../state.ts'

function state(): AppState {
  const profile = getBuiltinProfile('UE5_Default')!
  return initialState(profile, [{ id: profile.id, displayName: profile.displayName, builtin: true }])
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
  const preserved = withSnapshot(
    withOverrides(original, { size: { width: 2, height: 2 }, assetName: 'ExportName' }),
    snapshot,
    textureSet,
  )
  assert.deepEqual(preserved.overrides, { size: { width: 2, height: 2 }, assetName: 'ExportName' })
  const cleared = withSnapshot(next, null, null)
  assert.notEqual(cleared.overrides, next.overrides)
  assert.equal(cleared.snapshot, null)
  assert.equal(cleared.textureSet, null)
  assert.equal(cleared.validation, null)
  assert.equal(cleared.plan, null)
  assert.equal(cleared.lastExport, null)
  assert.deepEqual(cleared.overrides, { size: null, assetName: null })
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
  assert.equal(profile.plan, null)
  assert.deepEqual(profile.overrides, { size: null, assetName: null })
  const toggled = withToggledRule(original, 'powerOfTwo')
  assert.equal(toggled.profile.ruleSeverity.powerOfTwo, 'off')
  assert.equal(original.profile.ruleSeverity.powerOfTwo, 'error')
  assert.equal(original.activeTab, 'check')
})

test('all state setters return new state without mutating the input', () => {
  const original = state()
  const before = structuredClone(original)
  const plan = { assetName: 'Doc', rootRelativeDir: 'Textures', items: [], excluded: [], blocked: false }
  const last = { ok: 1, failed: 0, files: ['Doc.png'], failures: [] }
  const results = [
    withPlan(original, plan),
    withOverrides(original, { size: { width: 4, height: 4 }, assetName: 'New' }),
    withTab(original, 'settings'),
    withToggledIssue(original, 'issue'),
    withBusy(original, { label: 'Exporting', done: 1, total: 2 }),
    withExportRoot(original, 'Exports'),
    withLastExport(original, last),
    withProfile(original, getBuiltinProfile('Unity_URP')!),
    withToggledRule(original, 'powerOfTwo'),
    withValidation(original, { issues: [], errorCount: 0, warningCount: 0, infoCount: 0, canExport: true }),
  ]
  for (const result of results) assert.notEqual(result, original)
  assert.deepEqual(original, before)
  assert.deepEqual(withBusy(original, null).busy, null)
  assert.deepEqual(withExportRoot(original, null).exportRootLabel, null)
  assert.deepEqual(withLastExport(original, null).lastExport, null)
  const lastResult = withLastExport(original, last)
  assert.notEqual(lastResult.lastExport?.files, last.files)
  assert.notEqual(lastResult.lastExport?.failures, last.failures)
})
