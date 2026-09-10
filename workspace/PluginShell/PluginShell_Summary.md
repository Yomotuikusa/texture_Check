# PluginShell

## 目的

既存の検証・パッキング・書き出し計画を Photoshop UXP パネルへ結線する。Photoshop/UXP
へのアクセスは `uxpDocument.ts`、`uxpFiles.ts`、`uxpStorage.ts` に閉じ込め、状態遷移と
PNG エンコードは Node でも検査できる純粋な実装にしている。JPEG エンコードは
Photoshop の Imaging API に委譲する。

## ファイル一覧と役割

- `manifest.json`: Photoshop パネルの UXP manifest。
- `index.html`: CSS とパネル本体のマウントポイント、`plugin.js` のエントリ。
- `manifestCheck.ts`: manifest の機械検証。
- `png.ts`: RGBA 8bit を依存なしの PNG(stored Deflate)へ変換。
- `uxpEncode.ts`: PNG は `png.ts` へ委譲し、JPEG は Photoshop UXP の `imaging` API へ
  RGB 3成分として渡してエンコードする。`stripAlpha` は RGBA の各画素から A を除き、
  `toBytes` は Imaging API の base64 文字列または `ArrayBuffer` を `Uint8Array` に変換する。
- `state.ts`: `AppState` の不変な遷移関数。プロファイル一覧、下書き、下書きエラーの
  遷移も提供し、ルールの重大度を閲覧用チェックボックスへ切り替える。直近の書き出し結果は
  成功ファイルと項目別失敗理由の配列をコピーして保持する。
- `actions.ts`: `PanelAction` の実行、検証・Fix・Preview・Export の結線。Fix は実行結果を
  確認し、失敗した Fix の先頭1件を通知する。ドキュメントを変更した Fix が成功した後は
  再検証して CHECK の Issue を更新する。Export は項目別の失敗理由を順序どおりに状態へ保存し、
  特殊な export root 通知を優先しつつ通常の失敗理由を通知する。プロファイル操作は
  `profileActions.ts` へ振り分ける。
- `profileActions.ts`: プロファイルの複製・ユーザー定義編集・保存・削除、JSON 入出力、
  下書き編集とフォーム要素値の解決。組み込み／ユーザーの一覧を `ProfileOption` へ変換する。
- `uxpDocument.ts`: ドキュメント、レイヤー、チャンネル、ピクセルの UXP 読み書き。
  `DocumentMode` と `BitsPerChannelType` の enum 値は、AssetModel の `ColorMode` と
  `8 | 16 | 32` へ変換してスナップショットへ格納する。
- `uxpPixels.ts`: `imaging.getPixels()` の戻り値から `PhotoshopImageData` 本体を取り出し、
  chunky なバイト列を `SourceImage` へ正規化する純粋関数。成分、サイズ、バッファ長を検証する。
- `uxpFiles.ts`: persistent token ルート配下の列挙とバイナリ書き込み。解決後のファイル操作も
  token 失効エラーへ正規化する。
- `uxpStorage.ts`: フォルダ選択、token の保存・復元、相対フォルダ解決。`panelStorage()` は
  UXP の `localStorage`（無ければ `globalThis.localStorage`）を `KeyValueStorage` として返す。
- `profileStore.ts`: ユーザープロファイルの JSON 永続化、組み込みとの一覧化、追加・更新・削除・複製。
  `gta.userProfiles` に配列を、`gta.activeProfileId` に選択中 ID を保存する。UXP に依存しない。
- `profileFiles.ts`: UXP の JSON ファイル選択と UTF-8 の読み書き。ファイル選択 API に依存するため
  Node テストでは直接実行せず、JSON の検証は `profileStore.ts` で行う。
- `uxpPort.ts`: 上記 UXP 実装と `PhotoshopPort` の組み立て。`encodeImage` は
  `uxpEncode.ts` に委譲し、旧 `encodePng` は公開しない。
- `main.ts`: 起動、描画、イベント委譲、ダイアログ、通知購読。起動時にユーザープロファイルと
  選択中 ID を復元し、プロファイル操作用のストア／JSON ファイル API を `ActionContext` に渡す。
  `render()` は `panelRoot.innerHTML` を丸ごと差し替えるため、都度 `.tab-content` の
  `scrollTop` を退避・復元し、Issue の開閉など内容量を変えない操作でパネルがトップへ戻らない
  ようにしている。
