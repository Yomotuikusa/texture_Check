import { serializeAction, type PanelAction } from './actions.ts'
import { escapeAttr, escapeHtml } from './escape.ts'
import { renderButton } from './button.ts'
import type {
  FieldVM,
  PackingEditVM,
  ProfileEditViewModel,
} from '../ViewModel/types.ts'

function actionAttr(action: PanelAction): string {
  return `data-action="${escapeAttr(serializeAction(action))}"`
}

function editAction(field: string): string {
  return actionAttr({ type: 'editDraft', field, value: '' })
}

function renderFields(fields: FieldVM[]): string {
  return fields.map(renderField).join('')
}

export function renderField(field: FieldVM): string {
  const action = editAction(field.field)
  if (field.kind === 'checkbox') {
    const checked = field.value === 'on' ? ' checked' : ''
    return `<label class="field"><input type="checkbox" class="field-input"${checked} ${action}><span class="field-label">${escapeHtml(field.label)}</span></label>`
  }
  if (field.kind === 'select') {
    const options = (field.options ?? []).map((option) => {
      const selected = option.value === field.value ? ' selected' : ''
      return `<option value="${escapeAttr(option.value)}"${selected}>${escapeHtml(option.label)}</option>`
    }).join('')
    return `<label class="field"><span class="field-label">${escapeHtml(field.label)}</span><select class="field-input" ${action}>${options}</select></label>`
  }
  return `<label class="field"><span class="field-label">${escapeHtml(field.label)}</span><input type="${field.kind}" class="field-input" value="${escapeAttr(field.value)}" ${action}></label>`
}

function section(title: string, content: string): string {
  return `<section class="section edit-section"><h2 class="section-title">${escapeHtml(title)}</h2>${content}</section>`
}

function renderOutputs(vm: ProfileEditViewModel): string {
  const outputs = vm.outputs.map((output) =>
    `<div class="edit-output"><h3>${escapeHtml(output.outputKey)}</h3>${renderFields(output.fields)}</div>`,
  ).join('')
  return section('出力', `${renderFields(vm.exportFields)}${outputs}`)
}

function renderAliases(vm: ProfileEditViewModel): string {
  const aliases = vm.aliases.map((alias) => {
    const remove = { type: 'editDraft' as const, field: alias.removeField, value: '' }
    return `<div class="edit-alias"><span class="edit-alias-key">${escapeHtml(alias.key)}</span>${renderField(alias.mapField)}${renderButton('btn', remove, '削除')}</div>`
  }).join('')
  return section('マップ別名', `${aliases}${renderField(vm.addAliasField)}`)
}

function renderPackingItem(item: PackingEditVM): string {
  const channels = item.channels.map((channel) =>
    `<div class="edit-channel"><span class="packing-channel">${escapeHtml(channel.channel)}</span><span class="packing-summary">${escapeHtml(channel.summary)}</span>${renderFields(channel.fields)}</div>`,
  ).join('')
  return `<div class="edit-output"><h3>${escapeHtml(item.outputKey)}</h3>${channels}</div>`
}

function renderPacking(vm: ProfileEditViewModel): string {
  return section('パッキング', vm.packing.map(renderPackingItem).join(''))
}

export function renderProfileEditForm(vm: ProfileEditViewModel): string {
  const errors = vm.errors.length === 0 ? ''
    : `<ul class="edit-errors">${vm.errors.map((error) => `<li class="edit-error">${escapeHtml(error)}</li>`).join('')}</ul>`
  const actions = `<div class="actions edit-actions">${renderButton('btn', { type: 'saveDraft' }, '保存')}${renderButton('btn', { type: 'cancelDraft' }, 'キャンセル')}</div>`
  return `<h2 class="edit-title">${escapeHtml(vm.title)}</h2>${errors}${section('基本', renderFields(vm.general))}${section('マップ', renderFields(vm.maps))}${section('ルール', renderFields(vm.rules))}${renderOutputs(vm)}${renderAliases(vm)}${renderPacking(vm)}${actions}`
}
