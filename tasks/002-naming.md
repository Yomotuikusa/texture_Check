---
id: 002
title: 命名テンプレート展開とアセット名の検査・サジェスト
feature: Naming
depends_on: [001]
owns: [Naming/types.ts, Naming/template.ts, Naming/assetName.ts, Naming/index.ts, Naming/tests/template.test.ts, Naming/tests/assetName.test.ts, Naming/Naming_Summary.md]
reads: [Profile/Profile_Summary.md, Profile/types.ts]
verify: node --test Naming/tests/*.test.ts
status: done
---

## 目的
`{Asset}_BC` のような命名テンプレートを展開し、アセット名が Profile の命名規則に
従っているかを検査する。規則違反にはサジェストを返すが、**情報として存在しない
トークンを捏造しない**ことをこのタスクの中心的な制約とする。

## 前提
- 言語・テスト・依存の方針は Profile/Profile_Summary.md と同じ。
  ESM、相対 import に `.ts` 拡張子、`node:test` のみ、**npm 依存を追加しない**、
  `enum` / `namespace` を使わない
- `Profile.naming.assetPattern` は `'{Category}_{Name}_{Variant}'` のような文字列。
  `Profile.naming.textureNames[outputKey]` は `'{Asset}_BC'` のような文字列。
  いずれも Profile/types.ts で定義済み
- 元仕様書は `rock cliff final02` から `Rock_Cliff_A` をサジェストしていたが、
  `A`(Variant)は入力のどこにも存在しないため導出できない。
  本タスクでは不足トークンを埋めず `incomplete` を返す設計とする

## インターフェイス契約

```ts
// Naming/types.ts
export type NameSuggestion =
  | { kind: 'confident'; name: string }
  | { kind: 'incomplete'; partial: string; missingTokens: string[] }

export type AssetNameProblem = 'illegalChar' | 'case' | 'tokenCount' | 'workingSuffix'
```

```ts
// Naming/template.ts
export class TemplateError extends Error {}

/** '{Asset}_BC' + { Asset: 'Rock_Cliff_A' } -> 'Rock_Cliff_A_BC'。
 *  未定義の変数が残る場合、'{' '}' が対応しない場合は TemplateError を送出する。 */
export function expandTemplate(template: string, vars: Record<string, string>): string

/** テンプレート中のプレースホルダ名を出現順に返す。重複は最初の1回だけ。
 *  '{' '}' が対応しない場合は TemplateError を送出する。 */
export function templateTokens(template: string): string[]
```

```ts
// Naming/assetName.ts
/** pattern のトークン数と命名規約に照らして問題を列挙する。
 *  問題なしなら空配列。順序は 'illegalChar','case','tokenCount','workingSuffix' の順。 */
export function checkAssetName(name: string, pattern: string): AssetNameProblem[]

