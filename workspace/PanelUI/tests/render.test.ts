import assert from 'node:assert/strict'
import test from 'node:test'
import { serializeAction } from '../actions.ts'
import { renderCheckTab } from '../check.ts'
import { renderExportTab } from '../export.ts'
import { renderPanel } from '../shell.ts'
import { renderSettingsTab } from '../settings.ts'
import { PANEL_CSS } from '../style.ts'
import { checkView, exportView, panelView, settingsView } from './fixtures.ts'

const actionText = (action: Parameters<typeof serializeAction>[0]): string =>
  serializeAction(action).replaceAll('"', '&quot;')

test('renders the CHECK empty state and enabled controls', () => {
  const empty = renderCheckTab(checkView({ emptyMessage: 'ドキュメントなし' }))
  assert.match(empty, /ドキュメントなし/)
  assert.equal((empty.match(/data-action=/g) ?? []).length, 0)

  const html = renderCheckTab(checkView({ validateEnabled: false, fixSafeEnabled: true }))
  assert.doesNotMatch(html, new RegExp(actionText({ type: 'validate' })))
  assert.match(html, /class="btn validate-button is-disabled" role="button" aria-disabled="true">Validate<\/div>/)
  assert.match(html, new RegExp(actionText({ type: 'fixSafe' })))
  assert.doesNotMatch(html, /class="btn fix-safe-button is-disabled"/)
})

test('renders CHECK rows, tones, escaped issues, details, and fixes', () => {
  const html = renderCheckTab(checkView({
    textureSetRows: [
      { label: 'BaseColor', badge: { symbol: '✓', tone: 'pass' }, note: 'ok' },
      { label: 'Normal', badge: { symbol: '⚠', tone: 'warn' }, note: 'check' },
      { label: 'AO', badge: { symbol: '✕', tone: 'error' }, note: 'missing' },
    ],
    headline: { text: '注意', tone: 'error' },
    issues: [{
      id: 'issue-1', badge: { symbol: '⚠', tone: 'warn' }, title: '<script>alert(1)</script>', detail: '詳細', expanded: true,
      ruleLabel: '解像度', blocksExport: false,
      manualInstructions: [],
      fixes: [{ label: '修正', destructive: true, issueId: 'issue-1', fixIndex: 4 }],
    }],
  }))
  for (const text of ['BaseColor', 'Normal', 'AO', '✓', '⚠', '✕', '詳細']) assert.match(html, new RegExp(text))
  assert.match(html, /tone-error/)
  assert.doesNotMatch(html, /<script>/)
  assert.match(html, new RegExp(actionText({ type: 'toggleIssue', issueId: 'issue-1' })))
  assert.match(html, new RegExp(actionText({ type: 'applyFix', issueId: 'issue-1', fixIndex: 4 })))
  assert.match(html, /data-destructive="true"/)

  const closed = renderCheckTab(checkView({ issues: [{
    id: 'closed', badge: { symbol: '●', tone: 'info' }, title: 'Closed', detail: 'hidden detail', ruleLabel: '解像度', blocksExport: false, expanded: false, fixes: [], manualInstructions: ['hidden instruction'],
  }] }))
  assert.doesNotMatch(closed, /hidden detail/)
  assert.doesNotMatch(closed, /hidden instruction/)
})

test('renders escaped manual instructions before executable fixes', () => {
  const html = renderCheckTab(checkView({
    issues: [{
      id: 'manual', badge: { symbol: '⚠', tone: 'warn' }, title: '手動対応', detail: '詳細', expanded: true,
      ruleLabel: '解像度', blocksExport: false,
      manualInstructions: ['レイヤーを確認', '<script>alert(1)</script>'],
      fixes: [{ label: '実行', destructive: false, issueId: 'manual', fixIndex: 2 }],
    }],
  }))
  assert.match(html, /<ul class="manual-fixes"><li class="manual-fix">手動対応: レイヤーを確認<\/li><li class="manual-fix">手動対応: &lt;script&gt;alert\(1\)&lt;\/script&gt;<\/li><\/ul>/)
  assert.doesNotMatch(html, /<script>/)
  assert.ok(html.indexOf('</ul>') < html.indexOf('class="actions issue-fixes"'))

  const noInstructions = renderCheckTab(checkView({ issues: [{
    id: 'none', badge: { symbol: '●', tone: 'info' }, title: 'なし', detail: '詳細', ruleLabel: '解像度', blocksExport: false, expanded: true,
    manualInstructions: [], fixes: [],
  }] }))
  assert.doesNotMatch(noInstructions, /class="manual-fixes"/)
})

