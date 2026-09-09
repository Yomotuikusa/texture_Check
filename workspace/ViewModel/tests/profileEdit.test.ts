import assert from 'node:assert/strict'
import test from 'node:test'
import { applyDraftEdit } from '../profileDraft.ts'
import { buildPackingEditViews } from '../packingEdit.ts'
import { buildProfileEditView } from '../profileEdit.ts'
import { buildSettingsView } from '../settings.ts'
import { profile, state } from './fixtures.ts'

function field(view: ReturnType<typeof buildProfileEditView>, name: string) {
  const fields = [
    ...view.general, ...view.maps, ...view.rules, ...view.exportFields,
    ...view.outputs.flatMap((output) => output.fields),
    ...view.aliases.map((alias) => alias.mapField),
    ...view.packing.flatMap((packing) => packing.channels.flatMap((channel) => channel.fields)),
  ]
  const found = fields.find((item) => item.field === name)
  assert.ok(found, `missing field ${name}`)
  return found
}

test('general fields preserve draft values and use the contracted order', () => {
  const view = buildProfileEditView(profile({
    allowedSizes: [256, 512], requirePowerOfTwo: true, bitsPerChannel: 16,
  }), null, [])
  assert.equal(view.title, '新規プロファイル')
  assert.deepEqual(view.general.slice(0, 2).map((item) => [item.field, item.value]), [
    ['id', 'UE5_Default'], ['displayName', 'UE5 Default'],
  ])
  assert.equal(field(view, 'allowedSizes').value, '256,512')
  assert.equal(field(view, 'requirePowerOfTwo').kind, 'checkbox')
  assert.equal(field(view, 'requirePowerOfTwo').value, 'on')
  assert.deepEqual(field(view, 'bitsPerChannel').options?.map((option) => option.value), ['8', '16'])
  assert.equal(field(view, 'bitsPerChannel').value, '16')
  assert.equal(field(buildProfileEditView(profile({ allowedSizes: null }), null, []), 'allowedSizes').value, '')
  assert.equal(buildProfileEditView(profile({ displayName: 'My Profile' }), 'MyProfile', []).title, '編集: My Profile')
})

test('maps and rules use the required order, identifiers, and options', () => {
  const view = buildProfileEditView(profile(), null, [])
  assert.deepEqual(view.maps.map((item) => item.field), [
    'maps.BaseColor', 'maps.Normal', 'maps.Roughness', 'maps.Metallic',
    'maps.AO', 'maps.Emissive', 'maps.Opacity',
  ])
  assert.equal(field(view, 'maps.BaseColor').value, 'required')
  assert.equal(field(view, 'maps.Emissive').value, 'optional')
  const ignored = buildProfileEditView(profile({ requiredMaps: ['BaseColor'], optionalMaps: [] }), null, [])
  assert.equal(field(ignored, 'maps.Normal').value, 'ignored')
  assert.deepEqual(view.rules.map((item) => item.field), [
    'ruleSeverity.resolution', 'ruleSeverity.powerOfTwo', 'ruleSeverity.documentFormat',
    'ruleSeverity.requiredMaps', 'ruleSeverity.assetNaming', 'ruleSeverity.layerNaming',
    'ruleSeverity.outputAlpha', 'ruleSeverity.documentAlphaChannels',
  ])
  assert.deepEqual(field(view, 'ruleSeverity.resolution').options?.map((option) => option.value), [
    'error', 'warning', 'off',
  ])
  assert.match(view.rules[0]!.label, /[ぁ-んァ-ン一-龯]/u)
})

