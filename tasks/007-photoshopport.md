---
id: 007
title: Photoshop 抽象インターフェイス・Fake・Fix 実行・Export 実行
feature: PhotoshopPort
depends_on: [003, 004, 006]
owns: [PhotoshopPort/port.ts, PhotoshopPort/fake.ts, PhotoshopPort/fixes.ts, PhotoshopPort/export.ts, PhotoshopPort/index.ts, PhotoshopPort/tests/fixes.test.ts, PhotoshopPort/tests/export.test.ts, PhotoshopPort/tests/fake.test.ts, PhotoshopPort/PhotoshopPort_Summary.md]
reads: [Profile/Profile_Summary.md, Profile/types.ts, Profile/builtins.ts, AssetModel/AssetModel_Summary.md, AssetModel/types.ts, Packing/Packing_Summary.md, Packing/types.ts, Packing/extract.ts, Packing/convert.ts, Packing/pack.ts, Validation/Validation_Summary.md, Validation/types.ts, ExportPlan/ExportPlan_Summary.md, ExportPlan/types.ts]
verify: node --test PhotoshopPort/tests/*.test.ts
status: done
---

## 目的
Photoshop に対して行う操作を**インターフェイス1枚**に閉じ込め、その上で
Fix 実行と Export 実行の手順を組む。実機なしでも `FakePhotoshop` で
全手順をテストできるようにすることがこのタスクの主眼である。

## 前提
- 言語・テスト・依存の方針は Profile/Profile_Summary.md と同じ。
  ESM、相対 import に `.ts` 拡張子、`node:test` のみ、**npm 依存を追加しない**、
  `enum` / `namespace` を使わない
- **このタスクは `photoshop` / `uxp` モジュールを一切 import しない**。
  実装(UXP アダプタ)は 010 が `PhotoshopPort` を実装する形で書く
- `FixProposal` と `isDestructive(fix)` は Validation/types.ts
- `ExportPlan` / `ExportItem` / `ExportOverrides` / `NO_OVERRIDES` は ExportPlan/types.ts
- `extractPlane(src, mode, invert)` / `constantPlane(w,h,v)` / `toRgba(src)` /
  `packChannels(recipe, planes, size)` は Packing 配下。
  **`invert` は `packChannels` の中で適用されるため、`extractPlane` には
  `invert: false` を渡すこと**(二重反転を避ける)
- `PackResult` は `{ok:true, image, substituted}` か `{ok:false, errors}`

## インターフェイス契約

```ts
// PhotoshopPort/port.ts
export interface PhotoshopPort {
  /** 開いているドキュメントが無ければ null */
  getDocumentSnapshot(): Promise<DocumentSnapshot | null>

  /** グループを targetSize で合成して読む。返る SourceImage は必ず targetSize と同じ寸法。 */
  readGroupPixels(groupId: number, targetSize: { width: number; height: number }): Promise<SourceImage>

  /** RGBA を PNG バイト列にする。embedProfile が false ならカラープロファイルを埋め込まない。 */
  encodePng(image: RgbaImage, opts: { embedProfile: boolean }): Promise<Uint8Array>

  /** Export ルートからの相対ディレクトリの中身を返す。ディレクトリが無ければ空配列。 */
  listExisting(relativeDir: string): Promise<ExistingFileInfo[]>

  /** Export ルートからの相対パスへ書き込む。親ディレクトリは必要なら作る。 */
  writeFile(relativePath: string, bytes: Uint8Array): Promise<void>

  renameLayerGroup(groupId: number, to: string): Promise<void>
  deleteAlphaChannel(channelName: string): Promise<void>
  flipGreenChannel(groupId: number): Promise<void>
}
```

```ts
// PhotoshopPort/fake.ts
export interface FakeConfig {
  snapshot?: DocumentSnapshot | null
  /** groupId -> 返す画像 */
  pixels?: Record<number, SourceImage>
  /** relativeDir -> 既存ファイル */
  existing?: Record<string, ExistingFileInfo[]>
  /** ここに入れたメソッド名は呼ばれると Error を投げる */
  failOn?: string[]
}

export class FakePhotoshop implements PhotoshopPort {
  constructor(config?: FakeConfig)
  /** 呼び出し履歴。順序を検証するために使う */
  readonly calls: { method: string; args: unknown[] }[]
  /** writeFile された内容。キーは relativePath */
  readonly written: Map<string, Uint8Array>
  /** renameLayerGroup / deleteAlphaChannel / flipGreenChannel の適用履歴 */
  readonly mutations: { method: string; args: unknown[] }[]
}
```

```ts
// PhotoshopPort/fixes.ts
export interface FixOutcome {
  fix: FixProposal
  result: 'applied' | 'skippedManual' | 'skippedDestructive' | 'failed'
  error?: string
}

export interface FixRunResult {
  outcomes: FixOutcome[]
  /** 非破壊 Fix を base に畳み込んだ結果 */
  overrides: ExportOverrides
}

/** fixes を先頭から順に処理する。
 *  - exportResize / exportRename は port を呼ばず overrides を更新する('applied')
 *  - manual は何もしない('skippedManual')
 *  - 破壊的 Fix は allowDestructive が true のときだけ port を呼ぶ
 *    (false なら 'skippedDestructive')
 *  - port が例外を投げたら 'failed' にして error にメッセージを入れ、後続は続行する */
