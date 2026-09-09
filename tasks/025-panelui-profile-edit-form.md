---
id: 025
title: 設定タブにプロファイルの複製・編集・削除・JSON入出力と編集フォームを描画する
feature: PanelUI
depends_on: [022]
owns: [PanelUI/actions.ts, PanelUI/settings.ts, PanelUI/profileEdit.ts, PanelUI/style.ts, PanelUI/index.ts, PanelUI/tests/fixtures.ts, PanelUI/tests/actions.test.ts, PanelUI/tests/profileEdit.test.ts, PanelUI/tests/render.test.ts, PanelUI/PanelUI_Summary.md]
reads: [ViewModel/types.ts, PanelUI/escape.ts, PanelUI/check.ts]
verify: node --test PanelUI/tests/*.test.ts
status: done
---

## 目的

タスク022の `ProfileEditViewModel` を HTML にし、プロファイルの操作ボタンと
フォーム入力を `PanelAction` として発火できるようにする。

## 前提

- アクションは `PanelUI/actions.ts:4` の `PanelAction` 判別共用体で、
  `serializeAction` で `data-action` 属性に JSON として埋め込み、`parseAction` で
  厳密に復元する(`hasOnlyKeys` で余分なキーを拒否)。
- `PluginShell/main.ts` の `actionElement()` は event.target から親へ辿って最初の
  `data-action` を持つ要素を返す。`<select>` に直接 `data-action` を付ければ
  change イベントでその select が拾われる(既存のプロファイル select は option 側に
  付けているが、編集フォームでは **入力要素自身に付ける**)。
- フォーム入力の `editDraft` アクションは、描画時点では `value: ''` で埋め込み、
  実際の入力値は main.ts(027)が event.target の value を読んで差し替える。
  チェックボックスは checked を `'on'` / `'off'` に変換する(027 の責務)。
  PanelUI は「`value: ''` の editDraft を要素に付ける」ところまで。
- HTML への文字列埋め込みは必ず `escapeHtml` / `escapeAttr`(`PanelUI/escape.ts`)を通す。
- `PanelUI/tests/render.test.ts` は155行、`actions.test.ts` は37行。fixture の
  `settingsView` は `PanelUI/tests/fixtures.ts:40`。
- `SettingsViewModel` の新フィールド(`currentIsUser` `editing` `edit`
  `allowedSizesLine` `squareLine` `bitDepthLine` `overwriteLine`)と `FieldVM` 系の型は
  `ViewModel/types.ts` を参照(021 / 022)。

## インターフェイス契約

`PanelUI/actions.ts`(`PanelAction` に追加。既存のメンバは変更なし):

```ts
export type PanelAction =
  | /* 既存10種 */
  | { type: 'duplicateProfile' }          // 選択中を複製して draft にする
  | { type: 'editProfile' }               // 選択中(ユーザー定義)を draft にする
  | { type: 'deleteProfile' }             // 選択中(ユーザー定義)を削除する
  | { type: 'exportProfileJson' }         // 選択中を JSON ファイルに書く
  | { type: 'importProfileJson' }         // JSON ファイルを読んで draft にする
  | { type: 'editDraft'; field: string; value: string }
  | { type: 'saveDraft' }
  | { type: 'cancelDraft' }