- `build.mjs`: 型除去、ESM から classic script への変換、単一 `plugin.js` への束ね、manifest/HTML の出力。
- `tests/`: manifest、PNG、状態、アクション、Fix outcome、Export outcome、ビルドの機械検証。

## 公開インターフェイス

`state.ts` は `ProfileOption`、`initialState`、プロファイル／下書き用の不変遷移関数を公開する。
`actions.ts` は `ActionContext` と `applyAction` を公開し、`profileActions.ts` は
`ProfileAction`、`isProfileAction`、`applyProfileAction`、`profileOptions`、
`resolveInputValue` を公開する。`ActionContext` は `profileStore.ts` と `profileFiles.ts` の
UXP 依存を PluginShell のアクションへ注入する。

## PhotoshopPort と UXP API の対応

- `getDocumentSnapshot`: `require('photoshop').app.activeDocument`、`document.layers`、
  `document.channels`、`require('uxp').storage.localFileSystem.getEntryWithUrl()` と
  `Entry.getMetadata()` を使う。保存済み判定は `document.path` の有無で行い、ネイティブの
  POSIX/Windowsドライブ/UNC パスは各要素を URL エンコードして file URL に変換する
  （既存の file URL も再エンコードして `#` や `?` をパスとして保持する）。
- `readGroupPixels`: `imaging.getPixels({ documentID, targetSize, applyAlpha: false })`。
  戻り値の `imageData` 本体を `uxpPixels.ts` で `SourceImage` へ正規化し、`dispose()` を必ず呼ぶ。
  UXP の Imaging API には実機で確認した制約が2つあり、実装はその両方を回避している。
  - **modal スコープ内でしか呼べない**。全体を `core.executeAsModal` (`modal()` ヘルパ)
    で包む。包まないと全項目が
    `The requested functionality is only allowed from inside a modal scope.` で失敗する。
    `modal()` はコールバックの戻り値をそのまま返す総称ヘルパで、`renameLayerGroup` /
    `createLayerGroup` / `deleteAlphaChannel` / `flipGreenChannel` も同じ経路を使う。
    `runExport` は modal の外から項目ごとに呼ぶので、modal がネストすることはない。
  - **`layerID` にグループレイヤーを渡せない**(`Error. Unsupported layer type`)。
    そのため `withOnlyGroupVisible()` で最上位レイヤーのうち対象グループだけを可視にし、
    `layerID` を指定せずドキュメント合成として読む。可視状態は `finally` で必ず復元する
    (Photoshop の既定設定では可視状態の切り替えは履歴に残らない)。
    合成はキャンバス全体を対象とするので、グループの bounds が小さくても
    出力は必ず `targetSize` になる。
  - 対象は `snapshot.topLevelGroups` 由来の最上位グループに限る。可視状態による分離が
    成り立つのが最上位だけなので、`document.layers` から直接引く
    (`findLayer` の再帰探索は使わない)。
  - **未解決**: `flipGreenChannel` は今も `layerID` にグループを渡しており、
    同じ `Unsupported layer type` で失敗する。グループへ `putPixels` はできないため、
    修正には別の方式(対象を pixel レイヤーに限る等)の検討が必要。
- `encodeImage` (PNG): `png.ts` の自前エンコーダ。imaging は呼ばない。
- `encodeImage` (JPEG): `stripAlpha` で RGB interleave に変換し、
  `imaging.createImageDataFromBuffer(buffer, { width, height, components: 3,
  chunky: true, colorSpace: 'RGB', colorProfile })` を呼んだ後、
  `imaging.encodeImageData({ imageData, base64: true })` を呼ぶ。生成した
  `PhotoshopImageData` は encode 成否にかかわらず `dispose()` する。
