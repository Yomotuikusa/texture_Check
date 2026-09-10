import assert from 'node:assert/strict'
import test from 'node:test'
import { MAP_KINDS } from '../../Profile/types.ts'
import { MAP_LABELS, MAP_OPTIONS, field } from '../editFields.ts'
import { integer, invalid, isMapKind } from '../draftValues.ts'
import { profile } from './fixtures.ts'

test('draft value helpers validate integers and map kinds', () => {
  assert.equal(integer('maxSize', '12'), 12)
  assert.equal(integer('maxSize', '1.5'), 'maxSize must be an integer')
  assert.equal(integer('maxSize', '-12'), -12)
  assert.equal(isMapKind('AO'), true)
  assert.equal(isMapKind('ao'), false)
})

test('invalid preserves the original draft reference and reports the error', () => {
  const draft = profile()
  assert.deepEqual(invalid(draft, 'bad value'), { draft, error: 'bad value' })
})

test('map options follow the canonical map kind order and labels', () => {
  assert.deepEqual(MAP_OPTIONS.map((option) => option.value), MAP_KINDS)
  assert.equal(MAP_LABELS.BaseColor, 'ベースカラー')
  assert.equal(MAP_OPTIONS.find((option) => option.value === 'AO')?.label, 'AO')
})

test('field omits options unless options are provided', () => {
  assert.deepEqual(field('a', 'A', 'text', 'v'), {
    field: 'a', label: 'A', kind: 'text', value: 'v',
  })
  assert.deepEqual(field('a', 'A', 'select', 'v', []), {
    field: 'a', label: 'A', kind: 'select', value: 'v', options: [],
  })
})
