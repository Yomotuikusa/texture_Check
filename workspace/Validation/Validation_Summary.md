# Validation

## 目的

`DocumentSnapshot`、`TextureSet`、`Profile` から、UI と Export が共有する `Issue[]` と
書き出し可否を生成する。判定は提案を作るだけで、Photoshop の状態は変更しない。

## ファイル一覧と役割

- `types.ts`: Issue、FixProposal、Rule、ValidationResult と破壊性判定を定義する。
- `engine.ts`: Profile の `ruleSeverity` に従ってルールを実行し、重大度の上限を適用したうえで件数と `canExport` を集計する。
- `rules/powerOfTwoMath.ts`: 2 の累乗判定と丸めの共有計算を提供する。
- `rules/edgeSize.ts`: Profile の最大サイズ、許可解像度、2 の累乗要件を満たす推奨辺長を計算する。
- `rules/resolution.ts`: Profile の最小・最大サイズ、許可解像度、正方形要件を検査する。`exportResize` は `recommendedEdge` による推奨サイズを提案する。
- `rules/powerOfTwo.ts`: 2 の累乗要件を検査する。`exportResize` は `recommendedEdge` による推奨サイズを提案する。
- `rules/documentFormat.ts`: RGB と Profile が期待するビット深度を検査する。
- `rules/requiredMaps.ts`: 必須マップの不足を検査する。
- `rules/assetNaming.ts`: アセット名の規則と、規則を通る場合だけ提案する書き出し名候補を検査する。
- `rules/layerNaming.ts`: レイヤー名、重複、未一致グループを検査する。
- `rules/alpha.ts`: 出力アルファとドキュメント追加チャンネルを検査する。
- `index.ts`: 型とエンジンだけを公開する。
- `tests/fixtures.ts`: テスト用の snapshot、TextureSet、Profile を組み立てる。
- `tests/edgeSize.test.ts`: 推奨辺長の候補選択、丸め、各ルール間の提案一致を検証する。
- `tests/rules.test.ts`: 各ルールと Fix の振る舞いを検証する。
- `tests/assetNamingFix.test.ts`: アセット名の推奨名が規則に適合する場合だけ `exportRename` を提案することを検証する。
- `tests/engine.test.ts`: 有効化、順序、集計、書き出し可否を検証する。
- `tests/policyRules.test.ts`: ルール重大度、許可解像度、正方形、ビット深度のポリシーを検証する。

## 公開インターフェイス

`Validation/index.ts` は `Validation/types.ts` の型と `Validation/engine.ts` の
`ALL_RULES`、`validate` を再エクスポートする。個別ルールはそれぞれのルールファイルから
直接参照できる。`assetNaming.ts` は Naming の値を `../../Naming/index.ts` から import する。
`alpha.ts` は `outputAlphaRule` と `documentAlphaChannelsRule` を公開する。

## RuleId ごとの判定表

| RuleId | severity / blocksExport | 生成する Fix |
| --- | --- | --- |
| `resolution` | 上限超過: warning / false、下限未満: error / true、許可外: warning / false、空の許可解像度: error / true、非正方形: error / true | `exportResize`（`recommendedEdge` による推奨サイズ）、`manual`（下限・空設定・正方形） |
| `powerOfTwo` | warning / false | `exportResize`（`recommendedEdge` による推奨サイズ） |
| `documentFormat` | 色モード: error / true、bit depth: warning / false | 色モードのみ `manual` |
| `requiredMaps` | error / false | 不足マップごとに `createLayerGroup`（`groupName` はマップ名） |
| `assetNaming` | warning / false | 推奨名が元名と異なり、規則を通る場合のみ `exportRename`。不足トークンは `manual`、それ以外も `manual` |
| `layerNaming` | 名前ずれ: warning / false、重複: error / false、未一致: info / false | `renameLayerGroup`、重複には `manual`、未一致にはなし |
| `outputAlpha` | forbidden 違反: warning / false、required 違反: error / false | 違反ごとに `manual` |
| `documentAlphaChannels` | warning / false | チャンネルごとに `deleteAlphaChannel` |

`ruleSeverity` が `off` のルールは実行せず、`warning` のルールで発生した error Issue は
warning / `blocksExport: false` に降格する。元から warning / info の Issue は維持する。

`resolution` の追加 Issue ID は `resolution:allowed` と `resolution:square`。
`documentFormat:bitDepth` は Profile の `bitsPerChannel` と現在値が異なる場合に発生し、
detail に現在値と期待値を含める。

Normal Map の DirectX/OpenGL 判定は行わない。生成元のない `flipGreenChannel` Fix は撤去済み。

## 他機能との関係

`Profile` のルール設定・出力定義、`AssetModel` の TextureSet と document bounds、
`Naming` のアセット名検査を入力として利用する。007 が Fix を実行し、UI と Export は
`validate()` の結果を利用する。
