---
id: 011
title: パネル本体のスクロール対応
feature: PanelUI
depends_on: [009]
owns: [PanelUI/style.ts, PanelUI/tests/render.test.ts, PanelUI/PanelUI_Summary.md]
reads: [PanelUI/shell.ts, PluginShell/index.html, PluginShell/manifest.json]
verify: node --test PanelUI/tests/*.test.ts
status: done
---

## 目的

UXP パネルは manifest.json でホスト側の高さが固定されている(flyout/panel で 400〜720px)。
現在の CSS には `overflow` や `height` の指定が一切なく、Issues タブなど項目数が多い場合に
内容が見切れてしまいスクロールできない。タブバーは常に見える状態を保ちつつ、タブ本体
(`.tab-content`)だけを縦スクロール可能にする。

## 前提

- HTML 構造は変更しない。`shell.ts` は既にタブ本体を `<main class="tab-content">` で
  出力している。PanelUI/shell.ts:27
- `PluginShell/main.ts` は `PANEL_CSS` の内容をそのまま `<style id="gta-style">` の
  `textContent` に設定し、`index.html` の `<body><div id="gta-root">...` に描画結果を
  `innerHTML` として流し込む。Shadow DOM は使っていないため、既存の `:host` セレクタは
  実際には何にもマッチしない死んだルールである。PluginShell/main.ts:15-17,123、
  PluginShell/index.html:7-8
- したがって配色などの実効スタイルは `body` 等の実要素セレクタに掛ける必要があるが、
  `:host` ブロックの扱い(残す/直す)は今回のタスクの対象外とする。スクロールに必要な
  最小限の追加ルールのみ書き加えること
- 実際に高さを決めるのは Photoshop 側のホストの iframe/webview であり、
  `html`/`body` に明示的な `height: 100%` を与えないと子要素の overflow が効かない

## インターフェイス契約

`PanelUI/style.ts` の `PANEL_CSS`(文字列定数、公開シグネチャは変更なし)に、以下を
満たす CSS ルールを追加する。既存のセレクタ・宣言は削除しない。

- `html, body` に `height: 100%; margin: 0;` を追加する
- `.panel` を `display: flex; flex-direction: column; height: 100%; box-sizing: border-box;`
  に変更する(既存の `padding`/`min-width` は維持)。ただし `padding` を `.panel` に残すと
  `height: 100%` からはみ出すため、`box-sizing: border-box` を必ず付与する
- `.tabs` に `flex: 0 0 auto;` を追加し、常に表示され続けるようにする
- `.tab-content` という新規セレクタを追加し、`flex: 1 1 auto; overflow-y: auto;
  overflow-x: hidden; min-height: 0;` を与える(flex 子要素でスクロールさせるには
  `min-height: 0` が必要)

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `PANEL_CSS` に `.tab-content` の overflow-y ルールが含まれるか | `auto` を含む宣言が1つ存在する(正規表現で検証) |
| `PANEL_CSS` に `.tabs` の `flex: 0 0 auto` が含まれるか | 含まれる |
| `PANEL_CSS` に `html, body` の `height: 100%` が含まれるか | 含まれる |
| 既存の tone-* クラスやその他の既存ルール | 従来どおり残っている(既存テストが継続して通る) |

## やらないこと

- `:host` ルールの削除・修正、Shadow DOM 化などの構造変更は行わない
- `shell.ts`・`check.ts`・`export.ts`・`settings.ts` の HTML 構造・クラス名の変更は行わない
- `PluginShell/main.ts` や `index.html` の変更は行わない(対象は CSS のみ)
- パネル自体の幅方向のスクロール対応は範囲外(`overflow-x: hidden` で流出のみ防ぐ)

## 完了条件

- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのセレクタ・宣言が `PANEL_CSS` に追加されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PanelUI_Summary.md が更新されている(スクロール対応の追記)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
