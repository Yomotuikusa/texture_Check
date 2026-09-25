# ViewModel

## 目的

アプリ状態から、CHECK・EXPORT・SETTINGS の画面表示用文字列、バッジ、行、活性フラグを
純粋関数で組み立てる。DOM、Photoshop API、状態変更には依存しない。

## ファイル一覧と役割

- `types.ts`: AppState と3タブの ViewModel 公開型を定義する。AppState は builtin プロファイル一覧と
  draft、draftOriginalId、draftErrors を保持し、直近の書き出し結果には項目別の失敗理由も保持する。
  FieldVM、ProfileEditViewModel、PackingEditVM などの編集フォーム型と SettingsViewModel.edit も定義する。
- `badge.ts`: Tone と Severity を表示バッジへ変換する。
- `format.ts`: 送出先と packing channel の共通表示を整形する。
- `draftValues.ts`: draft 編集で共有する拒否結果、整数変換、MapKind 判定を提供する。
- `editFields.ts`: 編集フォームの FieldVM 生成と、マップ表示ラベル・選択肢を提供する。
- `check.ts`: 検証結果、マップ行、Issue、Fix、活性条件から CHECK を組み立てる。Issue にはルール名と書き出しブロック状態も渡す。`manual` Fix は実行用 Fix から除外して指示文へ変換し、残った Fix の元添字を保持する。ドキュメント未オープン時は Issue と安全な Fix を表示・活性化しない。
- `export.ts`: ExportPlan の項目、packing、進捗、直近結果（項目別の失敗理由を含む）から EXPORT を組み立てる。
- `settings.ts`: Profile、ルール設定、packing、送出先から SETTINGS を組み立てる。
- `ruleLabels.ts`: SETTINGS と CHECK で共有する RuleId ごとの日本語ラベルを定義する。
- `profileEdit.ts`: draft の一般設定、マップ、ルール、出力、別名と packing を、PanelUI が
  均一に描画できる編集フォームの FieldVM へ変換する。DraftField の識別子は
  `profileDraft.ts` の受付形式をそのまま使い、エラー配列も編集ビューへ渡す。
- `packingEdit.ts`: PackingRecipe の各チャンネルを kind と種別ごとの FieldVM に変換し、
  `channelDescription()` による概要を添える。map/constant/none の選択肢と現在値を提供する。
- `profileDraft.ts`: フォームの1項目を Profile の不変な下書きへ変換・適用するリデューサを提供する。
  DraftField は `id`、`displayName`、`maxSize`、`minSize`、`allowedSizes`、
  `requirePowerOfTwo`、`powerOfTwoRounding`、`requireSquare`、`bitsPerChannel`、`normalFormat`、
  `naming.assetPattern`、`export.format`、`export.jpegQuality`、`export.relativePath`、
  `export.overwritePolicy`、`maps.<MapKind>`、`ruleSeverity.<RuleId>`、
  `naming.textureNames.<outputKey>`、`export.colorSpace.<outputKey>`、`alphaPolicy.<outputKey>`、
  `mapAliases.add/remove/set`、`packing.<index>.<channel>.<property>` を表す。
  数値は整数文字列、allowedSizes はカンマ区切り整数、真偽値は on/off、列挙値は許可された値だけを
  受け付け、変換できない値では draft を変更せずエラーを返す。別名追加は normalizeMapName でキー化し、
  マップ状態は MAP_KINDS 順に整列する。
- `packingDraft.ts`: packing の index、チャンネル種別、map/extract/invert/fallback/value を検査して
  不変更新する。kind の切り替えでは map/constant の既定値を作り、none は alpha チャンネルだけ許可する。
  constant への切り替えは常に value 0 へ初期化する。
- `index.ts`: 公開インターフェイスを再エクスポートする。`draftValues.ts` と `editFields.ts` は内部共有モジュールとして公開面に追加しない。
- `tests/fixtures.ts`: ViewModel テスト用の状態・Profile・計画を作る。
- `tests/*.test.ts`: バッジと3タブの表示契約、Profile 下書きリデューサの変換・不変性契約を検証する。

## 公開インターフェイス

アプリケーションから利用される公開インターフェイスは、`main.ts` が使う `AppState`、
`buildCheckView`、`buildExportView`、`buildSettingsView` と、`profileActions.ts` が使う
`applyDraftEdit` である。`index.ts` は ViewModel の型と各表示構築関数を再エクスポートし、
packing 編集は `packingDraft.ts` の `applyPackingEdit` で提供する。`SettingsViewModel.edit`
は draft があるときの編集ビューである。`Issue`、`Severity` は `Validation/types.ts` から
直接 import する型で、ViewModel からは再エクスポートしない。

## 他機能との関係

`Profile`、`AssetModel`、`Validation`、`ExportPlan` が作った状態を読み取り、表示用の新しい
オブジェクトだけを返す。`profileDraft.ts` は `Profile/normalize.ts` と Profile 型を使い、
`packingDraft.ts` に packing 編集を委譲する。ViewModel は保存・永続化や Photoshop API へ触れない。
`IssueVM.manualInstructions` は `Issue.fixes` 内の `manual` 提案の `instruction` を出現順に保持し、
`IssueVM.fixes` は実行可能な提案だけを元の `fixIndex` 付きで保持する。
