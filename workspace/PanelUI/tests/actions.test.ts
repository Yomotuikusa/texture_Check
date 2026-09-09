import assert from 'node:assert/strict'
import test from 'node:test'
import { parseAction, serializeAction, type PanelAction } from '../actions.ts'

test('all PanelAction variants round-trip through JSON', () => {
  const actions: PanelAction[] = [
    { type: 'selectTab', tab: 'check' },
    { type: 'selectTab', tab: 'export' },
    { type: 'selectTab', tab: 'settings' },
    { type: 'validate' },
    { type: 'fixSafe' },
    { type: 'toggleIssue', issueId: 'issue-1' },
    { type: 'applyFix', issueId: 'issue-1', fixIndex: 2 },
    { type: 'chooseExportRoot' },
    { type: 'previewExport' },
    { type: 'runExport' },
    { type: 'selectProfile', profileId: 'UE5_Default' },
    { type: 'toggleRule', ruleId: 'documentAlphaChannels' },
    { type: 'duplicateProfile' },
    { type: 'editProfile' },
    { type: 'deleteProfile' },
    { type: 'exportProfileJson' },
    { type: 'importProfileJson' },
    { type: 'editDraft', field: 'maxSize', value: '' },
    { type: 'saveDraft' },
    { type: 'cancelDraft' },
  ]
  for (const action of actions) {
    assert.deepEqual(parseAction(serializeAction(action)), action)
  }
})

test('invalid action payloads return null without throwing', () => {
  const invalid = [
    '',
    'not json',
    '{"type":"unknown"}',
    '{"type":"applyFix"}',
    '{"type":"applyFix","issueId":"a","fixIndex":"x"}',
    '{"type":"selectTab","tab":"nope"}',
    '{"type":"editDraft","field":"","value":"x"}',
    '{"type":"editDraft","field":"maxSize"}',
    '{"type":"saveDraft","extra":1}',
    '[]',
  ]
  for (const raw of invalid) assert.equal(parseAction(raw), null)
  assert.equal(parseAction('{"type":"validate","extra":true}'), null)
})
