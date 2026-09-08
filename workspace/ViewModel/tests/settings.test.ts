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
  assert.match(view.maxSizeLine, /2048/)
  assert.match(view.maxSizeLine, /64/)
  assert.match(view.powerOfTwoLine, /必須/)
  assert.match(view.powerOfTwoLine, /切り下げ/)
  assert.match(view.normalFormatLine, /DirectX/)
  assert.match(view.exportFormatLine, /PNG/)
  assert.equal(view.destinationLine, '/Game/Textures')

  const optional = buildSettingsView(state({
    profile: profile({ requirePowerOfTwo: false }), exportRootLabel: null,
  }))
  assert.match(optional.powerOfTwoLine, /任意/)
  assert.equal(optional.destinationLine, '書き出し先ルートが未選択です')
})

test('rule toggles use the required order and enabled values', () => {
  const view = buildSettingsView(state({ profile: profile({ enabledRules: {
    resolution: false, powerOfTwo: true, documentFormat: false, requiredMaps: true,
    assetNaming: false, layerNaming: true, outputAlpha: false, documentAlphaChannels: true,
  } }) }))
  assert.deepEqual(view.ruleToggles.map(({ ruleId, enabled }) => [ruleId, enabled]), [
    ['resolution', false], ['powerOfTwo', true], ['documentFormat', false], ['requiredMaps', true],
    ['assetNaming', false], ['layerNaming', true], ['outputAlpha', false], ['documentAlphaChannels', true],
  ])
  assert.ok(view.ruleToggles.every((toggle) => /[ぁ-んァ-ン一-龯]/u.test(toggle.label)))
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
