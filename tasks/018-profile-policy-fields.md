---
id: 018
title: Profile 型に解像度列挙・ビット深度・出力形式・上書き・ルール重大度を追加する
feature: Profile
depends_on: []
owns: [Profile/types.ts, Profile/checks.ts, Profile/sizeChecks.ts, Profile/ruleChecks.ts, Profile/validate.ts, Profile/builtins.ts, Profile/index.ts, Profile/tests/profile.test.ts, Profile/tests/policy.test.ts, Profile/Profile_Summary.md]
reads: [Profile/normalize.ts, Profile/aliases.ts]
verify: node --test Profile/tests/*.test.ts
status: done
---

## 目的

ユーザーが自分でプロファイルを作れるようにする土台として、Profile 型に
「許可解像度の列挙 / 正方形強制 / ビット深度 / 出力形式と品質 / 上書きポリシー /
ルールごとの重大度」を追加し、検証と既定プロファイルを対応させる。
後続タスク(019〜027)はすべてこの型定義を前提に書かれている。

## 前提

- 現在の型は `Profile/types.ts:31-62`。`export.format` は `'png'` リテラル固定、
  `enabledRules` は `Record<RuleId, boolean>`。
- 検証は `Profile/validate.ts:31` の `parseProfile(input: unknown): ProfileResult` が
  `checks.ts` の `checkSizes / checkMaps / checkOutputs / checkNamingAndExport / checkRules`
  を順に呼び、エラー文字列を全部集めて返す。`PROFILE_KEYS`(`validate.ts:8`)に無いキーは
  `unknown profile key` として、無いキーは `missing profile key` としてエラーになる。
- `Profile/checks.ts` は **227行**。この上限は300行であり、追記すると超える。
  そのため `checkSizes` を `Profile/sizeChecks.ts` へ、`checkRules` を
  `Profile/ruleChecks.ts` へ **移動**し、新しい検査はそれぞれの移動先に書く。
  `checks.ts` に残すのは `checkMaps / checkOutputs / checkNamingAndExport` と
  それらの private ヘルパだけ。`isRecord` / `isMapKind` 等のヘルパは移動先で
  必要な分だけ複製してよい(3〜5行程度)。
- `Profile/index.ts` は `export * from` で全モジュールを再公開している。
  新ファイルも同じ形で追加する。
- 既定プロファイルは `Profile/builtins.ts:4` の `createProfile()`。
  テストや他機能の fixture は `getBuiltinProfile('UE5_Default')` を土台にしている。
- `Profile/tests/profile.test.ts`(149行)は `enabledRules` を boolean で扱う箇所がある
  (`profile.test.ts:102`)。型変更に合わせて **既存テストの修正は行う**が、新しい
  テストはすべて `Profile/tests/policy.test.ts` に書く(既存ファイルを肥大させない)。
- ルール重大度の意味は「**上限**」である。`'error'` はルール自身の判定をそのまま使う
  (現行の `true` と同じ)。`'warning'` はルールが出す error を warning に降格する。
  `'off'` はルールを走らせない(現行の `false`)。この適用は Validation 側(タスク019)の
  責務であり、本タスクは型・検証・既定値だけを扱う。

## インターフェイス契約

`Profile/types.ts`(既存の型は変更しない。追加・変更部分のみ示す):

```ts
export type RuleSeverity = 'error' | 'warning' | 'off'
export type ExportFormat = 'png' | 'jpeg'
export type OverwritePolicy = 'overwrite' | 'skip'

export interface Profile {
  id: string
  displayName: string
  maxSize: number
  minSize: number
  /** null なら列挙しない(範囲のみ)。非 null なら各辺がこの中のいずれかであることを要求する。昇順・重複なし */
  allowedSizes: number[] | null
  requirePowerOfTwo: boolean
  powerOfTwoRounding: 'down' | 'up' | 'nearest'
  /** true なら width === height を要求する */
  requireSquare: boolean
  /** documentFormat ルールが期待するドキュメントのビット深度 */
  bitsPerChannel: 8 | 16
  requiredMaps: MapKind[]
  optionalMaps: MapKind[]
  mapAliases: Record<string, MapKind>
  normalFormat: 'DirectX' | 'OpenGL'
  alphaPolicy: Record<string, AlphaPolicy>
  naming: { assetPattern: string; textureNames: Record<string, string> }
  export: {
    format: ExportFormat
    /** 1〜100 の整数。format が png のときも保持する(切り替え時に値を失わないため) */
    jpegQuality: number
    relativePath: string
    colorSpace: Record<string, 'sRGB' | 'linear'>
    /** 既存ファイルがあるとき: overwrite は上書き、skip は書き出し対象から除外 */
    overwritePolicy: OverwritePolicy
  }
  packing: PackingRecipe[]
  outputs: OutputDef[]
  /** enabledRules を置き換える。値は「上限」として働く(前提を参照) */
  ruleSeverity: Record<RuleId, RuleSeverity>
}
```

`enabledRules` は **削除**する(リネーム)。

`Profile/sizeChecks.ts`(`checks.ts` から移動し、拡張する):

```ts
/** maxSize / minSize / requirePowerOfTwo / powerOfTwoRounding / allowedSizes / requireSquare を検査する */
export function checkSizes(p: Record<string, unknown>): string[]
```

`Profile/ruleChecks.ts`(`checks.ts` から移動し、拡張する):

```ts
/** ruleSeverity のキー集合と値を検査する */
export function checkRules(p: Record<string, unknown>): string[]
```

`Profile/checks.ts`(シグネチャ変更なし。`checkSizes` と `checkRules` は無くなる):

```ts
export function checkMaps(p: Record<string, unknown>): string[]
export function checkOutputs(p: Record<string, unknown>): string[]
/** 既存の検査に加え export.format / export.jpegQuality / export.overwritePolicy を検査する */
export function checkNamingAndExport(p: Record<string, unknown>): string[]
```

`Profile/validate.ts`(シグネチャ変更なし):

```ts
export function parseProfile(input: unknown): ProfileResult
export function mergeProfile(base: Profile, overrides: unknown): ProfileResult
```

- `PROFILE_KEYS` に `allowedSizes`, `requireSquare`, `bitsPerChannel` を加え、
  `enabledRules` を `ruleSeverity` に置き換える。
- `checkScalarFields` に `bitsPerChannel` の検査(8 または 16)を加える。
- import 元を `sizeChecks.ts` / `ruleChecks.ts` に変える。

`Profile/builtins.ts`(シグネチャ変更なし)。両プリセットとも次の既定値を持つ:

```ts
allowedSizes: null
requireSquare: false
bitsPerChannel: 8
export.format: 'png'
export.jpegQuality: 90
export.overwritePolicy: 'overwrite'
ruleSeverity: 全ルール 'error'
```

## 振る舞い

エラー文字列は `既存キー must be ...` の既存の書式に揃える。下表の「エラー」列は
その文字列に **含まれるべき部分文字列** を示す。

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `listBuiltinProfiles()` の各要素を `parseProfile` に通す | `ok: true` |
| 既定プロファイルの `allowedSizes` / `requireSquare` / `bitsPerChannel` / `export.jpegQuality` / `export.overwritePolicy` / `ruleSeverity` | 上記の既定値 |
| 旧形式の JSON(`enabledRules` あり、`ruleSeverity` なし) | `ok: false`。エラーに `unknown profile key enabledRules` と `missing profile key ruleSeverity` を含む |
| `allowedSizes: null` | エラーなし |
| `allowedSizes: []` | エラーなし(空配列は「列挙しない」ではなく「どのサイズも許可しない」。検証では弾かない) |
| `allowedSizes: [256, 512, 1024]`, minSize 64, maxSize 2048 | エラーなし |
| `allowedSizes: [512, 256]`(降順) | エラーに `allowedSizes must be strictly ascending` |
| `allowedSizes: [256, 256]` | エラーに `allowedSizes must be strictly ascending` |
| `allowedSizes: [0]` または `[1.5]` または `['256']` | エラーに `allowedSizes must contain positive integers` |
| `allowedSizes: [4096]`, maxSize 2048 | エラーに `allowedSizes must be within minSize and maxSize` |
| `allowedSizes: [32]`, minSize 64 | エラーに `allowedSizes must be within minSize and maxSize` |
| `allowedSizes: [300]`, requirePowerOfTwo true | エラーに `allowedSizes must be powers of two when requirePowerOfTwo is true` |
| `allowedSizes: [300]`, requirePowerOfTwo false | エラーなし |
| `allowedSizes: 'x'`(配列でも null でもない) | エラーに `allowedSizes must be an array or null` |
| `requireSquare: 'yes'` | エラーに `requireSquare must be a boolean` |
| `bitsPerChannel: 32` または `'8'` | エラーに `bitsPerChannel must be 8 or 16` |
| `export.format: 'jpeg'` | エラーなし |
| `export.format: 'jpg'` または `'tiff'` | エラーに `export.format must be png or jpeg` |
| `export.jpegQuality: 0` / `101` / `50.5` / `'90'` | エラーに `export.jpegQuality must be an integer from 1 to 100` |
| `export.jpegQuality: 1` および `100` | エラーなし |
| `export.overwritePolicy: 'ask'` | エラーに `export.overwritePolicy must be overwrite or skip` |
| `ruleSeverity` に `resolution: true`(boolean) | エラーに `ruleSeverity.resolution must be error, warning, or off` |
| `ruleSeverity` に未知のキー `unknown` | エラーに `ruleSeverity contains unknown rule unknown` |
| `ruleSeverity` に `layerNaming` が無い | エラーに `ruleSeverity is missing rule layerNaming` |
| `ruleSeverity` が配列 | エラーに `ruleSeverity must be an object` |
| `mergeProfile(builtin, { export: { ...builtin.export, format: 'jpeg' } })` | `ok: true` で `profile.export.format === 'jpeg'` |
| 上記すべてのエラーが同時に存在する入力 | 各エラーが1回ずつ含まれ、最初の1つで打ち切られない |

## やらないこと

- Validation / ExportPlan / PhotoshopPort / ViewModel / PluginShell 側の追随は行わない
  (それぞれ 019 / 020 / 023 / 021 / 027)。この時点で他機能のテストは型上は古い
  フィールドを参照するが、`node --test` は型検査をしないため実行は通る。
- 旧形式(`enabledRules`)からの自動移行(マイグレーション)は書かない。
  ユーザー保存プロファイルはまだ存在しないので不要。
- `allowedSizes` を使った丸めや Fix 提案のロジックは書かない(019)。
- ユーザープロファイルの保存・複製・JSON入出力は書かない(024)。
- `checks.ts` から移動する関数の挙動やエラー文字列を変えない
  (既存テスト `profile.test.ts` の期待値を保つ)。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストが `Profile/tests/policy.test.ts` にあり、通る
- [ ] `Profile/tests/profile.test.ts` の既存テストが(型変更への追随修正の上で)通る
- [ ] Profile_Summary.md を更新している(新ファイル2つと新フィールドの意味を記載)
- [ ] すべてのファイルが300行以内。特に `Profile/checks.ts` が300行以内であること
- [ ] verify: に書いたコマンドが成功する
