import { serializeAction, type PanelAction } from './actions.ts'
import { escapeAttr, escapeHtml } from './escape.ts'
import { renderCheckTab } from './check.ts'
import { renderExportTab } from './export.ts'
import { renderSettingsTab } from './settings.ts'
import type { CheckViewModel, ExportViewModel, SettingsViewModel, TabId } from '../ViewModel/types.ts'

export interface PanelViewModel {
  activeTab: TabId
  check: CheckViewModel
  export: ExportViewModel
  settings: SettingsViewModel
}

function tabButton(tab: TabId, label: string, activeTab: TabId): string {
  const active = tab === activeTab ? ' data-active="true"' : ''
  const action: PanelAction = { type: 'selectTab', tab }
  return `<button class="tab" data-tab="${escapeAttr(tab)}"${active} data-action="${escapeAttr(serializeAction(action))}">${escapeHtml(label)}</button>`
}

export function renderPanel(vm: PanelViewModel): string {
  const body = vm.activeTab === 'export'
    ? renderExportTab(vm.export)
    : vm.activeTab === 'settings'
      ? renderSettingsTab(vm.settings)
      : renderCheckTab(vm.check)
  return `<div class="panel"><nav class="tabs" aria-label="Panel tabs">${tabButton('check', 'CHECK', vm.activeTab)}${tabButton('export', 'EXPORT', vm.activeTab)}${tabButton('settings', 'SETTINGS', vm.activeTab)}</nav><main class="tab-content">${body}</main></div>`
}
