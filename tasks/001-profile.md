---
id: 001
title: Profile 型・既定プリセット・JSON検証
feature: Profile
depends_on: []
owns: [Profile/types.ts, Profile/normalize.ts, Profile/aliases.ts, Profile/checks.ts, Profile/validate.ts, Profile/builtins.ts, Profile/index.ts, Profile/tests/normalize.test.ts, Profile/tests/validate.test.ts, Profile/tests/builtins.test.ts, Profile/Profile_Summary.md, tsconfig.json]
reads: []
verify: node --test Profile/tests/*.test.ts
status: done
---

## 目的
プロジェクト規則(Profile)を表す型と、その検証・既定プリセットを提供する。
Profile はこのプラグイン全機能が参照する共通語彙であり、以降のすべてのタスクが
ここで定義した型を import する。

## 前提
実装者が知らない、このタスクの外側で既に決まっている事実:

- 言語は TypeScript、モジュールは ESM。**相対 import には `.ts` 拡張子を必ず書く**
  (例: `import type { Profile } from './types.ts'`)。Node のネイティブ型剥がしの要件である
- テストは `node:test` と `node:assert/strict` のみを使う。
  **npm 依存は一切追加しない**(`node_modules/` は .gitignore 済みで、
  ワークツリーの verify から見えないため、依存を足すと必ず落ちる)
- 型チェック(tsc)は verify では走らない。型は契約の記述手段であり、
  実行時の保証はテストで取ること。`enum` と `namespace` は型剥がしが対応しないため使わない
- `tsconfig.json` はエディタ用に置くだけで、ビルドには使わない
  (`"target":"ES2022"`, `"module":"NodeNext"`, `"moduleResolution":"nodenext"`,
  `"strict":true`, `"noEmit":true`, `"allowImportingTsExtensions":true` を含めること)

## インターフェイス契約

```ts
// Profile/types.ts
export type MapKind =
  | 'BaseColor' | 'Normal' | 'Roughness' | 'Metallic' | 'AO' | 'Emissive' | 'Opacity'

export type RuleId =
  | 'resolution' | 'powerOfTwo' | 'documentFormat' | 'assetNaming'
  | 'layerNaming' | 'requiredMaps' | 'outputAlpha' | 'documentAlphaChannels'

export type ExtractMode = 'luminance' | 'red'

/** パッキング1チャンネル分の入力。 */
export type ChannelSource =
  | { kind: 'map'; map: MapKind; extract: ExtractMode; invert: boolean; fallback: number }
  | { kind: 'constant'; value: number }

export interface PackingRecipe {
  outputKey: string
  r: ChannelSource
  g: ChannelSource
  b: ChannelSource
  /** null なら A を 255 で埋める(実質3チャンネル出力) */
  a: ChannelSource | null
}

/** 出力テクスチャ1枚の定義。 */
export type OutputDef =
  | { outputKey: string; source: { kind: 'map'; map: MapKind } }
  | { outputKey: string; source: { kind: 'packed'; recipeIndex: number } }

export type AlphaPolicy = 'forbidden' | 'allowed' | 'required'

export interface Profile {
  id: string
  displayName: string
  maxSize: number
  minSize: number
  requirePowerOfTwo: boolean
  powerOfTwoRounding: 'down' | 'up' | 'nearest'
  requiredMaps: MapKind[]
  optionalMaps: MapKind[]
  /** normalizeMapName() を通した形のキー -> MapKind */
  mapAliases: Record<string, MapKind>
  /** MVP では表示のみに使う。判定には使わない */
  normalFormat: 'DirectX' | 'OpenGL'
  /** outputKey -> アルファ規則 */
  alphaPolicy: Record<string, AlphaPolicy>
  naming: {
    /** 例: '{Category}_{Name}_{Variant}' */
    assetPattern: string
    /** outputKey -> 例: '{Asset}_BC' */
    textureNames: Record<string, string>
  }
  export: {
    format: 'png'
    /** Export ルートからの相対サブパス。先頭・末尾に '/' を付けない。空文字可 */
    relativePath: string
    /** outputKey -> カラースペース */
    colorSpace: Record<string, 'sRGB' | 'linear'>
  }
  packing: PackingRecipe[]
  outputs: OutputDef[]
  enabledRules: Record<RuleId, boolean>
}
```

```ts
// Profile/normalize.ts
/** レイヤー名/マップ名の照合キーを作る。小文字化し、英数字以外を全部除去する。 */
export function normalizeMapName(raw: string): string
```

```ts
// Profile/aliases.ts
/** 既定のエイリアス表。キーは normalizeMapName() 済み。 */
export const DEFAULT_MAP_ALIASES: Record<string, MapKind>
```

```ts
// Profile/checks.ts
/** 各フィールドを検査してエラー文字列を配列で返す。問題なしなら空配列。
 *  最初のエラーで止めず、検出できるものは全部返すこと。 */
