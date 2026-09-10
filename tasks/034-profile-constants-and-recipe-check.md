---
id: 034
title: MapKind / RuleId の正本配列を Profile に置き、packing と outputs の対応を検査する
feature: Profile
depends_on: []
owns: [Profile/types.ts, Profile/checks.ts, Profile/ruleChecks.ts, Profile/tests/constants.test.ts, Profile/Profile_Summary.md]
reads: [Profile/index.ts, Profile/validate.ts, Profile/builtins.ts, Profile/tests/profile.test.ts, Profile/tests/policy.test.ts, Validation/engine.ts]
verify: node --test Profile/tests/constants.test.ts Profile/tests/profile.test.ts Profile/tests/policy.test.ts
status: todo
---

## 目的

2つの独立した問題を Profile 内で解決する。

1. `MapKind` の全要素配列が `Profile/checks.ts` と ViewModel の4ファイルに、`RuleId` の
   全要素配列が `Profile/ruleChecks.ts`、`Validation/engine.ts`、ViewModel の3ファイル、
   `PanelUI/actions.ts` にそれぞれ手書きで複製されている(`PanelUI/actions.ts` だけ
   順序が違う)。型を定義している `Profile/types.ts` に正本の配列を置き、Profile 内の
   複製をそれに置き換える。他フォルダの置き換えは後続タスク(037 / 038)が行う。
2. `checkRecipe` は `packing[i].outputKey` が「どれかの output に存在する」ことしか
   検査せず、その recipe を参照する `outputs[j].source.recipeIndex === i` の
   `outputs[j].outputKey` と一致するかを見ていない。実行時(`ExportPlan/plan.ts:62`)は
   `recipeIndex` だけで recipe を決め、`recipe.outputKey` は UI のラベルにしか使わない
   ため、手編集した JSON を読み込むとラベルと実際の出力が食い違う。対応を検査する。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- `Profile/types.ts` は現在、型定義のみで実行時の値を export していない。
  他フォルダは `import type { ... } from '../Profile/types.ts'` で参照しており、
  値の export を足しても影響しない。`Profile/index.ts:1` は `export * from './types.ts'`。
- 複製箇所(このタスクで置き換えるのは Profile 内の2つだけ):
  - `Profile/checks.ts:4-6` `MAP_KINDS`(順序: BaseColor, Normal, Roughness, Metallic, AO, Emissive, Opacity)
  - `Profile/ruleChecks.ts:3-6` `RULE_IDS`(順序: resolution, powerOfTwo, documentFormat, assetNaming, layerNaming, requiredMaps, outputAlpha, documentAlphaChannels)
  - `Validation/engine.ts:11-20` `ALL_RULES`(順序: resolution, powerOfTwo, documentFormat, requiredMaps, assetNaming, layerNaming, outputAlpha, documentAlphaChannels)。
    これが検証の実行順であり、ViewModel の表示順とも一致する。**正本の順序はこれに合わせる**。
- `checkRules` (`ruleChecks.ts:14-28`) は `RULE_IDS` を集合としてしか使っておらず、
  順序変更でエラー文言の順序が変わりうる。既存テスト `policy.test.ts:102` は
  `errors.some(...)` 形式なので順序に依存しない。
- `checkOutputs` (`checks.ts:92-143`) は `outputs` を先に走査して `outputKeys` を集め、
  そのあと `packing` を `checkRecipe(recipe, path, outputKeys)` で検査する。
  `recipeIndex` の範囲外は `output {key} has an out-of-range recipeIndex`
  (`checks.ts:118-123`) で既に検出される。
- 組み込みプロファイル(`Profile/builtins.ts:49-59`)は `packing: [packing]` 1件と、
  それを `recipeIndex: 0` で参照する `ORM` / `MaskMap` の output を持ち、
  `packing.outputKey` は参照元の outputKey と一致している(新しい検査を通る)。
