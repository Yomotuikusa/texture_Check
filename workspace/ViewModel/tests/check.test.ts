import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCheckView } from '../check.ts'
import { group, profile, snapshot, state, textureSet } from './fixtures.ts'

test('empty document disables validation and fixes', () => {
  const view = buildCheckView(state({
    snapshot: null,
    validation: {
      issues: [{
        id: 'issue-1', ruleId: 'assetNaming', severity: 'warning', title: '名前', detail: '詳細',
        target: null, blocksExport: false,
        fixes: [{ kind: 'exportRename', label: '名前を直す', to: 'Rock' }],
      }],
      errorCount: 0, warningCount: 1, infoCount: 0, canExport: true,
    },
  }))
  assert.equal(view.emptyMessage, 'ドキュメントが開かれていません')
  assert.deepEqual(view.issues, [])
  assert.equal(view.validateEnabled, false)
  assert.equal(view.fixSafeEnabled, false)
})

test('unvalidated and busy documents expose the correct actions', () => {
  const unvalidated = buildCheckView(state())
  assert.equal(unvalidated.emptyMessage, null)
  assert.deepEqual(unvalidated.headline, { text: 'NOT VALIDATED', tone: 'info' })
  assert.equal(unvalidated.summaryLine, '')
  assert.deepEqual(unvalidated.issues, [])
  assert.equal(unvalidated.validateEnabled, true)
  assert.equal(unvalidated.fixSafeEnabled, false)

  const busy = buildCheckView(state({ busy: { label: '検証中', done: 1, total: 2 } }))
  assert.equal(busy.validateEnabled, false)
  assert.equal(busy.fixSafeEnabled, false)

  const busyWithSafeFix = buildCheckView(state({
    busy: { label: '検証中', done: 1, total: 2 },
    validation: {
      issues: [{
        id: 'issue-1', ruleId: 'assetNaming', severity: 'warning', title: '名前', detail: '詳細',
        target: null, blocksExport: false,
        fixes: [{ kind: 'exportRename', label: '名前を直す', to: 'Rock' }],
      }],
      errorCount: 0, warningCount: 1, infoCount: 0, canExport: true,
    },
  }))
  assert.equal(busyWithSafeFix.fixSafeEnabled, false)
})

test('document and texture metadata follow the profile and texture set', () => {
  const saved = buildCheckView(state({ snapshot: snapshot({ fileName: 'Rock.psd' }) }))
  assert.equal(saved.documentLine, 'Rock.psd')

  const view = buildCheckView(state({
    snapshot: snapshot({ fileName: null, width: 2048, height: 2048 }),
    textureSet: textureSet({
      assetName: 'Texture_Set',
      resolved: { BaseColor: group('Base Color', 2), Emissive: group('Glow', 3) },
      duplicates: [{ kind: 'AO', groups: [group('AO 1'), group('AO 2', 2)] }],
    }),
    profile: profile({ requiredMaps: ['BaseColor', 'AO'], optionalMaps: ['Emissive', 'Opacity'] }),
  }))
  assert.equal(view.assetName, 'Texture_Set')
  assert.equal(view.documentLine, '(未保存)')
  assert.equal(view.resolutionLine, '2048 × 2048')
  assert.deepEqual(view.textureSetRows.map((row) => [row.label, row.badge, row.note]), [
    ['BaseColor', { symbol: '✓', tone: 'pass' }, 'Base Color'],
    ['AO', { symbol: '✕', tone: 'error' }, '重複 (2件)'],
    ['Emissive', { symbol: '✓', tone: 'pass' }, 'Glow'],
  ])
  assert.equal(view.textureSetRows.some((row) => row.label === 'Opacity'), false)

  const missingRequired = buildCheckView(state({
    textureSet: textureSet(),
    profile: profile({ requiredMaps: ['BaseColor'], optionalMaps: [] }),
  }))
  assert.deepEqual(missingRequired.textureSetRows, [
    { label: 'BaseColor', badge: { symbol: '✕', tone: 'error' }, note: '未検出' },
  ])

  const noSet = buildCheckView(state({ textureSet: null }))
  assert.deepEqual(noSet.textureSetRows, [])
  assert.equal(noSet.assetName, 'Rock')
})

