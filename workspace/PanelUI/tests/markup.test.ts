import assert from 'node:assert/strict'
import test from 'node:test'
import { parseAction } from '../actions.ts'
import { actionAttr, toneClass } from '../markup.ts'

test('builds escaped data-action attributes', () => {
  assert.equal(actionAttr({ type: 'validate' }), 'data-action="{&quot;type&quot;:&quot;validate&quot;}"')
})

test('builds escaped tone classes', () => {
  assert.equal(toneClass('warn'), 'tone-warn')
  assert.equal(toneClass('a"b'), 'tone-a&quot;b')
})

test('validates toggleRule actions against the canonical rule ids', () => {
  assert.deepEqual(
    parseAction('{"type":"toggleRule","ruleId":"requiredMaps"}'),
    { type: 'toggleRule', ruleId: 'requiredMaps' },
  )
  assert.equal(parseAction('{"type":"toggleRule","ruleId":"nope"}'), null)
})
