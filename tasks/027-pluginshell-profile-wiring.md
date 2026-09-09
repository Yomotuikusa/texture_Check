---
id: 027
title: プロファイルの複製・編集・保存・削除・JSON入出力を PluginShell に結線する
feature: PluginShell
depends_on: [019, 024, 025, 026]
owns: [PluginShell/profileActions.ts, PluginShell/actions.ts, PluginShell/state.ts, PluginShell/main.ts, PluginShell/tests/profileActions.test.ts, PluginShell/tests/actions.test.ts, PluginShell/tests/state.test.ts, PluginShell/PluginShell_Summary.md]
reads: [PluginShell/profileStore.ts, PluginShell/profileFiles.ts, PluginShell/uxpStorage.ts, ViewModel/types.ts, ViewModel/profileDraft.ts, PanelUI/actions.ts, Profile/validate.ts, Profile/builtins.ts]
verify: node --test PluginShell/tests/profileActions.test.ts PluginShell/tests/actions.test.ts PluginShell/tests/state.test.ts
status: done
---

## 目的

これまでのタスクで用意した部品(ストア 024、リデューサ 021、フォーム 025)を
`PluginShell` の状態遷移・アクション処理・起動処理に結線し、ユーザーが
パネルからプロファイルを作って登録できる状態にする。

## 前提

- `AppState` は 021 で `availableProfiles[].builtin` / `draft` / `draftOriginalId` /
  `draftErrors` を持つ。`PluginShell/state.ts:21` の `initialState` と
  `PluginShell/tests/state.test.ts` / `actions.test.ts` の `makeState` は追随が必要。
- `Profile.ruleSeverity`(018)。`PluginShell/state.ts:106` の `withToggledRule` は
  `enabledRules` を boolean で反転している。
- `PluginShell/actions.ts` は **207行**。新しいアクションの処理は
  `PluginShell/profileActions.ts` に置き、`applyAction` は振り分けだけ追加する。
  `PluginShell/tests/actions.test.ts` は **242行**。既存テストの `makeState` 追随のみ行い、
  **新しい test() は `profileActions.test.ts` に書く**。
- 新アクション8種は `PanelUI/actions.ts` の `PanelAction`(025)。
- ストア API は `PluginShell/profileStore.ts`(024)、ファイル選択は `profileFiles.ts`(024)、
  localStorage は `panelStorage()`(`uxpStorage.ts`、024)。
- `applyDraftEdit(draft, field, value): { draft, error }` は `ViewModel/profileDraft.ts`(021)。
- `parseProfile` は `Profile/validate.ts`。
- `main.ts:18-19` は `listBuiltinProfiles()` を直接使い、`profileById` も組み込みだけを探す。
- `main.ts:101` の `dispatch(raw)` は `data-action` の JSON をそのまま `parseAction` に渡す。
  フォーム入力は `value: ''` の `editDraft` を持つ(025)ので、main.ts で
  要素の実際の値に差し替える必要がある。
- 削除の確認は既存の `ctx.confirmDestructive(message)` を使う。

## インターフェイス契約

`PluginShell/state.ts`(追加・変更部分):

```ts
export interface ProfileOption { id: string; displayName: string; builtin: boolean }

export function initialState(profile: Profile, availableProfiles: ProfileOption[]): AppState
  // draft: null, draftOriginalId: null, draftErrors: [] を含める

/** off → 'error'、それ以外 → 'off'(閲覧モードのチェックボックス用。'warning' からも 'off' へ) */
export function withToggledRule(state: AppState, ruleId: RuleId): AppState

export function withDraft(state: AppState, draft: Profile | null, originalId: string | null): AppState
  // draftErrors は [] にリセットする
export function withDraftErrors(state: AppState, errors: string[]): AppState
export function withAvailableProfiles(state: AppState, options: ProfileOption[]): AppState
```

`PluginShell/actions.ts`(`ActionContext` に追加。`applyAction` のシグネチャ変更なし):