export function checkSizes(p: Record<string, unknown>): string[]
export function checkMaps(p: Record<string, unknown>): string[]
export function checkOutputs(p: Record<string, unknown>): string[]
export function checkNamingAndExport(p: Record<string, unknown>): string[]
export function checkRules(p: Record<string, unknown>): string[]
```

```ts
// Profile/validate.ts
export type ProfileResult =
  | { ok: true; profile: Profile }
  | { ok: false; errors: string[] }

/** 未知の JSON を Profile として検証する。検出できるエラーは全部返す。 */
export function parseProfile(input: unknown): ProfileResult

/** base に overrides を1階層だけ浅くマージしてから parseProfile する。
 *  overrides がオブジェクトでなければ ok:false。 */
export function mergeProfile(base: Profile, overrides: unknown): ProfileResult
```

```ts
// Profile/builtins.ts
export function listBuiltinProfiles(): Profile[]
export function getBuiltinProfile(id: string): Profile | undefined
```

`Profile/index.ts` は上記すべての再エクスポートのみ(ロジックを書かない)。

## 振る舞い

### normalizeMapName

| 入力 | 期待する結果 |
| --- | --- |
| `'BaseColor'` | `'basecolor'` |
| `'Base Color'` | `'basecolor'` |
| `'Base_Color'` | `'basecolor'` |
| `'AO'` | `'ao'` |
| `'  rough  '` | `'rough'` |
| `'Normal-Map 01'` | `'normalmap01'` |
| `''` | `''` |

### parseProfile — 不正入力(いずれも ok:false。errors は該当分すべて含む)

| 状況 | errors に含まれる内容 |
| --- | --- |
| `null` / 配列 / 文字列 | オブジェクトでない旨 |
| 未知のトップレベルキーがある | そのキー名 |
| 必須キーが欠けている | 欠けたキー名(複数なら全部) |
| `maxSize < minSize` | 大小関係の誤り |
| `maxSize` が 0 以下 / 整数でない | 該当キー名 |
| `requirePowerOfTwo:true` かつ `maxSize` が 2 の累乗でない | 該当キー名 |
| `requiredMaps` に未知の値がある | その値 |
| `requiredMaps` に重複がある | 重複した値 |
| `requiredMaps` と `optionalMaps` に同じ値がある | その値 |
| `mapAliases` の値が MapKind でない | そのキー |
| `mapAliases` のキーが `normalizeMapName(キー)` と一致しない | そのキー |
| `outputs` の `outputKey` が重複 | その outputKey |
| `outputs` の `outputKey` が `naming.textureNames` に無い | その outputKey |
| `outputs` の `outputKey` が `export.colorSpace` に無い | その outputKey |
| `outputs` の `outputKey` が `alphaPolicy` に無い | その outputKey |
| packed 出力の `recipeIndex` が `packing` の範囲外 | その outputKey |
| `packing[i].outputKey` が `outputs` のどれとも対応しない | その outputKey |
| `ChannelSource` の `fallback` / `value` が 0〜255 の整数でない | 該当チャンネル |
| `export.relativePath` が `/` で始まる or 終わる | 該当キー名 |
| `export.relativePath` に `..` セグメントが含まれる | 該当キー名 |
| `export.format` が `'png'` 以外 | 該当キー名 |
| `naming.assetPattern` にプレースホルダが1つも無い | 該当キー名 |
| `enabledRules` に未知の RuleId がある | そのキー |
| `enabledRules` に RuleId が欠けている | そのキー |

### parseProfile — 正常系

| 状況 | 期待する結果 |
| --- | --- |
| 組み込みプリセットをそのまま渡す | ok:true、内容が等価 |
| `optionalMaps` が空配列 | ok:true |
| `export.relativePath` が `''` | ok:true |
| `packing` が空配列かつ packed 出力が無い | ok:true |

### mergeProfile

| 状況 | 期待する結果 |
| --- | --- |
| `{ maxSize: 1024 }` を渡す | ok:true、maxSize だけ 1024、他は base と同じ |
| `{ maxSize: 'x' }` を渡す | ok:false |
| `{ unknownKey: 1 }` を渡す | ok:false(未知キー) |
| `null` を渡す | ok:false |
| `{}` を渡す | ok:true、base と等価 |
| `{ naming: { assetPattern: 'A' } }` を渡す | ok:false(`naming.textureNames` が欠ける。マージは1階層のみ) |

### 既定プリセット(2件。`listBuiltinProfiles()` はこの順で返す)

**`UE5_Default`** (displayName `UE5 Default`)
- maxSize 2048 / minSize 64 / requirePowerOfTwo true / rounding `'down'`
- requiredMaps `['BaseColor','Normal','Roughness','Metallic','AO']`
- optionalMaps `['Emissive','Opacity']`
- mapAliases = `DEFAULT_MAP_ALIASES`
- normalFormat `'DirectX'`
- outputs: `BaseColor`(map BaseColor)、`Normal`(map Normal)、`ORM`(packed 0)
- packing[0]: outputKey `'ORM'`,
  r = map AO / luminance / invert false / fallback 255,
  g = map Roughness / luminance / invert false / fallback 128,
  b = map Metallic / luminance / invert false / fallback 0,
  a = null
- naming.assetPattern `'{Category}_{Name}_{Variant}'`
- naming.textureNames: BaseColor `'{Asset}_BC'` / Normal `'{Asset}_N'` / ORM `'{Asset}_ORM'`
- export: format `'png'`, relativePath `'Textures'`,
  colorSpace BaseColor `'sRGB'` / Normal `'linear'` / ORM `'linear'`
- alphaPolicy: すべて `'forbidden'`
- enabledRules: 全 RuleId が true

**`Unity_URP`** (displayName `Unity URP`)
- UE5_Default との差分のみ記す。他は同じ
- normalFormat `'OpenGL'`
- outputs: `BaseColor`(map BaseColor)、`Normal`(map Normal)、`MaskMap`(packed 0)
- packing[0]: outputKey `'MaskMap'`,
  r = map Metallic / luminance / invert false / fallback 0,
  g = map AO / luminance / invert false / fallback 255,
  b = constant 0,
  a = map Roughness / luminance / **invert true** / fallback 128  (Unity は Smoothness = 1 - Roughness)
- naming.textureNames: BaseColor `'{Asset}_BaseMap'` / Normal `'{Asset}_Normal'` / MaskMap `'{Asset}_Mask'`
- export.colorSpace: BaseColor `'sRGB'` / Normal `'linear'` / MaskMap `'linear'`
- alphaPolicy: BaseColor `'forbidden'` / Normal `'forbidden'` / MaskMap `'required'`

### DEFAULT_MAP_ALIASES(この対応をすべて含むこと)

| キー | 値 |
| --- | --- |
| basecolor, albedo, diffuse, color, basemap | BaseColor |
| normal, norm, nrm, normalmap | Normal |
| roughness, rough, rgh | Roughness |
| metallic, metal, metalness | Metallic |
| ao, occlusion, ambientocclusion | AO |
| emissive, emission | Emissive |
| opacity, alpha | Opacity |

### 既定プリセットのテスト

| 状況 | 期待する結果 |
| --- | --- |
| `listBuiltinProfiles()` の全件を `parseProfile` に通す | すべて ok:true |
| `getBuiltinProfile('UE5_Default')` | Profile が返る |
| `getBuiltinProfile('nope')` | `undefined` |
| `listBuiltinProfiles()` を2回呼んで片方を書き換える | もう片方が影響を受けない(毎回新しいオブジェクトを返す) |

## やらないこと
- Profile を JSON ファイルから読む I/O は書かない(ファイルアクセスは 010 の責務)
- Profile Editor UI は作らない
- Normal Map の形式を判定するロジックは書かない。`normalFormat` は表示用の宣言値である
- 検証ルールの実装(Validation)はここではやらない。`RuleId` の定義だけを行う

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] Profile_Summary.md が作成されている
- [ ] npm 依存を追加していない
- [ ] すべてのファイルが300行以内
- [ ] `node --test Profile/tests/*.test.ts` が成功する
