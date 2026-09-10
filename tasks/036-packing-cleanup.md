---
id: 036
title: Packing の未使用な戻り値・引数・関数を撤去し、SourceImage の検証を1箇所にする
feature: Packing
depends_on: [031]
owns: [Packing/pack.ts, Packing/extract.ts, Packing/convert.ts, Packing/sourceImage.ts, Packing/index.ts, Packing/tests/packing.test.ts, Packing/Packing_Summary.md, PhotoshopPort/export.ts, PhotoshopPort/PhotoshopPort_Summary.md]
reads: [Packing/types.ts, Profile/types.ts, ExportPlan/plan.ts, ExportPlan/types.ts, ViewModel/export.ts, PhotoshopPort/tests/port.test.ts, PhotoshopPort/tests/encode.test.ts]
verify: node --test Packing/tests/packing.test.ts PhotoshopPort/tests/port.test.ts PhotoshopPort/tests/encode.test.ts
status: done
---

## 目的

Packing には本番コードから使われない要素が4つある。

1. `packChannels` が返す `substituted`(fallback で埋めた MapKind)は、唯一の呼び出し元
   `PhotoshopPort/export.ts:56-58` が捨てている。UI の「既定値で補完」表示は
   `ExportPlan/plan.ts:65-77` が plan 時点で独自に計算した `ExportItem.substituted` を
   使っており、同じ情報の二重実装になっている。
2. `extractPlane(src, mode, invert)` の `invert` は本番では常に `false`
   (`PhotoshopPort/export.ts:54`)。反転は `pack.ts:64-70` の `sourceValue` が
   `ChannelSource.invert` を見て fallback にも適用しており、そちらが正。
3. `constantPlane` は `index.ts` の再エクスポートとテスト以外に参照がない。
4. `validateSource` が `extract.ts:4-13` と `convert.ts:3-12` に完全同一で複製されている。

これらを撤去・統合し、Packing の公開面を実際に使われているものだけにする。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- `Packing/pack.ts:8-10` の `PackResult` は
  `{ ok: true; image; substituted: MapKind[] } | { ok: false; errors: string[] }`。
  `substituted` の収集は `resolveSource` (`pack.ts:42-62`) の第6引数で行っている。
- `ExportItem.substituted` (`ExportPlan/types.ts:39-40`) と `ViewModel/export.ts:21-22` の
  表示は **ExportPlan 側の値**であり、このタスクでは触らない。
- `PhotoshopPort/export.ts` の本番呼び出しは `extractPlane(source, channel.extract, false)`
  (`:54`)、`packChannels(...)` (`:56`)、`toRgba(source)` (`:34`) の3つ。
  `import` は `../Packing/extract.ts` / `pack.ts` / `convert.ts` を直接指している
  (`:1-3`)。このタスクでは import 先を変えない(バレル経由への統一は task 040)。
- `Packing/tests/packing.test.ts` は 137 行。`constantPlane` のテスト (`:57-60`)、
  `extractPlane` の `invert: true` のケース (`:36`)、`substituted` の検証
  (`:76, 85, 92, 107`) がある。これらは撤去に合わせて削除・修正する。
- `PhotoshopPort/tests/port.test.ts` / `encode.test.ts` は `FakePhotoshop` 経由で
  `runExport` を流しており、`extractPlane` / `packChannels` を直接呼んでいない。
  引数・戻り値の変更で壊れないことを verify で確認する。
- `Packing/types.ts` は変更しない。`SourceImage` の定義はそのまま。

## インターフェイス契約

```ts
// Packing/sourceImage.ts (新規)
import type { SourceImage } from './types.ts'
/** data.length が width * height * components と一致しなければ RangeError。画素数を返す。 */
export function validateSource(src: SourceImage): number

// Packing/extract.ts (invert 引数を削除、constantPlane を削除)
export function extractPlane(src: SourceImage, mode: ExtractMode): Plane

// Packing/convert.ts (シグネチャ変更なし。validateSource を sourceImage.ts から import)
export function toRgba(src: SourceImage): RgbaImage

// Packing/pack.ts (substituted を削除)
export type PackResult =
  | { ok: true; image: RgbaImage }
  | { ok: false; errors: string[] }
export function packChannels(
  recipe: PackingRecipe,
  planes: Partial<Record<MapKind, Plane>>,
  size: { width: number; height: number },
): PackResult

// Packing/index.ts
export type { Plane, RgbaImage, SourceImage } from './types.ts'
export { extractPlane } from './extract.ts'
export { toRgba } from './convert.ts'
export { packChannels } from './pack.ts'
export type { PackResult } from './pack.ts'
```

`RangeError` のメッセージ `SourceImage data length must be {expected}, got {actual}` は
現行のまま維持する。

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `extractPlane(gray 2×1 [10,20], 'luminance')` | `[10, 20]`(既存の非反転ケースはすべて同値) |
| `extractPlane(rgb 1×1 [255,0,0], 'luminance')` | `[54]` |
| `extractPlane` に長さ不一致の src | `RangeError`、メッセージは現行どおり |
| `toRgba` に長さ不一致の src | `RangeError`、同じメッセージ(共通関数なので文言が一致する) |
| `packChannels` 成功 | 戻り値のキーは `ok` と `image` だけ(`'substituted' in result` が false) |
| `packChannels` で fallback を使う recipe | `image` の値は現行どおり(fallback 値・invert の適用を含む) |
| `packChannels` の `errors` 系 | 現行どおり |
| `grep -rn "constantPlane\|substituted" Packing/` | 0 件 |
| `grep -rn "function validateSource" Packing/` | `sourceImage.ts` の1件のみ |
| `PhotoshopPort/export.ts` | `extractPlane(source, channel.extract)` の2引数で呼ぶ。`runExport` の出力バイト列は変更前と同一(port.test.ts の既存アサーションが通る) |

## やらないこと

- `ExportPlan` の `substituted` 計算・表示を変えない。
- `pack.ts` の `sourceValue` の反転ロジックを変えない。
- `PhotoshopPort/export.ts` の import 先をバレルへ変えない(040 の仕事)。
- `Packing/types.ts` を変更しない。
- 反転を `extractPlane` に戻す・`invert` を `ChannelSource` から消す等の設計変更をしない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャ・再エクスポートになっている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] Packing_Summary.md のファイル一覧に `sourceImage.ts` を足し、公開インターフェイスから
      `constantPlane` を外し、`PhotoshopPort_Summary.md` の `extractPlane` 呼び出しの記述を
      2引数に合わせている(記述が無ければ変更不要)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
