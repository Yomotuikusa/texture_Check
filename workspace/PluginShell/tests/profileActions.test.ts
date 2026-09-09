import assert from 'node:assert/strict'
import test from 'node:test'
import { getBuiltinProfile } from '../../Profile/index.ts'
import type { Profile } from '../../Profile/types.ts'
import { FakePhotoshop } from '../../PhotoshopPort/index.ts'
import type { PanelAction } from '../../PanelUI/index.ts'
import { applyAction, type ActionContext } from '../actions.ts'
import {
  applyProfileAction, profileOptions, resolveInputValue,
} from '../profileActions.ts'
import { initialState } from '../state.ts'
import { serializeProfile } from '../profileStore.ts'
import type { AppState } from '../../ViewModel/types.ts'

const builtin = getBuiltinProfile('UE5_Default')!

function user(id = 'Mine', displayName = id): Profile {
  return { ...builtin, id, displayName }
}

function makeState(profile: Profile = builtin, users: Profile[] = []): AppState {
  return initialState(profile, profileOptions(users))
}

function context(initial: Profile[] = [], options: {
  confirm?: boolean
  json?: string | null
} = {}): ActionContext & {
  stored: Profile[]
  notices: string[]
  active: string[]
  savedJson: [string, string][]
} {
  let stored = [...initial]
  const notices: string[] = []
  const active: string[] = []
  const savedJson: [string, string][] = []
  return {
    port: new FakePhotoshop(),
    confirmDestructive: async () => options.confirm ?? true,
    notify: (message) => notices.push(message),
    pickExportRoot: async () => null,
    clearExportRoot: () => undefined,
    reportProgress: () => undefined,
    profileById: (id) => [...[builtin], ...stored].find((item) => item.id === id) ?? null,
    profiles: {
      list: () => [...stored],
      save: (profiles) => { stored = [...profiles] },
      saveActiveId: (id) => active.push(id),
    },
    pickProfileJson: async () => options.json ?? null,
    saveProfileJson: async (name, text) => { savedJson.push([name, text]); return true },
    get stored() { return [...stored] },
    notices,
    active,
    savedJson,
  }
}

test('profileOptions puts builtins before users', () => {
  assert.deepEqual(profileOptions([user()]).map(({ id, builtin }) => ({ id, builtin })), [
    { id: 'UE5_Default', builtin: true }, { id: 'Unity_URP', builtin: true },
    { id: 'Mine', builtin: false },
  ])
})

test('duplicates, edits, and cancels drafts immutably', async () => {
  const ctx = context([user()])
  const original = makeState(builtin, [user()])
  const duplicate = await applyProfileAction(original, { type: 'duplicateProfile' }, ctx)
  assert.equal(duplicate.draft?.id, 'UE5_Default_Copy')
  assert.equal(duplicate.draftOriginalId, null)
  assert.equal(original.draft, null)

  const blocked = await applyProfileAction(original, { type: 'editProfile' }, ctx)
  assert.equal(blocked.draft, null)
  assert.equal(ctx.notices.length, 1)
  const mine = user()
  const edited = await applyProfileAction(makeState(mine, [mine]), { type: 'editProfile' }, context([mine]))
  assert.deepEqual(edited.draft, mine)
  assert.notEqual(edited.draft, mine)
  assert.equal(edited.draftOriginalId, 'Mine')
  const cancelled = await applyProfileAction(duplicate, { type: 'cancelDraft' }, ctx)
  assert.equal(cancelled.draft, null)
  assert.deepEqual(cancelled.draftErrors, [])
})

test('draft edits update valid values and report invalid values', async () => {
  const draft = user()
  const base = { ...makeState(), draft, draftOriginalId: null, draftErrors: [] }
  const changed = await applyProfileAction(base, { type: 'editDraft', field: 'maxSize', value: '1024' }, context())
  assert.equal(changed.draft?.maxSize, 1024)
  assert.deepEqual(changed.draftErrors, [])
  const invalid = await applyProfileAction(base, { type: 'editDraft', field: 'maxSize', value: 'x' }, context())
  assert.equal(invalid.draft?.maxSize, draft.maxSize)
  assert.equal(invalid.draftErrors.length, 1)
  assert.deepEqual(await applyProfileAction(makeState(), { type: 'editDraft', field: 'maxSize', value: '1' }, context()), makeState())
})