test('renders EXPORT destination, controls, rows, packing, progress, and history', () => {
  const html = renderExportTab(exportView({
    rootChosen: false, exportEnabled: true, previewEnabled: true, destinationLine: 'Exports',
    items: [
      { outputKey: 'BaseColor', fileName: 'bc.png', sizeLine: '2 × 2', colorSpaceLine: 'sRGB', statusLabel: '新規', statusTone: 'info', noteLines: ['one'] },
      { outputKey: 'Packed', fileName: 'packed.png', sizeLine: '2 × 2', colorSpaceLine: 'Linear', statusLabel: '注意', statusTone: 'warn', noteLines: ['two', 'three'] },
    ],
    excluded: [{ outputKey: 'AO', reason: 'not found' }],
    packings: [{ outputKey: 'ORM', rows: [
      { channel: 'R', description: 'rough' }, { channel: 'G', description: 'green' },
      { channel: 'B', description: 'blue' }, { channel: 'A', description: 'alpha' },
    ] }],
    blockedMessage: 'blocked', progress: { label: 'Exporting', done: 2, total: 4 },
    lastExportLines: ['done line', 'second line'],
    lastExportFailures: [{ relativePath: 'Textures/fail.png', message: 'boom' }],
  }))
  assert.match(html, new RegExp(actionText({ type: 'chooseExportRoot' })))
  assert.match(html, new RegExp(actionText({ type: 'previewExport' })))
  assert.match(html, new RegExp(actionText({ type: 'runExport' })))
  for (const text of ['Exports', 'bc.png', '2 × 2', '新規', 'packed.png', 'tone-warn', 'two', 'three', 'AO', 'not found', 'rough', 'green', 'blue', 'alpha', '2 / 4', 'done line', 'second line', 'Textures/fail.png: boom']) assert.match(html, new RegExp(text))
  assert.ok(html.indexOf('<p class="meta">done line</p>') < html.indexOf('<p class="tone-error">Textures/fail.png: boom</p>'))
  assert.doesNotMatch(renderExportTab(exportView()), /class="last-export"/)
  assert.match(renderExportTab(exportView({ lastExportFailures: [{ relativePath: '', message: '<script>alert(1)</script>' }] })), /<p class="tone-error">&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/p>/)
  const disabledExport = renderExportTab(exportView({ exportEnabled: false }))
  assert.match(disabledExport, /class="btn export-button is-disabled" role="button" aria-disabled="true">Export<\/div>/)
  assert.doesNotMatch(disabledExport, new RegExp(actionText({ type: 'runExport' })))
})

test('renders SETTINGS profiles, rules, selected and checked state', () => {
  const html = renderSettingsTab(settingsView({
    profileOptions: [
      { id: 'one', displayName: 'One', selected: false },
      { id: 'two', displayName: 'Two', selected: true },
    ],
    ruleToggles: [
      ...(['resolution', 'powerOfTwo', 'documentFormat', 'assetNaming', 'layerNaming', 'requiredMaps', 'outputAlpha', 'documentAlphaChannels'] as const).map((ruleId, index) => ({
        ruleId,
        label: `Rule ${index}`,
        severity: index === 0 ? 'error' as const : 'off' as const,
        enabled: index === 0,
      })),
    ],
    packingSummaryLines: ['pack one', 'pack two'],
  }))
  assert.equal((html.match(/data-action=/g) ?? []).length, 13)
  assert.doesNotMatch(html, /<label/)
  assert.equal((html.match(/<div class="rule-row"><input type="checkbox"/g) ?? []).length, 8)
  assert.doesNotMatch(html, /<div class="rule-row" data-action/)
  for (const id of ['one', 'two']) assert.match(html, new RegExp(actionText({ type: 'selectProfile', profileId: id })))
  assert.match(html, /value="two" selected/)
  for (const ruleId of ['resolution', 'powerOfTwo', 'documentFormat', 'assetNaming', 'layerNaming', 'requiredMaps', 'outputAlpha', 'documentAlphaChannels']) {
    assert.match(html, new RegExp(actionText({ type: 'toggleRule', ruleId: ruleId as never })))
  }
  assert.match(html, /type="checkbox" checked/)
  for (const type of ['duplicateProfile', 'exportProfileJson', 'importProfileJson']) {
    assert.match(html, new RegExp(actionText({ type } as never)))
  }
  assert.match(html, /aria-disabled="true">編集<\/div>/)
  assert.match(html, /aria-disabled="true">削除<\/div>/)
  assert.doesNotMatch(html, new RegExp(actionText({ type: 'editProfile' })))
  assert.doesNotMatch(html, new RegExp(actionText({ type: 'deleteProfile' })))
  assert.match(html, /pack one/)
  assert.match(html, /pack two/)
})

