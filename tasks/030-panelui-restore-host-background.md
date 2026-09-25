---
id: 030
title: PanelUI の背景色を Photoshop パネル既定に戻す
feature: PanelUI
depends_on: []
owns: [PanelUI/style.ts, PanelUI/tests/render.test.ts, PanelUI/PanelUI_Summary.md]
reads: []
verify: node --test PanelUI/tests/*.test.ts
status: done
---

## 目的
task 029 で `html, body` に `background: #252525` を指定した結果、パネルの背景が
Photoshop の他のパネルより暗くなり浮いて見える。背景だけを Photoshop パネル既定
(背景指定なし)に戻し、029 で直した文字色・フォントはそのまま残す。

## 前提
- パネルの CSS は `PANEL_CSS` テンプレート文字列に集約されている(PanelUI/style.ts)。
- 現在の `html, body` ブロック(PanelUI/style.ts:3-10)は次のとおり。
  ```css
  html, body {
    height: 100%;
    margin: 0;
    color: #e8e8e8;
    background: #252525;
    font-family: system-ui, sans-serif;
    font-size: 12px;
  }
  ```
- 029 以前は `background` がどこにも適用されておらず、そのとき表示されていた
  Photoshop パネル既定のグレーが望ましい背景色である。
- PanelUI/tests/render.test.ts の
  `applies panel base styles to html and body and rounds focus rings` テスト
  (189行付近)が `background:\s*#252525` を検証している。これは今回の変更で
  失敗するので書き換える。

## インターフェイス契約
公開インターフェイスは変更しない。変更後の `html, body` ブロックは次のとおり。

```css
html, body {
  height: 100%;
  margin: 0;
  color: #e8e8e8;
  font-family: system-ui, sans-serif;
  font-size: 12px;
}
```

## 振る舞い
| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `PANEL_CSS` の `html, body` ブロック | `background` を含まない(`background-color` も含まない) |
| 同上 | `height: 100%` / `margin: 0` / `color: #e8e8e8` / `font-family: system-ui, sans-serif` / `font-size: 12px` を保持する |
| `PANEL_CSS` の他のブロック(`.section` の `background: #303030` など) | 変更されない |
| 既存の render.test.ts のアサーション(`background: #252525` の1行を除く) | 変更前と同じく通る |

## やらないこと
- 文字色・フォント・`.section` などの他の配色は変えない。
- `button:focus` / `button, select` などボタン関連の CSS には触れない(task 031 で扱う)。
- style.ts 以外の実装ファイルは変更しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約に示した CSS どおりになっている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PanelUI_Summary.md を更新している(背景色はホスト既定を使い、文字色・フォントだけを `html, body` で指定する旨)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