```ts
export interface ActionContext {
  /* 既存 */
  port; confirmDestructive; notify; pickExportRoot; clearExportRoot; reportProgress
  /** 組み込みとユーザーの両方から探す */
  profileById: (profileId: string) => Profile | null
  /** ユーザープロファイル一覧の読み書き(024 の KeyValueStorage を包む) */
  profiles: {
    list: () => Profile[]
    save: (profiles: Profile[]) => void
    saveActiveId: (id: string) => void
  }
  /** JSON ファイル入出力(024 の profileFiles を包む) */
  pickProfileJson: () => Promise<string | null>
  saveProfileJson: (suggestedName: string, text: string) => Promise<boolean>
}
```

`applyAction` は `selectProfile` の成功時に `ctx.profiles.saveActiveId(profile.id)` を呼ぶ。
新8種のアクションは `applyProfileAction` へ委譲する。

`PluginShell/profileActions.ts`(新規):

```ts
export type ProfileAction = Extract<PanelAction, { type:
  'duplicateProfile' | 'editProfile' | 'deleteProfile' | 'exportProfileJson'
  | 'importProfileJson' | 'editDraft' | 'saveDraft' | 'cancelDraft' }>

export function isProfileAction(action: PanelAction): action is ProfileAction
export async function applyProfileAction(state: AppState, action: ProfileAction, ctx: ActionContext): Promise<AppState>
/** 組み込み → ユーザーの順の ProfileOption 列 */
export function profileOptions(userProfiles: Profile[]): ProfileOption[]
```

各アクションの処理:
- `duplicateProfile`: `duplicateProfile(state.profile, 全 id)` を draft に、originalId null。
- `editProfile`: `state.profile` がユーザー定義(`!isBuiltinId`)なら深いコピーを draft に、
  originalId は `state.profile.id`。組み込みなら `ctx.notify('組み込みプロファイルは編集できません。複製してください。')` して不変。
- `deleteProfile`: 組み込みなら notify して不変。ユーザー定義なら
  `ctx.confirmDestructive('プロファイル「<displayName>」を削除します。')` で確認し、
  OK なら `removeUserProfile` → `ctx.profiles.save` → `availableProfiles` 更新 →
  `withProfile(state, 組み込み先頭)` → `saveActiveId`。
- `exportProfileJson`: `ctx.saveProfileJson('<id>.json', serializeProfile(state.profile))`。
  戻り値に関わらず状態は不変(false ならキャンセル、notify しない)。
- `importProfileJson`: `ctx.pickProfileJson()` が null なら不変。文字列なら
  `deserializeProfile`。ok なら draft に(originalId null)、ok でなければ
  `withDraftErrors(state, errors)` かつ `ctx.notify('JSON の読み込みに失敗しました')`。
  draft が null のまま errors だけ持つ状態を許す。
- `editDraft`: draft が null なら不変。`applyDraftEdit` の結果を draft に、error があれば
  `draftErrors: [error]`、無ければ `[]`。
- `saveDraft`: draft が null なら不変。`parseProfile(draft)` が ok でなければ
  `withDraftErrors`。ok なら `upsertUserProfile(ctx.profiles.list(), profile, originalId)`。
  ok でなければ `withDraftErrors`。ok なら `ctx.profiles.save` → `availableProfiles` 更新 →
  `withProfile(state, profile)` → `saveActiveId` → draft を null に。
- `cancelDraft`: draft を null、errors を [] に。

`PluginShell/main.ts`:
- 起動時に `panelStorage()` から `loadUserProfiles` し、errors があれば `notify` で1回まとめて知らせる。
  `loadActiveProfileId` が一覧にあればそれを初期プロファイルにし、無ければ組み込み先頭。
- `dispatch` の前で、`action.type === 'editDraft'` かつ発火元が input/select なら
  `value` を要素の値に差し替える。checkbox は `checked ? 'on' : 'off'`。
  この差し替えは純粋関数 `resolveInputValue(action: PanelAction, element: HTMLElement): PanelAction`
  として `PluginShell/profileActions.ts` に置き、テストする(要素は `{ tagName, type, value, checked }` を持つ最小のオブジェクトでよい)。