test('renders rule severity and issue rule/export labels in their headings', () => {
  const settings = renderSettingsTab(settingsView({
    ruleToggles: [
      { ruleId: 'resolution', label: '解像度', severity: 'error', enabled: true },
      { ruleId: 'powerOfTwo', label: '2の累乗', severity: 'warning', enabled: true },
      { ruleId: 'documentFormat', label: '形式', severity: 'off', enabled: false },
    ],
  }))
  assert.match(settings, /class="rule-severity tone-error">エラー<\/span>/)
  assert.match(settings, /class="rule-severity tone-warn">警告<\/span>/)
  assert.match(settings, /class="rule-severity muted">無効<\/span>/)
  assert.equal((settings.match(/type="checkbox" checked/g) ?? []).length, 2)

  const html = renderCheckTab(checkView({ issues: [
    {
      id: 'blocked', badge: { symbol: '✕', tone: 'error' }, title: '形式', detail: '詳細',
      ruleLabel: '解像度', blocksExport: true, expanded: false, fixes: [], manualInstructions: [],
    },
    {
      id: 'escaped', badge: { symbol: '⚠', tone: 'warn' }, title: '警告', detail: '詳細',
      ruleLabel: '<b>危険</b>', blocksExport: false, expanded: false, fixes: [], manualInstructions: [],
    },
  ] }))
  assert.match(html, /<span class="issue-rule">解像度<\/span><span class="issue-blocks tone-error">書き出し不可<\/span>/)
  assert.match(html, /<span class="issue-rule">&lt;b&gt;危険&lt;\/b&gt;<\/span>/)
  assert.doesNotMatch(html, /<span class="issue-rule">&lt;b&gt;危険&lt;\/b&gt;<\/span><span class="issue-blocks/)
  assert.doesNotMatch(html, /<p class="detail">詳細<\/p>/)
})

test('renders user profile edit controls and edit-only settings body', () => {
  const editable = renderSettingsTab(settingsView({
    currentIsUser: true,
    allowedSizesLine: '許可: 256 / 512',
    squareLine: '正方形: 必須',
    bitDepthLine: 'ビット深度: 16 bit',
    overwriteLine: '既存ファイル: スキップ',
  }))
  assert.doesNotMatch(editable, /disabled/)
  for (const line of ['許可: 256 / 512', '正方形: 必須', 'ビット深度: 16 bit', '既存ファイル: スキップ']) assert.match(editable, new RegExp(line))

  const editing = renderSettingsTab(settingsView({ editing: true, edit: {
    title: '新規プロファイル', general: [], maps: [], rules: [], exportFields: [], outputs: [],
    aliases: [], addAliasField: { field: 'mapAliases.add', label: '別名', kind: 'text', value: '' },
    packing: [], errors: [],
  } }))
  assert.doesNotMatch(editing, /profile-select/)
  assert.doesNotMatch(editing, /rules-section/)
  assert.match(editing, /class="edit-title">新規プロファイル/)
})

test('renders only the active panel body while keeping all tab actions', () => {
  const check = renderPanel(panelView({ activeTab: 'check' }))
  for (const html of [check, renderCheckTab(checkView()), renderExportTab(exportView()), renderSettingsTab(settingsView())]) {
    assert.doesNotMatch(html, /<button\b/)
  }
  assert.match(check, /class="check-tab"/)
  assert.doesNotMatch(check, /class="export-tab"/)
  for (const tab of ['check', 'export', 'settings'] as const) assert.match(check, new RegExp(actionText({ type: 'selectTab', tab })))
  assert.match(check, /data-tab="check"[^>]*data-active="true"/)
  assert.match(renderPanel(panelView({ activeTab: 'export' })), /class="export-tab"/)
  assert.match(renderPanel(panelView({ activeTab: 'settings' })), /class="settings-tab"/)
})

test('renders every tab with a label and indicator while marking only the active tab', () => {
  const labels = { check: 'CHECK', export: 'EXPORT', settings: 'SETTINGS' } as const
  const html = renderPanel(panelView({ activeTab: 'check' }))

  for (const [tab, label] of Object.entries(labels)) {
    assert.match(html, new RegExp(`<div class="tab"[^>]*data-tab="${tab}"[^>]*><div class="tab-label">${label}</div><div class="tab-indicator"></div></div>`))
  }
  assert.equal((html.match(/data-active="true"/g) ?? []).length, 1)
  assert.match(html, /data-tab="check"[^>]*data-active="true"/)
  assert.doesNotMatch(html, /data-tab="export"[^>]*data-active="true"/)
  assert.doesNotMatch(html, /data-tab="settings"[^>]*data-active="true"/)
})

test('provides embeddable CSS with all status tones', () => {
  assert.equal(typeof PANEL_CSS, 'string')
  assert.ok(PANEL_CSS.length > 0)
  for (const tone of ['tone-pass', 'tone-warn', 'tone-error', 'tone-info']) assert.match(PANEL_CSS, new RegExp(`\\.${tone}\\b`))
  assert.doesNotMatch(PANEL_CSS, /<\/style>/i)
  assert.match(PANEL_CSS, /\.manual-fixes\s*\{[^}]*color:\s*#aaa[^}]*list-style:\s*none/s)
  assert.match(PANEL_CSS, /\.manual-fix\s*\{[^}]*color:\s*#aaa/s)
})

test('keeps SETTINGS rules readable and styles custom controls consistently', () => {
  assert.match(PANEL_CSS, /\.section-title\s*\{[^}]*color:\s*#fff[^}]*font-size:\s*12px/s)
  assert.doesNotMatch(PANEL_CSS, /\.section-title\s*\{[^}]*color:\s*#ddd/s)
  assert.match(PANEL_CSS, /\.rule-row\s*\{[^}]*color:\s*#fff/s)
  assert.match(PANEL_CSS, /\.rule-row\s+span\s*\{[^}]*color:\s*#fff/s)

  assert.match(PANEL_CSS, /select\s*\{[^}]*border-radius:\s*4px[^}]*appearance:\s*none[^}]*-webkit-appearance:\s*none/s)
  assert.match(PANEL_CSS, /\.tab\s*\{[^}]*text-align:\s*center[^}]*border-radius:\s*4px 4px 0 0/s)
  assert.match(PANEL_CSS, /\.btn\s*\{[^}]*background:\s*#444[^}]*border:\s*1px solid #666[^}]*cursor:\s*pointer/s)
  assert.match(PANEL_CSS, /\.btn\.is-disabled\s*\{[^}]*color:\s*#777[^}]*background:\s*#333[^}]*border-color:\s*#444[^}]*cursor:\s*default/s)
  assert.match(PANEL_CSS, /\.issue-toggle\s*\{[^}]*display:\s*flex[^}]*gap:\s*7px[^}]*align-items:\s*baseline[^}]*cursor:\s*pointer/s)

  assert.match(PANEL_CSS, /\.meta, \.muted, \.note\s*\{[^}]*color:\s*#aaa/s)
  assert.doesNotMatch(PANEL_CSS, /button:focus/)
  assert.doesNotMatch(PANEL_CSS, /button:disabled/)
  assert.doesNotMatch(PANEL_CSS, /button,\s*select/)
  assert.doesNotMatch(PANEL_CSS, /box-shadow/)
})

test('provides a fixed panel layout with a scrollable tab body', () => {
  assert.match(PANEL_CSS, /html, body\s*\{[^}]*height:\s*100%/s)
  assert.match(PANEL_CSS, /html, body\s*\{[^}]*margin:\s*0/s)
  assert.match(PANEL_CSS, /\.panel\s*\{[^}]*display:\s*flex/s)
  assert.match(PANEL_CSS, /\.panel\s*\{[^}]*flex-direction:\s*column/s)
  assert.match(PANEL_CSS, /\.panel\s*\{[^}]*height:\s*100%/s)
  assert.match(PANEL_CSS, /\.panel\s*\{[^}]*box-sizing:\s*border-box/s)
  assert.match(PANEL_CSS, /\.tabs\s*\{[^}]*flex:\s*0 0 auto/s)
  assert.match(PANEL_CSS, /\.tab-content\s*\{[^}]*flex:\s*1 1 auto/s)
  assert.match(PANEL_CSS, /\.tab-content\s*\{[^}]*overflow-y:\s*auto/s)
  assert.match(PANEL_CSS, /\.tab-content\s*\{[^}]*overflow-x:\s*hidden/s)
  assert.match(PANEL_CSS, /\.tab-content\s*\{[^}]*min-height:\s*0/s)
})

test('applies panel base text styles without overriding the host background', () => {
  assert.doesNotMatch(PANEL_CSS, /:host\s*\{/)

  const pageStyles = /html, body\s*\{([^}]*)\}/s.exec(PANEL_CSS)?.[1] ?? ''
  for (const declaration of [
    /height:\s*100%/,
    /margin:\s*0/,
    /color:\s*#e8e8e8/,
    /font-family:\s*system-ui\s*,\s*sans-serif/,
    /font-size:\s*12px/,
  ]) assert.match(pageStyles, declaration)
  assert.doesNotMatch(pageStyles, /background(?:-color)?\s*:/)
  assert.match(PANEL_CSS, /\.section\s*\{[^}]*background:\s*#303030/s)

  assert.doesNotMatch(PANEL_CSS, /button:focus, select:focus/)
})

test('sizes #gta-root so the html/body height chain reaches .panel', () => {
  // index.html mounts .panel inside #gta-root; without an explicit height here,
  // .panel's `height: 100%` resolves against an auto-height ancestor and is
  // ignored, so overflow never has a bounded box to scroll within.
  assert.match(PANEL_CSS, /#gta-root\s*\{[^}]*height:\s*100%/s)
})
