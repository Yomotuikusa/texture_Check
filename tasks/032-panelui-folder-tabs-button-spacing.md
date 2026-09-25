---
id: 032
title: PanelUI のタブをフォルダ式にし、ボタン群の間隔を margin で確保する
feature: PanelUI
depends_on: []
owns: [PanelUI/style.ts, PanelUI/tests/button.test.ts, PanelUI/tests/render.test.ts, PanelUI/PanelUI_Summary.md]
reads: [PanelUI/shell.ts, PanelUI/button.ts, PanelUI/export.ts, PanelUI/check.ts]
verify: node --test PanelUI/tests/*.test.ts
status: done
---

## 目的
実機ではタブが独立した角丸ボタンの並びに見え、タブだと判別しにくい。また、
アクションボタン同士がほぼ接して並んでいる。CSS だけでタブをフォルダ式の見た目にし、
ボタンの間に十分な間隔を取る。

## 前提
- タブは shell.ts が `<nav class="tabs">` の中に
  `<div class="tab" role="button" data-tab=".." [data-active="true"] data-action="..">` を3つ並べて出力する。
  HTML の構造は変更しない。
- ボタンは `<div class="btn ..." role="button">` で、`.actions` の div の中に並ぶ
  (export.ts:37、check.ts:52 と :21 の issue-fixes、settings.ts の profile-actions、
  profileEdit.ts の edit-actions)。
- 実機のスクリーンショットでは、`.actions { gap: 6px; flex-wrap: wrap; }` と指定した
  ボタンの間隔が約2pxしかない。UXP では `.actions` の `gap` が効いていない。
  そのため、ボタンの間隔は `gap` ではなく各ボタンの `margin` で確保する。
- Photoshop UXP は `<button>` の CSS を無視する。ボタンとタブは div で描画している(task 031)。
- パネル全体(html / body / .panel)には背景色を付けない方針である。
  Photoshop の既定背景のまま表示する。
- 現在の該当 CSS(style.ts):
  ```css
  .tabs { display: flex; flex: 0 0 auto; gap: 4px; margin: -2px 0 10px; }
  .tab { flex: 1; text-align: center; border-radius: 4px 4px 0 0; padding: 7px 4px; color: #aaa; background: #333; cursor: pointer; }
  .tab[data-active="true"] { color: #fff; background: #4a4a4a; }
  .actions { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 9px; }
  .btn { box-sizing: border-box; color: #eee; background: #444; border: 1px solid #666; border-radius: 4px; padding: 5px 7px; cursor: pointer; }
  ```

## インターフェイス契約
`PANEL_CSS` の上記5ルールを、次のとおり置き換える。ルールの記述順とプロパティの順序も
このとおりにする。他のルールは変更しない。

```css
.tabs { display: flex; flex: 0 0 auto; margin: -2px 0 12px; }
.tab { flex: 1; text-align: center; border: 1px solid transparent; border-bottom-color: #555; border-radius: 4px 4px 0 0; padding: 7px 4px; color: #999; background: #333; cursor: pointer; }
.tab[data-active="true"] { color: #fff; font-weight: 600; background: transparent; border-color: #555; border-bottom-color: transparent; }
.actions { display: flex; flex-wrap: wrap; margin-top: 10px; }
.actions .btn { margin: 0 8px 8px 0; }
.btn { box-sizing: border-box; color: #eee; background: #444; border: 1px solid #666; border-radius: 4px; padding: 6px 12px; cursor: pointer; }
```

意図:
- タブの間に隙間を作らない(`.tabs` に gap も margin も付けない)。非選択タブの下辺の線が
  つながって1本の区切り線になる。
- 選択中のタブだけが上と左右に枠を持ち、下辺を持たない。区切り線がそこで途切れて、
  下のコンテンツとつながったフォルダの見出しに見える。
- 選択中のタブは背景を透明にしてパネルの既定背景を見せる。非選択タブは #333 に沈める。

## 振る舞い
| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `PANEL_CSS` の `.tabs` | `display: flex` と `margin: -2px 0 12px` を含み、`gap` を含まない |
| `PANEL_CSS` の `.tab` | 契約どおり、`border: 1px solid transparent`、`border-bottom-color: #555`、`border-radius: 4px 4px 0 0`、`padding: 7px 4px`、`color: #999`、`background: #333`、`cursor: pointer` をこの順で含む |
| `PANEL_CSS` の `.tab[data-active="true"]` | `color: #fff`、`font-weight: 600`、`background: transparent`、`border-color: #555`、`border-bottom-color: transparent` を含む |
| `PANEL_CSS` の `.actions` | `display: flex`、`flex-wrap: wrap`、`margin-top: 10px` を含み、`gap` を含まない |
| `PANEL_CSS` | `.actions .btn { margin: 0 8px 8px 0; }` を含む |
| `PANEL_CSS` の `.btn` | `padding: 6px 12px` を含む。他のプロパティは現行どおり |
| `PANEL_CSS` の `html, body` / `.panel` | `background` を含まない(現行どおり) |
| renderPanel の出力 | 変化しない(既存の HTML テストはすべてそのまま通る) |

テストの書き換え箇所:
- tests/button.test.ts:26 の `.tab` の検証を、上表の `.tab` 行の内容に書き換える。
- tests/button.test.ts:28 の `.btn` の検証を、`padding:\s*6px 12px` に書き換える。
- tests/render.test.ts:176 の `.tab` の検証が新しい CSS でも通るか確認する。
  通らない場合だけ直す。
- 上表の `.tabs` / `.tab[data-active="true"]` / `.actions` / `.actions .btn` 行の検証は、
  tests/button.test.ts に新しいテストとして追加する。
  `gap` を含まないことの確認は、ルール本体 `\.tabs\s*\{[^}]*\}` と `\.actions\s*\{[^}]*\}`
  の範囲に限定して行う。`.issue-toggle` などの他ルールは今後も `gap` を使う。

## やらないこと
- HTML の出力(shell.ts / button.ts / 各タブのレンダラ)は変更しない。
- `.row-main` / `.field` / `.edit-alias` / `.issue-toggle` などの他ルールにある `gap` は変更しない。
- html / body / .panel / .tab-content に背景色を付けない。
- `.btn.is-disabled`、`select`、`.section` の色は変更しない。
- `:hover` / `:active` / フォーカスの装飾は追加しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりの CSS になっている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PanelUI_Summary.md に、タブがフォルダ式であること(選択タブだけ下辺なし・背景透明)と、UXP では `.actions` の gap が効かないため margin で間隔を取っていることを追記している
- [ ] すべてのファイルが300行以内(render.test.ts は現在224行、button.test.ts は32行)
- [ ] verify: に書いたコマンドが成功する
