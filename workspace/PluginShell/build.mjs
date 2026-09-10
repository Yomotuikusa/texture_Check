import { promises as fs } from 'node:fs'
import path from 'node:path'
import { stripTypeScriptTypes } from 'node:module'
import { fileURLToPath } from 'node:url'
import { checkManifest } from './manifestCheck.ts'

const pluginDirectory = path.dirname(fileURLToPath(import.meta.url))
const sourceRoot = path.resolve(pluginDirectory, '..')
const outputRoot = path.resolve(process.cwd(), process.argv[2] ?? 'dist')
const manifestPath = path.join(pluginDirectory, 'manifest.json')
const entryModule = 'PluginShell/main.js'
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

/** `PluginShell/actions.js` のような、出力ルート起点の module id を作る。 */
function moduleIdOf(sourcePath) {
  return path.relative(sourceRoot, sourcePath).split(path.sep).join('/').slice(0, -3) + '.js'
}

/** import 元の module id を、相対指定子から解決する。 */
function resolveSpecifier(fromModuleId, specifier) {
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromModuleId), specifier))
  return resolved.endsWith('.ts') ? `${resolved.slice(0, -3)}.js` : resolved
}

/** `A, B as C` を { from, to } の並びへ分解する。 */
function bindings(names) {
  return names.split(',').map((part) => part.trim()).filter((part) => part.length > 0)
    .map((part) => {
      const [from, to] = part.split(/\s+as\s+/)
      return { from, to: to ?? from }
    })
}

/**
 * 型除去済みの ESM を、__req/exports だけを使う関数本体へ書き換える。
 * UXP は `<script type="module">` を実行しないため、モジュール構文を残せない。
 */
function toModuleBody(source, moduleId) {
  const tail = []
  const required = new Set()
  const req = (specifier) => {
    const id = resolveSpecifier(moduleId, specifier)
    required.add(id)
    return `__req(${JSON.stringify(id)})`
  }

  let body = source
    .replace(/^export\s*\*\s*from\s*(['"])([^'"]+)\1[ \t]*;?/gm,
      (_match, _quote, specifier) => `__all(exports, ${req(specifier)});`)
    .replace(/^export\s*\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2[ \t]*;?/gm,
      (_match, names, _quote, specifier) => {
        const assignments = bindings(names).map((b) => `exports.${b.to} = __m.${b.from};`)
        return `{ const __m = ${req(specifier)}; ${assignments.join(' ')} }`
      })
    .replace(/^import\s*\{([\s\S]*?)\}\s*from\s*(['"])([^'"]+)\2[ \t]*;?/gm,
      (_match, names, _quote, specifier) => {
        const picks = bindings(names).map((b) => (b.from === b.to ? b.from : `${b.from}: ${b.to}`))
        return `const { ${picks.join(', ')} } = ${req(specifier)};`
      })
    .replace(/^import\s*(['"])([^'"]+)\1[ \t]*;?/gm,
      (_match, _quote, specifier) => `${req(specifier)};`)
    .replace(/^export\s+(async\s+function|function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm,
      (_match, keyword, name) => {
        tail.push(`exports.${name} = ${name};`)
        return `${keyword} ${name}`
      })
    .replace(/^export\s*\{([^}]*)\}[ \t]*;?/gm, (_match, names) => {
      for (const b of bindings(names)) tail.push(`exports.${b.to} = ${b.from};`)
      return ''
    })

  const leftover = body.match(/^(?:import|export)(?![\w$:]).*$/m)
  if (leftover !== null) throw new Error(`${moduleId}: unsupported module syntax: ${leftover[0].trim()}`)
  return { body: `${body}\n${tail.join('\n')}\n`, required: [...required] }
}

/** 依存グラフに循環があれば、その経路を返す。 */
function findCycle(dependencies) {
  const visiting = new Set()
  const done = new Set()
  const walk = (id, trail) => {
    if (visiting.has(id)) return [...trail, id]
    if (done.has(id)) return null
    visiting.add(id)
    for (const next of dependencies.get(id) ?? []) {
      const cycle = walk(next, [...trail, id])
      if (cycle !== null) return cycle
    }
    visiting.delete(id)
    done.add(id)
    return null
  }
  for (const id of dependencies.keys()) {
    const cycle = walk(id, [])
    if (cycle !== null) return cycle
  }
  return null
}

const modules = []
const dependencies = new Map()
for (const folder of sourceFolders) {
  for (const sourcePath of await filesUnder(path.join(sourceRoot, folder))) {
    const moduleId = moduleIdOf(sourcePath)
    const source = stripTypeScriptTypes(await fs.readFile(sourcePath, 'utf8'))
    const { body, required } = toModuleBody(source, moduleId)
    modules.push({ moduleId, body })
    dependencies.set(moduleId, required)
  }
}

for (const [moduleId, required] of dependencies) {
  for (const id of required) {
    if (!dependencies.has(id)) throw new Error(`${moduleId}: unresolved import ${id}`)
  }
}
if (!dependencies.has(entryModule)) throw new Error(`missing entry module ${entryModule}`)
const cycle = findCycle(dependencies)
if (cycle !== null) throw new Error(`circular imports: ${cycle.join(' -> ')}`)

const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'))
const manifestProblems = checkManifest(manifest)
if (manifestProblems.length > 0) {
  throw new Error(manifestProblems
    .map(({ field, message }) => `manifest.json: ${field}: ${message}`)
    .join('\n'))
}

const bundle = `// Generated by PluginShell/build.mjs. Do not edit.
(function () {
  'use strict'
  var __mods = {}
  var __cache = {}
  function __req(id) {
    if (Object.prototype.hasOwnProperty.call(__cache, id)) return __cache[id]
    var exports = (__cache[id] = {})
    __mods[id](exports)
    return exports
  }
  function __all(exports, source) {
    for (var key in source) exports[key] = source[key]
  }
${modules.map(({ moduleId, body }) =>
  `  __mods[${JSON.stringify(moduleId)}] = function (exports) {\n${body}\n  }`).join('\n')}
  __req(${JSON.stringify(entryModule)})
})()
`

await fs.rm(outputRoot, { recursive: true, force: true })
await fs.mkdir(outputRoot, { recursive: true })
await fs.writeFile(path.join(outputRoot, 'plugin.js'), bundle)
await fs.copyFile(manifestPath, path.join(outputRoot, 'manifest.json'))
await fs.copyFile(path.join(pluginDirectory, 'index.html'), path.join(outputRoot, 'index.html'))
