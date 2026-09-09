declare function require(moduleName: string): any

/** JSON ファイルを選ばせて中身を返す。キャンセルなら null */
export async function pickProfileJson(): Promise<string | null> {
  const { storage } = require('uxp')
  const file = await storage.localFileSystem.getFileForOpening({ types: ['json'] })
  if (file === null) return null
  return file.read({ format: storage.formats.utf8 })
}

/** 保存先を選ばせて text を書く。キャンセルなら false */
export async function saveProfileJson(suggestedName: string, text: string): Promise<boolean> {
  const { storage } = require('uxp')
  const file = await storage.localFileSystem.getFileForSaving(suggestedName, { types: ['json'] })
  if (file === null) return false
  await file.write(text, { format: storage.formats.utf8 })
  return true
}
