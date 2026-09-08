import { listBuiltinProfiles } from '../Profile/index.ts'
import { renderPanel, parseAction, PANEL_CSS, type PanelAction } from '../PanelUI/index.ts'
import { buildCheckView, buildExportView, buildSettingsView, type AppState } from '../ViewModel/index.ts'
import { chooseExportRoot, loadExportRoot, type ExportRoot } from './uxpStorage.ts'
import { createUxpPort } from './uxpPort.ts'
import {
  initialState,
  withBusy,
  withExportRoot,
} from './state.ts'
import { applyAction, type ActionContext } from './actions.ts'

declare function require(moduleName: string): any

const panelDocument = document
const panelRoot = panelDocument.getElementById('gta-root') as HTMLElement
const styleElement = panelDocument.getElementById('gta-style') as HTMLStyleElement
const builtinProfiles = listBuiltinProfiles()
let state: AppState = initialState(builtinProfiles[0], builtinProfiles)
let exportRoot: ExportRoot | null = null
let notificationSubscribed = false

function render(): void {
  panelRoot.innerHTML = renderPanel({
    activeTab: state.activeTab,
    check: buildCheckView(state),
    export: buildExportView(state),
    settings: buildSettingsView(state),
  })
}

function notify(message: string): void {
  const { core } = require('photoshop')
  void core.showAlert({ message })
}

function confirmDestructive(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = panelDocument.createElement('dialog') as HTMLDialogElement
    const form = panelDocument.createElement('form')
    form.method = 'dialog'
    const text = panelDocument.createElement('p')
    text.textContent = message
    const cancel = panelDocument.createElement('button')
    cancel.value = 'cancel'
    cancel.textContent = 'Cancel'
    const ok = panelDocument.createElement('button')
    ok.value = 'ok'
    ok.textContent = 'OK'
    form.append(text, cancel, ok)
    dialog.append(form)
    const finish = (): void => {
      resolve(dialog.returnValue === 'ok')
      dialog.remove()
    }
    dialog.addEventListener('close', finish, { once: true })
    panelDocument.body.appendChild(dialog)
    dialog.showModal()
  })
}

const port = createUxpPort(() => exportRoot)
const context: ActionContext = {
  port,
  confirmDestructive,
  notify,
  pickExportRoot: async () => {
    const selected = await chooseExportRoot()
    if (selected !== null) exportRoot = selected
    return selected?.label ?? null
  },
  clearExportRoot: () => {
    exportRoot = null
  },
  reportProgress: (busy) => {
    state = withBusy(state, busy)
    render()
  },
  profileById: (profileId) => builtinProfiles.find((profile) => profile.id === profileId) ?? null,
}

function actionElement(target: EventTarget | null): HTMLElement | null {
  let element = target as HTMLElement | null
  while (element !== null && element !== panelRoot) {
    if (element.dataset.action !== undefined) return element
    element = element.parentElement
  }
  if (target instanceof HTMLSelectElement) {
    return target.selectedOptions[0] ?? null
  }
  return null
}

async function dispatch(raw: string): Promise<void> {
  const action: PanelAction | null = parseAction(raw)
  if (action === null) return
  state = await applyAction(state, action, context)
  render()
}

function handleEvent(event: Event): void {
  const element = actionElement(event.target)
  const raw = element?.dataset.action
  if (raw !== undefined) void dispatch(raw)
}

async function refreshDocument(): Promise<void> {
  state = await applyAction(state, { type: 'validate' }, context)
  render()
}

function subscribeToDocumentChanges(): void {
  try {
    const { action } = require('photoshop')
    action.addNotificationListener(['open', 'close', 'select'], () => { void refreshDocument() })
    notificationSubscribed = true
  } catch {
    notificationSubscribed = false
  }
}

async function start(): Promise<void> {
  styleElement.textContent = PANEL_CSS
  panelRoot.addEventListener('click', handleEvent)
  panelRoot.addEventListener('change', handleEvent)
  panelDocument.defaultView?.addEventListener('focus', () => {
    if (!notificationSubscribed) void refreshDocument()
  })
  exportRoot = await loadExportRoot()
  state = withExportRoot(state, exportRoot?.label ?? null)
  subscribeToDocumentChanges()
  await refreshDocument()
}

void start()
