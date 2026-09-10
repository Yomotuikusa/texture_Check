# Naming

## 目的

命名テンプレートを展開し、Profile の命名パターンに対するアセット名の問題検出と
正規化サジェストを提供する。入力にないトークンは捏造せず、不足時は incomplete を返す。

## ファイル一覧と役割

- `types.ts`: サジェスト結果とアセット名問題の公開型を定義する。
- `template.ts`: `{Token}` プレースホルダの展開とトークン抽出を提供する。
- `assetName.ts`: アセット名の問題検出、作業ゴミ除去、正規化後のトークン数に基づくサジェストを提供する。作業ゴミを除去した位置が分かり、除去前のトークン数がパターンの期待数と一致する場合は、その位置のパターン名を不足トークンとして返し、それ以外はパターン末尾から返す。`case` は作業ゴミを含む `_` 区切りトークン全体を判定対象とする。
- `index.ts`: Naming の公開インターフェイスを再エクスポートする。利用側はこのバレルを経由する。
- `tests/naming.test.ts`: テンプレート、検査、サジェストの契約を検証する。

## 公開インターフェイス

`index.ts` から `TemplateError`、`expandTemplate`、`templateTokens`、
`checkAssetName`、`suggestAssetName` と、それらの公開型を提供する。`ExportPlan/plan.ts` と
`Validation/rules/assetNaming.ts` はそれぞれ `../Naming/index.ts`、
`../../Naming/index.ts` から値を import する。

## 他機能との関係

Profile の `naming.assetPattern` を文字列として受け取り、純粋な文字列処理だけを行う。
Profile の読み込み・検証、ファイルシステム、Photoshop API には依存しない。
