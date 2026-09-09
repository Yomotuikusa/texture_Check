---
id: 024
title: ユーザープロファイルの永続化ストアと JSON 入出力を追加する
feature: PluginShell
depends_on: [018]
owns: [PluginShell/profileStore.ts, PluginShell/profileFiles.ts, PluginShell/uxpStorage.ts, PluginShell/tests/profileStore.test.ts, PluginShell/PluginShell_Summary.md]
reads: [Profile/types.ts, Profile/validate.ts, Profile/builtins.ts, PluginShell/uxpFiles.ts]
verify: node --test PluginShell/tests/profileStore.test.ts
status: done
---

## 目的

ユーザーが作ったプロファイルを localStorage に保存・読込し、組み込みプロファイルと
合わせて一覧できるようにする。JSON ファイルとしての書き出し・読み込みも提供する。
結線(027)はこのモジュールだけを呼ぶ。

## 前提

- `parseProfile(input: unknown): ProfileResult`(`Profile/validate.ts:31`)は
  `{ ok: true; profile } | { ok: false; errors: string[] }` を返す。
- 組み込みは `listBuiltinProfiles()` / `getBuiltinProfile(id)`(`Profile/builtins.ts`)。
  id は `'UE5_Default'` と `'Unity_URP'`。
- `PluginShell/uxpStorage.ts:13` の private 関数 `localStore(storage)` が
  `storage.localStorage ?? globalThis.localStorage` を返す。Export ルートのトークンを
  `gta.exportRoot.token` / `gta.exportRoot.label` のキーで保存している。
  本タスクはこのファイルに **公開関数を1つ追加するだけ** で、既存の関数を変えない。
- UXP のファイル選択は `require('uxp').storage.localFileSystem` の
  `getFileForOpening({ types: ['json'] })` と `getFileForSaving(name, { types: ['json'] })`。
  ファイルの read/write は `PluginShell/uxpFiles.ts:52` の `writeFile` と同様に
  `file.write(text)` / `file.read()` で行う(テキストは `storage.formats.utf8`)。
  これらは Node のテストでは実行できないため、`profileFiles.ts` は薄く保ち
  テストは `profileStore.ts` に集中させる。
- `structuredClone` は Node 24 で利用できる。UXP のパネルでも利用できるが、
  念のため `JSON.parse(JSON.stringify(x))` でもよい(Profile は JSON 安全な値しか持たない)。

## インターフェイス契約

`PluginShell/uxpStorage.ts`(追加のみ):

```ts
export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** UXP の localStorage(無ければ globalThis.localStorage)を返す */
export function panelStorage(): KeyValueStorage
```

`PluginShell/profileStore.ts`(新規。UXP に依存せず、KeyValueStorage を引数で受け取る):

```ts
import type { Profile } from '../Profile/types.ts'
import type { ProfileResult } from '../Profile/validate.ts'
import type { KeyValueStorage } from './uxpStorage.ts'

export const USER_PROFILES_KEY = 'gta.userProfiles'
export const ACTIVE_PROFILE_KEY = 'gta.activeProfileId'

export interface LoadedProfiles {
  profiles: Profile[]
  /** 壊れていて捨てた項目の説明。空なら全件読めた */
  errors: string[]
}

/** 保存済みのユーザープロファイルを読む。キーが無ければ空。壊れた項目は捨ててエラーに記録する */
export function loadUserProfiles(storage: KeyValueStorage): LoadedProfiles
export function saveUserProfiles(storage: KeyValueStorage, profiles: Profile[]): void
export function loadActiveProfileId(storage: KeyValueStorage): string | null
export function saveActiveProfileId(storage: KeyValueStorage, id: string): void

/** 組み込み → ユーザーの順。ユーザー側は保存順 */
export function allProfiles(userProfiles: Profile[]): Profile[]
export function isBuiltinId(id: string): boolean

export type UpsertResult =
  | { ok: true; profiles: Profile[] }
  | { ok: false; errors: string[] }

/**
 * originalId が null なら新規追加、非 null ならその id の項目を置き換える。
 * 組み込み id との衝突、他のユーザープロファイルとの id 重複はエラー。
 */
export function upsertUserProfile(
  profiles: Profile[],
  profile: Profile,
  originalId: string | null,
): UpsertResult

/** 無い id を指定しても例外にせず、そのまま返す */
export function removeUserProfile(profiles: Profile[], id: string): Profile[]

/** base の深いコピーに一意な id と displayName を付ける */
export function duplicateProfile(base: Profile, existingIds: string[]): Profile

export function serializeProfile(profile: Profile): string
/** JSON.parse に失敗したら ok:false で 'invalid JSON: ...' を返す。成功したら parseProfile の結果 */
export function deserializeProfile(text: string): ProfileResult
```

