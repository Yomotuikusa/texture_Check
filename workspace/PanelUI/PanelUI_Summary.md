# PanelUI

## 目的

ViewModel から Photoshop UXP パネル用の HTML 文字列と CSS を作る。DOM、Photoshop API、
状態変更には依存しない。

## ファイル一覧と役割

- `escape.ts`: HTML テキスト・属性値をエスケープする。
- `actions.ts`: `data-action` に格納する PanelAction の JSON 直列化と安全な復元を行う。プロファイル複製・編集・削除・JSON 入出力、下書き編集、保存・キャンセルも扱う。
- `markup.ts`: `data-action` 属性と tone クラスの HTML マークアップを共通形式で組み立てる。各描画モジュールから内部利用され、公開面には再エクスポートしない。
- `button.ts`: UXP のネイティブ描画を避ける `div[role="button"]` の共通 HTML を生成する。無効ボタンは `data-action` を出さず、`is-disabled` と `aria-disabled` で状態を表す。
- `style.ts`: 縦長のパネル用 CSS を提供する。`html, body` では背景色を指定せず Photoshop ホスト既定の背景を使い、文字色・フォントだけを定義する。ホストの高さに合わせた flex レイアウトを組み、タブバーを固定表示したまま `.tab-content` のみ縦スクロールさせる。タブは全て同じ高さのラベルと `.tab-indicator` を持ち、選択中だけコンテンツカードと同じ濃い背景(`#303030`)と青い下線(`#1473e6`)を表示する。`.tab`、`.btn`、`.issue-toggle` は自前描画の div 用スタイル、`select` は native control 用スタイルとして定義する。UXP では `.actions` の `gap` が効かないため、ボタン間隔は `.actions .btn` の margin で確保する。SETTINGS の Rules 見出しと行ラベルは白色で表示し、Issue 見出しの横並び・ルール名・書き出し不可表示と、ルール重大度の右寄せ表示も定義する。手動対応指示は Fix 操作と区別した淡色・マーカーなしリストで表示する。
- `check.ts`: CHECK ViewModel の概要、Issue アコーディオン、Issue のルール名と書き出しブロック表示、手動対応指示、Fix 操作を描画する。手動対応指示と Fix 操作は Issue が展開されている場合だけ出力する。
- `export.ts`: EXPORT ViewModel の出力項目、Packing、進捗、結果と項目別の失敗理由を描画する。
- `settings.ts`: SETTINGS ViewModel の Profile 選択、プロファイル操作ボタン、ルールと重大度ラベル、設定概要を描画する。編集中は編集フォームだけを描画する。Rules のチェックボックス行は `<label>` ではなく `<div>` で出力する。UXP が `<label>` の中身にホストのテーマ色を当てて CSS の文字色が効かないためであり、文字クリックではトグルしない。
- `profileEdit.ts`: ProfileEditViewModel の各 FieldVM、出力、別名、packing チャンネル、エラーと保存・キャンセル操作を HTML に描画する。入力要素自身に空の editDraft アクションを付ける。チェックボックス Field は `<label>` ではなく `<div>` で出力し、UXP のテーマ色による CSS 上書きを避ける。文字クリックではトグルしない。text / number / select Field は従来どおり `<label>` を使う。
- `shell.ts`: 3タブのタブバーと選択中タブの本体を描画する。
- `index.ts`: PanelUI の公開インターフェイスを再エクスポートする。内部ヘルパの `markup.ts` は公開しない。
- `tests/*.test.ts`: エスケープ、アクション、ボタン描画、設定・編集フォームの HTML、CSS の契約を検証する。

## 公開インターフェイス

PluginShell/main.ts が実際に利用する公開インターフェイスは `renderPanel`、`parseAction`、
`PANEL_CSS`、`PanelAction` である。それ以外のエスケープ、直列化、各タブの render 関数、
編集フォーム、ViewModel 型などは PanelUI 内部またはテストから利用する。`markup.ts` の
`actionAttr` と `toneClass` も内部利用のみで、`index.ts` からは公開しない。

## イベント委譲 (010 向け)

各操作要素の `data-action` 属性には `serializeAction` の JSON を属性値として埋め込んでいる。
ボタンとタブは UXP の `<button>` を使わず自前描画の `div[role="button"]` として出力する。
UXP が `<button>` の CSS を無視して標準部品を描画するためである。無効ボタンは
`data-action` を出力しないことでクリック委譲の対象外にする。
010 はパネルのクリックまたは変更イベントを親要素で受け、対象要素の `data-action` を読み、
HTML 属性のエンティティをブラウザ／UXP に復元させた文字列を `parseAction` に渡して状態更新へ
ディスパッチする。タブ切替は3つの role-button div、Issue 開閉と Fix は各要素、ルール切替は checkbox、
Profile 切替は option の `data-action` を対象にする。編集フォームでは入力要素自身に
`editDraft` を付け、入力値の読み取り・差し替えは PluginShell 側に委譲する。

## 他機能との関係

ViewModel/types.ts の3タブ ViewModel と Profile/types.ts の RuleId を読み取り、HTML 文字列だけを
返す。010 が CSS を `<style>` に、HTML を `innerHTML` に流し込み、イベントを購読する。

## スクロールレイアウト

`style.ts` は `html, body` と `.panel` を高さ 100% にし、`.panel` を縦方向の flex コンテナとして
構成する。`.tabs` は縮まず常に表示され、`.tab-content` が残りの高さを使って縦方向にスクロールする。
`min-height: 0` により、項目数の多いタブでもホストの固定高さから内容がはみ出さない。

`.panel` は `PluginShell/index.html` の `#gta-root`(`innerHTML` で描画結果が挿入される要素)の
直下に置かれる。`#gta-root` 自身に明示的な高さがないと、`.panel` の `height: 100%` は
「高さが確定していない親」に対する百分率として無視され、`.tab-content` のスクロールが機能する
土台(確定した高さのボックス)自体が生まれない。そのため `style.ts` は `#gta-root { height: 100%; }`
も併せて指定する。`index.html`/`main.ts` の構造は変更せず、既存の要素 id をセレクタに使うのみ。

## CSS 適用

パネル CSS は Shadow DOM の外へ注入されるため、`:host` ではなく `html, body` に文字色と
フォントを定義する。背景は指定せず、Photoshop パネルのホスト既定色を使う。ボタンとタブは
`.btn`、`.tab`、`.issue-toggle` の CSS で外観を制御し、`select` のみ native control として装飾する。
