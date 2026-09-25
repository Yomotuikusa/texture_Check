---
id: 033
title: PanelUI の選択中タブを濃い背景とアクセント色の下線で示す
feature: PanelUI
depends_on: []
owns: [PanelUI/shell.ts, PanelUI/style.ts, PanelUI/tests/button.test.ts, PanelUI/tests/render.test.ts, PanelUI/PanelUI_Summary.md]
reads: [PanelUI/button.ts]
verify: node --test PanelUI/tests/*.test.ts
status: done
---

## 目的
task 032 で選択中のタブの背景を透明にした結果、選択中の CHECK / EXPORT / SETTINGS タブが
パネルの既定背景と同じ色になり、どれが選択中か分かりにくい。選択中のタブを
コンテンツカードと同じ濃い背景とアクセント色(青)の下線で示す。

## 前提
- Photoshop UXP は `<button>` の CSS を無視するため、タブは `renderButton` が出力する
  `<div class="tab" role="button" ...>` で描画している(PanelUI/button.ts)。
  `renderButton(className, action, contentHtml, options)` の `contentHtml` は
  エスケープ済み HTML としてそのまま埋め込まれる。
- 現在の shell.ts の `tabButton`(PanelUI/shell.ts:15):
  ```ts
  function tabButton(tab: TabId, label: string, activeTab: TabId): string {
    const active = tab === activeTab ? ' data-active="true"' : ''
    return renderButton('tab', { type: 'selectTab', tab }, escapeHtml(label), {
      extraAttrs: ` data-tab="${escapeAttr(tab)}"${active}`,
    })
  }
  ```
- 辺ごとの枠線色(`border-bottom-color` 等)が UXP 実機で描画されるかは未確認である。
  一方、div の `background` が描画されることは確認済みである。そのため下線は枠線ではなく、
  高さ 3px の div を塗って描く。
- パネル全体(html / body / .panel)には背景色を付けない方針である(現行どおり)。
- `.section` の背景は `#303030`(style.ts)。選択中のタブはこれと同じ色にする。
- 現在の該当 CSS(PanelUI/style.ts:13-14):
  ```css
  .tab { flex: 1; text-align: center; border: 1px solid transparent; border-bottom-color: #555; border-radius: 4px 4px 0 0; padding: 7px 4px; color: #999; background: #333; cursor: pointer; }
  .tab[data-active="true"] { color: #fff; font-weight: 600; background: transparent; border-color: #555; border-bottom-color: transparent; }
  ```

## インターフェイス契約
### shell.ts
`tabButton` の `contentHtml` を次に変える。選択中かどうかに関係なく、3つのタブすべてに
同じ構造を出力する(選択切り替えでタブの高さが変わらないようにするため)。

```ts
function tabButton(tab: TabId, label: string, activeTab: TabId): string {
  const active = tab === activeTab ? ' data-active="true"' : ''
  return renderButton('tab', { type: 'selectTab', tab }, `<div class="tab-label">${escapeHtml(label)}</div><div class="tab-indicator"></div>`, {
    extraAttrs: ` data-tab="${escapeAttr(tab)}"${active}`,
  })
}
```

出力例(EXPORT が選択中):
```html
<div class="tab" role="button" data-tab="export" data-active="true" data-action="…"><div class="tab-label">EXPORT</div><div class="tab-indicator"></div></div>
```

### style.ts
`PANEL_CSS` の `.tab` と `.tab[data-active="true"]` の2ルールを次の5ルールで置き換える。
記述順とプロパティの順序もこのとおりにする。他のルールは変更しない。

```css
.tab { flex: 1; text-align: center; border-radius: 4px 4px 0 0; padding: 7px 4px 0; color: #999; background: transparent; cursor: pointer; }
.tab[data-active="true"] { color: #fff; font-weight: 600; background: #303030; }
.tab-label { padding-bottom: 6px; }
.tab-indicator { height: 3px; background: transparent; }
.tab[data-active="true"] .tab-indicator { background: #1473e6; }
```

## 振る舞い
| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `PANEL_CSS` の `.tab` | `flex: 1`、`text-align: center`、`border-radius: 4px 4px 0 0`、`padding: 7px 4px 0`、`color: #999`、`background: transparent`、`cursor: pointer` をこの順で含む |
| `PANEL_CSS` の `.tab` ルール本体 | `border:` / `border-bottom-color` / `border-color` を含まない |
| `PANEL_CSS` の `.tab[data-active="true"]`(子孫セレクタでない方) | `color: #fff`、`font-weight: 600`、`background: #303030` を含み、`border` を含まない |
| `PANEL_CSS` | `.tab-label { padding-bottom: 6px; }` を含む |
| `PANEL_CSS` | `.tab-indicator` に `height: 3px` と `background: transparent` を含む |
| `PANEL_CSS` | `.tab[data-active="true"] .tab-indicator` に `background: #1473e6` を含む |
| `PANEL_CSS` の `html, body` / `.panel` | `background` を含まない(現行どおり) |
| renderPanel(activeTab: 'check') の出力 | 3つのタブそれぞれが `<div class="tab-label">ラベル</div><div class="tab-indicator"></div>` を含む(CHECK / EXPORT / SETTINGS) |
| renderPanel の出力 | 選択中タブだけが `data-active="true"` を持つ(現行どおり) |

テストの書き換え箇所:
- tests/button.test.ts:26 の `.tab` の検証を、上表の `.tab` 行の内容に書き換える。
- tests/button.test.ts:42 の `.tab[data-active="true"]` の検証を、上表の内容に書き換える。
  `.tab[data-active="true"] .tab-indicator` のルールと取り違えないよう、
  `\.tab\[data-active="true"\]\s*\{[^}]*\}` のようにセレクタ直後が `{` のルール本体に限定する。
- `border` を含まないことの確認は、ルール本体(`\.tab\s*\{[^}]*\}` と上記)の範囲に限定する。
  `.btn` など他ルールは今後も `border` を使う。
- `.tab-label` / `.tab-indicator` / `.tab[data-active="true"] .tab-indicator` の検証は
  tests/button.test.ts に新しいテストとして追加する。
- renderPanel の出力の検証は tests/render.test.ts に新しいテストとして追加する。
- tests/render.test.ts:176 の既存検証は新しい CSS でも通るはずである。通らない場合だけ直す。

## やらないこと
- PanelUI/button.ts は変更しない
- check.ts / export.ts / settings.ts / profileEdit.ts などタブの中身は変更しない
- `.tabs` / `.btn` / `.section` など、上記以外の CSS ルールは変更しない
- html / body / .panel に背景色を付けない
- 枠線(border 系)で下線を描かない

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりの HTML と CSS になっている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PanelUI_Summary.md の style.ts / タブの説明を更新している(フォルダ式の枠線の記述を、濃い背景と `.tab-indicator` による青い下線の説明に置き換える)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
