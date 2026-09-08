import assert from 'node:assert/strict'
import test from 'node:test'
import { getBuiltinProfile } from '../../Profile/index.ts'
import { FakePhotoshop, type PhotoshopPort } from '../../PhotoshopPort/index.ts'
import type { ExportItem, ExportPlan } from '../../ExportPlan/index.ts'
import type { AppState } from '../../ViewModel/types.ts'
import type { ActionContext } from '../actions.ts'
import { applyAction } from '../actions.ts'

const profile = getBuiltinProfile('UE5_Default')!
const snapshot = {
  documentId: 1, fileName: null, filePath: null, title: 'Doc', fileModifiedMs: null,
  width: 1, height: 1, bitsPerChannel: 8 as const, colorMode: 'RGB' as const,
  alphaChannelNames: [], topLevelGroups: [],
}
const textureSet = { assetName: 'Doc', resolved: {}, unmatched: [], duplicates: [] }
const validation = { issues: [], errorCount: 0, warningCount: 0, infoCount: 0, canExport: true }

function item(): ExportItem {
  return {
    outputKey: 'BaseColor', fileName: 'Doc.png', relativePath: 'Textures/Doc.png',
    width: 1, height: 1, source: { kind: 'map', map: 'BaseColor', groupId: 1 },
    colorSpace: 'sRGB', embedProfile: true, resizedFrom: null, status: 'new', substituted: [],
  }
}

function plan(): ExportPlan {
  return { assetName: 'Doc', rootRelativeDir: 'Textures', items: [item()], excluded: [], blocked: false }
}

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    activeTab: 'check', profile, availableProfiles: [], snapshot, textureSet, validation,
    plan: null, overrides: { size: null, assetName: null }, expandedIssueIds: [],
    exportRootLabel: 'Exports', busy: null, lastExport: null, ...overrides,
  }
}

function context(port: PhotoshopPort, overrides: Partial<{
  confirm: (message: string) => Promise<boolean>
  pick: () => Promise<string | null>
}> = {}): ActionContext & { notices: string[]; progress: NonNullable<AppState['busy']>[] } {
  const notices: string[] = []
  const progress: NonNullable<AppState['busy']>[] = []
  return {
    port,
    confirmDestructive: overrides.confirm ?? (async () => true),
    notify: (message) => notices.push(message),
    pickExportRoot: overrides.pick ?? (async () => 'Picked'),
    clearExportRoot: () => undefined,
    reportProgress: (busy) => { if (busy !== null) progress.push(busy) },
    profileById: () => null,
    notices,
    progress,
  }
}

test('state-only actions do not call Photoshop and select a profile', async () => {
  const fake = new FakePhotoshop()
  const ctx = context(fake)
  const tab = await applyAction(makeState(), { type: 'selectTab', tab: 'export' }, ctx)
  assert.equal(tab.activeTab, 'export')
  const selected = await applyAction(makeState(), { type: 'selectProfile', profileId: 'Unity_URP' }, {
    ...ctx, profileById: () => getBuiltinProfile('Unity_URP')!,
  })
  assert.equal(selected.profile.id, 'Unity_URP')
  await applyAction(makeState(), { type: 'toggleIssue', issueId: 'x' }, ctx)
  await applyAction(makeState(), { type: 'toggleRule', ruleId: 'powerOfTwo' }, ctx)
  assert.equal(fake.calls.length, 0)
})

test('validate refreshes the document and constructs a plan', async () => {
  const fake = new FakePhotoshop({ snapshot })
  const next = await applyAction(makeState({ snapshot: null, textureSet: null, validation: null }), { type: 'validate' }, context(fake))
  assert.equal(fake.calls[0].method, 'getDocumentSnapshot')
  assert.notEqual(next.snapshot, null)
  assert.notEqual(next.textureSet, null)
  assert.notEqual(next.validation, null)
  assert.notEqual(next.plan, null)
})

test('validate with no document notifies and clears document state', async () => {
  const fake = new FakePhotoshop()
  const ctx = context(fake)
  const next = await applyAction(makeState(), { type: 'validate' }, ctx)
  assert.equal(next.snapshot, null)
  assert.equal(next.plan, null)
  assert.equal(ctx.notices.length, 1)
})

test('safe and selected fixes obey destructive confirmation', async () => {
  const safeState = makeState({ validation: {
    issues: [{ id: 'safe', ruleId: 'assetNaming', severity: 'error', title: '', detail: '', target: null, blocksExport: true,
      fixes: [{ kind: 'exportRename', label: 'rename', to: 'New' }] }], errorCount: 1, warningCount: 0, infoCount: 0, canExport: false,
  } })
  const fake = new FakePhotoshop()
  const safe = await applyAction(safeState, { type: 'fixSafe' }, context(fake))
  assert.equal(safe.overrides.assetName, 'New')
  assert.equal(fake.calls.length, 0)

  const destructive = { kind: 'renameLayerGroup' as const, label: 'rename layer', groupId: 1, to: 'BaseColor' }
  const issueState = makeState({ validation: { ...validation, issues: [{ id: 'issue', ruleId: 'layerNaming', severity: 'warning', title: '', detail: '', target: null, blocksExport: false, fixes: [destructive] }] } })
  const denied = await applyAction(issueState, { type: 'applyFix', issueId: 'issue', fixIndex: 0 }, context(fake, { confirm: async () => false }))
  assert.equal(fake.mutations.length, 0)
  assert.equal(denied.plan, issueState.plan)
  await applyAction(issueState, { type: 'applyFix', issueId: 'issue', fixIndex: 0 }, context(fake, { confirm: async () => true }))
  assert.equal(fake.mutations.length, 1)
})

test('runExport reports progress, counts failures, and clears expired roots', async () => {
  const fake = new FakePhotoshop({ pixels: { 1: { width: 1, height: 1, components: 1, data: new Uint8Array([12]) } } })
  const ctx = context(fake)
  const next = await applyAction(makeState({ plan: plan() }), { type: 'runExport' }, ctx)
  assert.deepEqual(next.lastExport, { ok: 1, failed: 0, files: ['Textures/Doc.png'] })
  assert.equal(next.busy, null)
  assert.equal(ctx.progress.length, 1)

  const expired = new FakePhotoshop({ pixels: { 1: { width: 1, height: 1, components: 1, data: new Uint8Array([12]) } } })
  expired.writeFile = async () => { throw new Error('ExportRootExpired: token') }
  let cleared = 0
  const expiredContext = context(expired)
  expiredContext.clearExportRoot = () => { cleared += 1 }
  const expiredState = await applyAction(makeState({ plan: plan() }), { type: 'runExport' }, expiredContext)
  assert.equal(cleared, 1)
  assert.equal(expiredState.exportRootLabel, null)
  assert.ok(expiredContext.notices.some((message) => message.includes('again')))
})
