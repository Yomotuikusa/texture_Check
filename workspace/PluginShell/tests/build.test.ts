import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import vm from 'node:vm'

async function build(): Promise<{ bundle: string; html: string }> {
  const output = await mkdtemp(path.join(tmpdir(), 'gta-build-'))
  const result = spawnSync(process.execPath, ['PluginShell/build.mjs', output], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  for (const required of ['manifest.json', 'index.html', 'plugin.js']) {
    const content = await readFile(path.join(output, required))
    assert.ok(content.length > 0, required)
  }
  return {
    bundle: await readFile(path.join(output, 'plugin.js'), 'utf8'),
    html: await readFile(path.join(output, 'index.html'), 'utf8'),
  }
}

/** UXP のパネルが提供する範囲だけを模した最小の DOM。 */
function fakeElement(id: string): Record<string, unknown> {
  return {
    id, innerHTML: '', textContent: '', style: {}, children: [],
    addEventListener() {}, appendChild() {}, append() {}, remove() {}, showModal() {},
  }
}

test('build emits a classic script bundle without module syntax', async () => {
  const { bundle, html } = await build()
  assert.match(html, /<script src="\.\/plugin\.js"><\/script>/)
  assert.doesNotMatch(html, /type="module"/)
  assert.doesNotMatch(bundle, /^(?:import|export)(?![\w$:])/m)
  assert.doesNotMatch(bundle, /\/tests\//)
  assert.doesNotThrow(() => new vm.Script(bundle, { filename: 'plugin.js' }))
})

test('the bundle renders the panel using only document and require', async () => {
  const { bundle } = await build()
  const nodes: Record<string, Record<string, unknown>> = {
    'gta-root': fakeElement('gta-root'),
    'gta-style': fakeElement('gta-style'),
  }
  const photoshop = {
    app: { activeDocument: null },
    core: { showAlert() {}, async executeAsModal(run: () => Promise<void>) { await run() } },
    action: { addNotificationListener() {} },
    constants: {},
    imaging: {},
  }
  const uxp = {
    storage: {
      localFileSystem: {
        async getEntryWithUrl() { throw new Error('no entry') },
        async getEntryForPersistentToken() { throw new Error('expired') },
      },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      secureStorage: {},
    },
  }
  const context = vm.createContext({
    document: {
      getElementById: (id: string) => nodes[id] ?? null,
      createElement: (tag: string) => fakeElement(tag),
      body: fakeElement('body'),
      defaultView: { addEventListener() {} },
    },
    setTimeout,
    require: (name: string) => {
      if (name === 'photoshop') return photoshop
      if (name === 'uxp') return uxp
      throw new Error(`unexpected require(${name})`)
    },
  })

  vm.runInContext(bundle, context, { filename: 'plugin.js' })
  await new Promise((resolve) => setTimeout(resolve, 100))

  assert.ok((nodes['gta-style'].textContent as string).length > 0, 'panel CSS was not applied')
  const rendered = nodes['gta-root'].innerHTML as string
  assert.match(rendered, /data-tab="check"/)
  assert.match(rendered, /data-tab="export"/)
  assert.match(rendered, /data-tab="settings"/)
})
