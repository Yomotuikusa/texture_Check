import { serializeAction, type PanelAction } from './actions.ts'
import { escapeAttr, escapeHtml } from './escape.ts'
import type { SettingsViewModel } from '../ViewModel/types.ts'

function actionAttr(action: PanelAction): string {
  return `data-action="${escapeAttr(serializeAction(action))}"`
}

export function renderSettingsTab(vm: SettingsViewModel): string {
  const profiles = vm.profileOptions.map((option) => {
    const selected = option.selected ? ' selected' : ''
    return `<option value="${escapeAttr(option.id)}"${selected} ${actionAttr({ type: 'selectProfile', profileId: option.id })}>${escapeHtml(option.displayName)}</option>`
  }).join('')
  const rules = vm.ruleToggles.map((rule) => {
    const checked = rule.enabled ? ' checked' : ''
    return `<label class="rule-row"><input type="checkbox"${checked} ${actionAttr({ type: 'toggleRule', ruleId: rule.ruleId })}><span>${escapeHtml(rule.label)}</span></label>`
  }).join('')
  const packingLines = vm.packingSummaryLines.map((line) => `<p class="meta">${escapeHtml(line)}</p>`).join('')
  return `<section class="settings-tab">
  <section class="section profile-section"><h2 class="section-title">Profile</h2><select class="profile-select" aria-label="Profile">${profiles}</select></section>
  <section class="section rules-section"><h2 class="section-title">Rules</h2>${rules}</section>
  <section class="section settings-summary">
    <h2 class="section-title">Settings</h2>
    <p class="meta">${escapeHtml(vm.maxSizeLine)}</p>
    <p class="meta">${escapeHtml(vm.powerOfTwoLine)}</p>
    <p class="meta">${escapeHtml(vm.normalFormatLine)}</p>
    <p class="meta">${escapeHtml(vm.exportFormatLine)}</p>
    <p class="meta">${escapeHtml(vm.destinationLine)}</p>
    <div class="packing-summary">${packingLines}</div>
  </section>
</section>`
}
