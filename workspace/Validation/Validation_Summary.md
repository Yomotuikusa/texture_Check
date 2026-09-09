# Validation

## 目的

`DocumentSnapshot`、`TextureSet`、`Profile` から、UI と Export が共有する `Issue[]` と
書き出し可否を生成する。判定は提案を作るだけで、Photoshop の状態は変更しない。

## ファイル一覧と役割

- `types.ts`: Issue、FixProposal、Rule、ValidationResult と破壊性判定を定義する。
- `engine.ts`: 有効なルールを仕様順に実行し、件数と `canExport` を集計する。
- `rules/resolution.ts`: Profile の最小・最大サイズを検査する。
- `rules/powerOfTwo.ts`: 2 の累乗要件と書き出し時の丸めを検査する。
- `rules/documentFormat.ts`: RGB と 8 bit/チャンネルを検査する。
- `rules/requiredMaps.ts`: 必須マップの不足を検査する。
- `rules/assetNaming.ts`: アセット名の規則と書き出し名候補を検査する。
- `rules/layerNaming.ts`: レイヤー名、重複、未一致グループを検査する。
- `rules/alpha.ts`: 出力アルファとドキュメント追加チャンネルを検査する。
- `index.ts`: 型とエンジンだけを公開する。
- `tests/fixtures.ts`: テスト用の snapshot、TextureSet、Profile を組み立てる。
- `tests/rules.test.ts`: 各ルールと Fix の振る舞いを検証する。
- `tests/engine.test.ts`: 有効化、順序、集計、書き出し可否を検証する。

## 公開インターフェイス

`Validation/index.ts` は `Validation/types.ts` の型と `Validation/engine.ts` の
`ALL_RULES`、`validate` を再エクスポートする。個別ルールはそれぞれのルールファイルから
直接参照できる。`alpha.ts` は `outputAlphaRule` と `documentAlphaChannelsRule` を公開する。

## RuleId ごとの判定表

| RuleId | severity / blocksExport | 生成する Fix |
| --- | --- | --- |
| `resolution` | 上限超過: warning / false、下限未満: error / true | `exportResize`（上限クランプ）、`manual`（下限） |
| `powerOfTwo` | warning / false | `exportResize`（指定モードで丸め、maxSize でクランプ） |
| `documentFormat` | 色モード: error / true、bit depth: warning / false | 色モードのみ `manual` |
| `requiredMaps` | error / false | 不足マップごとに `createLayerGroup`（`groupName` はマップ名） |
| `assetNaming` | warning / false | 正規化候補があれば `exportRename`、不足トークンがあれば `manual` |
| `layerNaming` | 名前ずれ: warning / false、重複: error / false、未一致: info / false | `renameLayerGroup`、重複には `manual`、未一致にはなし |
| `outputAlpha` | forbidden 違反: warning / false、required 違反: error / false | 違反ごとに `manual` |
| `documentAlphaChannels` | warning / false | チャンネルごとに `deleteAlphaChannel` |

Normal Map の DirectX/OpenGL 判定や `flipGreenChannel` の生成は行わない。

## 他機能との関係

`Profile` のルール設定・出力定義、`AssetModel` の TextureSet と document bounds、
`Naming` のアセット名検査を入力として利用する。007 が Fix を実行し、UI と Export は
`validate()` の結果を利用する。
