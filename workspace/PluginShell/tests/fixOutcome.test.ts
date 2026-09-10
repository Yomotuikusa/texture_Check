import assert from 'node:assert/strict'
import test from 'node:test'
import { getBuiltinProfile } from '../../Profile/index.ts'
import { FakePhotoshop, type PhotoshopPort } from '../../PhotoshopPort/index.ts'
import type { FixProposal } from '../../Validation/index.ts'
import type { AppState } from '../../ViewModel/types.ts'
import type { ActionContext } from '../actions.ts'
import { applyAction } from '../actions.ts'

const profile = getBuiltinProfile('UE5_Default')!
const snapshot = {
  documentId: 1, fileName: null, filePath: null, title: 'Doc', fileModifiedMs: null,
  width: 1, height: 1, bitsPerChannel: 8 as const, colorMode: 'RGB' as const,
  alphaChannelNames: [],
  topLevelGroups: [{ id: 1, name: 'Wrong', visible: true,
    bounds: { left: 0, top: 0, right: 1, bottom: 1 } }],
}

function makeState(fixes: FixProposal[] = [], overrides: Partial<AppState> = {}): AppState {
  return {
    activeTab: 'check', profile, availableProfiles: [], snapshot, textureSet: null,
    validation: fixes.length === 0 ? { issues: [], errorCount: 0, warningCount: 0, infoCount: 0, canExport: true } : {
      issues: [{ id: 'issue', ruleId: 'layerNaming', severity: 'warning', title: '', detail: '',
        target: null, blocksExport: false, fixes }],
      errorCount: 0, warningCount: 1, infoCount: 0, canExport: true,
    },
    plan: null, overrides: { size: null, assetName: null }, expandedIssueIds: [],
    exportRootLabel: 'Exports', busy: null, lastExport: null,
    draft: null, draftOriginalId: null, draftErrors: [], ...overrides,
  }
}

function context(port: PhotoshopPort, confirm = true): ActionContext & { notices: string[] } {
  const notices: string[] = []
  let storedProfiles = [] as import('../../Profile/types.ts').Profile[]
  return {
    port,
    confirmDestructive: async () => confirm,
    notify: (message) => notices.push(message),
    pickExportRoot: async () => null,
    clearExportRoot: () => undefined,
    reportProgress: () => undefined,
    profileById: () => null,
    profiles: {
      list: () => [...storedProfiles],
      save: (profiles) => { storedProfiles = [...profiles] },
      saveActiveId: () => undefined,
    },
    pickProfileJson: async () => null,
    saveProfileJson: async () => true,
    notices,
  }
}

function selected(fix: FixProposal, ctx: ActionContext): Promise<AppState> {
  return applyAction(makeState([fix]), { type: 'applyFix', issueId: 'issue', fixIndex: 0 }, ctx)
}

test('selected export fixes update overrides without revalidation', async () => {
  const resize = { kind: 'exportResize' as const, label: 'resize', to: { width: 2, height: 3 } }
  const rename = { kind: 'exportRename' as const, label: 'rename', to: 'New' }
  const fake = new FakePhotoshop()
  const ctx = context(fake)
  const resized = await selected(resize, ctx)
  const renamed = await selected(rename, ctx)
  assert.deepEqual(resized.overrides.size, { width: 2, height: 3 })
  assert.equal(renamed.overrides.assetName, 'New')
  assert.equal(ctx.notices.length, 0)
  assert.equal(fake.calls.some((call) => call.method === 'getDocumentSnapshot'), false)
})

test('successful document fixes revalidate, including createLayerGroup', async () => {
  const rename = { kind: 'renameLayerGroup' as const, label: 'rename layer', groupId: 1, to: 'BaseColor' }
  const fake = new FakePhotoshop({ snapshot })
  const ctx = context(fake)
  const renamed = await selected(rename, ctx)
  assert.equal(fake.mutations.length, 1)
  assert.equal(fake.calls.filter((call) => call.method === 'getDocumentSnapshot').length, 1)
  assert.notEqual(renamed.validation, null)
  assert.deepEqual(ctx.notices, [])

  const create = { kind: 'createLayerGroup' as const, label: 'create group', groupName: 'AO' }
  const createFake = new FakePhotoshop({ snapshot })
  const created = await selected(create, context(createFake))
  assert.equal(createFake.mutations.length, 1)
  assert.equal(createFake.calls.filter((call) => call.method === 'getDocumentSnapshot').length, 1)
  assert.notEqual(created.validation, null)
})