- `duplicateProfile` の id は `${base.id}_Copy`。それも existingIds にあれば
  `${base.id}_Copy2`, `_Copy3`, … と増やす。displayName は `${base.displayName} (Copy)`。
- `saveUserProfiles` は `JSON.stringify(profiles)` を `USER_PROFILES_KEY` に書く。
- `loadUserProfiles` は値が無い/空文字なら `{ profiles: [], errors: [] }`。JSON でない、
  または配列でないなら `{ profiles: [], errors: ['stored profiles are not a JSON array'] }`。
  配列の各要素は `parseProfile` に通し、失敗した要素は
  `profile[<index>]: <errors を '; ' で結合>` の1行にして errors に積む。
- `upsertUserProfile` のエラー文字列:
  - `id <id> is reserved for a builtin profile`
  - `id <id> already exists`(originalId と異なる id が他の項目にある)
  - originalId が非 null で一覧に無い → `profile <originalId> does not exist`
- `serializeProfile` は `JSON.stringify(profile, null, 2)`。

`PluginShell/profileFiles.ts`(新規。UXP 依存。テスト対象外):

```ts
/** JSON ファイルを選ばせて中身を返す。キャンセルなら null */
export async function pickProfileJson(): Promise<string | null>
/** 保存先を選ばせて text を書く。キャンセルなら false */
export async function saveProfileJson(suggestedName: string, text: string): Promise<boolean>
```

## 振る舞い

テストは `KeyValueStorage` を `Map` ベースのフェイクで実装して行う。

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| 空のストレージで `loadUserProfiles` | `{ profiles: [], errors: [] }` |
| `saveUserProfiles(s, [p])` → `loadUserProfiles(s)` | profiles が `[p]` と deepEqual、errors 空 |
| キーに `'not json'` | profiles 空、errors 1件 |
| キーに `'{}'`(配列でない) | profiles 空、errors に `not a JSON array` |
| キーに `[validProfile, { id: 'x' }]` | profiles は valid の1件、errors 1件で `profile[1]:` で始まる |
| `loadActiveProfileId` 未保存 | null |
| `saveActiveProfileId(s, 'A')` → load | `'A'` |
| `allProfiles([u1, u2])` | `[UE5_Default, Unity_URP, u1, u2]` の順(id で確認) |
| `isBuiltinId('UE5_Default')` / `('Mine')` | true / false |
| `upsertUserProfile([], p{id:'Mine'}, null)` | ok、profiles `[p]` |
| `upsertUserProfile([p], p{id:'Mine'}, null)`(同 id を新規追加) | ok false、errors に `id Mine already exists` |
| `upsertUserProfile([p], p'{id:'Mine', maxSize: 1024}, 'Mine')` | ok、profiles 1件で maxSize 1024 |
| `upsertUserProfile([p, q], q'{id:'Mine'}, 'Other')`(q の id を p と同じに変更) | ok false、`id Mine already exists` |
| `upsertUserProfile([p], p, 'Ghost')` | ok false、`profile Ghost does not exist` |
| `upsertUserProfile([], p{id:'UE5_Default'}, null)` | ok false、`reserved for a builtin profile` |
| `upsertUserProfile` は入力配列を変更しない | 入力の length と内容が呼び出し前後で同じ |
| `removeUserProfile([p, q], 'Mine')` | `[q]`、入力不変 |
| `removeUserProfile([p], 'Nope')` | `[p]` |
| `duplicateProfile(UE5, ['UE5_Default'])` | id `UE5_Default_Copy`、displayName `UE5 Default (Copy)`、`parseProfile` が ok、`packing` が base と deepEqual だが同一参照ではない |
| `duplicateProfile(UE5, ['UE5_Default', 'UE5_Default_Copy'])` | id `UE5_Default_Copy2` |
| `duplicateProfile(UE5, [..., 'UE5_Default_Copy', 'UE5_Default_Copy2'])` | `UE5_Default_Copy3` |
| `deserializeProfile(serializeProfile(p))` | ok、profile が p と deepEqual |
| `deserializeProfile('{')` | ok false、errors[0] が `invalid JSON:` で始まる |
| `deserializeProfile('{"id":"x"}')` | ok false、errors が parseProfile のもの(`missing profile key` を含む) |

## やらないこと

- `PluginShell/main.ts` / `actions.ts` / `state.ts` の結線は行わない(027)。
- `PluginShell/uxpPort.ts` / `png.ts` を変更しない(026)。
- 旧形式プロファイルの移行ロジックを書かない(壊れた項目は捨ててエラーに記録する)。
- Export ルート配下への自動保存や、複数ファイルのインポートは扱わない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストが `profileStore.test.ts` にあり、通る
- [ ] PluginShell_Summary.md を更新している(キー名、profileFiles の UXP 依存を記載)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
