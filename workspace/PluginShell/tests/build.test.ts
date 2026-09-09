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
    querySelector() { return null },
  }
}

/**
 * `gta-root` は innerHTML を代入するたびに `.tab-content` ノードを作り直す
 * (実 DOM で innerHTML 代入が子ノードを丸ごと差し替えるのを模す)ことで、
 * main.ts がスクロール位置を明示的に引き継いでいるかを検証できるようにする。
 * `addEventListener` はリスナーを記録し、`dispatch` から手動で発火させる。
 */
function fakePanelRoot(): Record<string, unknown> {
  let html = ''
  let tabContent: { scrollTop: number } | null = null
  const listeners: Record<string, Array<(event: unknown) => void>> = {}
  return {
    id: 'gta-root', textContent: '', style: {}, children: [],
    addEventListener(type: string, listener: (event: unknown) => void) {
      (listeners[type] ??= []).push(listener)
    },
    appendChild() {}, append() {}, remove() {}, showModal() {},
    get innerHTML(): string { return html },
    set innerHTML(value: string) {
      html = value
      tabContent = /class="tab-content"/.test(value) ? { scrollTop: 0 } : null
    },
    querySelector(selector: string) { return selector === '.tab-content' ? tabContent : null },
    dispatch(type: string, event: unknown) {
      for (const listener of listeners[type] ?? []) listener(event)
    },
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

/** `photoshop`/`uxp` の require モックを、実 API を叩かない範囲で用意する。 */
function fakeHostModules(): { photoshop: Record<string, unknown>; uxp: Record<string, unknown> } {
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
  return { photoshop, uxp }
}

/** ビルド済みバンドルを、`gta-root` に渡した疑似ノードで起動する。 */
async function runBundle(bundle: string, panelRoot: Record<string, unknown>): Promise<Record<string, Record<string, unknown>>> {
  const nodes: Record<string, Record<string, unknown>> = {
    'gta-root': panelRoot,
    'gta-style': fakeElement('gta-style'),
  }
  const { photoshop, uxp } = fakeHostModules()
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
  return nodes
}

test('the bundle renders the panel using only document and require', async () => {
  const { bundle } = await build()
  const nodes = await runBundle(bundle, fakeElement('gta-root'))

  assert.ok((nodes['gta-style'].textContent as string).length > 0, 'panel CSS was not applied')
  const rendered = nodes['gta-root'].innerHTML as string
  assert.match(rendered, /data-tab="check"/)
  assert.match(rendered, /data-tab="export"/)
  assert.match(rendered, /data-tab="settings"/)
})

test('re-rendering after a panel action keeps the .tab-content scroll position', async () => {
  const { bundle } = await build()
  const panelRoot = fakePanelRoot()
  const nodes = await runBundle(bundle, panelRoot)

  const scrollContainer = (nodes['gta-root'] as unknown as { querySelector(selector: string): { scrollTop: number } | null }).querySelector('.tab-content')
  assert.ok(scrollContainer !== null, '.tab-content was not rendered')
  scrollContainer!.scrollTop = 150

  const target = { dataset: { action: JSON.stringify({ type: 'selectTab', tab: 'export' }) }, parentElement: null }
  ;(nodes['gta-root'] as unknown as { dispatch(type: string, event: unknown): void }).dispatch('click', { target })
  await new Promise((resolve) => setTimeout(resolve, 50))

  const scrollContainerAfter = (nodes['gta-root'] as unknown as { querySelector(selector: string): { scrollTop: number } | null }).querySelector('.tab-content')
  assert.equal(scrollContainerAfter?.scrollTop, 150)
})
