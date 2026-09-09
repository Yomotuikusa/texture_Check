import assert from 'node:assert/strict'
import test from 'node:test'
import { buildExportView } from '../export.ts'
import { item, plan, profile, snapshot, state } from './fixtures.ts'

test('empty export state and destination rules are represented', () => {
  const empty = buildExportView(state({ snapshot: null }))
  assert.equal(empty.emptyMessage, 'ドキュメントが開かれていません')
  assert.deepEqual(empty.items, [])
  assert.equal(empty.previewEnabled, false)
  assert.equal(empty.exportEnabled, false)

  const noRoot = buildExportView(state({ plan: plan() }))
  assert.equal(noRoot.destinationLine, '書き出し先ルートが未選択です')
  assert.equal(noRoot.rootChosen, false)
  assert.equal(noRoot.exportEnabled, false)
  const nested = buildExportView(state({ exportRootLabel: '/Game', plan: plan({ rootRelativeDir: 'Textures' }) }))
  assert.equal(nested.destinationLine, '/Game/Textures')
  assert.equal(nested.rootChosen, true)
  assert.equal(buildExportView(state({ exportRootLabel: '/Game', plan: plan({ rootRelativeDir: '' }) })).destinationLine, '/Game')
  const noPlan = buildExportView(state({ plan: null }))
  assert.deepEqual(noPlan.items, [])
  assert.equal(noPlan.countLine, '0 テクスチャ')
})

test('count, blocked state, actions, progress, and last export are mapped', () => {
  const ready = buildExportView(state({ exportRootLabel: '/Game', plan: plan({
    items: [item(), item({ outputKey: 'Normal', fileName: 'Rock_N.png' }), item({ outputKey: 'ORM' })],
  }) }))
  assert.equal(ready.countLine, '3 テクスチャ')
  assert.equal(ready.previewEnabled, true)
  assert.equal(ready.exportEnabled, true)

  const blocked = buildExportView(state({ exportRootLabel: '/Game', plan: plan({ blocked: true }) }))
  assert.match(blocked.blockedMessage ?? '', /Error/)
  assert.match(blocked.blockedMessage ?? '', /CHECK/)
  assert.equal(blocked.exportEnabled, false)

  const busy = buildExportView(state({ exportRootLabel: '/Game', plan: plan(), busy: {
    label: '書き出し中', done: 2, total: 3,
  } }))
  assert.equal(busy.previewEnabled, false)
  assert.equal(busy.exportEnabled, false)
  assert.deepEqual(busy.progress, { label: '書き出し中', done: 2, total: 3 })

  assert.deepEqual(buildExportView(state()).lastExportLines, [])
  assert.deepEqual(buildExportView(state()).lastExportFailures, [])
  const successful = buildExportView(state({ lastExport: { ok: 3, failed: 0, files: ['a.png'], failures: [] } }))
  assert.deepEqual(successful.lastExportLines, ['3 件を書き出しました', 'a.png'])

  const result = buildExportView(state({ lastExport: { ok: 3, failed: 1, files: ['a.png'], failures: [] } }))
  assert.equal(result.lastExportLines[0], '3 件を書き出しました')
  assert.ok(result.lastExportLines.includes('a.png'))
  assert.ok(result.lastExportLines.some((line) => line.includes('1') && line.includes('失敗')))

  const failures = [{ relativePath: 'Textures/A.png', message: 'boom' }, { relativePath: '', message: '全体失敗' }]
  const withFailures = buildExportView(state({ lastExport: {
    ok: 0, failed: 2, files: [], failures,
  } }))
  assert.deepEqual(withFailures.lastExportFailures, failures)
  assert.notEqual(withFailures.lastExportFailures[0], failures[0])
})

test('export rows format size, color space, status, resize, and substitutions', () => {
  const statuses = ['new', 'overwriteOlder', 'overwriteNewer', 'overwriteUnknown'] as const
  const labels = ['新規', '上書き(書き出しが古い)', '上書き(書き出しが新しい)', '上書き(更新時刻不明)']
  const view = buildExportView(state({ plan: plan({ items: statuses.map((status, index) => item({
    outputKey: `Output${index}`, status,
    colorSpace: index === 0 ? 'sRGB' : 'linear',
    resizedFrom: index === 0 ? { width: 4096, height: 4096 } : null,
    substituted: index === 1 ? ['AO'] : [],
  })) }) }))
  assert.deepEqual(view.items.map((row) => [row.statusLabel, row.statusTone]), [
    [labels[0], 'info'], [labels[1], 'warn'], [labels[2], 'warn'], [labels[3], 'warn'],
  ])
  assert.equal(view.items[0].sizeLine, '2048 × 2048')
  assert.equal(view.items[0].colorSpaceLine, 'sRGB(プロファイル埋め込み)')
  assert.equal(view.items[2].colorSpaceLine, 'Linear(埋め込みなし)')
  assert.ok(view.items[0].noteLines.includes('4096 × 4096 から縮小'))
  assert.ok(!view.items[2].noteLines.some((line) => line.includes('から縮小')))
  assert.ok(view.items[1].noteLines.includes('既定値で補完: AO'))
})

test('packing rows describe maps, extraction, constants, and empty alpha', () => {
  const p = profile({ packing: [{
    outputKey: 'Mask',
    r: { kind: 'map', map: 'AO', extract: 'luminance', invert: false, fallback: 0 },
    g: { kind: 'map', map: 'Roughness', extract: 'luminance', invert: true, fallback: 0 },
    b: { kind: 'map', map: 'Metallic', extract: 'red', invert: false, fallback: 0 },
    a: null,
  }] })
  const view = buildExportView(state({ profile: p }))
  assert.deepEqual(view.packings[0].rows, [
    { channel: 'R', description: 'AO(輝度)' },
    { channel: 'G', description: 'Roughness(輝度)反転' },
    { channel: 'B', description: 'Metallic(R)' },
    { channel: 'A', description: 'なし(255)' },
  ])
})
