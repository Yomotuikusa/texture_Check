---
id: 004
title: Validation ルールエンジンと8ルール
feature: Validation
depends_on: [001, 002, 003]
owns: [Validation/types.ts, Validation/engine.ts, Validation/index.ts, Validation/rules/resolution.ts, Validation/rules/powerOfTwo.ts, Validation/rules/documentFormat.ts, Validation/rules/assetNaming.ts, Validation/rules/layerNaming.ts, Validation/rules/requiredMaps.ts, Validation/rules/alpha.ts, Validation/tests/fixtures.ts, Validation/tests/engine.test.ts, Validation/tests/size.test.ts, Validation/tests/naming.test.ts, Validation/tests/maps.test.ts, Validation/tests/alpha.test.ts, Validation/Validation_Summary.md]
reads: [Profile/Profile_Summary.md, Profile/types.ts, Profile/builtins.ts, Naming/Naming_Summary.md, Naming/assetName.ts, AssetModel/AssetModel_Summary.md, AssetModel/types.ts, AssetModel/textureSet.ts]
verify: node --test Validation/tests/*.test.ts
status: done
---

## 目的
`DocumentSnapshot` + `TextureSet` + `Profile` から問題一覧(`Issue[]`)を作る。
本プラグインの中心機能であり、UI も Export もこの結果を入力とする。

## 前提
- 言語・テスト・依存の方針は Profile/Profile_Summary.md と同じ。
  ESM、相対 import に `.ts` 拡張子、`node:test` のみ、**npm 依存を追加しない**、
  `enum` / `namespace` を使わない
- `RuleId` は Profile/types.ts で定義済みの8種。`Profile.enabledRules` は
  全 RuleId をキーに持つことが 001 で保証されている
- `checkAssetName(name, pattern): AssetNameProblem[]` と
  `suggestAssetName(name, pattern): NameSuggestion` は Naming/assetName.ts
- `resolveTextureSet` / `coversDocument` は AssetModel/textureSet.ts
- `TextureSet` は `resolved` / `unmatched` / `duplicates` を持つ。AssetModel/types.ts

### この設計の要点(元仕様書からの意図的な変更)
- 元仕様書は「Error なら Export 不可」としていたが、必須マップ不足で全体を止めるのは
  実運用に耐えないため、**`severity` と `blocksExport` を分離**する。
  `severity` は表示の重さ、`blocksExport` は書き出し全体を止めるかどうかである
- Fix には破壊的なものと非破壊のものがあり、**型で区別する**。
  `exportResize` / `exportRename` は Photoshop を一切変更せず、書き出し設定だけを変える
- Normal Map の DirectX/OpenGL は画像から判定できないため、**判定ルールを作らない**

## インターフェイス契約

```ts
// Validation/types.ts
export type Severity = 'error' | 'warning' | 'info'

export type FixProposal =
  | { kind: 'exportResize'; label: string; to: { width: number; height: number } }
  | { kind: 'exportRename'; label: string; to: string }
  | { kind: 'renameLayerGroup'; label: string; groupId: number; to: string }
  | { kind: 'deleteAlphaChannel'; label: string; channelName: string }
  | { kind: 'flipGreenChannel'; label: string; groupId: number }
  | { kind: 'manual'; label: string; instruction: string }

/** exportResize / exportRename / manual 以外が破壊的。 */
export function isDestructive(fix: FixProposal): boolean

export interface Issue {
  /** UI が状態を保持するための安定キー。`${ruleId}:${target ?? '-'}` */
  id: string
  ruleId: RuleId
  severity: Severity
  title: string
  detail: string
  /** 対象の識別子。全体に関わるなら null */
  target: string | null
  /** true なら Export 全体を止める */
  blocksExport: boolean
  fixes: FixProposal[]
}

export interface ValidationInput {
  snapshot: DocumentSnapshot
  textureSet: TextureSet
  profile: Profile
}

export type Rule = (input: ValidationInput) => Issue[]

export interface ValidationResult {
  issues: Issue[]
  errorCount: number
  warningCount: number
  infoCount: number
  /** blocksExport:true の Issue が1件も無ければ true */
  canExport: boolean
}
```

```ts
// Validation/engine.ts
/** 実行順に並べたルール一覧。 */
export const ALL_RULES: { id: RuleId; run: Rule }[]

