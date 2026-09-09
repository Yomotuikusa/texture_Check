---
id: 019
title: 許可解像度・正方形・ビット深度をルールに反映し、ルール重大度を上限として適用する
feature: Validation
depends_on: [018]
owns: [Validation/engine.ts, Validation/rules/resolution.ts, Validation/rules/documentFormat.ts, Validation/tests/fixtures.ts, Validation/tests/engine.test.ts, Validation/tests/rules.test.ts, Validation/tests/policyRules.test.ts, Validation/Validation_Summary.md]
reads: [Profile/types.ts, Validation/types.ts, Validation/rules/powerOfTwo.ts]
verify: node --test Validation/tests/*.test.ts
status: done
---

## 目的

タスク018で Profile に追加された `allowedSizes` / `requireSquare` / `bitsPerChannel` /
`ruleSeverity` を検証結果に反映する。

## 前提

- Profile の新フィールドは `Profile/types.ts` に定義済み(018)。
  `ruleSeverity: Record<RuleId, 'error' | 'warning' | 'off'>` で、`enabledRules` は無い。
- `Validation/engine.ts:22` の `validate()` は `enabledRules[rule.id]` が falsy なら
  ルールをスキップしている。これを `ruleSeverity` に置き換える。
- `Issue` の型は `Validation/types.ts:24`。`severity: 'error' | 'warning' | 'info'`、
  `blocksExport: boolean`。
- `Validation/rules/resolution.ts` は max 超過を warning(`resolution:max`、
  `exportResize` Fix 付き、blocksExport false)、min 未満を error(`resolution:min`、
  manual Fix、blocksExport true)として返す。この2つの挙動は変えない。
- `Validation/rules/documentFormat.ts:21` は `snapshot.bitsPerChannel !== 8` を
  決め打ちで warning にしている。`DocumentSnapshot.bitsPerChannel` は
  `8 | 16 | 32`(`AssetModel/types.ts:34`)。
- `Validation/tests/fixtures.ts:48` の `allRules(value: boolean)` は boolean 前提。
  `Validation/tests/rules.test.ts` は **211行**、`engine.test.ts` は78行。
  既存テストの型追随修正は行うが、**新しいテストは `policyRules.test.ts` に書く**。
- Fix の種類は `Validation/types.ts:6` の `FixProposal`。新しい kind は追加しない。

## インターフェイス契約

`Validation/engine.ts`(公開シグネチャは変更なし):

```ts
export const ALL_RULES: { id: RuleId; run: Rule }[]
export function validate(input: ValidationInput): ValidationResult
```

`validate()` は各ルールについて `input.profile.ruleSeverity[rule.id]` を見て:
- `'off'` → ルールを走らせない
- `'error'` → ルールの結果をそのまま採用する
- `'warning'` → ルールの結果のうち `severity === 'error'` の Issue を
  `severity: 'warning'`, `blocksExport: false` に書き換える。warning / info はそのまま

`Validation/rules/resolution.ts`(シグネチャ変更なし)。Issue を次の順で返す:
`resolution:max` → `resolution:min` → `resolution:allowed` → `resolution:square`。

```ts
export const resolutionRule: Rule
```

- `resolution:allowed`: `profile.allowedSizes !== null` かつ width または height が
  `allowedSizes` に含まれないとき。severity `'warning'`、blocksExport `false`、
  target `'allowed'`。Fix は `exportResize` 1件で、`to` は各辺を独立に
  「その辺以下で最大の allowedSizes 要素、無ければ allowedSizes の最小値」に丸めたもの。
  `allowedSizes` が空配列のときは Fix を付けず、severity `'error'`、blocksExport `true`、
  Fix は `manual` 1件(instruction: 「プロファイルの許可解像度が空です。プロファイルを確認してください。」)
- `resolution:square`: `profile.requireSquare` かつ `width !== height` のとき。
  severity `'error'`、blocksExport `true`、target `'square'`、Fix は `manual` 1件
  (instruction に現在の width × height を含める)。

`Validation/rules/documentFormat.ts`(シグネチャ変更なし):

```ts
export const documentFormatRule: Rule
```

- `documentFormat:bitDepth` は `snapshot.bitsPerChannel !== profile.bitsPerChannel`
  のときに出す。severity `'warning'` のまま。detail に現在値と期待値の両方を含める。

`Validation/tests/fixtures.ts`:

```ts
export function allRules(value: RuleSeverity): Profile['ruleSeverity']
```

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| 全ルール `'off'` | issues は空、canExport true |
| `resolution: 'off'`、他 `'error'`、2048×2048 の 4096 上限超え無し | resolution 系 Issue は出ない |
| `resolution: 'warning'`、snapshot 32×32、minSize 64 | `resolution:min` が severity warning、blocksExport false で返る。canExport true |
| `resolution: 'error'`、同上 | `resolution:min` が error、blocksExport true。canExport false(現行どおり) |
| `documentFormat: 'warning'`、colorMode `'CMYK'` | `documentFormat:colorMode` が warning に降格、blocksExport false |
| `layerNaming: 'warning'`、未一致グループあり(info) | info はそのまま info |
| `errorCount / warningCount` | 降格後の severity で数える(warning に降格した分は warningCount に入る) |
| allowedSizes null、1000×1000 | `resolution:allowed` は出ない |
| allowedSizes [256,512,1024]、1024×1024 | `resolution:allowed` は出ない |
| allowedSizes [256,512,1024]、1000×1000 | `resolution:allowed` warning、Fix `exportResize` の to は 512×512 |
| allowedSizes [256,512,1024]、1024×700 | Fix の to は 1024×512 |
| allowedSizes [256,512,1024]、100×100 | Fix の to は 256×256(最小値) |
| allowedSizes [256,512,1024]、1000×1000 かつ maxSize 512 超過 | `resolution:max` と `resolution:allowed` の両方が返り、順序は max → allowed |
| allowedSizes []、任意サイズ | `resolution:allowed` error、blocksExport true、Fix は manual 1件 |
| requireSquare false、1024×512 | `resolution:square` は出ない |
| requireSquare true、1024×512 | `resolution:square` error、blocksExport true、Fix は manual 1件で instruction に `1024` と `512` を含む |
| requireSquare true、1024×1024 | `resolution:square` は出ない |
| profile.bitsPerChannel 8、snapshot 16 | `documentFormat:bitDepth` warning(現行どおり) |
| profile.bitsPerChannel 16、snapshot 16 | `documentFormat:bitDepth` は出ない |
| profile.bitsPerChannel 16、snapshot 8 | `documentFormat:bitDepth` warning、detail に `8` と `16` の両方 |
| 既定プロファイル(全 'error')で従来のテスト | `rules.test.ts` / `engine.test.ts` の既存期待値がすべて維持される |

## やらないこと

- `Profile/` 配下を変更しない。
- 新しい `FixProposal.kind` を追加しない。
- `powerOfTwo` / `requiredMaps` / `assetNaming` / `layerNaming` / `alpha` の各ルールを
  変更しない。
- ViewModel や PluginShell の追随(ルール表示の変更)は行わない(021 / 027)。
- `rules.test.ts` に新しい test() を追加しない(型追随の修正のみ)。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストが `policyRules.test.ts`(重大度の上限適用は `engine.test.ts` でも可)にあり、通る
- [ ] Validation_Summary.md を更新している(重大度の上限適用と新 Issue id を記載)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