/** 正規化を試みる。pattern のトークン数に足りない場合は 'incomplete' を返す。 */
export function suggestAssetName(name: string, pattern: string): NameSuggestion
```

`Naming/index.ts` は上記の再エクスポートのみ。

## 振る舞い

### expandTemplate

| 入力 | 期待する結果 |
| --- | --- |
| `('{Asset}_BC', {Asset:'Rock'})` | `'Rock_BC'` |
| `('{A}{B}', {A:'x', B:'y'})` | `'xy'` |
| `('plain', {})` | `'plain'` |
| `('{Asset}', {})` | TemplateError |
| `('{Asset', {Asset:'x'})` | TemplateError |
| `('Asset}', {})` | TemplateError |
| `('{Asset}_{Asset}', {Asset:'x'})` | `'x_x'` |
| `('{Asset}', {Asset:'', Other:'y'})` | `''`(空文字の変数は定義済みとして扱う) |

### templateTokens

| 入力 | 期待する結果 |
| --- | --- |
| `'{Category}_{Name}_{Variant}'` | `['Category','Name','Variant']` |
| `'{A}_{A}_{B}'` | `['A','B']` |
| `'plain'` | `[]` |
| `'{A'` | TemplateError |

### 正規化手順(suggestAssetName の内部。この順序で行う)

1. `[\s\-.]+` を `_` に置換する
2. `[^A-Za-z0-9_]` を除去する
3. `_` の連続を1つにまとめ、先頭と末尾の `_` を除去する
4. `_` で分割してトークン列にする
5. 作業ゴミトークンを除去する。ただし**全トークンが消える場合は除去しない**
6. 各トークンを PascalCase 化する
   - トークンに大文字が1文字でも含まれていればそのまま(`AO`、`Cliff`、`A` は不変)
   - 全て小文字なら先頭1文字だけ大文字にする(`rock` -> `Rock`)
   - 数字始まりのトークンはそのまま
7. トークン数を `templateTokens(pattern).length` と比べる
   - 一致 or 超過 -> `{ kind:'confident', name: トークンを '_' で連結 }`
   - 不足 -> `{ kind:'incomplete', partial: 連結した名前,
     missingTokens: pattern のトークン列の末尾から不足数分 }`

**作業ゴミトークンの判定**(小文字化して比較):
正規表現 `^(final|fin|new|old|copy|test|wip|tmp|temp|back|backup)\d*$`
に一致するトークン、または `^v\d+$`、または `^\d+$` に一致するトークン。

### suggestAssetName

| 入力(pattern は `'{Category}_{Name}_{Variant}'`) | 期待する結果 |
| --- | --- |
| `'rock cliff final02'` | `{kind:'incomplete', partial:'Rock_Cliff', missingTokens:['Variant']}` |
| `'Rock_Cliff_A'` | `{kind:'confident', name:'Rock_Cliff_A'}` |
| `'rock-cliff-a'` | `{kind:'confident', name:'Rock_Cliff_A'}` |
| `'Rock  Cliff  A'` | `{kind:'confident', name:'Rock_Cliff_A'}` |
| `'Rock_Cliff_A_v2'` | `{kind:'confident', name:'Rock_Cliff_A'}` |
| `'Rock_Cliff_A_B_C'` | `{kind:'confident', name:'Rock_Cliff_A_B_C'}`(超過は削らない) |
| `'rock'` | `{kind:'incomplete', partial:'Rock', missingTokens:['Name','Variant']}` |
| `'final'` | `{kind:'incomplete', partial:'Final', missingTokens:['Name','Variant']}`(全消えを回避) |
| `'rock@cliff#a'` | `{kind:'confident', name:'Rockcliffa'}`(記号は区切りでなく除去) |
| `'__rock__cliff__a__'` | `{kind:'confident', name:'Rock_Cliff_A'}` |
| `'AO_Mask_A'` | `{kind:'confident', name:'AO_Mask_A'}`(大文字を含むトークンは不変) |
| `''` | `{kind:'incomplete', partial:'', missingTokens:['Category','Name','Variant']}` |

pattern が `'{Asset}'`(1トークン)のとき:

| 入力 | 期待する結果 |
| --- | --- |
| `'rock cliff'` | `{kind:'confident', name:'Rock_Cliff'}` |

### checkAssetName

| 入力(pattern は `'{Category}_{Name}_{Variant}'`) | 期待する結果 |
| --- | --- |
| `'Rock_Cliff_A'` | `[]` |
| `'rock cliff final02'` | `['illegalChar','case','tokenCount','workingSuffix']` |
| `'Rock_Cliff'` | `['tokenCount']` |
| `'rock_cliff_a'` | `['case']` |
| `'Rock_Cliff_A_v2'` | `['tokenCount','workingSuffix']` |
| `'Rock-Cliff-A'` | `['illegalChar','tokenCount']`(`-` は区切りでないので1トークン扱い) |
| `''` | `['tokenCount']` |

判定の定義:
- `illegalChar`: `[^A-Za-z0-9_]` を1文字でも含む
- `case`: `_` 分割後のトークンのうち、先頭が英小文字のものが1つでもある
- `tokenCount`: `_` 分割後のトークン数が `templateTokens(pattern).length` と一致しない
  (空文字は0トークンとして扱う)
- `workingSuffix`: 作業ゴミトークンを1つでも含む

## やらないこと
- ファイル名から拡張子を落とす処理は書かない(`AssetModel` の責務)
- ファイルシステムに触れない
- Photoshop のドキュメント名変更は行わない。ここは純粋な文字列処理のみ
- Profile の検証・読み込みは行わない(001 の責務)

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] Naming_Summary.md が作成されている
- [ ] npm 依存を追加していない
- [ ] すべてのファイルが300行以内
- [ ] `node --test Naming/tests/*.test.ts` が成功する
