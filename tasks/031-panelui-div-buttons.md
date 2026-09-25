---
id: 031
title: PanelUI のボタンを UXP ネイティブ描画から自前描画の div に置き換える
feature: PanelUI
depends_on: [030]
owns: [PanelUI/button.ts, PanelUI/tests/button.test.ts, PanelUI/shell.ts, PanelUI/check.ts, PanelUI/export.ts, PanelUI/settings.ts, PanelUI/profileEdit.ts, PanelUI/style.ts, PanelUI/tests/render.test.ts, PanelUI/tests/profileEdit.test.ts, PanelUI/PanelUI_Summary.md]
reads: [PluginShell/main.ts, PanelUI/actions.ts, PanelUI/escape.ts]
verify: node --test PanelUI/tests/*.test.ts
status: done
---

## 目的
Photoshop UXP は `<button>` を Photoshop 標準のボタン部品として描画し、CSS の
background / border / outline を無視する。そのため角丸の縁が常に表示され、
CSS では消せない。ボタンをすべて `<div role="button">` に置き換え、見た目を
CSS で完全に制御できるようにする。

## 前提
- 実機のスクリーンショットでは、CSS で `background: #444` を指定したボタンや
  `#333` のタブが明るいグレーで描画されている。これが UXP が `<button>` の CSS を
  無視している根拠である。
- クリック処理は PluginShell/main.ts:110-135 にある。`panelRoot` の click を
  委譲で受け、`actionElement` がクリック対象から親方向へたどって、
  **`data-action` 属性を持つ最初の要素**の `dataset.action` を実行する。要素の
  タグ名は見ない。したがって div でもそのまま動く。`data-action` を持たない要素は
  クリックしても何も起きない。main.ts は変更しない。
- `data-destructive="true"` 属性は PanelUI/check.ts:18-20 の Fix ボタンだけが出力している。
  PluginShell からは読まれていないが、出力は維持する。
- 各レンダラは同じ内容の `actionAttr(action)` を個別に持っている(check.ts:5 / export.ts:5 /
  settings.ts:6 / profileEdit.ts 内)。`serializeAction` は PanelUI/actions.ts:24、
  `escapeAttr` / `escapeHtml` は PanelUI/escape.ts。
- 現在 `<button>` を出力している箇所(すべて置き換える):
  - shell.ts:18 タブ `<button class="tab" data-tab=".." [data-active="true"] data-action="..">`
  - check.ts:20 Fix `class="fix-button"`(destructive のとき `data-destructive="true"`)
  - check.ts:33 Issue の開閉 `class="issue-toggle"`(中身は badge と title の `<span>` 2つ)
  - check.ts:58-59 `class="validate-button"` / `class="fix-safe-button"`(disabled あり)
  - export.ts:24,41 `choose-root-button` / `preview-button`(disabled あり)/ `export-button`(disabled あり)
  - settings.ts:10-11 `profileButton`(class なし、disabled あり)
  - profileEdit.ts:51 別名の削除、profileEdit.ts:70 保存 / キャンセル(class なし)
- 現在のボタン関連 CSS(PanelUI/style.ts。task 030 マージ後の行番号は多少ずれる):
  ```css
  .tab { flex: 1; border: 0; border-radius: 4px 4px 0 0; appearance: none; -webkit-appearance: none; padding: 7px 4px; color: #aaa; background: #333; cursor: pointer; }
  button, select { box-sizing: border-box; color: #eee; background: #444; border: 1px solid #666; border-radius: 4px; appearance: none; -webkit-appearance: none; padding: 5px 7px; }
  button:focus, select:focus { outline: none; box-shadow: 0 0 0 2px #7db9e8; }
  button:disabled { color: #777; background: #333; border-color: #444; }
  ```
- ボタンはすべて `display: flex` の親(`.tabs` / `.actions` / `.edit-alias`)の中に
  置かれている。そのため `.btn` に `display` の指定は不要である。
- 既存テストのうち、この変更で書き換えが必要な箇所:
  - render.test.ts:21,23,92 `class="validate-button"[^>]*disabled` など
  - render.test.ts:106 `data-action=` の個数 15。fixture の `currentIsUser: false`
    (tests/fixtures.ts:43)で「編集」「削除」が無効になり `data-action` を出さなくなるため、13 になる
  - render.test.ts:112-117 editProfile / deleteProfile の action 文字列の存在確認と
    `<button[^>]*...disabled`。無効時は action 文字列が出ないので、次のように書き換える。
    duplicate / exportJson / importJson は action 文字列の存在を確認する。
    edit / delete は `aria-disabled="true">編集<` のようにラベルで無効状態を確認する。
  - render.test.ts:168,172 `button, select` / `.tab` の appearance / `button:disabled` の CSS 検証
  - render.test.ts:189 付近のテスト内の `button:focus, select:focus` の検証
  - profileEdit.test.ts:73 `/<button[^>]*>削除<\/button>/`
  検証を緩めるのではなく、下記の新しい出力形式・CSS に合わせて同等の強さで書き直すこと。

## インターフェイス契約
新規ファイル `PanelUI/button.ts`:

```ts
import type { PanelAction } from './actions.ts'

export interface ButtonOptions {
  /** true のとき data-action を出力せず、is-disabled クラスと aria-disabled="true" を付ける */
  disabled?: boolean
  /** 追加属性。先頭に半角空白を含む生の属性文字列(例: ' data-tab="check"')。呼び出し側でエスケープ済み */
  extraAttrs?: string
}