```

`parseAction` は `editDraft` について `field` が空でない文字列、`value` が文字列であることを要求する。

`PanelUI/profileEdit.ts`(新規):

```ts
export function renderField(field: FieldVM): string
export function renderProfileEditForm(vm: ProfileEditViewModel): string
```

`renderField` の出力(すべて1行、クラス名は固定):
- text: `<label class="field"><span class="field-label">L</span><input type="text" class="field-input" value="V" data-action="…editDraft…"></label>`
- number: 同上で `type="number"`
- checkbox: `<label class="field"><input type="checkbox" class="field-input"[ checked] data-action="…"><span class="field-label">L</span></label>`
  (`checked` は value が `'on'` のとき)
- select: `<label class="field"><span class="field-label">L</span><select class="field-input" data-action="…"><option value="v"[ selected]>l</option>…</select></label>`

`renderProfileEditForm` の構造(順序固定。各セクションは `<section class="section edit-section">` に
`<h2 class="section-title">見出し</h2>` を持つ):
1. `<h2 class="edit-title">` に vm.title
2. errors があれば `<ul class="edit-errors">` に `<li class="edit-error">` を各行
3. セクション「基本」: general
4. 「マップ」: maps
5. 「ルール」: rules
6. 「出力」: exportFields、続けて outputs を outputKey ごとに `<div class="edit-output">` に `<h3>` + fields
7. 「マップ別名」: aliases を `<div class="edit-alias">` に key の表示 + mapField + `<button data-action="…editDraft field=removeField value=''…">削除</button>`、末尾に addAliasField
8. 「パッキング」: packing を outputKey ごとに、チャンネルごとに `<div class="edit-channel">` に
   `<span class="packing-channel">R</span>` + summary + fields
9. `<div class="actions edit-actions">` に `保存`(saveDraft)と `キャンセル`(cancelDraft)ボタン

`PanelUI/settings.ts`(シグネチャ変更なし):

```ts
export function renderSettingsTab(vm: SettingsViewModel): string
```

- `vm.editing` が false: 現行の Profile セクションの select の直後に
  `<div class="actions profile-actions">` を出し、ボタンを順に
  `複製して編集`(duplicateProfile)、`編集`(editProfile、`currentIsUser` が false なら disabled)、
  `削除`(deleteProfile、同じく disabled)、`JSON書き出し`(exportProfileJson)、
  `JSON読み込み`(importProfileJson)。Rules / Settings セクションは現行どおりで、
  Settings に `allowedSizesLine` `squareLine` `bitDepthLine` `overwriteLine` を
  `maxSizeLine` の後・`destinationLine` の前に `<p class="meta">` で追加する。
- `vm.editing` が true: Profile セクション(select とボタン)、Rules、Settings の
  いずれも出さず、`renderProfileEditForm(vm.edit!)` だけを `<section class="settings-tab">` 内に出す。

`PanelUI/style.ts`: `.field` `.field-label` `.field-input` `.edit-title` `.edit-errors`
`.edit-error` `.edit-output` `.edit-alias` `.edit-channel` のルールを追加する
(既存の `.rule-row` と同じ行間、エラーは `.tone-error` と同じ赤)。

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| 新8種の PanelAction を `serializeAction` → `parseAction` | 元と deepEqual |
| `parseAction('{"type":"editDraft","field":"","value":"x"}')` | null |
| `parseAction('{"type":"editDraft","field":"maxSize"}')`(value 無し) | null |
| `parseAction('{"type":"saveDraft","extra":1}')` | null |
| `renderField` text | `type="text"`、`value` がエスケープ済み、`data-action` に `editDraft` と field |
| `renderField` text の value に `"` と `<` | 属性値がエスケープされ生の `<` を含まない |
| `renderField` checkbox value `'on'` / `'off'` | ` checked` の有無 |
| `renderField` select | options が全て出て、value 一致の option だけに `selected` |
| `renderProfileEditForm` | セクション見出しが 基本/マップ/ルール/出力/マップ別名/パッキング の順に現れる |
| errors 2件 | `<li class="edit-error">` が2つ |
| errors 0件 | `edit-errors` を含まない |
| aliases 1件 | 削除ボタンの data-action が `editDraft` かつ field が removeField |
| packing 1件で A が none | `packing-channel` が R/G/B/A の4つ |
| 保存・キャンセルボタン | `saveDraft` / `cancelDraft` の data-action |
| `renderSettingsTab(editing false, currentIsUser false)` | 5つのボタンが出て `編集` と `削除` に `disabled` |
| `editing false, currentIsUser true` | `編集` `削除` に disabled が無い |
| `editing false` | `allowedSizesLine` 等4行のテキストが含まれる |
| `editing true` | `profile-select` と `rules-section` を含まず、`edit-title` を含む |
| `render.test.ts` の既存テスト | 期待値が維持される(fixture に新フィールドを追加した上で) |

## やらないこと

- `PluginShell/main.ts` の入力値差し替えは行わない(027)。
- `PanelUI/check.ts` / `export.ts` / `shell.ts` を変更しない。
- ViewModel を変更しない(表示に必要な情報が足りなければ申し送りに書く)。
- 削除の確認ダイアログは PanelUI では出さない(027 が `confirmDestructive` で行う)。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PanelUI_Summary.md を更新している
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
