import assert from 'node:assert/strict'
import test from 'node:test'
import { getBuiltinProfile } from '../../Profile/index.ts'
import type { ExportItem, ExportPlan } from '../../ExportPlan/index.ts'
import { FakePhotoshop, type PhotoshopPort } from '../../PhotoshopPort/index.ts'
import type { SourceImage } from '../../Packing/types.ts'
import type { PanelAction } from '../../PanelUI/index.ts'
import type { AppState } from '../../ViewModel/types.ts'
import type { ActionContext } from '../actions.ts'
import { applyAction } from '../actions.ts'

const profile = getBuiltinProfile('UE5_Default')!
const sourceImage: SourceImage = { width: 1, height: 1, components: 1, data: new Uint8Array([12]) }

function item(relativePath: string, groupId: number): ExportItem {
  return {
    outputKey: `Map${groupId}`, fileName: `Map${groupId}.png`, relativePath,
    width: 1, height: 1, source: { kind: 'map', map: 'BaseColor', groupId },
    colorSpace: 'sRGB', embedProfile: true, resizedFrom: null, status: 'new', substituted: [],
    format: 'png', jpegQuality: 90,
  }
}

function plan(items: ExportItem[], blocked = false): ExportPlan {
  return { assetName: 'Doc', rootRelativeDir: 'Textures', items, excluded: [], blocked }
}

function state(exportPlan: ExportPlan | null): AppState {
  return {
    activeTab: 'export', profile, availableProfiles: [], snapshot: null, textureSet: null,
    validation: null, plan: exportPlan, overrides: { size: null, assetName: null },
    expandedIssueIds: [], exportRootLabel: 'Exports', busy: null, lastExport: null,
    draft: null, draftOriginalId: null, draftErrors: [],
  }
}

function context(port: PhotoshopPort): ActionContext & { notices: string[]; cleared: number } {
  const notices: string[] = []
  const clearCount = { value: 0 }
  const result = {
    port,
    confirmDestructive: async () => true,
    notify: (message: string) => notices.push(message),
    pickExportRoot: async () => 'Picked',
    clearExportRoot: () => { clearCount.value += 1 },
    reportProgress: () => undefined,
    profileById: () => null,
    profiles: {
      list: () => [], save: () => undefined, saveActiveId: () => undefined,
    },
    pickProfileJson: async () => null,
    saveProfileJson: async () => true,
    notices,
    get cleared() { return clearCount.value },
  }
  return result
}

async function run(port: PhotoshopPort, exportPlan: ExportPlan, ctx = context(port)): Promise<AppState> {
  return applyAction(state(exportPlan), { type: 'runExport' } satisfies PanelAction, ctx)
}

test('successful outcomes keep files and no notification', async () => {
  const fake = new FakePhotoshop({ pixels: { 1: sourceImage } })
  const ctx = context(fake)
  const result = await run(fake, plan([item('Textures/A.png', 1)]), ctx)
  assert.deepEqual(result.lastExport, {
    ok: 1, failed: 0, files: ['Textures/A.png'], failures: [],
  })
  assert.deepEqual(ctx.notices, [])
})

test('item failures preserve plan order and notify with the first reason', async () => {
  const fake = new FakePhotoshop({ failOn: ['readGroupPixels'] })
  const ctx = context(fake)
  const result = await run(fake, plan([item('Textures/A.png', 1), item('Textures/B.png', 2)]), ctx)
  const message = 'FakePhotoshop configured to fail on readGroupPixels'
  assert.deepEqual(result.lastExport, {
    ok: 0, failed: 2, files: [], failures: [
      { relativePath: 'Textures/A.png', message },
      { relativePath: 'Textures/B.png', message },
    ],
  })
  assert.deepEqual(ctx.notices, [`書き出しに失敗しました: ${message}`])
  assert.equal(ctx.cleared, 0)
})

test('missing and expired roots retain failures and use their existing notifications', async () => {
  for (const error of ['ExportRootMissing: choose a root', 'ExportRootExpired: token']) {
    const fake = new FakePhotoshop({ pixels: { 1: sourceImage } })
    fake.writeFile = async () => { throw new Error(error) }
    const ctx = context(fake)
    const result = await run(fake, plan([item('Textures/A.png', 1)]), ctx)
    assert.deepEqual(result.lastExport?.failures, [{ relativePath: 'Textures/A.png', message: error }])
    assert.equal(ctx.notices.length, 1)
    assert.match(ctx.notices[0], error.startsWith('ExportRootExpired') ? /expired/ : /Choose an export root/)
    assert.equal(ctx.cleared, error.startsWith('ExportRootExpired') ? 1 : 0)
    assert.equal(result.exportRootLabel, error.startsWith('ExportRootExpired') ? null : 'Exports')
  }
})

test('a failure of the export operation records an unidentified item and keeps legacy notification', async () => {
  const fake = new FakePhotoshop({ pixels: { 1: sourceImage } })
  const ctx = context(fake)
  ctx.reportProgress = () => { throw new Error('progress boom') }
  const result = await run(fake, plan([item('Textures/A.png', 1)]), ctx)
  assert.deepEqual(result.lastExport, {
    ok: 0, failed: 1, files: [], failures: [{ relativePath: '', message: 'progress boom' }],
  })
  assert.deepEqual(ctx.notices, ['Export failed: progress boom'])
})

test('null and blocked plans leave last export unchanged', async () => {
  const fake = new FakePhotoshop()
  const previous = { ok: 2, failed: 1, files: ['a.png'], failures: [{ relativePath: 'b.png', message: 'bad' }] }
  for (const exportPlan of [null, plan([], true)]) {
    const original = { ...state(exportPlan), lastExport: previous }
    const result = await applyAction(original, { type: 'runExport' }, context(fake))
    assert.notEqual(result, original)
    assert.deepEqual(result.lastExport, previous)
    assert.equal(fake.calls.length, 0)
  }
})
