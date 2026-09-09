import assert from 'node:assert/strict'
import test from 'node:test'
import { getBuiltinProfile, parseProfile } from '../../Profile/index.ts'
import type { Profile } from '../../Profile/types.ts'
import type { KeyValueStorage } from '../uxpStorage.ts'
import {
  ACTIVE_PROFILE_KEY, USER_PROFILES_KEY, allProfiles, deserializeProfile,
  duplicateProfile, isBuiltinId, loadActiveProfileId, loadUserProfiles,
  removeUserProfile, saveActiveProfileId, saveUserProfiles, serializeProfile,
  upsertUserProfile,
} from '../profileStore.ts'

class FakeStorage implements KeyValueStorage {
  private readonly values = new Map<string, string>()

  getItem(key: string): string | null { return this.values.get(key) ?? null }
  setItem(key: string, value: string): void { this.values.set(key, value) }
  removeItem(key: string): void { this.values.delete(key) }
}

function profile(id: string, displayName = id): Profile {
  return { ...getBuiltinProfile('UE5_Default')!, id, displayName }
}

test('loads an empty store and round-trips saved profiles', () => {
  const storage = new FakeStorage()
  assert.deepEqual(loadUserProfiles(storage), { profiles: [], errors: [] })
  const saved = [profile('Mine')]
  saveUserProfiles(storage, saved)
  const loaded = loadUserProfiles(storage)
  assert.deepEqual(loaded.profiles, saved)
  assert.deepEqual(loaded.errors, [])
  assert.equal(storage.getItem(USER_PROFILES_KEY), JSON.stringify(saved))
})

test('reports invalid stored JSON and non-array values', () => {
  const storage = new FakeStorage()
  storage.setItem(USER_PROFILES_KEY, 'not json')
  assert.deepEqual(loadUserProfiles(storage), {
    profiles: [], errors: ['stored profiles are not a JSON array'],
  })
  storage.setItem(USER_PROFILES_KEY, '{}')
  assert.deepEqual(loadUserProfiles(storage), {
    profiles: [], errors: ['stored profiles are not a JSON array'],
  })
})

test('keeps valid stored profiles and reports each invalid item', () => {
  const storage = new FakeStorage()
  const valid = profile('Mine')
  storage.setItem(USER_PROFILES_KEY, JSON.stringify([valid, { id: 'x' }]))
  const loaded = loadUserProfiles(storage)
  assert.deepEqual(loaded.profiles, [valid])
  assert.equal(loaded.errors.length, 1)
  assert.match(loaded.errors[0], /^profile\[1\]:/)
})

test('stores and loads the active profile id', () => {
  const storage = new FakeStorage()
  assert.equal(loadActiveProfileId(storage), null)
  saveActiveProfileId(storage, 'A')
  assert.equal(loadActiveProfileId(storage), 'A')
  assert.equal(storage.getItem(ACTIVE_PROFILE_KEY), 'A')
})

test('lists builtins before user profiles and identifies builtin ids', () => {
  const profiles = allProfiles([profile('Mine'), profile('Other')])
  assert.deepEqual(profiles.map(({ id }) => id), ['UE5_Default', 'Unity_URP', 'Mine', 'Other'])
  assert.equal(isBuiltinId('UE5_Default'), true)
  assert.equal(isBuiltinId('Mine'), false)
})

test('adds, updates, and rejects conflicting user profiles without mutation', () => {
  const mine = profile('Mine')
  const other = profile('Other')
  const added = upsertUserProfile([], mine, null)
  assert.deepEqual(added, { ok: true, profiles: [mine] })
  assert.deepEqual(upsertUserProfile([mine], mine, null), {
    ok: false, errors: ['id Mine already exists'],
  })
  const updated = upsertUserProfile([mine], { ...mine, maxSize: 1024 }, 'Mine')
  assert.equal(updated.ok, true)
  if (updated.ok) assert.equal(updated.profiles[0].maxSize, 1024)
  assert.deepEqual(upsertUserProfile([mine, other], { ...other, id: 'Mine' }, 'Other'), {
    ok: false, errors: ['id Mine already exists'],
  })
  assert.deepEqual(upsertUserProfile([mine], mine, 'Ghost'), {
    ok: false, errors: ['profile Ghost does not exist'],
  })
  assert.deepEqual(upsertUserProfile([], profile('UE5_Default'), null), {
    ok: false, errors: ['id UE5_Default is reserved for a builtin profile'],
  })
  const before = structuredClone([mine, other])
  upsertUserProfile([mine, other], { ...mine, maxSize: 1024 }, 'Mine')
  assert.deepEqual([mine, other], before)
})

test('removes a user profile immutably and ignores missing ids', () => {
  const mine = profile('Mine')
  const other = profile('Other')
  const profiles = [mine, other]
  assert.deepEqual(removeUserProfile(profiles, 'Mine'), [other])
  assert.deepEqual(removeUserProfile([mine], 'Nope'), [mine])
  assert.deepEqual(profiles, [mine, other])
})

test('duplicates deeply and chooses the next available copy id', () => {
  const base = getBuiltinProfile('UE5_Default')!
  const copy = duplicateProfile(base, ['UE5_Default'])
  assert.equal(copy.id, 'UE5_Default_Copy')
  assert.equal(copy.displayName, 'UE5 Default (Copy)')
  assert.equal(parseProfile(copy).ok, true)
  assert.deepEqual(copy.packing, base.packing)
  assert.notEqual(copy.packing, base.packing)
  assert.equal(duplicateProfile(base, ['UE5_Default', 'UE5_Default_Copy']).id, 'UE5_Default_Copy2')
  assert.equal(duplicateProfile(base, [
    'UE5_Default', 'UE5_Default_Copy', 'UE5_Default_Copy2',
  ]).id, 'UE5_Default_Copy3')
})

test('serializes and deserializes profiles, reporting JSON and schema errors', () => {
  const original = profile('Mine')
  const result = deserializeProfile(serializeProfile(original))
  assert.equal(result.ok, true)
  if (result.ok) assert.deepEqual(result.profile, original)
  const invalidJson = deserializeProfile('{')
  assert.equal(invalidJson.ok, false)
  if (!invalidJson.ok) assert.match(invalidJson.errors[0], /^invalid JSON:/)
  const invalidProfile = deserializeProfile('{"id":"x"}')
  assert.equal(invalidProfile.ok, false)
  if (!invalidProfile.ok) assert.ok(invalidProfile.errors.includes('missing profile key displayName'))
})
