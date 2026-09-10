---
id: 029
title: UXP Imaging API の getPixels 戻り値を正しく読む
feature: PluginShell
depends_on: [028]
owns: [PluginShell/uxpPixels.ts, PluginShell/tests/uxpPixels.test.ts, PluginShell/uxpDocument.ts, PluginShell/tests/uxpDocument.test.ts, PluginShell/PluginShell_Summary.md]
reads: [Packing/types.ts, Packing/convert.ts, PhotoshopPort/port.ts, PluginShell/uxpEncode.ts]
verify: node --test PluginShell/tests/uxpPixels.test.ts PluginShell/tests/uxpDocument.test.ts
status: done
---

## 目的

`readGroupPixels` が `imaging.getPixels()` の戻り値を「ピクセル配列そのもの」として
扱っており、書き出しの全項目が例外で落ちる。戻り値の実際の形
(`{ imageData: PhotoshopImageData, sourceBounds }`)に合わせて読み直す。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- UXP Photoshop の `imaging.getPixels(options)` は **包み** を返す。
  ピクセル本体は `result.imageData`(`PhotoshopImageData`)であり、
  `width` / `height` / `components` / `colorSpace` はその **本体側** のプロパティ、
  バイト列は本体側の **`await getData({ chunky: true })`** で取る。
  `dispose()` も本体側のメソッドである。`result` 自身には無い。
- `getPixels` / `putPixels` のオプションは **`documentID` / `layerID`(いずれも数値)** を取る。
  `Document` / `Layer` オブジェクトを渡すキーではない。
- 現行 `PluginShell/uxpDocument.ts:176-196` は上記をすべて取り違えている:
  - `imageData.components` は `undefined` → `Number(undefined)` は `NaN` →
    182-185 行の判定を必ず抜けて `Unsupported Photoshop pixel components: NaN` を投げる
  - `new Uint8Array(PhotoshopImageData)` は長さ 0 になる
  - `imageData?.dispose?.()`(195行)は包み側に呼んでいて **何も解放していない**
  - オプションに `document` / `layer` オブジェクトを渡している
- 同じ取り違えが `flipGreenChannel`(`PluginShell/uxpDocument.ts:238-266`)にもある。
  `source.imageData ?? source.data` / `source.width` / `source.components` /
  `source.colorSpace` / `source.bounds` がすべて包み側を見ている。
- `readGroupPixels` の戻り値の型は `Packing/types.ts:16` の `SourceImage`
  (`{ width, height, components: 1|3|4, data: Uint8Array }`)。
  `Packing/convert.ts:toRgba` が `data.length === width * height * components` を
  前提に `RangeError` を投げるので、長さ不一致はここより手前で明示的に弾く。
- `PluginShell/uxpDocument.ts` は現在 270 行で上限 300 行に近い。
  **正規化ロジックは新規 `PluginShell/uxpPixels.ts` に純粋関数として切り出す。**
  `uxpDocument.ts` 側は `require('photoshop')` を直に触るためテストしない
  (既存 `tests/uxpDocument.test.ts` も純粋関数 `mapColorMode` /
  `mapBitsPerChannel` しかテストしていない。この方針は維持する)。

## インターフェイス契約

新規 `PluginShell/uxpPixels.ts`(`require` を一切使わない純粋モジュール):

```ts
import type { SourceImage } from '../Packing/types.ts'

/** PhotoshopImageData のうち、この層が使う部分だけの構造型。 */
export interface PixelDataLike {
  width?: unknown
  height?: unknown
  components?: unknown
  colorSpace?: unknown
  data?: unknown
  getData?: (options?: Record<string, unknown>) => Promise<ArrayBuffer | Uint8Array>
  dispose?: () => void
}

/**
 * imaging.getPixels() の戻り値から PhotoshopImageData 本体を取り出す。
 * 取り出せなければ Error を送出する。dispose は呼び出し側の責務。
 */
export function pixelData(result: unknown): PixelDataLike

/**
 * PhotoshopImageData を SourceImage へ変換する。
 * fallbackSize は data 側に有効な width/height が無いときだけ使う。
 */
export async function toSourceImage(
  data: PixelDataLike,
  fallbackSize?: { width: number; height: number },
): Promise<SourceImage>
```