test('failed fixes notify once and do not revalidate', async () => {
  const fix = { kind: 'renameLayerGroup' as const, label: 'rename layer', groupId: 1, to: 'BaseColor' }
  const fake = new FakePhotoshop({ failOn: ['renameLayerGroup'] })
  const ctx = context(fake)
  const next = await selected(fix, ctx)
  assert.deepEqual(ctx.notices, ['修正に失敗しました: rename layer: FakePhotoshop configured to fail on renameLayerGroup'])
  assert.equal(fake.calls.some((call) => call.method === 'getDocumentSnapshot'), false)
  assert.deepEqual(next.overrides, makeState().overrides)
})

test('a revalidation read failure preserves applied overrides and reports the read error', async () => {
  const fix = { kind: 'renameLayerGroup' as const, label: 'rename layer', groupId: 1, to: 'BaseColor' }
  const fake = new FakePhotoshop({ snapshot, failOn: ['getDocumentSnapshot'] })
  const ctx = context(fake)
  const retried = await selected(fix, ctx)
  assert.equal(fake.mutations.length, 1)
  assert.equal(fake.calls.filter((call) => call.method === 'getDocumentSnapshot').length, 1)
  assert.equal(ctx.notices.length, 1)
  assert.match(ctx.notices[0], /^Could not read the document:/)
  assert.deepEqual(retried.overrides, { size: null, assetName: null })
})

test('denied and invalid selected fixes do nothing', async () => {
  const fix = { kind: 'renameLayerGroup' as const, label: 'rename layer', groupId: 1, to: 'BaseColor' }
  const fake = new FakePhotoshop()
  const original = makeState([fix])
  const denied = await applyAction(original, { type: 'applyFix', issueId: 'issue', fixIndex: 0 }, context(fake, false))
  const missing = await applyAction(original, { type: 'applyFix', issueId: 'missing', fixIndex: 0 }, context(fake))
  const badIndex = await applyAction(original, { type: 'applyFix', issueId: 'issue', fixIndex: 2 }, context(fake))
  assert.deepEqual(denied, original)
  assert.deepEqual(missing, original)
  assert.deepEqual(badIndex, original)
  assert.equal(fake.calls.length, 0)
})

test('safe fixes accumulate overrides and revalidate when a group is created', async () => {
  const resize = { kind: 'exportResize' as const, label: 'resize', to: { width: 4, height: 4 } }
  const rename = { kind: 'exportRename' as const, label: 'rename', to: 'New' }
  const onlyOverrides = new FakePhotoshop()
  const onlyNext = await applyAction(makeState([resize, rename]), { type: 'fixSafe' }, context(onlyOverrides))
  assert.deepEqual(onlyNext.overrides, { size: { width: 4, height: 4 }, assetName: 'New' })
  assert.equal(onlyOverrides.calls.length, 0)

  const create = { kind: 'createLayerGroup' as const, label: 'create group', groupName: 'AO' }
  const fake = new FakePhotoshop({ snapshot })
  const next = await applyAction(makeState([create, resize]), { type: 'fixSafe' }, context(fake))
  assert.deepEqual(next.overrides.size, { width: 4, height: 4 })
  assert.equal(fake.calls.filter((call) => call.method === 'getDocumentSnapshot').length, 1)
})

test('safe fixes report the first failure and still revalidate an applied group fix', async () => {
  const first = { kind: 'createLayerGroup' as const, label: 'first group', groupName: 'First' }
  const second = { kind: 'createLayerGroup' as const, label: 'second group', groupName: 'Second' }
  const fake = new FakePhotoshop({ snapshot })
  let firstCall = true
  fake.createLayerGroup = async (name) => {
    fake.calls.push({ method: 'createLayerGroup', args: [name] })
    if (firstCall) {
      firstCall = false
      throw new Error('first group failed')
    }
    fake.mutations.push({ method: 'createLayerGroup', args: [name] })
  }
  const ctx = context(fake)
  await applyAction(makeState([first, second]), { type: 'fixSafe' }, ctx)
  assert.deepEqual(ctx.notices, ['修正に失敗しました: first group: first group failed'])
  assert.equal(fake.mutations.length, 1)
  assert.equal(fake.calls.filter((call) => call.method === 'getDocumentSnapshot').length, 1)
})

test('safe mode excludes destructive fixes and skips manual-only issues', async () => {
  const destructive = { kind: 'renameLayerGroup' as const, label: 'rename layer', groupId: 1, to: 'BaseColor' }
  const manual = { kind: 'manual' as const, label: 'manual', instruction: 'Do it manually' }
  const fake = new FakePhotoshop()
  const destructiveNext = await applyAction(makeState([destructive]), { type: 'fixSafe' }, context(fake))
  const manualNext = await applyAction(makeState([manual]), { type: 'fixSafe' }, context(fake))
  assert.equal(fake.mutations.length, 0)
  assert.equal(fake.calls.length, 0)
  assert.deepEqual(destructiveNext, makeState([destructive]))
  assert.deepEqual(manualNext, makeState([manual]))
})
