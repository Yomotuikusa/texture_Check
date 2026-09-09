import type { ExistingFileInfo } from '../ExportPlan/types.ts'
import type { ExportRoot } from './uxpStorage.ts'
import { resolveFolder } from './uxpStorage.ts'

declare function require(moduleName: string): any

function missing(): Error {
  return new Error('ExportRootMissing: choose an export root first')
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function parts(relativePath: string): { directory: string; fileName: string } {
  const segments = relativePath.split('/')
  const fileName = segments.pop() ?? ''
  if (fileName === '' || fileName === '.' || fileName === '..'
    || segments.some((part) => part === '' || part === '.' || part === '..')) {
    throw new Error(`Invalid relative export path: ${relativePath}`)
  }
  return { directory: segments.join('/'), fileName }
}

/** Export root 配下のファイルを列挙する。 */
export async function listExisting(
  root: ExportRoot | null,
  relativeDir: string,
): Promise<ExistingFileInfo[]> {
  if (root === null) throw missing()
  try {
    const folder: any = await resolveFolder(root, relativeDir)
    const entries = await folder.getEntries()
    const files: ExistingFileInfo[] = []
    for (const entry of entries) {
      if (entry.isFile !== true) continue
      const metadata = await entry.getMetadata()
      files.push({ fileName: entry.name, mtimeMs: metadata.dateModified.getTime() })
    }
    return files
  } catch (error) {
    if (errorText(error).startsWith('ExportRootExpired:')) throw error
    throw new Error(`ExportRootExpired: ${errorText(error)}`)
  }
}

/** Export root 配下へバイナリを書き込む。 */
export async function writeFile(
  root: ExportRoot | null,
  relativePath: string,
  bytes: Uint8Array,
): Promise<void> {
  if (root === null) throw missing()
  const target = parts(relativePath)
  try {
    const folder: any = await resolveFolder(root, target.directory)
    const storage = require('uxp').storage
    const file = await folder.createFile(target.fileName, { overwrite: true })
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    await file.write(buffer, { format: storage.formats.binary })
  } catch (error) {
    if (errorText(error).startsWith('ExportRootExpired:')) throw error
    throw new Error(`ExportRootExpired: ${errorText(error)}`)
  }
}
