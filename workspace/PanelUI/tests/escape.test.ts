import assert from 'node:assert/strict'
import test from 'node:test'
import { escapeAttr, escapeHtml } from '../escape.ts'

test('escapes HTML text and attribute characters in the required order', () => {
  const cases: [string, string][] = [
    ['a<b>c', 'a&lt;b&gt;c'],
    ['a&b', 'a&amp;b'],
    ['a"b', 'a&quot;b'],
    ["a'b", 'a&#39;b'],
    ['&lt;', '&amp;lt;'],
    ['', ''],
    ['普通の文字', '普通の文字'],
  ]
  for (const [input, expected] of cases) {
    assert.equal(escapeHtml(input), expected)
    assert.equal(escapeAttr(input), expected)
  }
})
