import { promises as fs } from 'node:fs'
import path from 'node:path'
import { stripTypeScriptTypes } from 'node:module'
import { fileURLToPath } from 'node:url'

const pluginDirectory = path.dirname(fileURLToPath(import.meta.url))
const sourceRoot = path.resolve(pluginDirectory, '..')
const outputRoot = path.resolve(process.cwd(), process.argv[2] ?? 'dist')
const sourceFolders = [
  'Profile', 'Naming', 'AssetModel', 'Validation', 'Packing',
  'ExportPlan', 'PhotoshopPort', 'ViewModel', 'PanelUI', 'PluginShell',
]

async function filesUnder(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await filesUnder(fullPath))
    else if (entry.isFile() && entry.name.endsWith('.ts')
      && !fullPath.includes(`${path.sep}tests${path.sep}`)
      && !entry.name.endsWith('.test.ts')) files.push(fullPath)
  }
  return files
}

function rewriteImports(source) {
  return source.replace(/(from\s+|import\s*\(\s*)(['"])(\.\.?\/[^'"]+)\2/g,
    (match, prefix, quote, specifier) => `${prefix}${quote}${specifier.endsWith('.ts') ? `${specifier.slice(0, -3)}.js` : specifier}${quote}`)
}

await fs.rm(outputRoot, { recursive: true, force: true })
await fs.mkdir(outputRoot, { recursive: true })
for (const folder of sourceFolders) {
  const files = await filesUnder(path.join(sourceRoot, folder))
  for (const sourcePath of files) {
    const relative = path.relative(sourceRoot, sourcePath)
    const target = path.join(outputRoot, relative.slice(0, -3) + '.js')
    const source = await fs.readFile(sourcePath, 'utf8')
    const javascript = rewriteImports(stripTypeScriptTypes(source))
    await fs.mkdir(path.dirname(target), { recursive: true })
    await fs.writeFile(target, javascript)
  }
}
await fs.copyFile(path.join(pluginDirectory, 'manifest.json'), path.join(outputRoot, 'manifest.json'))
await fs.copyFile(path.join(pluginDirectory, 'index.html'), path.join(outputRoot, 'index.html'))