export function applyFixes(
  port: PhotoshopPort,
  fixes: FixProposal[],
  base: ExportOverrides,
  opts: { allowDestructive: boolean },
): Promise<FixRunResult>
```

```ts
// PhotoshopPort/export.ts
export interface ExportOutcome {
  relativePath: string
  ok: boolean
  error?: string
}

/** plan.items を順に書き出す。plan.blocked が true なら何もせず空配列を返す。
 *  1件が失敗しても後続は続行する。 */
export function runExport(
  port: PhotoshopPort,
  plan: ExportPlan,
  onProgress?: (done: number, total: number, label: string) => void,
): Promise<ExportOutcome[]>
```

`PhotoshopPort/index.ts` は上記の再エクスポートのみ。

## 振る舞い

### applyFixes

`base` は `NO_OVERRIDES` とする。

| 入力 fixes | 期待する結果 |
| --- | --- |
| `[exportResize to {1024,1024}]`, allowDestructive false | outcomes 1件 `'applied'`。overrides.size `{1024,1024}`。port は1度も呼ばれない |
| `[exportRename to 'Rock_A']`, allowDestructive false | `'applied'`。overrides.assetName `'Rock_A'` |
| `[manual]`, allowDestructive false | `'skippedManual'`。overrides は base のまま |
| `[renameLayerGroup]`, allowDestructive false | `'skippedDestructive'`。`port.mutations` が空 |
| `[renameLayerGroup(3,'Roughness')]`, allowDestructive true | `'applied'`。`port.mutations` に1件 |
| `[deleteAlphaChannel('Alpha 1')]`, allowDestructive true | `'applied'` |
| `[flipGreenChannel(3)]`, allowDestructive true | `'applied'` |
| `failOn:['renameLayerGroup']` で `[renameLayerGroup]`, allowDestructive true | `'failed'`、error にメッセージが入る |
| `[exportResize A, exportResize B]` | 後勝ち。overrides.size は B |
| `[failするrename, exportRename]`, allowDestructive true | outcomes 2件。2件目は `'applied'`(1件目の失敗で止めない) |
| `[]` | outcomes 空、overrides は base と等価 |

`base` は変更しない(新しいオブジェクトを返す)。

### runExport — map 出力

| 状況 | 期待する結果 |
| --- | --- |
| item 1件(map, groupId 3, 2x2, linear) | `port.readGroupPixels(3, {2,2})` が呼ばれ、`toRgba` した結果が `encodePng` に渡り、`writeFile(relativePath, bytes)` される。outcomes 1件 ok:true |
| colorSpace `'sRGB'` の item | `encodePng` の `opts.embedProfile` が true |
| colorSpace `'linear'` の item | `opts.embedProfile` が false |

### runExport — packed 出力

| 状況 | 期待する結果 |
| --- | --- |
| ORM(AO=id5, Roughness=id6, Metallic 欠) | `readGroupPixels` が id5, id6 について呼ばれる(id は `groupIds` にあるものだけ)。`packChannels` の結果が書き出される |
| 読んだ画像を輝度抽出する recipe | `extractPlane(src, 'luminance', false)` を使い、`invert` は `packChannels` に任せる |
| `packChannels` が ok:false | その item の outcome が ok:false になり、error に errors が入る。後続の item は続行 |

### runExport — 異常系・進捗

| 状況 | 期待する結果 |
| --- | --- |
| `plan.blocked` が true | 空配列。`port` は1度も呼ばれない |
| `plan.items` が空 | 空配列 |
| `writeFile` が失敗する item がある | その item は ok:false、後続は処理される |
| `onProgress` を渡す | item ごとに1回呼ばれ、`done` が 1,2,... と増え、`total` は `items.length` |
| `onProgress` を渡さない | 例外なく完了する |

### FakePhotoshop

| 状況 | 期待する結果 |
| --- | --- |
| `config` 未指定で `getDocumentSnapshot()` | `null` |
| `pixels` に無い groupId で `readGroupPixels` | Error を投げる |
| `existing` に無い relativeDir で `listExisting` | 空配列 |
| `writeFile` 後 | `written` に relativePath がある |
| 任意のメソッド呼び出し後 | `calls` に method 名と引数が順に積まれる |
| `encodePng` | 決定的なダミーバイト列を返してよい(PNG として正しい必要はない)。ただし同じ入力には同じ出力を返すこと |

## やらないこと
- `photoshop` / `uxp` モジュールを import しない。UXP 実装は 010 の責務
- ファイルシステムに触れない(`node:fs` を使わない)。ファイル操作は `PhotoshopPort` 越しに行う
- Validation を実行しない。`ExportPlan` を作らない。どちらも入力として受け取る
- 破壊的 Fix を `allowDestructive` なしで実行しない
- 実際の PNG エンコードを実装しない(`encodePng` は port のメソッドであり 010 が実装する)

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PhotoshopPort_Summary.md が作成されている
      (`PhotoshopPort` の各メソッドについて、010 が UXP のどの API で実装すべきかの
       候補と注意点を残すこと)
- [ ] npm 依存を追加していない
- [ ] すべてのファイルが300行以内
- [ ] `node --test PhotoshopPort/tests/*.test.ts` が成功する
