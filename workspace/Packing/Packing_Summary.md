# Packing

## 目的

Photoshop に依存せず、8bit の平面データを `PackingRecipe` に従って RGBA 画像へ合成する。

## ファイル一覧と役割

- `types.ts`: 平面、RGBA 画像、Photoshop 生画像のデータ型を定義する。
- `extract.ts`: 生画像から輝度または赤チャンネルの平面を抽出する。
- `convert.ts`: 1/3/4 チャンネルの生画像を RGBA に変換する。
- `pack.ts`: 既存平面または fallback・定数をレシピ順に RGBA へパッキングする。
- `sourceImage.ts`: 生画像のデータ長を検証し、画素数を返す。
- `index.ts`: Packing の公開インターフェイスを再エクスポートする。利用側は値をこのバレルから参照する。
- `tests/packing.test.ts`: 抽出、変換、パッキングの正常系・異常系を検証する。

## 公開インターフェイス

`index.ts` から `Plane`、`RgbaImage`、`SourceImage`、`PackResult`、
`extractPlane`、`toRgba`、`packChannels` を公開する。`PhotoshopPort/export.ts` は値を
`../Packing/index.ts` から、型 `Plane` を `../Packing/types.ts` から import する。

## 他機能との関係

`Profile/types.ts` の `ExtractMode`、`MapKind`、`ChannelSource`、`PackingRecipe` を入力契約として参照する。
入力平面の生成元や Photoshop との接続、リサイズ、PNG エンコードは担当しない。
