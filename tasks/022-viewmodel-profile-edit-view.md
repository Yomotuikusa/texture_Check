---
id: 022
title: プロファイル編集フォームのビューモデルを追加する
feature: ViewModel
depends_on: [021]
owns: [ViewModel/profileEdit.ts, ViewModel/packingEdit.ts, ViewModel/types.ts, ViewModel/settings.ts, ViewModel/index.ts, ViewModel/tests/profileEdit.test.ts, ViewModel/ViewModel_Summary.md]
reads: [Profile/types.ts, ViewModel/profileDraft.ts, ViewModel/packingDraft.ts, ViewModel/format.ts, ViewModel/tests/fixtures.ts]
verify: node --test ViewModel/tests/*.test.ts
status: done
---

## 目的

タスク021の draft から、PanelUI が機械的に描画できる編集フォームのビューモデルを組み立てる。
各入力は「field 識別子 + 現在値 + 入力種別」の均一な形にし、PanelUI(025)は
種別ごとの描画だけを担当する。

## 前提

- `AppState.draft / draftOriginalId / draftErrors` と `DraftField` の識別子体系は
  021 で確定している(`ViewModel/profileDraft.ts` 冒頭のコメントと `ViewModel_Summary.md`)。
  本タスクが生成する `FieldVM.field` は、その識別子と **1文字も違えてはならない**
  (PanelUI がそのまま `editDraft` アクションの `field` に載せ、027 が `applyDraftEdit` に渡す)。
- `SettingsViewModel.editing` は 021 で追加済み。本タスクは `edit` を追加する。
- ラベルは既存の `ViewModel/settings.ts` の `ruleLabels` と同じく日本語。
- `ViewModel/format.ts` の `channelDescription(source)` はチャンネルの説明文を返す。
  パッキング編集の見出しに流用してよい。
- `MapKind` の全列挙は `Profile/checks.ts` の `MAP_KINDS` と同じ順
  (BaseColor, Normal, Roughness, Metallic, AO, Emissive, Opacity)。`RuleId` の順は
  `ViewModel/settings.ts` の `ruleOrder`。

## インターフェイス契約

`ViewModel/types.ts`(追加部分のみ):

```ts
export type FieldKind = 'text' | 'number' | 'checkbox' | 'select'

export interface FieldVM {
  /** DraftField 識別子そのもの */
  field: string
  label: string
  kind: FieldKind
  /** text/number/select は現在値の文字列。checkbox は 'on' | 'off' */
  value: string
  /** select のときのみ。value は applyDraftEdit が受け付ける値そのもの */
  options?: { value: string; label: string }[]
}

export interface OutputEditVM { outputKey: string; fields: FieldVM[] }
export interface AliasEditVM { key: string; mapField: FieldVM; removeField: string }
export interface ChannelEditVM {
  channel: 'R' | 'G' | 'B' | 'A'
  /** channelDescription() の結果 */
  summary: string
  fields: FieldVM[]
}
export interface PackingEditVM { outputKey: string; channels: ChannelEditVM[] }

export interface ProfileEditViewModel {
  /** 例: '新規プロファイル' (draftOriginalId が null) / '編集: <displayName>' */
  title: string
  general: FieldVM[]
  maps: FieldVM[]
  rules: FieldVM[]
  exportFields: FieldVM[]
  outputs: OutputEditVM[]
  aliases: AliasEditVM[]
  /** field 'mapAliases.add'、kind 'text'、value '' */
  addAliasField: FieldVM
  packing: PackingEditVM[]
  errors: string[]
}

