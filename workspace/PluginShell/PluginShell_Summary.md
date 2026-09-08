# PluginShell

## 目的

既存の検証・パッキング・書き出し計画を Photoshop UXP パネルへ結線する。Photoshop/UXP
へのアクセスは `uxpDocument.ts`、`uxpFiles.ts`、`uxpStorage.ts` に閉じ込め、状態遷移と
PNG エンコードは Node でも検査できる純粋な実装にしている。

## ファイル一覧と役割

- `manifest.json`: Photoshop パネルの UXP manifest。
- `index.html`: CSS とパネル本体のマウントポイント、`main.js` のエントリ。
- `manifestCheck.ts`: manifest の機械検証。
- `png.ts`: RGBA 8bit を依存なしの PNG(stored Deflate)へ変換。
- `state.ts`: `AppState` の不変な遷移関数。
- `actions.ts`: `PanelAction` の実行、検証・Fix・Preview・Export の結線。
- `uxpDocument.ts`: ドキュメント、レイヤー、チャンネル、ピクセルの UXP 読み書き。
- `uxpFiles.ts`: persistent token ルート配下の列挙とバイナリ書き込み。解決後のファイル操作も
  token 失効エラーへ正規化する。
- `uxpStorage.ts`: フォルダ選択、token の保存・復元、相対フォルダ解決。
- `uxpPort.ts`: 上記 UXP 実装と `PhotoshopPort` の組み立て。
- `main.ts`: 起動、描画、イベント委譲、ダイアログ、通知購読。
- `build.mjs`: 型除去、相対 import の `.js` 化、manifest/HTML の出力。
- `tests/`: manifest、PNG、状態、アクション、ビルドの機械検証。

## PhotoshopPort と UXP API の対応

- `getDocumentSnapshot`: `require('photoshop').app.activeDocument`、`document.layers`、
  `document.channels`、`require('uxp').storage.localFileSystem.getEntryWithUrl()` と
  `Entry.getMetadata()` を使う。保存済み判定は `document.path` の有無で行い、ネイティブの
  POSIX/Windowsドライブ/UNC パスは各要素を URL エンコードして file URL に変換する
  （既存の file URL も再エンコードして `#` や `?` をパスとして保持する）。
- `readGroupPixels`: `imaging.getPixels({ document, layer, targetSize, applyAlpha: false })`。
  戻り値の実際の `components` を保持し、`dispose()` を必ず呼ぶ。
- `encodePng`: `png.ts` の自前エンコーダ。UXP の JPEG 系エンコード API は使用しない。
- `listExisting`: `resolveFolder()`、`Folder.getEntries()`、`Entry.getMetadata()`。
- `writeFile`: `Folder.createFile(..., { overwrite: true })` と `File.write(..., binary)`。
- `renameLayerGroup`: `core.executeAsModal()` 内で `layer.name` を変更する。
- `deleteAlphaChannel`: `core.executeAsModal()` 内で対象 `Channel.remove()` を呼ぶ。
- `flipGreenChannel`: `core.executeAsModal()` 内で `imaging.getPixels()`、緑値の反転、
  `imaging.createImageDataFromBuffer()`、`imaging.putPixels()` を行い、両 ImageData を解放する。
- 破壊的 Fix の確認ダイアログは `main.ts` でメッセージを `textContent` に設定し、DOM API で
  ボタンを構築する。通知は `core.showAlert({ message })` を使う。

ファイル系エラーは未選択を `ExportRootMissing:`、token 解決失敗を
`ExportRootExpired:` で始まる `Error` として返す。失効時は UI から再選択できる。

## 実機でしか確認できない事項

- Photoshop/UXP 実機での ESM 対応と、生成した CommonJS-compatible `require()` の実行可否。
- UXP パネルで `innerHTML`、`<dialog>.showModal()`、イベント委譲が利用できるか。
- `executeAsModal()` が各ドキュメント変更操作に必要な範囲と、実機での権限挙動。
- persistent token がファイル移動・権限変更などで失効したときの実際のエラーと再選択経路。
- 2048×2048 の `getPixels`、PNG 化、書き込みに要する時間と UI 応答性。
- `imaging.putPixels()` によるグループへの緑チャンネル書き戻し結果。
- ドキュメントの `path`、`layers`、`kind`、channel の `kind/type` の実機値。

## UXP Developer Tool での読み込み

workspace で `node PluginShell/build.mjs /path/to/gta-dist` を実行する。Developer Tool の
「Load plugin」で、生成先の `/path/to/gta-dist` **フォルダ**をプラグインとして指定する
（`PluginShell/` サブフォルダではない）。manifest と index.html は生成先直下に置かれる。

## 他機能との関係

`actions.ts` は `AssetModel`、`Validation`、`ExportPlan`、`PhotoshopPort` を利用し、
`main.ts` は `ViewModel` と `PanelUI` を描画する。UXP アダプタは `PhotoshopPort` の
契約を満たすだけで、既存の純粋ロジックへ Photoshop 固有情報を漏らさない。
