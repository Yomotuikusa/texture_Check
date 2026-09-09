---
id: 023
title: encodePng を形式指定付きの encodeImage に置き換える
feature: PhotoshopPort
depends_on: [020]
owns: [PhotoshopPort/port.ts, PhotoshopPort/export.ts, PhotoshopPort/fake.ts, PhotoshopPort/index.ts, PhotoshopPort/tests/port.test.ts, PhotoshopPort/tests/encode.test.ts, PhotoshopPort/PhotoshopPort_Summary.md]
reads: [ExportPlan/types.ts, Packing/types.ts, Profile/types.ts]
verify: node --test PhotoshopPort/tests/*.test.ts
status: done
---

## 目的

書き出し計画の各項目が持つ `format` / `jpegQuality`(020)に従ってエンコードできるよう、
`PhotoshopPort` の契約を `encodePng` から `encodeImage` に変える。

## 前提

- 現契約は `PhotoshopPort/port.ts:16`
  `encodePng(image: RgbaImage, opts: { embedProfile: boolean }): Promise<Uint8Array>`。
- `PhotoshopPort/export.ts:33,58` が `port.encodePng(image, { embedProfile: item.embedProfile })`
  を呼ぶ。`ExportItem` には 020 で `format: ExportFormat` と `jpegQuality: number` がある。
- `PhotoshopPort/fake.ts:46` の `FakePhotoshop.encodePng` は入力から決定的なハッシュを返し、
  `calls` に `{ method: 'encodePng', args }` を記録する。テストはこの記録を検証している
  (`port.test.ts:168,183,198`)。
- `PhotoshopPort/tests/port.test.ts` は **245行**。既存テストの `encodePng` 参照を
  `encodeImage` に書き換える修正は行うが、**新しい test() は `encode.test.ts` に書く**。
- UXP 側の実装 `PluginShell/uxpPort.ts:19` は本タスクでは変更しない(026)。
  そのため 023 マージ後〜026 マージ前の間、実機のプラグインは書き出しに失敗する。
  これは承知のうえの一時状態であり、本タスクの落ち度ではない。

## インターフェイス契約

`PhotoshopPort/port.ts`(`encodePng` を削除し、以下に置き換える。他のメソッドは変更なし):

```ts
import type { ExportFormat } from '../Profile/types.ts'

export interface EncodeOptions {
  format: ExportFormat
  /** 1〜100。png のときは無視してよい */
  quality: number
  /** sRGB のときだけ true(ICC プロファイル埋め込み) */
  embedProfile: boolean
}

export interface PhotoshopPort {
  /** RGBA を format のバイト列にする。 */
  encodeImage(image: RgbaImage, opts: EncodeOptions): Promise<Uint8Array>
  /* 他は現行どおり */
}
```

`PhotoshopPort/index.ts` は `EncodeOptions` を型として再公開する。

`PhotoshopPort/export.ts`(公開シグネチャ変更なし):

```ts
export async function runExport(port, plan, onProgress?): Promise<ExportOutcome[]>
```

`exportMap` / `exportPacked` は
`port.encodeImage(image, { format: item.format, quality: item.jpegQuality, embedProfile: item.embedProfile })`
を呼ぶ。

`PhotoshopPort/fake.ts`:

```ts
async encodeImage(image: RgbaImage, opts: EncodeOptions): Promise<Uint8Array>
```

- `calls` に `{ method: 'encodeImage', args: [image, opts] }` を記録する。
- 返すバイト列は先頭4バイトが format 識別(png: `0x46 0x50 0x4e 0x47`、jpeg: `0x46 0x4a 0x50 0x47`)、
  続く4バイトが現行と同じ FNV ハッシュ。ハッシュの入力に `opts.quality` と
  `opts.format`(png=0 / jpeg=1)を加える。

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| item `format: 'png'`, `jpegQuality: 90`, `embedProfile: true` を runExport | fake の `encodeImage` が `{ format: 'png', quality: 90, embedProfile: true }` で1回呼ばれる |
| item `format: 'jpeg'`, `jpegQuality: 60`, `embedProfile: false` | `{ format: 'jpeg', quality: 60, embedProfile: false }` で呼ばれる |
| packed item(ORM)を jpeg で runExport | `encodeImage` が jpeg で呼ばれ、書き込みパスは item.relativePath |
| 同じ画像・同じ opts で `fake.encodeImage` を2回 | 同じバイト列 |
| 同じ画像で format だけ png / jpeg | 先頭4バイトが異なり、ハッシュ部分も異なる |
| 同じ画像・jpeg で quality 50 / 90 | バイト列が異なる |
| `failOn: ['encodeImage']` | 該当項目の outcome が `ok: false`、後続項目は継続(現行の失敗時挙動を維持) |
| `FakePhotoshop` に `encodePng` が無い | `'encodePng' in fake` が false |
| `port.test.ts` の既存テスト | `encodePng` → `encodeImage` の置換後、すべて通る |

## やらないこと

- `PluginShell/` を変更しない(UXP 実装は 026)。
- 実際の JPEG エンコードを書かない。
- `PhotoshopPort/fixes.ts` / `Packing/` を変更しない。
- `port.test.ts` に test() を追加しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PhotoshopPort_Summary.md を更新している(`encodeImage` と一時状態の申し送り)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