test('headlines, summary, issues, and safe-fix state use validation values', () => {
  const baseIssue = {
    id: 'issue-1', ruleId: 'assetNaming' as const, severity: 'warning' as const,
    title: '名前', detail: '詳細', target: null, blocksExport: false,
    fixes: [
      { kind: 'exportRename' as const, label: '名前を直す', to: 'Rock' },
      { kind: 'renameLayerGroup' as const, label: 'レイヤーを直す', groupId: 1, to: 'BaseColor' },
    ],
  }
  const secondIssue = {
    id: 'issue-2', ruleId: 'resolution' as const, severity: 'info' as const,
    title: '解像度', detail: '詳細2', target: null, blocksExport: false, fixes: [],
  }
  const view = buildCheckView(state({
    expandedIssueIds: ['issue-1'],
    validation: {
      issues: [baseIssue, secondIssue], errorCount: 1, warningCount: 2, infoCount: 3, canExport: true,
    },
  }))
  assert.deepEqual(view.headline, { text: 'NEEDS ATTENTION', tone: 'error' })
  assert.equal(view.summaryLine, 'Errors 1 / Warnings 2 / Info 3')
  assert.deepEqual(view.issues[0], {
    id: 'issue-1', badge: { symbol: '⚠', tone: 'warn' }, title: '名前', detail: '詳細',
    ruleLabel: 'アセット名', blocksExport: false,
    expanded: true,
    manualInstructions: [],
    fixes: [
      { label: '名前を直す', destructive: false, issueId: 'issue-1', fixIndex: 0 },
      { label: 'レイヤーを直す', destructive: true, issueId: 'issue-1', fixIndex: 1 },
    ],
  })
  assert.deepEqual(view.issues[1], {
    id: 'issue-2', badge: { symbol: '●', tone: 'info' }, title: '解像度', detail: '詳細2',
    ruleLabel: '解像度', blocksExport: false,
    expanded: false, fixes: [], manualInstructions: [],
  })
  assert.equal(view.fixSafeEnabled, true)

  const blockedWithErrors = buildCheckView(state({
    validation: {
      issues: [], errorCount: 2, warningCount: 1, infoCount: 0, canExport: false,
    },
  }))
  assert.deepEqual(blockedWithErrors.headline, { text: 'EXPORT BLOCKED', tone: 'error' })

  assert.deepEqual(buildCheckView(state({
    validation: { issues: [], errorCount: 0, warningCount: 0, infoCount: 0, canExport: false },
  })).headline, { text: 'EXPORT BLOCKED', tone: 'error' })
  assert.deepEqual(buildCheckView(state({
    validation: { issues: [], errorCount: 0, warningCount: 1, infoCount: 0, canExport: true },
  })).headline, { text: 'NEEDS ATTENTION', tone: 'warn' })
  assert.deepEqual(buildCheckView(state({
    validation: { issues: [], errorCount: 0, warningCount: 0, infoCount: 0, canExport: true },
  })).headline, { text: 'READY TO EXPORT', tone: 'pass' })

  const destructiveOnly = buildCheckView(state({
    validation: {
      issues: [{
        id: 'issue-3', ruleId: 'documentFormat', severity: 'error', title: '形式', detail: '詳細',
        target: null, blocksExport: true,
        fixes: [{ kind: 'renameLayerGroup', label: 'レイヤーを直す', groupId: 1, to: 'BaseColor' }],
      }],
      errorCount: 1, warningCount: 0, infoCount: 0, canExport: false,
    },
  }))
  assert.equal(destructiveOnly.fixSafeEnabled, false)
})

test('removes manual fixes while preserving instructions and original fix indexes', () => {
  const view = buildCheckView(state({
    expandedIssueIds: ['before', 'after', 'manual-only', 'none'],
    validation: {
      issues: [
        {
          id: 'before', ruleId: 'assetNaming', severity: 'warning', title: '前', detail: '詳細',
          target: null, blocksExport: false,
          fixes: [
            { kind: 'exportRename', label: '名前を直す', to: 'Rock' },
            { kind: 'manual', label: '手動', instruction: '名前を確認する' },
          ],
        },
        {
          id: 'after', ruleId: 'resolution', severity: 'error', title: '後', detail: '詳細',
          target: null, blocksExport: true,
          fixes: [
            { kind: 'manual', label: '手動', instruction: '解像度を確認する' },
            { kind: 'exportResize', label: 'リサイズ', to: { width: 1024, height: 1024 } },
          ],
        },
        {
          id: 'manual-only', ruleId: 'documentFormat', severity: 'error', title: '手動のみ', detail: '詳細',
          target: null, blocksExport: true,
          fixes: [
            { kind: 'manual', label: '形式', instruction: '形式を手動で変更する' },
            { kind: 'manual', label: '保存', instruction: '保存形式を確認する' },
          ],
        },
        {
          id: 'none', ruleId: 'layerNaming', severity: 'info', title: '指示なし', detail: '詳細',
          target: null, blocksExport: false,
          fixes: [{ kind: 'renameLayerGroup', label: 'レイヤーを直す', groupId: 1, to: 'BaseColor' }],
        },
      ],
      errorCount: 2, warningCount: 1, infoCount: 1, canExport: false,
    },
  }))

  assert.deepEqual(view.issues.map(({ id, fixes, manualInstructions }) => ({ id, fixes, manualInstructions })), [
    {
      id: 'before',
      fixes: [{ label: '名前を直す', destructive: false, issueId: 'before', fixIndex: 0 }],
      manualInstructions: ['名前を確認する'],
    },
    {
      id: 'after',
      fixes: [{ label: 'リサイズ', destructive: false, issueId: 'after', fixIndex: 1 }],
      manualInstructions: ['解像度を確認する'],
    },
    { id: 'manual-only', fixes: [], manualInstructions: ['形式を手動で変更する', '保存形式を確認する'] },
    {
      id: 'none',
      fixes: [{ label: 'レイヤーを直す', destructive: true, issueId: 'none', fixIndex: 0 }],
      manualInstructions: [],
    },
  ])
  assert.equal(view.fixSafeEnabled, true)

  const manualOnly = buildCheckView(state({
    validation: {
      issues: [{
        id: 'manual', ruleId: 'alpha', severity: 'warning', title: '手動', detail: '詳細',
        target: null, blocksExport: false,
        fixes: [{ kind: 'manual', label: '手動', instruction: '確認する' }],
      }],
      errorCount: 0, warningCount: 1, infoCount: 0, canExport: true,
    },
  }))
  assert.equal(manualOnly.fixSafeEnabled, false)
})
