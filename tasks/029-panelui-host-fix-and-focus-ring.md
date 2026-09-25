---
id: 029
title: PanelUI の :host 未適用バグとボタンのフォーカス枠を修正する
feature: PanelUI
depends_on: []
owns: [PanelUI/style.ts, PanelUI/tests/render.test.ts, PanelUI/PanelUI_Summary.md]
reads: []
verify: node --test PanelUI/tests/*.test.ts
status: done
---

## 目的
`PANEL_CSS` の基本配色(背景・文字色・フォント)が `:host { ... }` に定義されているが、
実際には Shadow DOM 外に注入されているため一切適用されていない。結果として実際の背景は
Photoshop パネル既定のグレー、文字はブラウザ既定の黒になり、視認性が悪い。また、ボタン・
タブは task 028 で `border-radius` が付いたが、フォーカス時に `outline` が矩形のまま
表示され、角丸ボタンに四角い枠が重なって見える。どちらも CSS 定義だけで解消する。

## 前提
実装者が知らない前提だけを挙げる。

- パネルの CSS は `PANEL_CSS` という1つのテンプレート文字列に集約されている。
  PanelUI/style.ts:2 以降。他に CSS ファイルは存在しない。
- `PANEL_CSS` は `PluginShell/main.ts:160` で `styleElement.textContent = PANEL_CSS` として
  `document.head` 内の通常の `<style id="gta-style">` に丸ごと注入される。
- `#gta-root`(PluginShell/index.html)は通常の `<div>` であり、`attachShadow` は
  リポジトリ内のどこにも呼ばれていない。そのため `:host` セレクタは何にもマッチしない。
- 現在の `:host` ブロックは `color: #e8e8e8; background: #252525; font-family: system-ui,
  sans-serif; font-size: 12px;` を持つ。PanelUI/style.ts:3-8
- `html, body { height: 100%; margin: 0; }` は既に存在する(PanelUI/style.ts:9)。
  これに配色・フォント宣言を統合する。
- ボタン/セレクトの角丸は `button, select { ...; border-radius: 4px; ...; }`
  (PanelUI/style.ts:29)、タブの角丸は `.tab { ...; border-radius: 4px 4px 0 0; ...; }`
  (PanelUI/style.ts:14)にすでに定義されている(task 028 で追加済み)。
- タブは `<button class="tab" ...>` として出力される要素であり(PanelUI/shell.ts:18)、
  型セレクタ `button` に一致する。そのため `button:focus` の指定はタブにも適用される。
- 既存テストは `PANEL_CSS` の中身を正規表現で検証している。
  PanelUI/tests/render.test.ts の末尾付近(`provides a fixed panel layout ...` などの
  テスト群)に追記する。

## インターフェイス契約
公開インターフェイスは変更しない。`style.ts` の export は現状のまま。

```ts
/** Dark, compact styles for the Photoshop-docked panel. */
export const PANEL_CSS: string
```

変更後に `PANEL_CSS` が満たすべき宣言を、そのまま CSS として示す。
既存の他の宣言は保持し、下記の差分だけを当てること。

```css
/* :host { ... } ブロックは削除する */

html, body {
  height: 100%;
  margin: 0;
  color: #e8e8e8;
  background: #252525;
  font-family: system-ui, sans-serif;
  font-size: 12px;
}

button:focus, select:focus {
  outline: none;
  box-shadow: 0 0 0 2px #7db9e8;
}
```

## 振る舞い
検証対象は `PANEL_CSS` 文字列である。DOM レンダリングの検証はしない。

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `PANEL_CSS` 全体 | `:host` ブロックを含まない |
| `PANEL_CSS` の `html, body` ブロック | `color: #e8e8e8` を含む |
| `PANEL_CSS` の `html, body` ブロック | `background: #252525` を含む |
| `PANEL_CSS` の `html, body` ブロック | `font-family` の指定(`system-ui`)を含む |
| `PANEL_CSS` の `html, body` ブロック | `font-size: 12px` を含む |
| `PANEL_CSS` の `html, body` ブロック | 既存の `height: 100%` と `margin: 0` を保持する |
| `PANEL_CSS` の `button:focus, select:focus`(相当のセレクタ) | `outline: none` を含む |
| 同上 | `box-shadow` の指定を含む |
| `PANEL_CSS` の `button, select` ブロック | 変更されず `border-radius: 4px` を保持する(task 028 の既存テストが継続して通る) |
| `PANEL_CSS` の `.tab` ブロック | 変更されず `border-radius: 4px 4px 0 0` を保持する |
| 既存の render.test.ts のアサーション全件 | 変更前と同じく通る |

## やらないこと
- 配色そのものの変更(白背景化・ライトテーマ化など)はしない。既存の色値(#e8e8e8 /
  #252525 等)は維持し、「実際に適用されるようにする」ことだけを行う。
- `.tone-pass` / `.tone-warn` / `.tone-error` / `.tone-info` の配色を変えない。
- `.meta` / `.muted` / `.note` / `.manual-fix` / `.manual-fixes` / `button:disabled` の
  グレーは意図した表現であり変更しない。
- settings.ts / shell.ts / main.ts など、CSS 以外のファイルは変更しない。クラス名の
  追加・変更もしない。Shadow DOM 化などの構造変更もこのタスクの範囲外。
- フォーカスリングの色は `#7db9e8`(既存の `.tone-info` と同色)固定とし、CSS変数化や
  テーマ切り替えの仕組みは導入しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約に示した CSS 宣言どおりになっている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PanelUI_Summary.md が更新されている(`:host` が実効化されない問題を修正し
      `html, body` に統合したこと、フォーカスリングを `box-shadow` に置き換えたことを記載)
- [ ] すべてのファイルが300行以内(style.ts と render.test.ts の変更後行数を確認すること)
- [ ] verify: に書いたコマンドが成功する
