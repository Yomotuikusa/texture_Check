import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'

async function javascriptFiles(directory: string): Promise<string[]> {
  const result: string[] = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) result.push(...await javascriptFiles(fullPath))
    else if (entry.name.endsWith('.js')) result.push(fullPath)
  }
  return result
}

test('build creates a self-contained JavaScript plugin tree', async () => {
  const output = await mkdtemp(path.join(tmpdir(), 'gta-build-'))
  const helper = path.join(await mkdtemp(path.join(tmpdir(), 'gta-helper-')), 'syntax.cjs')
  await writeFile(helper, "const fs=require('fs'); const vm=require('vm'); const source=fs.readFileSync(process.argv[2],'utf8'); new vm.SourceTextModule(source,{identifier:process.argv[2]});")
  const result = spawnSync(process.execPath, ['PluginShell/build.mjs', output], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  for (const required of ['manifest.json', 'index.html', 'PluginShell/main.js']) {
    const content = await readFile(path.join(output, required))
    assert.ok(content.length > 0, required)
  }
  for (const file of await javascriptFiles(output)) {
    if (file === helper) continue
    const source = await readFile(file, 'utf8')
    assert.doesNotMatch(source, /from\s+['"](?:photoshop|uxp)['"]\s*$/m)
    assert.doesNotMatch(source, /\/tests\//)
    const imports = [...source.matchAll(/(?:from\s+|import\s*\(\s*)(['"])(\.\.?\/[^'"]+)\1/g)]
    for (const match of imports) {
      assert.ok(!match[2].endsWith('.ts'), `${file}: ${match[2]}`)
      const resolved = path.resolve(path.dirname(file), match[2])
      assert.ok(await readFile(resolved).then(() => true).catch(() => false), `${file}: ${match[2]}`)
    }
    const checked = spawnSync(process.execPath, ['--experimental-vm-modules', helper, file], { encoding: 'utf8' })
    assert.equal(checked.status, 0, `${file}: ${checked.stderr}`)
  }
})
