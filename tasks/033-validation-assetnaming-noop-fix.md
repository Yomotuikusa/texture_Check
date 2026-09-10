---
id: 033
title: assetNaming ルールが問題を解消しない exportRename を提案しないようにする
feature: Validation
depends_on: [032]
owns: [Validation/rules/assetNaming.ts, Validation/tests/assetNamingFix.test.ts, Validation/Validation_Summary.md]
reads: [Naming/assetName.ts, Naming/types.ts, Naming/tests/naming.test.ts, Validation/types.ts, Validation/tests/rules.test.ts, Validation/tests/fixtures.ts]
verify: node --test Validation/tests/assetNamingFix.test.ts Validation/tests/rules.test.ts
status: done
---

## 目的

`assetNamingRule` は `suggestAssetName` が `confident` を返すと無条件に
「推奨名で書き出す」(`exportRename`) を提案する。しかし `suggestAssetName` は
トークン数が規則より**多い**名前でも `confident` を返し、その `name` は元とほぼ同じ
(`Rock_Cliff_A_B_C` → `Rock_Cliff_A_B_C`)。この Fix を適用しても `tokenCount` の
問題は残るので、ユーザーには「直したのに Issue が消えない」ように見える。
提案する推奨名が実際に命名規則を通る場合だけ `exportRename` を出し、
通らない場合は手動対応にする。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- `Naming/assetName.ts:72-91` の `suggestAssetName(name, pattern)` は、正規化後の
  トークン数が規則より少ないときだけ `{ kind: 'incomplete', partial, missingTokens }` を返し、
  同数または多いときは `{ kind: 'confident', name }` を返す。
  `Naming/tests/naming.test.ts:76-78` は `Rock_Cliff_A_B_C` → `confident` を仕様として
  固定している。**Naming は変更しない**(owns に含めない)。
- `Naming/assetName.ts:56-69` の `checkAssetName(name, pattern)` は問題の配列を返し、
  空配列なら規則に適合している。`illegalChar` / `case` / `tokenCount` / `workingSuffix`
  の順で安定している。
- `Validation/rules/assetNaming.ts` は 30 行。現在の `fixes` の分岐は
  `suggestion.kind === 'confident' ? exportRename : manual` の二択。
- `Validation/tests/rules.test.ts:114-131` の既存テストは、`rock_cliff_a` →
  `exportRename` (`to: 'Rock_Cliff_A'`)、`rock cliff final02` → `manual` かつ
  instruction に `Variant` を含むことを検証している。これらは変更しない。
- 既存の Issue の `id` / `title` / `detail` / `severity` / `blocksExport` は変更しない。

## インターフェイス契約

`assetNamingRule` の export 名・シグネチャは変更なし。`fixes` の決め方だけを変える。

```ts
// Validation/rules/assetNaming.ts
// fixes の決定手順:
//   suggestion = suggestAssetName(assetName, pattern)
//   if suggestion.kind === 'confident'
//        && suggestion.name !== assetName
//        && checkAssetName(suggestion.name, pattern).length === 0
//     → [{ kind: 'exportRename', label: '推奨名で書き出す', to: suggestion.name }]
//   else if suggestion.kind === 'incomplete'
//     → [{ kind: 'manual', label: 'アセット名を手動で修正',
//          instruction: `命名規則の ${missingTokens.join(', ')} を補ってください。` }]   (既存どおり)
//   else
//     → [{ kind: 'manual', label: 'アセット名を手動で修正',
//          instruction: `推奨名を自動生成できません。命名規則「${pattern}」に合わせてアセット名を修正してください。` }]
```

## 振る舞い

パターンはすべて `{Category}_{Name}_{Variant}`。

| assetName | 期待する fixes |
| --- | --- |
| `Rock_Cliff_A` | Issue なし(既存どおり) |
| `rock_cliff_a` | `exportRename` `to: 'Rock_Cliff_A'`(既存どおり) |
| `rock-cliff-a` | `exportRename` `to: 'Rock_Cliff_A'` |
| `Rock_Cliff_A_v2` | `exportRename` `to: 'Rock_Cliff_A'`(作業用トークン除去で規則に適合) |
| `Rock_Cliff_A_B_C` | `manual`、instruction は `推奨名を自動生成できません。命名規則「{Category}_{Name}_{Variant}」に合わせてアセット名を修正してください。` |
| `Rock_Cliff_A_Extra` | `manual`(同上) |
| `rock cliff final02` | `manual`、instruction に `Variant` を含む(既存どおり) |
| `rock` | `manual`、instruction に `Name, Variant` を含む |
| 上記 `manual` のケースすべて | `exportRename` を含まない。Issue の `detail` に `tokenCount` が含まれる(既存の detail 生成のまま) |

## やらないこと

- `Naming/*` を変更しない。`suggestAssetName` の返り値の種類を増やさない。
- Issue の `id` / `title` / `detail` の生成を変えない。
- 余分なトークンを自動で削る推奨名を作らない(どのトークンが余分かは判断できないため)。
- 既存の `Validation/tests/rules.test.ts` を編集しない。テストは新規
  `Validation/tests/assetNamingFix.test.ts` に書く。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりの判定順で実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] Validation_Summary.md のルール表で `assetNaming` の fix 条件を
      「推奨名が規則を通る場合のみ exportRename」に更新している
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