/** profile.enabledRules が false のルールをスキップして全ルールを実行する。 */
export function validate(input: ValidationInput): ValidationResult
```

```ts
// Validation/rules/powerOfTwo.ts
export function isPowerOfTwo(v: number): boolean
/** mode に従って 2 の累乗へ丸める。結果は 1 以上。 */
export function roundToPowerOfTwo(v: number, mode: 'down' | 'up' | 'nearest'): number
export const powerOfTwoRule: Rule
```

他のルールファイルは同じ形で `export const <名前>Rule: Rule` を1つずつ公開する
(`resolutionRule` / `documentFormatRule` / `assetNamingRule` / `layerNamingRule` /
`requiredMapsRule`)。`rules/alpha.ts` だけは `outputAlphaRule` と
`documentAlphaChannelsRule` の2つを公開する。

`Validation/index.ts` は types と engine の再エクスポートのみ。
`Validation/tests/fixtures.ts` はテスト用の `DocumentSnapshot` / `TextureSet` を組む
ヘルパを置く場所(`*.test.ts` に一致しないので test runner の対象にならない)。

## 振る舞い

`ALL_RULES` の順序は
`resolution, powerOfTwo, documentFormat, requiredMaps, assetNaming, layerNaming,
outputAlpha, documentAlphaChannels` とする。
`issues` はこの順に連結され、同一ルール内では下記の表の順序に従う。

### resolution

| 状況 | 期待する Issue |
| --- | --- |
| `width > maxSize` または `height > maxSize` | target `'max'`, severity `warning`, blocksExport `false`, fixes `[exportResize to {各辺を min(値, maxSize) にクランプ}]` |
| `width < minSize` または `height < minSize` | target `'min'`, severity `error`, blocksExport `true`, fixes `[manual]` |
| 両方に該当(例 4096×32, max 2048, min 64) | Issue 2件。`'max'` が先 |
| 範囲内 | Issue なし |

クランプは各辺を独立に行い、アスペクト比は維持しない。
detail は `${width} × ${height}(上限 ${maxSize})` の形を含むこと。

### powerOfTwo

`profile.requirePowerOfTwo` が false なら常に Issue なし。

| 状況 | 期待する Issue |
| --- | --- |
| 2048 × 2048 | なし |
| 1800 × 2048(rounding `'down'`, max 2048) | 1件。target `null`, severity `warning`, blocksExport `false`, fixes `[exportResize to {1024, 2048}]` |
| 1024 × 2048 | なし(矩形は正当) |
| 3000 × 3000(rounding `'up'`, max 2048) | fixes `[exportResize to {2048, 2048}]`(丸めた後 maxSize でクランプ) |

`roundToPowerOfTwo`:

| 入力 | 期待する結果 |
| --- | --- |
| `(1800, 'down')` | 1024 |
| `(1800, 'up')` | 2048 |
| `(1800, 'nearest')` | 2048 |
| `(1024, 'down')` / `(1024, 'up')` / `(1024, 'nearest')` | 1024 |
| `(1536, 'nearest')` | 1024(log2 距離が等距離なら down) |
| `(0, 'down')` / `(-5, 'up')` | 1 |
| `(1, 'down')` | 1 |

`isPowerOfTwo`: 1,2,1024,2048 は true。0, -2, 3, 1800 は false。

### documentFormat

| 状況 | 期待する Issue |
| --- | --- |
| colorMode `'CMYK'` | target `'colorMode'`, severity `error`, blocksExport `true`, fixes `[manual]` |
| colorMode `'RGB'`, bitsPerChannel 16 | target `'bitDepth'`, severity `warning`, blocksExport `false`, fixes `[]` |
| colorMode `'RGB'`, bitsPerChannel 8 | Issue なし |
| colorMode `'Grayscale'`, bitsPerChannel 16 | Issue 2件。`'colorMode'` が先 |

### requiredMaps

| 状況 | 期待する Issue |
| --- | --- |
| `requiredMaps` の全部が `resolved` にある | なし |
| AO が無い | 1件。target `'AO'`, severity `error`, **blocksExport `false`**, fixes `[manual]` |
| AO と Metallic が無い | 2件。`profile.requiredMaps` の並び順 |
| AO が `duplicates` にあり `resolved` に無い | 1件(`resolved` に無ければ不足として扱う) |

detail に「このマップを使う出力は書き出しから除外されます」を含めること。

### assetNaming

| 状況(pattern `'{Category}_{Name}_{Variant}'`) | 期待する Issue |
| --- | --- |
| assetName `'Rock_Cliff_A'` | なし |
| assetName `'rock_cliff_a'` | 1件。target `null`, severity `warning`, blocksExport `false`, fixes `[exportRename to 'Rock_Cliff_A']` |
| assetName `'rock cliff final02'` | 1件。suggest が incomplete なので fixes `[manual]`。instruction に `Variant` を含む |

detail に現在名・規則・問題種別を含めること。

### layerNaming

Issue の順序は「resolved の名前ずれ」→「duplicates」→「unmatched」。

| 状況 | 期待する Issue |
| --- | --- |
| `resolved.Roughness` のグループ名が `'rough'` | target `'Roughness'`, severity `warning`, blocksExport `false`, fixes `[renameLayerGroup(groupId, 'Roughness')]` |
| `resolved.BaseColor` のグループ名が `'BaseColor'` | なし |
| `duplicates` に BaseColor(2グループ) | target `'BaseColor'`, severity `error`, blocksExport `false`, fixes `[manual]` |
| `unmatched` に `'Notes'`(id 7) | target `'group:7'`, severity `info`, blocksExport `false`, fixes `[]` |

### outputAlpha

`profile.outputs` を順に見る。出力ごとに「アルファが乗るか」を次で決める。
- packed 出力: `packing[recipeIndex].a !== null` なら乗る
- map 出力: 対応グループが `resolved` にあり `coversDocument()` が false なら乗る。
  `resolved` に無ければこの出力は判定をスキップする

| 状況 | 期待する Issue |
| --- | --- |
| policy `'forbidden'`、map 出力、グループがドキュメントを覆っていない | target `outputKey`, severity `warning`, blocksExport `false`, fixes `[manual]` |
| policy `'forbidden'`、map 出力、覆っている | なし |
| policy `'forbidden'`、packed 出力、`recipe.a !== null` | target `outputKey`, severity `warning`, blocksExport `false` |
| policy `'required'`、packed 出力、`recipe.a === null` | target `outputKey`, severity `error`, blocksExport `false`, fixes `[manual]` |
| policy `'required'`、map 出力、覆っている | target `outputKey`, severity `error`, blocksExport `false` |
| policy `'allowed'` | 常になし |
| map 出力で対応グループが `resolved` に無い | なし |

detail には、なぜそう判定したか(パッキング定義の A が未設定 / グループがドキュメントを
覆っていない)が読み取れる文言を入れること。

### documentAlphaChannels

| 状況 | 期待する Issue |
| --- | --- |
| `alphaChannelNames` が `[]` | なし |
| `alphaChannelNames` が `['Alpha 1','Mask']` | 1件。target `null`, severity `warning`, blocksExport `false`, fixes は `deleteAlphaChannel` が2件(入力順) |

### engine

| 状況 | 期待する結果 |
| --- | --- |
| `enabledRules.powerOfTwo` が false | 1800×2048 でも powerOfTwo の Issue が出ない |
| `enabledRules` の全部が false | `issues` 空, 各 count 0, `canExport` true |
| blocksExport:true の Issue が1件ある | `canExport` false |
| error はあるが全部 blocksExport:false | `canExport` true, `errorCount` は1以上 |
| 問題なしのドキュメント | `issues` 空, `canExport` true |
| 複数ルールが発火する | `issues` の順序が `ALL_RULES` の順に従う |
| 生成された全 Issue | `id` が一意である |

`errorCount` / `warningCount` / `infoCount` は `severity` の件数を数えたもの。

### isDestructive

| 入力 kind | 期待する結果 |
| --- | --- |
| `exportResize` / `exportRename` / `manual` | false |
| `renameLayerGroup` / `deleteAlphaChannel` / `flipGreenChannel` | true |

## やらないこと
- Photoshop API を呼ばない。Fix の**提案**を作るだけで、**実行**は 007 の責務
- Normal Map の形式(DirectX/OpenGL)を判定するルールを作らない。
  `flipGreenChannel` は `FixProposal` の型として定義するだけで、
  このタスクではどのルールからも生成しない
- ピクセルを読まない。透明の有無は `coversDocument()` の結果だけで判断する
- Export ファイル名の組み立ては行わない(006 の責務)
- 実際のリサイズ・リネームは行わない

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] Validation_Summary.md が作成されている
      (RuleId ごとに severity / blocksExport / 生成する Fix の一覧表を残すこと。
       008 と 009 の実装者が読む)
- [ ] npm 依存を追加していない
- [ ] すべてのファイルが300行以内
- [ ] `node --test Validation/tests/*.test.ts` が成功する