export interface SettingsViewModel {
  /* 021 のフィールドすべてに加えて */
  edit: ProfileEditViewModel | null
}
```

`ViewModel/profileEdit.ts`(新規):

```ts
export function buildProfileEditView(
  draft: Profile,
  draftOriginalId: string | null,
  errors: string[],
): ProfileEditViewModel
```

各セクションの内容と順序(field / kind / options):

- `general`: `id`(text) `displayName`(text) `maxSize`(number) `minSize`(number)
  `allowedSizes`(text、null なら ''、配列なら `', '` 区切りではなく `','` 区切り)
  `requirePowerOfTwo`(checkbox) `powerOfTwoRounding`(select: down/up/nearest)
  `requireSquare`(checkbox) `bitsPerChannel`(select: '8'/'16') `normalFormat`(select: DirectX/OpenGL)
  `naming.assetPattern`(text)
- `maps`: MapKind ごとに `maps.<MapKind>`(select: required/optional/ignored)。
  現在値は requiredMaps に含まれれば required、optionalMaps なら optional、どちらでもなければ ignored
- `rules`: RuleId ごとに `ruleSeverity.<RuleId>`(select: error/warning/off)、ラベルは
  `ViewModel/settings.ts` の `ruleLabels` と同じ文字列
- `exportFields`: `export.format`(select: png/jpeg) `export.jpegQuality`(number)
  `export.relativePath`(text) `export.overwritePolicy`(select: overwrite/skip)
- `outputs`: `draft.outputs` の順に、各 outputKey について
  `naming.textureNames.<k>`(text) `export.colorSpace.<k>`(select: sRGB/linear)
  `alphaPolicy.<k>`(select: forbidden/allowed/required)。
  該当キーが record に無ければ value は ''(colorSpace/alphaPolicy は先頭の option の値)
- `aliases`: `draft.mapAliases` のキーを文字列昇順で。`mapField` は
  `mapAliases.set.<key>`(select: MapKind 全7種)、`removeField` は `mapAliases.remove.<key>`
- `packing`: `ViewModel/packingEdit.ts` に委譲

`ViewModel/packingEdit.ts`(新規):

```ts
export function buildPackingEditViews(recipes: PackingRecipe[]): PackingEditVM[]
```

- 各レシピ index、各チャンネル r/g/b/a について `fields` は:
  - `packing.<i>.<ch>.kind`(select: map/constant。a のみ none も含む3択)
  - kind が map のとき: `.map`(select MapKind) `.extract`(select luminance/red)
    `.invert`(checkbox) `.fallback`(number)
  - kind が constant のとき: `.value`(number)
  - a が null(none)のとき: kind の select のみ

`ViewModel/settings.ts`: `buildSettingsView` は `state.draft !== null` のとき
`edit: buildProfileEditView(state.draft, state.draftOriginalId, state.draftErrors)`、
そうでなければ `edit: null`。

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| 既定 UE5 プロファイルを draft、originalId null | title が `新規プロファイル`。general の先頭2つが id / displayName で value が draft の値 |
| originalId `'MyProfile'`、displayName `'My Profile'` | title が `編集: My Profile` |
| `allowedSizes: null` | general の `allowedSizes` の value が `''` |
| `allowedSizes: [256, 512]` | value が `'256,512'` |
| `requirePowerOfTwo: true` | その FieldVM が kind checkbox、value `'on'` |
| `bitsPerChannel: 16` | select の value `'16'`、options が `['8','16']` |
| maps | 7件、順序が MAP_KINDS 順、UE5 既定で BaseColor が `required`、Emissive が `optional` |
| draft から Normal を両リストから外す | `maps.Normal` の value が `ignored` |
| rules | 8件、順序が ruleOrder 順、field が `ruleSeverity.<id>`、options が error/warning/off、ラベルが日本語 |
| exportFields | 4件、`export.jpegQuality` の value が `'90'`、`export.format` の options が png/jpeg |
| outputs(UE5 既定: BaseColor, Normal, ORM) | 3件、各 fields が 3つ、`naming.textureNames.ORM` の value が `{Asset}_ORM`、`alphaPolicy.ORM` が `forbidden` |
| aliases | キーが文字列昇順、各 mapField の options が MapKind 7種、removeField が `mapAliases.remove.<key>` |
| addAliasField | `{ field: 'mapAliases.add', kind: 'text', value: '' }` |
| packing(UE5 既定 ORM: r AO / g Roughness / b Metallic / a null) | 1件、R の fields が kind/map/extract/invert/fallback の5つで map の value `AO`。A の fields は kind の1つで value `none`、options が map/constant/none |
| r の kind select の options | map/constant の2つ(none を含まない) |
| b を constant 0 にした draft | B の fields が kind と value の2つで value `'0'` |
| `channels[].summary` | `channelDescription()` と一致 |
| errors `['x','y']` | `edit.errors` が deepEqual ['x','y'] |
| すべての FieldVM | `field` が `applyDraftEdit` に渡して error null になる(各 select は先頭の option の value を渡して検証する。text/number は現在値、checkbox は現在値を渡す)。この往復テストを `profileEdit.test.ts` に必ず書く |
| `buildSettingsView(state({ draft: null }))` | `edit === null` |
| `buildSettingsView(state({ draft: profile() }))` | `edit !== null` かつ `editing === true` |

## やらないこと

- PanelUI の描画・PluginShell の結線は行わない(025 / 027)。
- 出力・レシピの追加・削除 UI は作らない。
- `ViewModel/profileDraft.ts` / `packingDraft.ts` を変更しない(契約の不整合があれば申し送りに書く)。
- `ViewModel/tests/fixtures.ts` / `settings.test.ts` を変更しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストが `profileEdit.test.ts` にあり、通る(往復テストを含む)
- [ ] ViewModel_Summary.md を更新している
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
