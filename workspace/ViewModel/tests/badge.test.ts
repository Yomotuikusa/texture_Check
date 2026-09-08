import assert from 'node:assert/strict'
import test from 'node:test'
import { badgeFor, toneForSeverity } from '../badge.ts'

test('badgeFor maps every tone to its symbol', () => {
  assert.deepEqual(badgeFor('pass'), { symbol: '✓', tone: 'pass' })
  assert.deepEqual(badgeFor('warn'), { symbol: '⚠', tone: 'warn' })
  assert.deepEqual(badgeFor('error'), { symbol: '✕', tone: 'error' })
  assert.deepEqual(badgeFor('info'), { symbol: '●', tone: 'info' })
})

test('toneForSeverity maps validation severities', () => {
  assert.equal(toneForSeverity('error'), 'error')
  assert.equal(toneForSeverity('warning'), 'warn')
  assert.equal(toneForSeverity('info'), 'info')
})