- 既存の `builtinProfiles` 参照を `allProfiles(userProfiles)` に置き換える。

## 振る舞い

テストは `FakePhotoshop` と、`ActionContext.profiles` を配列ベースのフェイクで組む。

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `withToggledRule` で `'error'` → | `'off'`。`'off'` → `'error'`。`'warning'` → `'off'` |
| `withDraft(s, p, null)` | draft が p、draftErrors 空、入力 s は不変 |
| `duplicateProfile`(選択中 UE5) | draft.id が `UE5_Default_Copy`、draftOriginalId null、state.profile は不変 |
| `editProfile`(選択中が組み込み) | 不変、notify 1回 |
| `editProfile`(選択中がユーザー `Mine`) | draft が deepEqual だが別参照、originalId `'Mine'` |
| `editDraft` draft null | 不変 |
| `editDraft field 'maxSize' value '1024'` | draft.maxSize 1024、draftErrors 空 |
| `editDraft field 'maxSize' value 'x'` | draft 不変、draftErrors 1件 |
| `saveDraft` で `parseProfile` 失敗(maxSize < minSize) | draft 保持、draftErrors に parseProfile のエラー、`ctx.profiles.save` 未呼出 |
| `saveDraft` で id が組み込みと衝突 | draftErrors に `reserved for a builtin profile` |
| `saveDraft` 成功(新規) | `ctx.profiles.save` が新一覧で呼ばれ、`saveActiveId` がその id、state.profile がその内容、draft null、availableProfiles にその id が `builtin: false` で入る |
| `saveDraft` 成功(既存 `Mine` の編集で displayName 変更) | 一覧の件数は変わらず displayName が更新される |
| `cancelDraft` | draft null、draftErrors 空 |
| `deleteProfile` 組み込み | 不変、notify 1回 |
| `deleteProfile` ユーザー、confirm false | 不変、save 未呼出 |
| `deleteProfile` ユーザー、confirm true | save が削除後一覧で呼ばれ、state.profile が `UE5_Default`、availableProfiles から消える |
| `exportProfileJson` | `saveProfileJson` が `('<id>.json', serializeProfile(profile))` で呼ばれ、状態不変 |
| `importProfileJson` が null | 不変 |
| `importProfileJson` が正しい JSON | draft がその内容、originalId null |
| `importProfileJson` が壊れた JSON | draft null のまま draftErrors 非空、notify 1回 |
| `selectProfile` 成功 | `saveActiveId` が呼ばれる |
| `selectProfile` でユーザープロファイル id | `profileById` がユーザー側から見つけて切り替わる |
| `resolveInputValue(editDraft, { tagName:'INPUT', type:'text', value:'abc' })` | value `'abc'` |
| `resolveInputValue(editDraft, { tagName:'INPUT', type:'checkbox', checked:true })` | value `'on'`、false なら `'off'` |
| `resolveInputValue(editDraft, { tagName:'SELECT', value:'jpeg' })` | value `'jpeg'` |
| `resolveInputValue(saveDraft, ...)` | そのまま返る |
| `profileOptions([mine])` | `[UE5(builtin true), Unity(builtin true), mine(builtin false)]` |
| `actions.test.ts` / `state.test.ts` / `build.test.ts` の既存テスト | 追随修正の上で通る |

## やらないこと

- `PluginShell/profileStore.ts` / `profileFiles.ts` / `uxpEncode.ts` / `uxpPort.ts` を変更しない。
- ViewModel / PanelUI / Profile を変更しない。
- 削除・保存の Undo は作らない。
- 起動時のプロファイル読込エラーで壊れた項目を修復しない(通知のみ)。
- `actions.test.ts` に test() を追加しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PluginShell_Summary.md を更新している
- [ ] すべてのファイルが300行以内。特に `actions.ts` / `main.ts` が300行以内
- [ ] verify: に書いたコマンドが成功する
