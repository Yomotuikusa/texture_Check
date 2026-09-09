---
id: 026
title: UXP imaging API による JPEG エンコードを encodeImage に結線する
feature: PluginShell
depends_on: [023, 024]
owns: [PluginShell/uxpEncode.ts, PluginShell/uxpPort.ts, PluginShell/tests/uxpEncode.test.ts, PluginShell/PluginShell_Summary.md]
reads: [PhotoshopPort/port.ts, PluginShell/png.ts, PluginShell/uxpDocument.ts, Packing/types.ts]
verify: node --test PluginShell/tests/uxpEncode.test.ts
status: done
---

## 目的

タスク023で `PhotoshopPort.encodeImage(image, { format, quality, embedProfile })` に
契約が変わったので、UXP 側で png は既存の自前エンコーダ、jpeg は Photoshop の
`imaging` API を使って応える。

## 前提

- `PluginShell/uxpPort.ts:19` は現在 `encodePng: async (image, opts) => encodeRgbaPng(image, opts.embedProfile)`。
  `encodeRgbaPng` は `PluginShell/png.ts` の自前実装で、変更しない。
- `PhotoshopPort` に `encodePng` はもう無い(023)。`EncodeOptions` は
  `PhotoshopPort/port.ts` に定義済み。
- `PluginShell/uxpDocument.ts:234-260` で `imaging.createImageDataFromBuffer(buffer, options)` と
  `imaging.putPixels` を使っている。`createImageDataFromBuffer` のオプションの形
  (`width` `height` `components` `chunky` `colorSpace` `colorProfile` など)は
  そこを読んで揃えること。
- Photoshop UXP の `imaging.encodeImageData(options)` は `PhotoshopImageData` を
  画像ファイル形式のバイト列にエンコードする API である。**引数の正確な形
  (形式指定や品質指定の有無、戻り値が ArrayBuffer か base64 文字列か)は
  本タスクの起票時点で確認できていない**。実装者は Adobe の UXP for Photoshop
  ドキュメント(`imaging` モジュール)を参照し、判明した仕様を Summary に記録すること。
  品質を指定できない場合は `opts.quality` を無視し、その旨を申し送りに書く。
- `depends_on: [024]` は `PluginShell_Summary.md` の同時編集を避けるための順序合わせで、
  024 の成果物に技術的に依存はしない。
- `RgbaImage` は `{ width, height, data: Uint8Array }`、`data.length === width*height*4`
  (`Packing/types.ts`)。JPEG にアルファは無いため、jpeg では RGB 3成分に落として渡す。

## インターフェイス契約

`PluginShell/uxpEncode.ts`(新規):

```ts
import type { EncodeOptions } from '../PhotoshopPort/port.ts'
import type { RgbaImage } from '../Packing/types.ts'

/** テストから差し替えるための依存。既定は require('photoshop').imaging */
export interface ImagingLike {
  createImageDataFromBuffer(buffer: ArrayBuffer, options: Record<string, unknown>): Promise<unknown>
  encodeImageData(options: Record<string, unknown>): Promise<ArrayBuffer | string>
}

/** RGBA を 3 成分 RGB の interleave に落とす。 */
export function stripAlpha(image: RgbaImage): Uint8Array

/** base64 文字列なら復号し、ArrayBuffer ならそのまま Uint8Array にする */
export function toBytes(encoded: ArrayBuffer | string): Uint8Array

export async function encodeImage(
  image: RgbaImage,
  opts: EncodeOptions,
  imaging: () => ImagingLike = defaultImaging,
): Promise<Uint8Array>
```

- `opts.format === 'png'` → `encodeRgbaPng(image, opts.embedProfile)` を返す。imaging は呼ばない。
- `opts.format === 'jpeg'` → `stripAlpha` → `imaging().createImageDataFromBuffer(...)` →
  `imaging().encodeImageData(...)` → `toBytes`。`imageData.dispose?.()` が存在すれば呼ぶ。
- `defaultImaging` は `require('photoshop').imaging` を返す。テストでは呼ばれない。

`PluginShell/uxpPort.ts`(`createUxpPort` のシグネチャ変更なし):

```ts
encodeImage: (image, opts) => encodeImage(image, opts)
```

`encodePng` のキーは削除する。

## 振る舞い

テストは `ImagingLike` のフェイクを注入し、呼び出しの記録と戻り値を検証する。

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `stripAlpha` 2×1 の RGBA `[1,2,3,4, 5,6,7,8]` | `[1,2,3, 5,6,7]` |
| `toBytes(new Uint8Array([1,2,3]).buffer)` | `[1,2,3]` |
| `toBytes(btoa('\x01\x02\x03'))` | `[1,2,3]` |
| png、embedProfile true | 戻り値が PNG シグネチャ(`137 80 78 71`)で始まり、フェイク imaging のメソッドが1度も呼ばれない |
| png の結果 | `encodeRgbaPng(image, true)` の結果と deepEqual |
| jpeg、quality 80 | `createImageDataFromBuffer` が1回呼ばれ、buffer の byteLength が `width*height*3`、options に `width` と `height` が入っている |
| jpeg | `encodeImageData` が1回呼ばれ、その戻り値(フェイクが返す ArrayBuffer)が `toBytes` を経て返る |
| jpeg、フェイクが base64 文字列を返す | 復号されたバイト列が返る |
| jpeg、フェイクの imageData に `dispose` がある | encode 後に1回呼ばれる |
| jpeg、`encodeImageData` が reject | encodeImage も reject し、握りつぶさない |
| `createUxpPort(...)` の返り値 | `encodeImage` を持ち `encodePng` を持たない |

## やらないこと

- `PluginShell/png.ts` を変更しない。
- `PluginShell/uxpDocument.ts` を変更しない(270行。触らない)。
- 自前の JPEG エンコーダを書かない。
- `main.ts` / `actions.ts` / `state.ts` を変更しない(027)。
- 品質指定が API に無い場合に代替手段(document.saveAs 等)へ切り替えない。申し送りに書く。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストが `uxpEncode.test.ts` にあり、通る
- [ ] PluginShell_Summary.md を更新している(`encodeImageData` の判明した仕様と品質指定の可否を記載)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
