import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { checkManifest } from '../manifestCheck.ts'

test('the shipped manifest passes manifest validation', async () => {
  const source = await readFile(new URL('../manifest.json', import.meta.url), 'utf8')
  assert.deepEqual(checkManifest(JSON.parse(source)), [])
})

test('manifest validation reports the required fields', () => {
  const problems = checkManifest({
    manifestVersion: 4,
    id: '',
    main: 'panel.html',
    host: [{ app: 'XD' }],
    entrypoints: [{ type: 'panel' }],
    requiredPermissions: { localFileSystem: 'none' },
  })
  for (const field of [
    'manifestVersion', 'id', 'main', 'host[0].app', 'host[0].minVersion',
    'entrypoints[0].id', 'requiredPermissions.localFileSystem',
  ]) assert.ok(problems.some((problem) => problem.field === field), field)
  assert.ok(checkManifest(null).length > 0)
})
