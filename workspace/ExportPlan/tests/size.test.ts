import assert from 'node:assert/strict'
import test from 'node:test'
import { NO_OVERRIDES, resolveExportSize } from '../index.ts'
import { profile, snapshot } from './fixtures.ts'

test('resolveExportSize clamps each side independently without power-of-two rounding', () => {
  const p = profile({ maxSize: 2048 })
  assert.deepEqual(resolveExportSize(snapshot({ width: 2048, height: 2048 }), p, NO_OVERRIDES), {
    width: 2048, height: 2048, resizedFrom: null,
  })
  assert.deepEqual(resolveExportSize(snapshot({ width: 4096, height: 4096 }), p, NO_OVERRIDES), {
    width: 2048, height: 2048, resizedFrom: { width: 4096, height: 4096 },
  })
  assert.deepEqual(resolveExportSize(snapshot({ width: 4096, height: 1024 }), p, NO_OVERRIDES), {
    width: 2048, height: 1024, resizedFrom: { width: 4096, height: 1024 },
  })
  assert.deepEqual(resolveExportSize(snapshot({ width: 1800, height: 2048 }), p, NO_OVERRIDES), {
    width: 1800, height: 2048, resizedFrom: null,
  })
})

test('resolveExportSize gives an explicit override priority and tracks only actual changes', () => {
  const p = profile({ maxSize: 2048 })
  assert.deepEqual(resolveExportSize(snapshot({ width: 1800, height: 2048 }), p, {
    size: { width: 1024, height: 2048 }, assetName: null,
  }), { width: 1024, height: 2048, resizedFrom: { width: 1800, height: 2048 } })
  assert.deepEqual(resolveExportSize(snapshot({ width: 2048, height: 2048 }), p, {
    size: { width: 2048, height: 2048 }, assetName: null,
  }), { width: 2048, height: 2048, resizedFrom: null })
})
