import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSettingsView } from '../settings.ts'
import { profile, state } from './fixtures.ts'

test('profile options, limits, formats, and destination are displayed', () => {
  const view = buildSettingsView(state({
    profile: profile({
      maxSize: 2048,
      minSize: 64,
      requirePowerOfTwo: true,
      powerOfTwoRounding: 'down',
      normalFormat: 'DirectX',
      export: { ...profile().export, format: 'png' },
    }),
    exportRootLabel: '/Game',
  }))
  assert.deepEqual(view.profileOptions, [
    { id: 'UE5_Default', displayName: 'UE5 Default', selected: true },
    { id: 'Unity_URP', displayName: 'Unity URP', selected: false },
  ])
  assert.equal(view.currentIsUser, false)
  assert.equal(view.editing, false)
  assert.match(view.maxSizeLine, /2048/)
  assert.match(view.maxSizeLine, /64/)
  assert.match(view.powerOfTwoLine, /必須/)
  assert.match(view.powerOfTwoLine, /切り下げ/)
  assert.match(view.normalFormatLine, /DirectX/)
  assert.match(view.exportFormatLine, /PNG/)
  assert.equal(view.allowedSizesLine, '許可: 制限なし')
  assert.equal(view.squareLine, '正方形: 任意')
  assert.equal(view.bitDepthLine, 'ビット深度: 8 bit')
  assert.equal(view.overwriteLine, '既存ファイル: 上書き')
  assert.equal(view.destinationLine, '/Game/Textures')

  const optional = buildSettingsView(state({
    profile: profile({ requirePowerOfTwo: false }), exportRootLabel: null,
  }))
  assert.match(optional.powerOfTwoLine, /任意/)
  assert.equal(optional.destinationLine, '書き出し先ルートが未選択です')
})

test('rule toggles use severity and the required order', () => {
  const view = buildSettingsView(state({ profile: profile({ ruleSeverity: {
    resolution: 'off', powerOfTwo: 'warning', documentFormat: 'error', requiredMaps: 'off',
    assetNaming: 'error', layerNaming: 'warning', outputAlpha: 'off', documentAlphaChannels: 'error',
  } }) }))
  assert.deepEqual(view.ruleToggles.map(({ ruleId, severity, enabled }) => [ruleId, severity, enabled]), [
    ['resolution', 'off', false], ['powerOfTwo', 'warning', true], ['documentFormat', 'error', true],
    ['requiredMaps', 'off', false], ['assetNaming', 'error', true], ['layerNaming', 'warning', true],
    ['outputAlpha', 'off', false], ['documentAlphaChannels', 'error', true],
  ])
  assert.ok(view.ruleToggles.every((toggle) => /[ぁ-んァ-ン一-龯]/u.test(toggle.label)))
})

test('settings includes draft state and extended profile values', () => {
  const p = profile({
    allowedSizes: [256, 512], requireSquare: true, bitsPerChannel: 16,
    export: { ...profile().export, format: 'jpeg', jpegQuality: 80, overwritePolicy: 'skip' },
  })
  const view = buildSettingsView(state({
    profile: p,
    draft: p,
    availableProfiles: [{ id: p.id, displayName: 'User', builtin: false }],
  }))
  assert.equal(view.currentIsUser, true)
  assert.equal(view.editing, true)
  assert.equal(view.allowedSizesLine, '許可: 256 / 512')
  assert.equal(view.squareLine, '正方形: 必須')
  assert.equal(view.bitDepthLine, 'ビット深度: 16 bit')
  assert.equal(view.exportFormatLine, '出力形式: JPEG (品質 80)')
  assert.equal(view.overwriteLine, '既存ファイル: スキップ')
})

test('packing summary contains output and all channel descriptions', () => {
  const view = buildSettingsView(state())
  assert.equal(view.packingSummaryLines.length, 1)
  assert.match(view.packingSummaryLines[0], /ORM/)
  assert.match(view.packingSummaryLines[0], /R=/)
  assert.match(view.packingSummaryLines[0], /G=/)
  assert.match(view.packingSummaryLines[0], /B=/)
  assert.match(view.packingSummaryLines[0], /A=なし\(255\)/)
  assert.deepEqual(buildSettingsView(state({ profile: profile({ packing: [] }) })).packingSummaryLines, [])
})
