# AssetModel

## 目的

Photoshop 依存層から受け取った情報を `DocumentSnapshot` として表し、Profile の
エイリアス表からトップレベルの Texture Set を解決する純粋ロジック層を提供する。

## ファイル一覧と役割

- `types.ts`: `DocumentSnapshot`、レイヤー範囲、Texture Set の公開型を定義する。
- `assetName.ts`: ファイル名またはタブ名から拡張子を除いたアセット名を作る。
- `textureSet.ts`: Profile の正規化済みエイリアスでグループを照合し、bounds の必要条件を判定する。
- `index.ts`: AssetModel の公開インターフェイスを再エクスポートする。
- `tests/assetModel.test.ts`: 型を使った名前、照合、重複、bounds の契約を検証する。

## `DocumentSnapshot` の Photoshop 情報対応

| フィールド | Photoshop で対応する情報 | 備考 |
| --- | --- | --- |
| `documentId` | ドキュメントを識別する ID | Photoshop 側で取得して渡す |
| `fileName` | 保存済みドキュメントのファイル名 | 未保存・取得不可は `null` |
| `filePath` | 保存先ファイルの絶対パス | 未保存・取得不可は `null` |
| `title` | ドキュメントタブに表示される名前 | 未保存でも必ず存在する |
| `fileModifiedMs` | PSD ファイルの最終更新時刻 | ミリ秒。未保存・取得不可は `null` |
| `width` / `height` | ドキュメントのピクセル幅・高さ | ドキュメント座標の基準 |
| `bitsPerChannel` | ドキュメントのチャンネルあたりビット深度 | `8`、`16`、`32` のいずれか |
| `colorMode` | ドキュメントのカラーモード | Photoshop API の値を依存しない union に変換 |
| `alphaChannelNames` | RGB 合成以外のアルファ／スポットチャンネル名 | チャンネルパネルの名前だけを保持 |
| `topLevelGroups` | 最上位レイヤーグループ | 各グループの ID、名前、可視性、描画 bounds。ネストは走査しない |

## 公開インターフェイス

`index.ts` から契約された型、`stripExtension`、`deriveAssetName`、
`resolveTextureSet`、`coversDocument` を公開する。

## 他機能との関係

入力側の Photoshop アダプター（010）が `DocumentSnapshot` を生成する。
`textureSet.ts` は `Profile` の型と正規化済み `mapAliases` を参照するが、Photoshop API、
ピクセル、Issue 生成には依存しない。後続の検証機能は解決済み `TextureSet` を利用する。
