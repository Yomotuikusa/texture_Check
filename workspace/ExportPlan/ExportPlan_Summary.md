# ExportPlan

## 目的

ファイル I/O や Photoshop API に依存せず、テクスチャ出力の名前、相対パス、サイズ、
カラースペース、既存ファイルとの差分、入力ソースを純粋関数で計画する。

## ファイル一覧と役割

- `types.ts`: Export 計画、出力項目、エンコード形式、既存ファイル、非破壊上書きの公開型を定義する。
- `size.ts`: Profile の最大サイズと非破壊リサイズ上書きから出力サイズを解決する。
- `plan.ts`: 命名テンプレート、解決済みマップ、packed recipe、カラースペース、エンコード形式、上書きポリシー、既存時刻から計画を組み立てる。
- `index.ts`: ExportPlan の公開インターフェイスを再エクスポートする。
- `tests/fixtures.ts`: テスト用の snapshot、TextureSet、Profile、ValidationResult を作る。
- `tests/size.test.ts`: サイズ解決の契約を検証する。
- `tests/plan.test.ts`: 命名、除外、source、色空間、差分、blocked の契約を検証する。
- `tests/policy.test.ts`: 出力形式、JPEG 品質、拡張子、上書きポリシーの契約を検証する。

## 公開インターフェイス

`index.ts` から ExportPlan の型、`NO_OVERRIDES`、`resolveExportSize`、
`buildExportPlan` を提供する。`plan.ts` は命名処理の値を `../Naming/index.ts` から import する。

## 他機能との関係

`Profile`、`AssetModel`、`Naming`、`Validation` の値を入力として受け取り、
後続の Photoshop adapter が実際の読み出し・リサイズ・パッキング・指定形式での出力を行う。
ExportPlan 自身はファイルシステム、Photoshop API、ピクセルデータにアクセスしない。
