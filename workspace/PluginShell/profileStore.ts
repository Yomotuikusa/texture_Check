import { getBuiltinProfile, listBuiltinProfiles } from '../Profile/builtins.ts'
import type { Profile } from '../Profile/types.ts'
import { parseProfile } from '../Profile/validate.ts'
import type { ProfileResult } from '../Profile/validate.ts'
import type { KeyValueStorage } from './uxpStorage.ts'

export const USER_PROFILES_KEY = 'gta.userProfiles'
export const ACTIVE_PROFILE_KEY = 'gta.activeProfileId'

export interface LoadedProfiles {
  profiles: Profile[]
  /** 壊れていて捨てた項目の説明。空なら全件読めた */
  errors: string[]
}

export function loadUserProfiles(storage: KeyValueStorage): LoadedProfiles {
  const stored = storage.getItem(USER_PROFILES_KEY)
  if (stored === null || stored === '') return { profiles: [], errors: [] }
  let parsed: unknown
  try {
    parsed = JSON.parse(stored)
  } catch {
    return { profiles: [], errors: ['stored profiles are not a JSON array'] }
  }
  if (!Array.isArray(parsed)) {
    return { profiles: [], errors: ['stored profiles are not a JSON array'] }
  }
  const profiles: Profile[] = []
  const errors: string[] = []
  parsed.forEach((item, index) => {
    const result = parseProfile(item)
    if (result.ok) profiles.push(result.profile)
    else errors.push(`profile[${index}]: ${result.errors.join('; ')}`)
  })
  return { profiles, errors }
}

export function saveUserProfiles(storage: KeyValueStorage, profiles: Profile[]): void {
  storage.setItem(USER_PROFILES_KEY, JSON.stringify(profiles))
}

export function loadActiveProfileId(storage: KeyValueStorage): string | null {
  return storage.getItem(ACTIVE_PROFILE_KEY)
}

export function saveActiveProfileId(storage: KeyValueStorage, id: string): void {
  storage.setItem(ACTIVE_PROFILE_KEY, id)
}

/** 組み込み → ユーザーの順。ユーザー側は保存順 */
export function allProfiles(userProfiles: Profile[]): Profile[] {
  return [...listBuiltinProfiles(), ...userProfiles]
}

export function isBuiltinId(id: string): boolean {
  return getBuiltinProfile(id) !== undefined
}

export type UpsertResult =
  | { ok: true; profiles: Profile[] }
  | { ok: false; errors: string[] }

export function upsertUserProfile(
  profiles: Profile[],
  profile: Profile,
  originalId: string | null,
): UpsertResult {
  const originalIndex = originalId === null ? -1 : profiles.findIndex(({ id }) => id === originalId)
  if (originalId !== null && originalIndex < 0) {
    return { ok: false, errors: [`profile ${originalId} does not exist`] }
  }
  if (isBuiltinId(profile.id)) {
    return { ok: false, errors: [`id ${profile.id} is reserved for a builtin profile`] }
  }
  const duplicate = profiles.some(({ id }, index) => id === profile.id && index !== originalIndex)
  if (duplicate) return { ok: false, errors: [`id ${profile.id} already exists`] }
  const next = [...profiles]
  if (originalId === null) next.push(profile)
  else next[originalIndex] = profile
  return { ok: true, profiles: next }
}

/** 無い id を指定しても例外にせず、そのまま返す */
export function removeUserProfile(profiles: Profile[], id: string): Profile[] {
  return profiles.filter((profile) => profile.id !== id)
}

/** base の深いコピーに一意な id と displayName を付ける */
export function duplicateProfile(base: Profile, existingIds: string[]): Profile {
  const copy = JSON.parse(JSON.stringify(base)) as Profile
  let id = `${base.id}_Copy`
  let suffix = 2
  while (existingIds.includes(id)) {
    id = `${base.id}_Copy${suffix}`
    suffix += 1
  }
  copy.id = id
  copy.displayName = `${base.displayName} (Copy)`
  return copy
}

export function serializeProfile(profile: Profile): string {
  return JSON.stringify(profile, null, 2)
}

/** JSON.parse に失敗したらエラーを返し、成功したら Profile として検証する。 */
export function deserializeProfile(text: string): ProfileResult {
  try {
    return parseProfile(JSON.parse(text))
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    return { ok: false, errors: [`invalid JSON: ${detail}`] }
  }
}
