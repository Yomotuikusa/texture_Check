import assert from 'node:assert/strict'
import test from 'node:test'
import { serializeAction } from '../actions.ts'
import { renderField, renderProfileEditForm } from '../profileEdit.ts'
import type { ProfileEditViewModel } from '../../ViewModel/types.ts'

const actionText = (field: string): string => serializeAction({
  type: 'editDraft', field, value: '',
}).replaceAll('"', '&quot;')

function editView(overrides: Partial<ProfileEditViewModel> = {}): ProfileEditViewModel {
  return {
    title: '編集: Test',
    general: [{ field: 'displayName', label: '表示名', kind: 'text', value: 'Test' }],
    maps: [],
    rules: [],
    exportFields: [],
    outputs: [],
    aliases: [],
    addAliasField: { field: 'mapAliases.add', label: '別名を追加', kind: 'text', value: '' },
    packing: [],
    errors: [],
    ...overrides,
  }
}

test('renders editable text, number, checkbox, and select fields safely', () => {
  const text = renderField({ field: 'name', label: 'L<', kind: 'text', value: '"<value>' })
  assert.match(text, /type="text"/)
  assert.match(text, /value="&quot;&lt;value&gt;"/)
  assert.doesNotMatch(text, /<value>/)
  assert.match(text, new RegExp(actionText('name')))

  assert.match(renderField({ field: 'size', label: 'Size', kind: 'number', value: '4' }), /type="number"/)
  const on = renderField({ field: 'enabled', label: 'Enabled', kind: 'checkbox', value: 'on' })
  const off = renderField({ field: 'enabled', label: 'Enabled', kind: 'checkbox', value: 'off' })
  assert.match(on, /^<div class="field"><input type="checkbox" class="field-input" checked /)
  assert.match(on, /<\/span><\/div>$/)
  assert.doesNotMatch(on, /<label/)
  assert.match(on, /class="field-input" checked /)
  assert.doesNotMatch(off, / checked/)
  assert.doesNotMatch(off, /<label/)
  assert.match(renderField({ field: 'enabled', label: 'L<', kind: 'checkbox', value: 'on' }), /class="field-label">L&lt;<\/span>/)

  const select = renderField({
    field: 'mode', label: 'Mode', kind: 'select', value: 'b',
    options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B<&' }],
  })
  assert.equal((select.match(/<option /g) ?? []).length, 2)
  assert.equal((select.match(/ selected/g) ?? []).length, 1)
  assert.match(select, /value="b" selected>B&lt;&amp;<\/option>/)
  assert.match(text, /^<label class="field">/)
  assert.match(renderField({ field: 'size', label: 'Size', kind: 'number', value: '4' }), /^<label class="field">/)
  assert.match(select, /^<label class="field">/)
})

test('renders profile edit sections, errors, aliases, packing, and actions', () => {
  const html = renderProfileEditForm(editView({
    errors: ['bad one', '<bad two>'],
    maps: [{ field: 'maps.BaseColor', label: 'Map', kind: 'select', value: 'required', options: [{ value: 'required', label: 'Required' }] }],
    outputs: [{ outputKey: 'BaseColor', fields: [{ field: 'output.name', label: 'Name', kind: 'text', value: 'BC' }] }],
    aliases: [{ key: 'bc', mapField: { field: 'mapAliases.set.bc', label: 'Map', kind: 'select', value: 'BaseColor', options: [] }, removeField: 'mapAliases.remove.bc' }],
    packing: [{ outputKey: 'ORM', channels: [
      { channel: 'R', summary: 'rough', fields: [] },
      { channel: 'G', summary: 'green', fields: [] },
      { channel: 'B', summary: 'blue', fields: [] },
      { channel: 'A', summary: 'なし(255)', fields: [] },
    ] }],
  }))
  for (const heading of ['基本', 'マップ', 'ルール', '出力', 'マップ別名', 'パッキング']) {
    assert.ok(html.indexOf(`>${heading}</h2>`) >= 0)
  }
  assert.ok(html.indexOf('>基本</h2>') < html.indexOf('>マップ</h2>'))
  assert.ok(html.indexOf('>マップ</h2>') < html.indexOf('>ルール</h2>'))
  assert.ok(html.indexOf('>ルール</h2>') < html.indexOf('>出力</h2>'))
  assert.ok(html.indexOf('>出力</h2>') < html.indexOf('>マップ別名</h2>'))
  assert.ok(html.indexOf('>マップ別名</h2>') < html.indexOf('>パッキング</h2>'))
  assert.equal((html.match(/class="edit-error"/g) ?? []).length, 2)
  assert.match(html, /&lt;bad two&gt;/)
  assert.match(html, new RegExp(actionText('mapAliases.remove.bc')))
  assert.match(html, /<div class="btn" role="button"[^>]*>削除<\/div>/)
  assert.equal((html.match(/class="packing-channel"/g) ?? []).length, 4)
  assert.match(html, new RegExp(serializeAction({ type: 'saveDraft' }).replaceAll('"', '&quot;')))
  assert.match(html, new RegExp(serializeAction({ type: 'cancelDraft' }).replaceAll('"', '&quot;')))
  assert.doesNotMatch(renderProfileEditForm(editView()), /class="edit-errors"/)
})
