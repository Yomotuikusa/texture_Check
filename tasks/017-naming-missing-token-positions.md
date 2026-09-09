---
id: 017
title: 不足トークンを除去位置から特定する(末尾決め打ちをやめる)
feature: Naming
depends_on: [002]
owns: [Naming/assetName.ts, Naming/tests/naming.test.ts, Naming/Naming_Summary.md]
reads: [Naming/types.ts, Naming/template.ts, Validation/rules/assetNaming.ts, Profile/types.ts]
verify: node --test Naming/tests/*.test.ts
status: done
---

## 目的

`suggestAssetName` が返す `missingTokens` が、実際に欠けている位置と無関係に
**パターンの末尾から**取られているため、手動修正の指示文が誤ったトークン名を
案内する。除去した作業ゴミトークンの位置が分かる場合は、その位置のトークン名を
返すようにする。

例: pattern `{Category}_{Name}_{Variant}` に対して `Test_Hoge_hoge` を渡すと、
先頭の `Test` が作業ゴミとして落ちて2トークンになるが、現状の戻り値は
`missingTokens: ['Variant']` である。実際に欠けているのは `Category`。
この値は `Validation/rules/assetNaming.ts:18` でそのまま
「命名規則の Variant を補ってください。」という manual fix の指示文になるため、
利用者は直すべき箇所を取り違える。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- 現在の実装は `Naming/assetName.ts:67` の `tokenNames.slice(-missingCount)` で
  不足トークンを決めている。これは 002 のタスク仕様
  (`tasks/002-naming.md` 正規化手順 7)に明記された当時の決定であり、
  本タスクはその決定を上書きする。
- 作業ゴミトークンの除去は `Naming/assetName.ts:29-31` の `normalizedTokens` 内で
  行われる。判定は `isWorkingToken`(`^(final|fin|new|old|copy|test|wip|tmp|temp|back|backup)\d*$`
  / `^v\d+$` / `^\d+$` を小文字化して比較)。**この判定条件は変更しない**。
- 全トークンが作業ゴミだった場合は除去しない(`kept.length === 0` なら元のトークンを
  使う)という既存の挙動がある。この場合は「除去位置」が存在しない。
- `templateTokens`(`Naming/template.ts`)は重複を除いたトークン名を返す。
  したがってパターン `'{A}_{A}_{B}'` の期待トークン数は 2 である。
- `NameSuggestion` 型(`Naming/types.ts`)は変更しない。
  `{ kind:'incomplete'; partial: string; missingTokens: string[] }` のまま。
- `checkAssetName` の問題判定(`illegalChar`/`case`/`tokenCount`/`workingSuffix`)は
  仕様どおりであり、本タスクでは変更しない。`Test_Hoge_hoge` が
  `['case','workingSuffix']` を返すのは正しい。
- `Validation/rules/assetNaming.ts` は `missingTokens.join(', ')` を指示文に埋めるだけで、
  本タスクでの変更は不要。

## インターフェイス契約

公開シグネチャは変更しない。`Naming/assetName.ts` 内部の不足トークン決定ロジックのみ変更する。

```ts
/** 正規化を試みる。pattern のトークン数に足りない場合は 'incomplete' を返す。 */
export function suggestAssetName(name: string, pattern: string): NameSuggestion
```

### 不足トークンの決定手順

正規化(`tasks/002-naming.md` の手順 1〜6)は現状のまま。手順 7 を次に差し替える:

分割直後のトークン数を `originalCount`、作業ゴミとして除去したトークンの
元の添字を昇順に並べたものを `removedIndices` とする
(全トークンが作業ゴミで除去を取り消した場合、`removedIndices` は空とする)。

`missingCount = templateTokens(pattern).length - 正規化後のトークン数` としたとき:

1. `missingCount <= 0` → 従来どおり `{ kind:'confident', name: 連結 }`
2. `missingCount > 0` かつ `removedIndices` が空でなく、かつ
   `originalCount === templateTokens(pattern).length` →
   `missingTokens` は `removedIndices` の各添字に対応するパターンのトークン名
   (昇順。この条件下では個数は必ず `missingCount` に一致する)
3. それ以外 → 従来どおりパターンのトークン列の末尾から `missingCount` 個

`partial` は従来どおり正規化後トークンを `_` で連結したもの。

## 振る舞い

pattern は特記なき限り `'{Category}_{Name}_{Variant}'`。

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `'Test_Hoge_hoge'` | `{kind:'incomplete', partial:'Hoge_Hoge', missingTokens:['Category']}` |
| `'Rock_v2_A'` | `{kind:'incomplete', partial:'Rock_A', missingTokens:['Name']}` |
| `'copy_test_Hoge'` | `{kind:'incomplete', partial:'Hoge', missingTokens:['Category','Name']}` |
| `'rock cliff final02'` | `{kind:'incomplete', partial:'Rock_Cliff', missingTokens:['Variant']}`(除去位置が末尾なので従来と同じ) |
| `'rock'`(除去なし・数が足りない) | `{kind:'incomplete', partial:'Rock', missingTokens:['Name','Variant']}`(末尾規則) |
| `'final'`(全消えを回避、除去位置なし) | `{kind:'incomplete', partial:'Final', missingTokens:['Name','Variant']}`(末尾規則) |
| `'rock@cliff#a'`(除去なし・記号除去で1トークン) | `{kind:'incomplete', partial:'Rockcliffa', missingTokens:['Name','Variant']}`(末尾規則) |
| `''` | `{kind:'incomplete', partial:'', missingTokens:['Category','Name','Variant']}` |
| `'Test_v2_Hoge_Hoge'`(originalCount 4 ≠ 3) | `{kind:'incomplete', partial:'Hoge_Hoge', missingTokens:['Variant']}`(末尾規則) |
| `'Test_Hoge_Hoge_Extra'`(除去後にちょうど3トークン) | `{kind:'confident', name:'Hoge_Hoge_Extra'}` |
| `'Rock_Cliff_A'` | `{kind:'confident', name:'Rock_Cliff_A'}` |
| `'Rock_Cliff_A_v2'` | `{kind:'confident', name:'Rock_Cliff_A'}` |
| `'Rock_Cliff_A_B_C'` | `{kind:'confident', name:'Rock_Cliff_A_B_C'}` |
| pattern `'{A}_{A}_{B}'` に `'test_Hoge'` | `{kind:'incomplete', partial:'Hoge', missingTokens:['A']}`(重複除去後の期待数は2) |
| `checkAssetName('Test_Hoge_hoge', pattern)` | `['case','workingSuffix']`(現状維持) |

## やらないこと

- `NameSuggestion` 型に新しいフィールドやプロパティを追加しない。
- `isWorkingToken` の対象語・正規表現を変更しない(`Test` が作業ゴミ扱いなのは仕様)。
- `checkAssetName` の問題種別・判定・出力順を変更しない。
- `Validation/rules/assetNaming.ts` の指示文の文面や fix の種別を変更しない。
- 不足トークンの値そのものを推測して埋めない(`incomplete` を `confident` に
  格上げしない)。002 の中心的な制約である「情報として存在しないトークンを
  捏造しない」を維持する。
- 除去位置が特定できない場合に例外を投げない。従来の末尾規則へ静かに退避する。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている(公開シグネチャ変更なし)
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] Naming_Summary.md の `assetName.ts` の説明に不足トークン決定規則を反映している
- [ ] npm 依存を追加していない
- [ ] すべてのファイルが300行以内
- [ ] `node --test Naming/tests/*.test.ts` が成功する
