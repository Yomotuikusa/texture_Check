# PhotoshopPort

## 目的

Photoshop 操作を `PhotoshopPort` 1枚に閉じ込め、実機に依存しない Fix 適用と
Export 実行を提供する。`fake.ts` は呼び出し順、書き込み内容、変更履歴を検証する
ためのインメモリ実装である。

## ファイル一覧と役割

- `port.ts`: Photoshop adapter が実装する唯一の操作インターフェイス。レイヤーグループ
  作成を含む Fix 操作の契約を定義する。
- `fake.ts`: 形式・品質・プロファイル設定を含む決定的なダミー画像と、通常操作・
  レイヤーグループ作成を含む変更操作の記録機能を持つ Fake 実装。
- `fixes.ts`: 非破壊 Fix の override 蓄積と、許可された Photoshop 変更の順次実行。
  `createLayerGroup` は破壊的変更の許可設定に依存せず実行する。
- `export.ts`: map / packed の画素読出し、変換・パッキング、形式指定付き書込み。
- `index.ts`: PhotoshopPort の公開インターフェイスを再エクスポートする。
- `tests/port.test.ts`: Fake、Fix、Export の契約テスト。
- `tests/encode.test.ts`: 形式・品質指定付きエンコードと失敗継続のテスト。

## 公開インターフェイス

`index.ts` から `PhotoshopPort`、`EncodeOptions`、`FakePhotoshop`、`FakeConfig`、`applyFixes`、
`FixOutcome`、`FixRunResult`、`runExport`、`ExportOutcome` を公開する。入力の
`FixProposal` / `isDestructive` は Validation、`ExportPlan` と override は
ExportPlan、画素処理は Packing が所有する。`PhotoshopPort` は
`createLayerGroup(name)` を含む Photoshop 操作を公開し、`applyFixes` はこの操作を
破壊的変更の許可設定とは独立して実行する。

## 010 UXP adapter の実装候補と注意点

- `getDocumentSnapshot`: `photoshop.app.activeDocument` と document のサイズ、
  mode、bits、channels、top-level `layerSets` を読む。active document が無い場合
  のみスナップショット全体を `null` にする。未保存の `fileName` / `filePath` や、
  取得できない更新時刻は、ドキュメントのスナップショットを返したうえで各 nullable
  フィールドへ `null` を設定する（`fileModifiedMs` は未保存・取得不可なら `null`）。
- `readGroupPixels`: 対象 `LayerSet` を一時的に合成する Photoshop imaging API
  （または `batchPlay` の選択・合成処理）で targetSize の 8bit pixels を読む。
  座標、非表示状態、カラープロファイル、既存の選択範囲を壊さず、返却寸法を必ず
  targetSize に合わせる。
- `encodeImage`: UXP Photoshop の imaging / `batchPlay` の画像書き出し機能を使う。
  `format` / `quality` / `embedProfile` を受け取り、linear 出力でプロファイルを
  埋め込まないことを保証する。
- `listExisting` / `writeFile`: `uxp.storage.localFileSystem` の Export root
  Folder/File API を使う。相対パスを root 内に限定し、親フォルダを作成し、既存の
  ファイル名と mtime を UXP の metadata から変換する。
- `renameLayerGroup`: `app.activeDocument.layerSets` から groupId の LayerSet を
  探し、`.name` を設定する。ID の寿命と同名グループを考慮し、対象を曖昧にしない。
- `deleteAlphaChannel`: document の channels から名前を照合し、alpha / spot channel
  の remove 操作を行う。RGB 合成チャンネルを誤って削除しない。
- `flipGreenChannel`: 対象グループの描画結果だけを扱い、Green 成分を反転する
  Photoshop 操作を `batchPlay` または imaging pixels で実装する。選択範囲・作業用
  レイヤーの後始末と undo 単位を定義し、DirectX/OpenGL の判断はこの層で行わない。

すべての UXP 呼び出しは、このインターフェイスの外へ漏らさず、API 例外を握り潰さず
呼び出し側へ伝える。

## 023 から 026 までの一時状態

`PhotoshopPort` と Fake は `encodeImage` 契約へ移行した。UXP 実装
`PluginShell/uxpPort.ts` は 026 で更新するため、023 マージ後から 026 マージ前までは
実機プラグインの書き出しが失敗する。
