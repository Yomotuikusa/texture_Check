# ViewModel

## 目的

アプリ状態から、CHECK・EXPORT・SETTINGS の画面表示用文字列、バッジ、行、活性フラグを
純粋関数で組み立てる。DOM、Photoshop API、状態変更には依存しない。

## ファイル一覧と役割

- `types.ts`: AppState と3タブの ViewModel 公開型を定義する。
- `badge.ts`: Tone と Severity を表示バッジへ変換する。
- `format.ts`: 送出先と packing channel の共通表示を整形する。
- `check.ts`: 検証結果、マップ行、Issue、Fix、活性条件から CHECK を組み立てる。`manual` Fix は実行用 Fix から除外して指示文へ変換し、残った Fix の元添字を保持する。ドキュメント未オープン時は Issue と安全な Fix を表示・活性化しない。
- `export.ts`: ExportPlan の項目、packing、進捗、直近結果から EXPORT を組み立てる。
- `settings.ts`: Profile、ルール設定、packing、送出先から SETTINGS を組み立てる。
- `index.ts`: 公開インターフェイスを再エクスポートする。
- `tests/fixtures.ts`: ViewModel テスト用の状態・Profile・計画を作る。
- `tests/*.test.ts`: バッジと3タブの表示契約を検証する。

## 公開インターフェイス

`index.ts` から型、`badgeFor`、`toneForSeverity`、`buildCheckView`、
`buildExportView`、`buildSettingsView` を公開する。

## 他機能との関係

`Profile`、`AssetModel`、`Validation`、`ExportPlan` が作った状態を読み取り、表示用の新しい
オブジェクトだけを返す。ViewModel はそれらの再計算を行わず、UI や Photoshop へも触れない。
`IssueVM.manualInstructions` は `Issue.fixes` 内の `manual` 提案の `instruction` を出現順に保持し、
`IssueVM.fixes` は実行可能な提案だけを元の `fixIndex` 付きで保持する。