- Adobe の [Imaging API ドキュメント](https://developer.adobe.com/photoshop/uxp/2022/ps-reference/media/imaging)
  では `encodeImageData` の指定は `imageData` と任意の `base64` のみで、出力は
  `Number[] | string` とされている。したがって JPEG の形式と `quality` を指定する
  オプションはなく、今回の `quality` は無視する。実装は契約上の `ArrayBuffer | string`
  を受け、実機では `base64: true` を指定して文字列を受け取る。
- `listExisting`: `resolveFolder()`、`Folder.getEntries()`、`Entry.getMetadata()`。
- `writeFile`: `Folder.createFile(..., { overwrite: true })` と `File.write(..., binary)`。
- `renameLayerGroup`: `core.executeAsModal()` 内で `layer.name` を変更する。
- `createLayerGroup`: `core.executeAsModal()` 内で `document.createLayerGroup({ name })` を呼び、
  指定名の空グループを最上位に作成する。
- `deleteAlphaChannel`: `core.executeAsModal()` 内で対象 `Channel.remove()` を呼ぶ。
- `flipGreenChannel`: `core.executeAsModal()` 内で ID 指定の `imaging.getPixels()`、緑値の反転、
  `imaging.createImageDataFromBuffer()`、ID と `sourceBounds` 指定の `imaging.putPixels()` を行い、
  読み取り・書き戻し両方の ImageData を解放する。
- 破壊的 Fix の確認ダイアログは `main.ts` でメッセージを `textContent` に設定し、DOM API で
  ボタンを構築する。通知は `core.showAlert({ message })` を使う。

ファイル系エラーは未選択を `ExportRootMissing:`、token 解決失敗を
`ExportRootExpired:` で始まる `Error` として返す。失効時は UI から再選択できる。

## 実機でしか確認できない事項

- UXP パネルで `innerHTML`、`<dialog>.showModal()`、イベント委譲が利用できるか。
- `executeAsModal()` が各ドキュメント変更操作に必要な範囲と、実機での権限挙動。
- persistent token がファイル移動・権限変更などで失効したときの実際のエラーと再選択経路。
- 2048×2048 の `getPixels`、PNG 化、書き込みに要する時間と UI 応答性。
- `imaging.putPixels()` によるグループへの緑チャンネル書き戻し結果。
- ドキュメントの `path`、`layers`、`kind`、channel の `kind/type` の実機値。
- `DocumentMode` / `BitsPerChannelType` の想定キー名と、実機で返される実際の enum 値が一致するか。
- `document.createLayerGroup({ name })` が実機の Photoshop/UXP バージョンで利用でき、
  指定名の空グループを最上位に作成すること。

## ビルド出力の形式

UXP (uxp-9.4.1 / Photoshop 27.10) は `<script type="module">` を実行しない。実機で確認済みで、
モジュールは読み込まれず、エラーも出ないまま body が空のままになる。そのため `build.mjs` は
ESM ツリーをそのまま出力せず、次の変換を行って単一の classic script `plugin.js` を生成する。

- `import { A, B as C } from './x.ts'` → `const { A, B: C } = __req('x.js')`
- `export * from './x.ts'` → `__all(exports, __req('x.js'))`
- `export { A } from './x.ts'` / `export { A }` → `exports.A = ...`
- `export function|class|const|let|var X` → 宣言から `export` を外し、末尾で `exports.X = X`

各モジュールは `function (exports) { ... }` で包まれ、遅延評価・キャッシュ付きの `__req` で
解決される。ラッパの引数に `require` を使わないので、モジュール内の `require('photoshop')` と
`require('uxp')` は UXP のグローバル `require` にそのまま届く。上記以外のモジュール構文
（default import、名前空間 import、動的 import）を書くと `build.mjs` が失敗する。循環 import も
検出して失敗させる。

## UXP Developer Tool での読み込み

workspace で `node PluginShell/build.mjs /path/to/gta-dist` を実行する。Developer Tool の
「Load plugin」で、生成先の `/path/to/gta-dist` **フォルダ**をプラグインとして指定する
（`PluginShell/` サブフォルダではない）。manifest・index.html・plugin.js が生成先直下に置かれる。

Photoshop は UXP の開発者モードフラグ
(`C:\Program Files\Common Files\Adobe\UXP\Developer\settings.json`) を起動時に一度だけ読む。
このファイルは UXP Developer Tool の初回起動時に作られるため、Developer Tool より先に起動していた
Photoshop は、manifest の内容に関係なく `Plugin rejected - <id> due to invalid object` で
すべての開発者プラグインを拒否する。Developer Tool を入れた後は Photoshop を再起動する。

## 他機能との関係

`actions.ts` は `AssetModel`、`Validation`、`ExportPlan`、`PhotoshopPort` を利用し、
`main.ts` は `ViewModel` と `PanelUI` を描画する。UXP アダプタは `PhotoshopPort` の
契約を満たすだけで、既存の純粋ロジックへ Photoshop 固有情報を漏らさない。
