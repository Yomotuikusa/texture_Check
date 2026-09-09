export interface ExportRoot { label: string; token: string }

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

declare function require(moduleName: string): any

const TOKEN_KEY = 'gta.exportRoot.token'
const LABEL_KEY = 'gta.exportRoot.label'

function uxpStorage(): any {
  const { storage } = require('uxp')
  return storage
}

function localStore(storage: any): any {
  return storage.localStorage ?? globalThis.localStorage
}

function expired(error: unknown): Error {
  const detail = error instanceof Error ? error.message : String(error)
  return new Error(`ExportRootExpired: ${detail}`)
}

/** 保存済みトークンからルートを復元する。トークンが無効なら破棄する。 */
export async function loadExportRoot(): Promise<ExportRoot | null> {
  const storage = uxpStorage()
  const store = localStore(storage)
  const token = store.getItem(TOKEN_KEY)
  const label = store.getItem(LABEL_KEY)
  if (typeof token !== 'string' || token.length === 0 || typeof label !== 'string') return null
  try {
    await storage.localFileSystem.getEntryForPersistentToken(token)
    return { label, token }
  } catch {
    store.removeItem(TOKEN_KEY)
    store.removeItem(LABEL_KEY)
    return null
  }
}

/** フォルダを選び、persistent token と表示ラベルを保存する。 */
export async function chooseExportRoot(): Promise<ExportRoot | null> {
  const storage = uxpStorage()
  const folder = await storage.localFileSystem.getFolder()
  if (folder === null) return null
  const token = await storage.localFileSystem.createPersistentToken(folder)
  const root = { label: folder.name, token }
  const store = localStore(storage)
  store.setItem(TOKEN_KEY, root.token)
  store.setItem(LABEL_KEY, root.label)
  return root
}

function relativeParts(relativeDir: string): string[] {
  if (relativeDir === '') return []
  const parts = relativeDir.split('/')
  if (parts.some((part) => part === '' || part === '.' || part === '..')) {
    throw new Error(`Invalid relative export directory: ${relativeDir}`)
  }
  return parts
}

/** persistent token のルートから相対フォルダを解決し、無ければ作る。 */
export async function resolveFolder(root: ExportRoot, relativeDir: string): Promise<unknown> {
  const storage = uxpStorage()
  const parts = relativeParts(relativeDir)
  try {
    let folder: any = await storage.localFileSystem.getEntryForPersistentToken(root.token)
    for (const part of parts) {
      const entries = await folder.getEntries()
      const existing = entries.find((entry: any) => entry.name === part)
      if (existing !== undefined) {
        if (existing.isFolder !== true) throw new Error(`Export path is a file: ${part}`)
        folder = existing
      } else {
        folder = await folder.createFolder(part)
      }
    }
    return folder
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('ExportRootExpired:')) throw error
    throw expired(error)
  }
}

/** UXP の localStorage(無ければ globalThis.localStorage)を返す。 */
export function panelStorage(): KeyValueStorage {
  return localStore(uxpStorage()) as KeyValueStorage
}
