import type { Profile } from '../Profile/types.ts'
import { renderPanel, parseAction, PANEL_CSS, type PanelAction } from '../PanelUI/index.ts'
import { buildCheckView, buildExportView, buildSettingsView, type AppState } from '../ViewModel/index.ts'
import {
  chooseExportRoot, loadExportRoot, panelStorage, type ExportRoot,
} from './uxpStorage.ts'
import {
  allProfiles, loadActiveProfileId, loadUserProfiles, saveActiveProfileId, saveUserProfiles,
} from './profileStore.ts'
import { pickProfileJson, saveProfileJson } from './profileFiles.ts'
import { profileOptions, resolveInputValue } from './profileActions.ts'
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
const defaultProfile = allProfiles([])[0]
let userProfiles: Profile[] = []
let state: AppState = initialState(defaultProfile, profileOptions(userProfiles))
let exportRoot: ExportRoot | null = null
let notificationSubscribed = false
const storage = panelStorage()

/**
 * innerHTML の再描画は `.tab-content` を含めてノードを丸ごと作り直すため、
 * 何もしなければスクロール位置は毎回 0 に戻る(Issue の開閉など、内容量を
 * 変えない操作でもトップへ戻される不具合の原因)。旧ノードの scrollTop を
 * 読み、新ノードに書き戻すことでスクロール位置を引き継ぐ。
 */
function render(): void {
  const scrollTop = panelRoot.querySelector('.tab-content')?.scrollTop ?? 0
  panelRoot.innerHTML = renderPanel({
    activeTab: state.activeTab,
    check: buildCheckView(state),
    export: buildExportView(state),
    settings: buildSettingsView(state),
  })
  const scrollContainer = panelRoot.querySelector('.tab-content')
  if (scrollContainer !== null) scrollContainer.scrollTop = scrollTop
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
  profileById: (profileId) => allProfiles(userProfiles).find((profile) => profile.id === profileId) ?? null,
  profiles: {
    list: () => [...userProfiles],
    save: (profiles) => {
      userProfiles = [...profiles]
      saveUserProfiles(storage, userProfiles)
    },
    saveActiveId: (id) => saveActiveProfileId(storage, id),
  },
  pickProfileJson,
  saveProfileJson,
}

function actionElement(target: EventTarget | null): HTMLElement | null {
  let element = target as HTMLElement | null
  while (element !== null && element !== panelRoot) {
    if (element.dataset.action !== undefined) return element
    element = element.parentElement
  }
  const select = target as (HTMLElement & { selectedOptions?: ArrayLike<HTMLElement> }) | null
  if (select?.tagName?.toUpperCase() === 'SELECT') {
    return select.selectedOptions?.[0] ?? null
  }
  return null
}

async function dispatch(raw: string, source: HTMLElement | null = null): Promise<void> {
  const parsed: PanelAction | null = parseAction(raw)
  const action = parsed === null || source === null ? parsed : resolveInputValue(parsed, source)
  if (action === null) return
  state = await applyAction(state, action, context)
  render()
}

function handleEvent(event: Event): void {
  const element = actionElement(event.target)
  const raw = element?.dataset.action
  if (raw !== undefined) void dispatch(raw, element)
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
  const loaded = loadUserProfiles(storage)
  userProfiles = loaded.profiles
  const profiles = allProfiles(userProfiles)
  const activeId = loadActiveProfileId(storage)
  const active = profiles.find((profile) => profile.id === activeId) ?? profiles[0]
  state = initialState(active ?? defaultProfile, profileOptions(userProfiles))
  if (loaded.errors.length > 0) notify(`プロファイルの読み込みに失敗しました: ${loaded.errors.join('; ')}`)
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