`PluginShell/uxpDocument.ts`(公開シグネチャは変更なし):

```ts
export async function readGroupPixels(
  groupId: number,
  targetSize: { width: number; height: number },
): Promise<SourceImage>

export async function flipGreenChannel(groupId: number): Promise<void>
```

`readGroupPixels` の中身は次の構造にする:

```ts
const result = await imaging.getPixels({
  documentID: document.id,
  layerID: layer.id,
  targetSize,
  applyAlpha: false,
})
const data = pixelData(result)
try {
  return await toSourceImage(data, targetSize)
} finally {
  data.dispose?.()
}
```

`flipGreenChannel` も同様に `documentID` / `layerID` を渡し、
`pixelData(result)` / `toSourceImage(data)`(fallbackSize なし)で読む。
書き戻しは次のキーで行い、`finally` では `output?.dispose?.()` と
`data.dispose?.()` の両方を呼ぶ:

```ts
await imaging.putPixels({
  documentID: document.id,
  layerID: layer.id,
  imageData: output,
  targetBounds: (result as any).sourceBounds ?? {
    left: 0, top: 0, right: image.width, bottom: image.height,
  },
})
```

`createImageDataFromBuffer` に渡す `colorSpace` は `data.colorSpace` を使う。

## 振る舞い

### `pixelData(result)`

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `{ imageData: X, sourceBounds: {...} }` | `X` を返す |
| `imageData` は無いが `getData` が関数 | `result` 自身を返す |
| `imageData` は無いが `components` を持つ | `result` 自身を返す |
| `null` | `Error('Photoshop returned no image data')` |
| `undefined` | 同上 |
| `{}`(どの手掛かりも無い) | 同上 |
| `{ imageData: null }` | 同上 |

### `toSourceImage(data, fallbackSize?)`

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `getData` が `Uint8Array` を返す、`components: 3`, `width: 2`, `height: 1`, 長さ6 | `{ width: 2, height: 1, components: 3, data }` |
| `getData` が `ArrayBuffer` を返す | 同じ内容の `Uint8Array` に包んで返す |
| `getData` の呼び出し | 引数に `{ chunky: true }` が渡る |
| `getData` が無く `data.data` が `Uint8Array` | それをバイト列として使う |
| `getData` も `data.data` も無い | `Error('Photoshop image data has no pixel buffer')` |
| `components: 1` / `3` / `4` | そのまま採用する |
| `components: 2` | `Error('Unsupported Photoshop pixel components: 2')` |
| `components` が `undefined` | `Error('Unsupported Photoshop pixel components: undefined')`(`NaN` と書かない) |
| `width` / `height` が数値でなく `fallbackSize` あり | `fallbackSize` の値を採用する |
| `width` / `height` が数値でなく `fallbackSize` 無し | `Error('Photoshop image data has no size')` |
| `width`/`height` は有効だが長さが `w * h * components` と不一致 | `Error('Photoshop image data length must be {期待}, got {実際}')` |
| `width: 0` | 上と同じく「サイズ無し」扱い(正の整数のみ有効とする) |

## やらないこと

- `PluginShell/uxpEncode.ts` を変更しない。`opts.quality` が
  `encodeImageData` に渡っていない件は **別タスク**。
- `PluginShell/uxpFiles.ts` / `uxpStorage.ts` を変更しない。
- `PluginShell/png.ts` の圧縮方式(stored Deflate)を変更しない。
- `PhotoshopPort/` と `Packing/` を変更しない。`SourceImage` の形も変えない。
- `uxpDocument.ts` の `require('photoshop')` を触る関数
  (`getDocumentSnapshot` / `renameLayerGroup` / `createLayerGroup` /
  `deleteAlphaChannel`)にテストを足さない。テストは `uxpPixels.ts` の
  純粋関数と、既存の `mapColorMode` / `mapBitsPerChannel` に限る。
- グループレイヤーに対する `putPixels` が Photoshop 上で成立するかどうかは
  本タスクの検証範囲外。ここでは API 契約の是正だけを行う。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PluginShell_Summary.md を更新している(`uxpPixels.ts` の責務を追記する)
- [ ] `uxpDocument.ts` を含め、すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