/** contentHtml は呼び出し側でエスケープ済みの HTML としてそのまま埋め込む */
export function renderButton(
  className: string,
  action: PanelAction,
  contentHtml: string,
  options?: ButtonOptions,
): string
```

出力形式(属性の順序も含めて厳密にこのとおり。`{a}` は `escapeAttr(serializeAction(action))`)。

```
有効: <div class="{className}" role="button"{extraAttrs} data-action="{a}">{contentHtml}</div>
無効: <div class="{className} is-disabled" role="button"{extraAttrs} aria-disabled="true">{contentHtml}</div>
```

`className` は `escapeAttr` を通す。`extraAttrs` を省略した場合は空文字として扱う。

各呼び出し箇所の className と extraAttrs:

| 箇所 | className | extraAttrs | disabled |
| --- | --- | --- | --- |
| タブ | `tab` | ` data-tab="{tab}"` + アクティブ時 ` data-active="true"` | なし |
| Issue 開閉 | `issue-toggle` | なし | なし |
| Fix | `btn fix-button` | destructive 時 ` data-destructive="true"` | なし |
| Validate / Safe fixes | `btn validate-button` / `btn fix-safe-button` | なし | 現行どおり |
| Choose export root / Preview / Export | `btn choose-root-button` / `btn preview-button` / `btn export-button` | なし | 現行どおり |
| プロファイル操作5種 | `btn` | なし | 現行どおり |
| 保存 / キャンセル / 別名の削除 | `btn` | なし | なし |

変更後の CSS(`PANEL_CSS` 内。他のルールは維持する):

```css
/* .tab を置き換え */
.tab { flex: 1; text-align: center; border-radius: 4px 4px 0 0; padding: 7px 4px; color: #aaa; background: #333; cursor: pointer; }
/* .tab[data-active="true"] は現行のまま */

/* 「button, select { ... }」を select 専用に置き換え、既存の「select { width: 100%; }」はそのまま残す */
select { box-sizing: border-box; color: #eee; background: #444; border: 1px solid #666; border-radius: 4px; appearance: none; -webkit-appearance: none; padding: 5px 7px; }

/* 追加 */
.btn { box-sizing: border-box; color: #eee; background: #444; border: 1px solid #666; border-radius: 4px; padding: 5px 7px; cursor: pointer; }
.btn.is-disabled { color: #777; background: #333; border-color: #444; cursor: default; }
.issue-toggle { display: flex; gap: 7px; align-items: baseline; cursor: pointer; }

/* 削除: button:focus, select:focus { ... } と button:disabled { ... } */
```

## 振る舞い
| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `renderButton('btn x', {type:'validate'}, 'Go')` | `<div class="btn x" role="button" data-action="…">Go</div>`(data-action は serializeAction のエスケープ値) |
| `disabled: true` | `class="… is-disabled"`、`aria-disabled="true"` を持ち、`data-action` を含まない |
| `disabled: false` / 省略 | `aria-disabled` と `is-disabled` を含まない |
| `extraAttrs: ' data-tab="check"'` | `role="button"` の直後にそのまま入る |
| contentHtml に `<span>` を含む | エスケープせずそのまま埋め込まれる |
| className に `"` を含む | escapeAttr される |
| renderPanel / 各タブの出力 | `<button` を1つも含まない |
| タブ | `class="tab"`、`data-tab`、アクティブ時 `data-active="true"`、`data-action` を持つ div |
| Issue 開閉 | `class="issue-toggle"` の div で、中に badge と title の span を持つ |
| Fix(destructive) | `class="btn fix-button"` で `data-destructive="true"` を持つ |
| Validate 無効 / Safe fixes 有効 | validate は is-disabled かつ data-action なし、fix-safe は data-action あり |
| Export 無効 | export-button が is-disabled かつ data-action なし |
| SETTINGS(currentIsUser: false) | 編集・削除が is-disabled、`data-action=` の総数が 13 |
| SETTINGS(currentIsUser: true) | `disabled` の文字列を含まない |
| プロファイル編集フォーム | 別名の削除・保存・キャンセルが `class="btn"` の div |
| `PANEL_CSS` | `.btn` / `.btn.is-disabled` / `.issue-toggle` / 契約どおりの `.tab` と `select` を含む |
| `PANEL_CSS` | `button:focus`、`button:disabled`、`button, select`、`box-shadow` を含まない |

新規テストは `PanelUI/tests/button.test.ts` に置く(renderButton 単体と CSS の検証)。
既存の render.test.ts / profileEdit.test.ts は前提に挙げた箇所だけを書き換える。

## やらないこと
- PluginShell/main.ts は変更しない(確認ダイアログの `<button>` もそのまま)。
- `<select>` や `<input>` を div に置き換えない。
- キーボード操作(tabindex、Enter / Space でのクリック)は付けない。ボタンは
  キーボードフォーカスを受けない仕様とする。
- `:hover` や `:active` の装飾、フォーカスリングは追加しない。
- 各レンダラに残る `actionAttr`(option / checkbox / 入力欄用)は置き換えない。
  ボタン出力で使わなくなって未使用になった場合だけ削除する。
- 色の値(#444 / #666 / #333 / #777 など)は変えない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャ・出力形式・CSS で実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PanelUI_Summary.md を更新している(button.ts の追加、UXP の `<button>` を避けて div で描画する理由、無効ボタンは data-action を出さないことでクリックを無効化している旨)
- [ ] すべてのファイルが300行以内(render.test.ts は現在212行)
- [ ] verify: に書いたコマンドが成功する