test('saveDraft validates, rejects builtin ids, and saves new profiles', async () => {
  const invalidDraft = { ...user(), maxSize: 32 }
  const invalidCtx = context()
  const invalid = await applyProfileAction({ ...makeState(), draft: invalidDraft, draftOriginalId: null, draftErrors: [] }, { type: 'saveDraft' }, invalidCtx)
  assert.ok(invalid.draftErrors.length > 0)
  assert.equal(invalidCtx.active.length, 0)

  const reservedCtx = context()
  const reserved = await applyProfileAction({ ...makeState(), draft: builtin, draftOriginalId: null, draftErrors: [] }, { type: 'saveDraft' }, reservedCtx)
  assert.ok(reserved.draftErrors.some((error) => error.includes('reserved for a builtin profile')))

  const created = user('New')
  const ctx = context()
  const saved = await applyProfileAction({ ...makeState(), draft: created, draftOriginalId: null, draftErrors: [] }, { type: 'saveDraft' }, ctx)
  assert.deepEqual(ctx.stored.map(({ id }) => id), ['New'])
  assert.equal(saved.profile.id, 'New')
  assert.equal(saved.draft, null)
  assert.equal(saved.availableProfiles.find((option) => option.id === 'New')?.builtin, false)
  assert.deepEqual(ctx.active, ['New'])
})

test('saveDraft updates an existing profile without changing list length', async () => {
  const mine = user()
  const edited = { ...mine, displayName: 'Updated' }
  const ctx = context([mine])
  const state = { ...makeState(mine, [mine]), draft: edited, draftOriginalId: 'Mine', draftErrors: [] }
  const next = await applyProfileAction(state, { type: 'saveDraft' }, ctx)
  assert.equal(ctx.stored.length, 1)
  assert.equal(ctx.stored[0].displayName, 'Updated')
  assert.equal(next.profile.displayName, 'Updated')
})

test('delete protects builtins and removes confirmed users', async () => {
  const blockedCtx = context()
  const blocked = await applyProfileAction(makeState(), { type: 'deleteProfile' }, blockedCtx)
  assert.equal(blockedCtx.notices.length, 1)
  assert.deepEqual(blocked.availableProfiles, makeState().availableProfiles)

  const mine = user()
  const deniedCtx = context([mine], { confirm: false })
  await applyProfileAction(makeState(mine, [mine]), { type: 'deleteProfile' }, deniedCtx)
  assert.equal(deniedCtx.stored.length, 1)

  const acceptedCtx = context([mine], { confirm: true })
  const accepted = await applyProfileAction(makeState(mine, [mine]), { type: 'deleteProfile' }, acceptedCtx)
  assert.equal(acceptedCtx.stored.length, 0)
  assert.equal(accepted.profile.id, 'UE5_Default')
  assert.equal(accepted.availableProfiles.some((option) => option.id === 'Mine'), false)
  assert.deepEqual(acceptedCtx.active, ['UE5_Default'])
})

test('exports and imports profile JSON', async () => {
  const exportCtx = context()
  const original = makeState()
  const exported = await applyProfileAction(original, { type: 'exportProfileJson' }, exportCtx)
  assert.deepEqual(exported, original)
  assert.deepEqual(exportCtx.savedJson, [['UE5_Default.json', serializeProfile(builtin)]])

  const imported = await applyProfileAction(original, { type: 'importProfileJson' }, context([], { json: null }))
  assert.deepEqual(imported, original)
  const valid = await applyProfileAction(original, { type: 'importProfileJson' }, context([], { json: serializeProfile(user('Imported')) }))
  assert.equal(valid.draft?.id, 'Imported')
  assert.equal(valid.draftOriginalId, null)
  const badCtx = context([], { json: '{' })
  const bad = await applyProfileAction(original, { type: 'importProfileJson' }, badCtx)
  assert.equal(bad.draft, null)
  assert.ok(bad.draftErrors.length > 0)
  assert.equal(badCtx.notices.length, 1)
})

test('selectProfile saves active id and finds users', async () => {
  const mine = user()
  const ctx = context([mine])
  const next = await applyAction(makeState(builtin, [mine]), { type: 'selectProfile', profileId: 'Mine' }, ctx)
  assert.equal(next.profile.id, 'Mine')
  assert.deepEqual(ctx.active, ['Mine'])
})

test('resolveInputValue uses input and select values only for editDraft', () => {
  const action = { type: 'editDraft', field: 'id', value: '' } as const
  const element = (value: Record<string, unknown>) => value as unknown as HTMLElement
  const valueOf = (target: Record<string, unknown>) => (resolveInputValue(action, element(target)) as Extract<PanelAction, { type: 'editDraft' }>).value
  assert.equal(valueOf({ tagName: 'INPUT', type: 'text', value: 'abc' }), 'abc')
  assert.equal(valueOf({ tagName: 'INPUT', type: 'checkbox', checked: true }), 'on')
  assert.equal(valueOf({ tagName: 'INPUT', type: 'checkbox', checked: false }), 'off')
  assert.equal(valueOf({ tagName: 'SELECT', value: 'jpeg' }), 'jpeg')
  const save = { type: 'saveDraft' } as const
  assert.deepEqual(resolveInputValue(save, element({ tagName: 'INPUT', value: 'ignored' })), save)
})
