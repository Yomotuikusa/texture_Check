import { serializeAction, type PanelAction } from './actions.ts'
import { escapeAttr, escapeHtml } from './escape.ts'
import { renderProfileEditForm } from './profileEdit.ts'
import type { SettingsViewModel } from '../ViewModel/types.ts'

function actionAttr(action: PanelAction): string {
  return `data-action="${escapeAttr(serializeAction(action))}"`
}

function profileButton(label: string, action: PanelAction, disabled = false): string {
  return `<button ${actionAttr(action)}${disabled ? ' disabled' : ''}>${escapeHtml(label)}</button>`
}

function severityDisplay(severity: SettingsViewModel['ruleToggles'][number]['severity']): string {
  if (severity === 'error') return '<span class="rule-severity tone-error">エラー</span>'
  if (severity === 'warning') return '<span class="rule-severity tone-warn">警告</span>'
  return '<span class="rule-severity muted">無効</span>'
}

export function renderSettingsTab(vm: SettingsViewModel): string {
  if (vm.editing) return `<section class="settings-tab">${renderProfileEditForm(vm.edit!)}</section>`

  const profiles = vm.profileOptions.map((option) => {
    const selected = option.selected ? ' selected' : ''
    return `<option value="${escapeAttr(option.id)}"${selected} ${actionAttr({ type: 'selectProfile', profileId: option.id })}>${escapeHtml(option.displayName)}</option>`
  }).join('')
  const rules = vm.ruleToggles.map((rule) => {
    const checked = rule.enabled ? ' checked' : ''
    return `<label class="rule-row"><input type="checkbox"${checked} ${actionAttr({ type: 'toggleRule', ruleId: rule.ruleId })}><span>${escapeHtml(rule.label)}</span>${severityDisplay(rule.severity)}</label>`
  }).join('')
  const packingLines = vm.packingSummaryLines.map((line) => `<p class="meta">${escapeHtml(line)}</p>`).join('')
  const profileActions = `<div class="actions profile-actions">${profileButton('複製して編集', { type: 'duplicateProfile' })}${profileButton('編集', { type: 'editProfile' }, !vm.currentIsUser)}${profileButton('削除', { type: 'deleteProfile' }, !vm.currentIsUser)}${profileButton('JSON書き出し', { type: 'exportProfileJson' })}${profileButton('JSON読み込み', { type: 'importProfileJson' })}</div>`
  return `<section class="settings-tab">
  <section class="section profile-section"><h2 class="section-title">Profile</h2><select class="profile-select" aria-label="Profile">${profiles}</select>${profileActions}</section>
  <section class="section rules-section"><h2 class="section-title">Rules</h2>${rules}</section>
  <section class="section settings-summary">
    <h2 class="section-title">Settings</h2>
    <p class="meta">${escapeHtml(vm.maxSizeLine)}</p>
    <p class="meta">${escapeHtml(vm.allowedSizesLine)}</p>
    <p class="meta">${escapeHtml(vm.powerOfTwoLine)}</p>
    <p class="meta">${escapeHtml(vm.squareLine)}</p>
    <p class="meta">${escapeHtml(vm.bitDepthLine)}</p>
    <p class="meta">${escapeHtml(vm.normalFormatLine)}</p>
    <p class="meta">${escapeHtml(vm.exportFormatLine)}</p>
    <p class="meta">${escapeHtml(vm.overwriteLine)}</p>
    <p class="meta">${escapeHtml(vm.destinationLine)}</p>
    <div class="packing-summary">${packingLines}</div>
  </section>
</section>`
}
