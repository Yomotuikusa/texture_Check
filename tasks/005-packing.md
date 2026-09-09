---
id: 005
title: チャンネル抽出とパッキングのピクセル演算
feature: Packing
depends_on: [001]
owns: [Packing/types.ts, Packing/extract.ts, Packing/convert.ts, Packing/pack.ts, Packing/index.ts, Packing/tests/extract.test.ts, Packing/tests/convert.test.ts, Packing/tests/pack.test.ts, Packing/Packing_Summary.md]
reads: [Profile/Profile_Summary.md, Profile/types.ts]
verify: node --test Packing/tests/*.test.ts
status: done
---

## 目的
複数のグレースケール入力を `PackingRecipe` に従って1枚の RGBA 画像へ合成する。
Photoshop に一切依存しない純粋な `Uint8Array` 演算として実装し、
ORM / MaskMap のようなパッキングを完全にテスト可能にする。

## 前提
- 言語・テスト・依存の方針は Profile/Profile_Summary.md と同じ。
  ESM、相対 import に `.ts` 拡張子、`node:test` のみ、**npm 依存を追加しない**、
  `enum` / `namespace` を使わない
- `ChannelSource` は `{kind:'map', map, extract, invert, fallback}` か
  `{kind:'constant', value}` のいずれか。`PackingRecipe` は `outputKey`, `r`, `g`, `b`,
  `a`(null 可)を持つ。Profile/types.ts
- `extract` は `'luminance' | 'red'`。Profile/types.ts
- 画素は 8bit 固定。16/32bit ドキュメントは 004 が警告を出し、010 が 8bit に落として渡す

## インターフェイス契約

```ts
// Packing/types.ts
/** 1チャンネルの平面データ。data.length === width * height */
export interface Plane { width: number; height: number; data: Uint8Array }

/** 4チャンネル interleave。data.length === width * height * 4 */
export interface RgbaImage { width: number; height: number; data: Uint8Array }

/** Photoshop から読んだ生画像。components は 1(Gray) / 3(RGB) / 4(RGBA)。
 *  data.length === width * height * components */
export interface SourceImage {
  width: number
  height: number
  components: 1 | 3 | 4
  data: Uint8Array
}
```

```ts
// Packing/extract.ts
/** src から1チャンネルを取り出す。invert なら取り出した後に 255 - v を適用する。 */
export function extractPlane(src: SourceImage, mode: ExtractMode, invert: boolean): Plane

/** 全画素が value の Plane を作る。 */
export function constantPlane(width: number, height: number, value: number): Plane
```

```ts
// Packing/convert.ts
/** SourceImage を RGBA へ広げる。components 1 は R=G=B=値, A=255。
 *  components 3 は A=255。components 4 はコピー。 */
export function toRgba(src: SourceImage): RgbaImage
```

```ts
// Packing/pack.ts
export type PackResult =
  | { ok: true; image: RgbaImage; substituted: MapKind[] }
  | { ok: false; errors: string[] }

/** recipe に従って RGBA を組む。
 *  planes に無い map source は fallback で埋め、その MapKind を substituted に記録する。 */
