---
id: 034
title: PanelUI のチェックボックス行を label から div に変え、文字色を CSS どおりに表示する
feature: PanelUI
depends_on: []
owns: [PanelUI/settings.ts, PanelUI/profileEdit.ts, PanelUI/tests/render.test.ts, PanelUI/tests/profileEdit.test.ts, PanelUI/PanelUI_Summary.md]
reads: [PanelUI/style.ts, PanelUI/actions.ts, PanelUI/escape.ts, PluginShell/main.ts, PluginShell/profileActions.ts]
verify: node --test PanelUI/tests/*.test.ts
status: done
---

## 目的
SETTINGS の Rules 行のラベル文字は、CSS で `color: #fff` を指定しているにもかかわらず
実機では背景に近い灰色で描画され、読みにくい。チェックボックス行を `<label>` で包むのを
やめて `<div>` にし、他の見出しや本文と同じように CSS の文字色が効くようにする。

## 前提
- PanelUI/style.ts には `.rule-row { ...; color: #fff; }` と `.rule-row span { color: #fff; }` が
  すでにある。それでも実機では灰色に表示される。一方、`<label>` の外にある `h2.section-title`(#fff)
  や `p.meta`(#aaa)は CSS どおりの色で表示されている。UXP は `<button>` と同じように `<label>` の
  中身にもホストのテーマ色を当てると判断し、`<label>` を使わないことで対処する。style.ts は変更しない。
- クリック処理は PluginShell/main.ts の `handleEvent` にある。`panelRoot` の click と change を
  委譲で受け、イベント対象から親方向へたどって、**`data-action` 属性を持つ最初の要素**の
  action を実行する。checkbox は change イベントでトグルされる。main.ts は変更しない。
- 行の div に `data-action` を付けてはならない。□をクリックすると click(行の div に届く)と
  change(input から親の div に届く)の両方でアクションが実行され、2回トグルされてしまうため。
  `data-action` は現行どおり `<input type="checkbox">` にだけ付ける。
- 現在の出力:
  - settings.ts:24
    `<label class="rule-row"><input type="checkbox"{checked} {actionAttr}><span>{label}</span></label>`
  - profileEdit.ts:26(`field.kind === 'checkbox'` の分岐)
    `<label class="field"><input type="checkbox" class="field-input"{checked} {action}><span class="field-label">{label}</span></label>`
- 行数: render.test.ts は現在 237 行、profileEdit.test.ts は 78 行。

## インターフェイス契約
関数シグネチャは変えない(`renderSettingsTab(vm)`、`renderField(field)`)。出力だけを次のように変える。
`{...}` の中身と属性の並びは現行のまま。

```
settings.ts の Rules 行:
<div class="rule-row"><input type="checkbox"{checked} {actionAttr}><span>{label}</span></div>

profileEdit.ts の checkbox フィールド:
<div class="field"><input type="checkbox" class="field-input"{checked} {action}><span class="field-label">{label}</span></div>
```

## 振る舞い
| 入力 / 状況 | 期待する結果 |
| --- | --- |
| renderSettingsTab(ルール8件) | `<label` を1つも含まない |
| renderSettingsTab(ルール8件) | `<div class="rule-row"><input type="checkbox"` が8個ある |
| renderSettingsTab | `class="rule-row"` の要素自身は `data-action` を持たない(`<div class="rule-row" data-action` にマッチしない) |
| renderSettingsTab | 各ルールの toggleRule action が checkbox の input 上にある(現行の検証を維持) |
| renderSettingsTab | `data-action=` の総数は現行どおり 13 |
| renderField(checkbox, value 'on') | `<div class="field"><input type="checkbox" class="field-input" checked ` で始まり `</span></div>` で終わる。`<label` を含まない |
| renderField(checkbox, value 'off') | ` checked` を含まない(現行の検証を維持) |
| renderField(checkbox) のラベルに `<` を含む | エスケープされる |
| renderField(text / number / select) | 出力は変わらない(`<label class="field">` のまま) |

## やらないこと
- style.ts の色や CSS は変えない(`.rule-row` / `.rule-row span` の `#fff` はそのまま効かせる)。
- text / number / select のフィールドの `<label>` は変えない。
- 行の div やラベル文字にクリック処理を付けない。文字をクリックしてもトグルしない仕様とする。
- PluginShell は変更しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりの出力形式で実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PanelUI_Summary.md を更新している(チェックボックス行を `<label>` でなく div で出力する理由: UXP が `<label>` の中身にホストのテーマ色を当てて CSS の文字色が効かないため。文字クリックではトグルしないこと)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
