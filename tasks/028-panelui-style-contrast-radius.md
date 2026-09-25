---
id: 028
title: PanelUI の文字コントラストとボタン角丸を整える
feature: PanelUI
depends_on: []
owns: [PanelUI/style.ts, PanelUI/tests/render.test.ts, PanelUI/PanelUI_Summary.md]
reads: [PanelUI/settings.ts, PanelUI/shell.ts]
verify: node --test PanelUI/tests/*.test.ts
status: done
---

## 目的
SETTINGS タブの Rules まわりの文字が灰色で視認性が低い。また UXP がネイティブ描画する
角丸ボタンの内側に CSS 側の矩形ボーダーが重なって見え、二重の枠に見える。
どちらも PanelUI の CSS 定義だけで解消する。

## 前提
実装者が知らない前提だけを挙げる。

- パネルの CSS は `PANEL_CSS` という1つのテンプレート文字列に集約されている。
  PanelUI/style.ts:2 以降。他に CSS ファイルは存在しない。
- `:host` に `color: #e8e8e8` が指定されている。PanelUI/style.ts:4
- SETTINGS タブの見出し「Rules」は `<h2 class="section-title">Rules</h2>` として
  出力される。PanelUI/settings.ts:38
- ルールのトグル行は `<label class="rule-row"><input type="checkbox" ...><span>ルール名</span></label>`
  として出力される。PanelUI/settings.ts:25
  この `<span>` には色指定がなく `:host` から継承するが、UXP はネイティブの
  `<label>` / checkbox にテーマ由来の灰色を当てるため、継承値どおりには描画されない。
  そのため継承に頼らず明示指定する。
- 現在のボタン系の指定は `button, select { box-sizing: border-box; color: #eee;
  background: #444; border: 1px solid #666; padding: 5px 7px; }`。
  `border-radius` が無いため矩形の枠が描かれる。PanelUI/style.ts:31
- タブは `.tab { flex: 1; border: 0; padding: 7px 4px; color: #aaa; background: #333; cursor: pointer; }`。
  PanelUI/style.ts:13
- 既存テストは `PANEL_CSS` の中身を正規表現で検証している。
  PanelUI/tests/render.test.ts:154-180 が同種のアサーション群で、そこに追記する。

## インターフェイス契約
公開インターフェイスは変更しない。`style.ts` の export は現状のまま。

```ts
/** Dark, compact styles for the Photoshop-docked panel. */
export const PANEL_CSS: string
```

変更後に `PANEL_CSS` が満たすべき宣言を、そのまま CSS として示す。
既存の他の宣言(padding / background / flex 等)は保持し、下記の差分だけを当てること。

```css
.section-title { margin: 0 0 7px; color: #fff; font-size: 12px; font-weight: 600; }

.rule-row { color: #fff; }
.rule-row span { color: #fff; }

button, select {
  box-sizing: border-box;
  color: #eee;
  background: #444;
  border: 1px solid #666;
  border-radius: 4px;
  appearance: none;
  -webkit-appearance: none;
  padding: 5px 7px;
}

.tab {
  flex: 1;
  border: 0;
  border-radius: 4px 4px 0 0;
  appearance: none;
  -webkit-appearance: none;
  padding: 7px 4px;
  color: #aaa;
  background: #333;
  cursor: pointer;
}
```

`.rule-row` は既に `.packing-row, .rule-row { display: flex; gap: 7px; padding: 4px 0; }`
と `.rule-row { align-items: center; }` の2箇所で指定されている。
`color: #fff` はどちらに足してもよいが、`.packing-row` には色を足さないこと。

## 振る舞い
検証対象は `PANEL_CSS` 文字列である。DOM レンダリングの検証はしない。

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `PANEL_CSS` の `.section-title` ブロック | `color: #fff` を含む。`#ddd` を含まない |
| `PANEL_CSS` の `.rule-row` 指定 | `color: #fff` を含む |
| `PANEL_CSS` の `.rule-row span` 指定 | 存在し `color: #fff` を含む |
| `PANEL_CSS` の `button, select` ブロック | `border-radius: 4px` を含む |
| `PANEL_CSS` の `button, select` ブロック | `appearance: none` と `-webkit-appearance: none` を含む |
| `PANEL_CSS` の `.tab` ブロック | `border-radius: 4px 4px 0 0` と `appearance: none` を含む |
| `PANEL_CSS` の `.meta, .muted, .note` ブロック | 変更されず `color: #aaa` のまま |
| `PANEL_CSS` の `button:disabled` ブロック | 変更されず `color: #777` のまま |
| 既存の render.test.ts のアサーション全件 | 変更前と同じく通る |

## やらないこと
- `.meta` / `.muted` / `.note` / `.manual-fix` / `.manual-fixes` / `button:disabled` の
  グレーは意図した表現である。白くしない。
- `.tone-pass` / `.tone-warn` / `.tone-error` / `.tone-info` の配色を変えない。
- settings.ts / shell.ts など HTML 生成側は変更しない。CSS だけで解決する。
  クラス名の追加・変更もしない。
- 配色テーマの一般化(CSS 変数の導入、ライトテーマ対応など)はこのタスクの範囲外。
- 角丸の半径は 4px 固定。他の値を選ばない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約に示した CSS 宣言どおりになっている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PanelUI_Summary.md が更新されている
- [ ] すべてのファイルが300行以内(style.ts と render.test.ts の変更後行数を確認すること)
- [ ] verify: に書いたコマンドが成功する