test('export, outputs, aliases, and errors become edit fields', () => {
  const view = buildProfileEditView(profile(), 'MyProfile', ['x', 'y'])
  assert.equal(view.exportFields.length, 4)
  assert.equal(field(view, 'export.jpegQuality').value, '90')
  assert.deepEqual(field(view, 'export.format').options?.map((option) => option.value), ['png', 'jpeg'])
  assert.deepEqual(view.outputs.map((output) => output.outputKey), ['BaseColor', 'Normal', 'ORM'])
  assert.equal(view.outputs.every((output) => output.fields.length === 3), true)
  assert.equal(field(view, 'naming.textureNames.ORM').value, '{Asset}_ORM')
  assert.equal(field(view, 'alphaPolicy.ORM').value, 'forbidden')
  const sparse = profile({
    naming: { ...profile().naming, textureNames: {} },
    export: { ...profile().export, colorSpace: {} },
    alphaPolicy: {},
  })
  const sparseView = buildProfileEditView(sparse, null, [])
  assert.equal(field(sparseView, 'naming.textureNames.ORM').value, '')
  assert.equal(field(sparseView, 'export.colorSpace.ORM').value, 'sRGB')
  assert.equal(field(sparseView, 'alphaPolicy.ORM').value, 'forbidden')
  assert.deepEqual(view.aliases.map((alias) => alias.key), Object.keys(profile().mapAliases).sort())
  assert.equal(view.aliases[0]!.mapField.options?.length, 7)
  assert.equal(view.aliases[0]!.removeField, `mapAliases.remove.${view.aliases[0]!.key}`)
  assert.deepEqual(view.addAliasField, { field: 'mapAliases.add', label: '別名を追加', kind: 'text', value: '' })
  assert.deepEqual(view.errors, ['x', 'y'])
})

test('packing edit views expose map, constant, and alpha none forms', () => {
  const view = buildProfileEditView(profile(), null, [])
  assert.equal(view.packing.length, 1)
  const orm = view.packing[0]!
  assert.equal(orm.outputKey, 'ORM')
  assert.deepEqual(orm.channels.map((channel) => channel.channel), ['R', 'G', 'B', 'A'])
  assert.deepEqual(orm.channels[0]!.fields.map((item) => item.field), [
    'packing.0.r.kind', 'packing.0.r.map', 'packing.0.r.extract',
    'packing.0.r.invert', 'packing.0.r.fallback',
  ])
  assert.equal(field(view, 'packing.0.r.map').value, 'AO')
  assert.deepEqual(orm.channels[3]!.fields.map((item) => item.field), ['packing.0.a.kind'])
  assert.equal(field(view, 'packing.0.a.kind').value, 'none')
  assert.deepEqual(field(view, 'packing.0.a.kind').options?.map((option) => option.value), ['map', 'constant', 'none'])
  assert.deepEqual(field(view, 'packing.0.r.kind').options?.map((option) => option.value), ['map', 'constant'])
  const constant = profile()
  constant.packing[0] = { ...constant.packing[0], b: { kind: 'constant', value: 0 } }
  const constantView = buildProfileEditView(constant, null, [])
  assert.deepEqual(constantView.packing[0]!.channels[2]!.fields.map((item) => [item.field, item.value]), [
    ['packing.0.b.kind', 'constant'], ['packing.0.b.value', '0'],
  ])
  assert.equal(orm.channels[0]!.summary, 'AO(輝度)')
})

test('every generated editable field round-trips through applyDraftEdit', () => {
  const draft = profile()
  const view = buildProfileEditView(draft, null, [])
  const fields = [
    ...view.general, ...view.maps, ...view.rules, ...view.exportFields,
    ...view.outputs.flatMap((output) => output.fields),
    ...view.aliases.map((alias) => alias.mapField),
    ...view.packing.flatMap((packing) => packing.channels.flatMap((channel) => channel.fields)),
  ]
  for (const item of fields) {
    const value = item.kind === 'select' ? item.options![0].value : item.value
    assert.equal(applyDraftEdit(draft, item.field, value).error, null, item.field)
  }
  assert.equal(applyDraftEdit(draft, view.addAliasField.field, 'New Alias').error, null)
})

test('packing summaries use channelDescription and settings exposes edit conditionally', () => {
  const recipe = profile().packing
  const views = buildPackingEditViews(recipe)
  assert.equal(views[0].channels[3].summary, 'なし(255)')
  assert.equal(buildSettingsView(state({ draft: null })).edit, null)
  const draft = profile()
  const settings = buildSettingsView(state({ draft, draftOriginalId: null, draftErrors: [] }))
  assert.equal(settings.edit?.title, '新規プロファイル')
  assert.equal(settings.editing, true)
})