- `Profile/tests/profile.test.ts:111-135` は `outputs[0]` が `recipeIndex: 99` で
  `packing[0].outputKey` が `'Missing'` の入力を流し、`errors.some(includes('recipeIndex'))`
  等を検証している。新しい検査を足しても壊れない(範囲外は新検査の対象外)。
- `Profile/checks.ts` は 193 行、`ruleChecks.ts` は 28 行。

## インターフェイス契約

```ts
// Profile/types.ts に追加
/** MapKind の全要素。UI の選択肢・検査・並び替えはこの順序を使う */
export const MAP_KINDS: readonly MapKind[] = [
  'BaseColor', 'Normal', 'Roughness', 'Metallic', 'AO', 'Emissive', 'Opacity',
]
/** RuleId の全要素。Validation の実行順・SETTINGS の表示順と一致させる */
export const RULE_IDS: readonly RuleId[] = [
  'resolution', 'powerOfTwo', 'documentFormat', 'requiredMaps',
  'assetNaming', 'layerNaming', 'outputAlpha', 'documentAlphaChannels',
]
```

`Profile/checks.ts` と `Profile/ruleChecks.ts` のローカル定数を削除し、上を import する。

`checkOutputs` に追加する検査(エラー文言はこのとおり):

```
output {outputKey} uses packing[{recipeIndex}] whose outputKey is {recipe.outputKey}
```

条件: `outputs[j].source.kind === 'packed'` かつ `recipeIndex` が範囲内かつ
`packing[recipeIndex]` がオブジェクトで `outputKey` が文字列のとき、
`packing[recipeIndex].outputKey !== outputs[j].outputKey` ならエラー。
既存の `packing outputKey {x} has no matching output` はそのまま残す。

## 振る舞い

### 定数

| 検査 | 期待する結果 |
| --- | --- |
| `MAP_KINDS` を `Profile/index.ts` から import | 7要素、契約の順序 |
| `RULE_IDS` を `Profile/index.ts` から import | 8要素、契約の順序 |
| `RULE_IDS` と組み込みプロファイルの `Object.keys(ruleSeverity)` | 集合として一致 |
| `grep -n "'BaseColor', 'Normal'" Profile/*.ts` | `types.ts` の1箇所だけ |
| `grep -n "'resolution', 'powerOfTwo'" Profile/*.ts` | `types.ts` の1箇所だけ |

### `parseProfile`(組み込み UE5_Default を `structuredClone` して改変)

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| 改変なし | `ok: true` |
| `packing[0].outputKey = 'BaseColor'`(存在する別の outputKey) | `ok: false`、errors に `output ORM uses packing[0] whose outputKey is BaseColor` を含む。`has no matching output` は含まない |
| `packing[0].outputKey = 'Nope'` | errors に `packing outputKey Nope has no matching output` と `output ORM uses packing[0] whose outputKey is Nope` の両方 |
| packing を2件にし、`outputs` の `ORM` が `recipeIndex: 1` を指し、`packing[1].outputKey = 'ORM'`、`packing[0].outputKey = 'ORM'` | `ok: true`(参照されない recipe は検査しない) |
| `outputs[2].source.recipeIndex = 99` | 既存の `out-of-range recipeIndex` のみ。新しい文言は出ない |
| `packing[0]` を文字列にする | 既存の `packing[0] must be an object` のみ。新しい文言は出ない |

## やらないこと

- Profile 以外のフォルダ(Validation / ViewModel / PanelUI)の複製配列を置き換えない。
  それは 037 / 038 の仕事。
- `Validation/engine.ts` の `ALL_RULES` を変更しない。
- 参照されていない recipe や、複数の output から同じ recipe を参照するケースを
  エラーにしない。
- `Profile/tests/profile.test.ts` / `policy.test.ts` を編集しない。新しいテストは
  `Profile/tests/constants.test.ts` に書く(定数と recipe 対応検査の両方)。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりの定数・エラー文言で実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] Profile_Summary.md の `types.ts` の説明に `MAP_KINDS` / `RULE_IDS` を、
      `checks.ts` の説明に recipe 対応検査を追記している
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