export function packChannels(
  recipe: PackingRecipe,
  planes: Partial<Record<MapKind, Plane>>,
  size: { width: number; height: number },
): PackResult
```

`Packing/index.ts` は上記の再エクスポートのみ。

## 振る舞い

### extractPlane

輝度式は BT.709: `Math.round(0.2126*R + 0.7152*G + 0.0722*B)`。

| 入力 | 期待する結果 |
| --- | --- |
| components 1, data `[10,20]`, mode `'luminance'`, invert false | data `[10,20]` |
| components 1, data `[10,20]`, mode `'red'`, invert false | data `[10,20]` |
| components 1, data `[10]`, mode `'luminance'`, invert true | data `[245]` |
| components 3, data `[255,0,0]`, mode `'luminance'` | data `[54]` |
| components 3, data `[0,255,0]`, mode `'luminance'` | data `[182]` |
| components 3, data `[0,0,255]`, mode `'luminance'` | data `[18]` |
| components 3, data `[255,255,255]`, mode `'luminance'` | data `[255]` |
| components 3, data `[10,20,30]`, mode `'red'` | data `[10]` |
| components 4, data `[10,20,30,40]`, mode `'red'` | data `[10]`(A は無視) |
| components 4, data `[255,255,255,0]`, mode `'luminance'` | data `[255]`(A は無視) |
| 幅高さが 2x2 の RGB | 出力 Plane の width/height が 2x2、data.length が 4 |

`data.length` が `width * height * components` と一致しない場合は
`RangeError` を送出する。

### constantPlane

| 入力 | 期待する結果 |
| --- | --- |
| `(2, 2, 128)` | width 2, height 2, data 全4要素が 128 |
| `(2, 2, 0)` | data 全要素が 0 |

### toRgba

| 入力 | 期待する結果 |
| --- | --- |
| components 1, data `[10]` | data `[10,10,10,255]` |
| components 3, data `[10,20,30]` | data `[10,20,30,255]` |
| components 4, data `[10,20,30,40]` | data `[10,20,30,40]` |

### packChannels — 正常系

recipe は UE5_Default の ORM(r=AO/luminance/fallback255, g=Roughness/luminance/fallback128,
b=Metallic/luminance/fallback0, a=null)とし、size は 1x1 とする。

| planes | 期待する結果 |
| --- | --- |
| AO `[200]`, Roughness `[100]`, Metallic `[50]` | ok:true, image.data `[200,100,50,255]`, substituted `[]` |
| AO `[200]`, Roughness `[100]` (Metallic 無し) | ok:true, data `[200,100,0,255]`, substituted `['Metallic']` |
| すべて無し | ok:true, data `[255,128,0,255]`, substituted `['AO','Roughness','Metallic']` |

`substituted` は recipe の `r, g, b, a` の順で追加し、同じ MapKind は1回だけ入れる。

recipe に `a` がある場合(Unity_URP の MaskMap: r=Metallic/fallback0, g=AO/fallback255,
b=constant 0, a=Roughness/invert true/fallback128)、size 1x1:

| planes | 期待する結果 |
| --- | --- |
| Metallic `[10]`, AO `[20]`, Roughness `[30]` | ok:true, data `[10,20,0,225]`(A は 255-30) |
| なし | ok:true, data `[0,255,0,127]`(A は 255-128), substituted `['Metallic','AO','Roughness']` |

`invert` は **Plane を作る側ではなく packChannels の中で** 適用する。
planes に渡される Plane は反転前の値であること。

### packChannels — 異常系(いずれも ok:false。errors は該当分すべて含む)

| 状況 | errors に含まれる内容 |
| --- | --- |
| planes の Plane のサイズが size と違う | その MapKind と、期待サイズ・実際のサイズ |
| Plane の `data.length !== width*height` | その MapKind |
| `size.width < 1` または `size.height < 1` | サイズが不正である旨 |
| `constant` の value が 0〜255 の整数でない | 該当チャンネル名(`'r'`/`'g'`/`'b'`/`'a'`) |

### 出力サイズ

| 状況 | 期待する結果 |
| --- | --- |
| size 4x4、全 plane が 4x4 | image.width 4, image.height 4, data.length 64 |

## やらないこと
- 画像のリサイズを実装しない。入力 Plane はすべて同じサイズで渡される前提とし、
  違えばエラーにする(リサイズは Photoshop 側で行い 010 が担当する)
- PNG エンコードを実装しない(010 の責務)
- Photoshop API を呼ばない
- 16bit / 32bit を扱わない
- どの MapKind をどのグループから読むかの決定は行わない(006 の責務)

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] Packing_Summary.md が作成されている
- [ ] npm 依存を追加していない
- [ ] すべてのファイルが300行以内
- [ ] `node --test Packing/tests/*.test.ts` が成功する
