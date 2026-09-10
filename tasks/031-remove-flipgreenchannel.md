---
id: 031
title: 生成元の無い flipGreenChannel Fix を型・Port・UXP 実装から撤去する
feature: PhotoshopPort
depends_on: [030]
owns: [Validation/types.ts, Validation/tests/rules.test.ts, Validation/Validation_Summary.md, PhotoshopPort/port.ts, PhotoshopPort/fake.ts, PhotoshopPort/fixes.ts, PhotoshopPort/tests/port.test.ts, PhotoshopPort/PhotoshopPort_Summary.md, PluginShell/uxpDocument.ts, PluginShell/uxpPort.ts, PluginShell/PluginShell_Summary.md]
reads: [Validation/engine.ts, Validation/rules/alpha.ts, Validation/rules/layerNaming.ts, PluginShell/actions.ts, PluginShell/tests/fixOutcome.test.ts, PluginShell/uxpPixels.ts]
verify: node --test Validation/tests/rules.test.ts PhotoshopPort/tests/port.test.ts PluginShell/tests/uxpDocument.test.ts PluginShell/tests/fixOutcome.test.ts PluginShell/tests/actions.test.ts
status: todo
---

## 目的

`FixProposal` の `flipGreenChannel` は、`Validation/rules/*` のどのルールも生成しない
(`Validation_Summary.md:51` に「生成は行わない」と明記)。一方で PhotoshopPort・
FakePhotoshop・UXP 実装・テストにはフルスタックが残っており、しかも UXP 実装は
グループを `layerID` に渡すため実機では `Unsupported layer type` で必ず失敗する
(`PluginShell_Summary.md:83-85` の未解決事項)。到達不能かつ壊れているコードを撤去し、
将来 Normal Map の反転が必要になったときに正しい設計(pixel レイヤー単位)で
作り直せるようにする。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- `flipGreenChannel` の全参照は次の通り(workspace 全体を grep 済み)。
  - `Validation/types.ts:11` の `FixProposal` のバリアント
  - `Validation/tests/rules.test.ts:210` の `isDestructive` テスト1行
  - `PhotoshopPort/port.ts:35` のメソッド宣言
  - `PhotoshopPort/fake.ts:95-98` の実装
  - `PhotoshopPort/fixes.ts:36-38` の `applyDestructive` の分岐
  - `PhotoshopPort/tests/port.test.ts:22, 69-76, 152-158` のテスト
  - `PluginShell/uxpDocument.ts:248-292` の実装(`findLayer` はここと
    `renameLayerGroup` (`:222`) の両方が使う。`renameLayerGroup` は残すので
    `findLayer` は削除しない)
  - `PluginShell/uxpPort.ts:6, 24`
  - 3つの Summary.md の記述
- `isDestructive` (`Validation/types.ts:16-21`) は「exportResize / exportRename /
  createLayerGroup / manual 以外は破壊的」という否定形なので、バリアントを消しても
  関数本体は変えなくてよい。
- `PhotoshopPort/tests/port.test.ts:152-158` のテスト
  `applyFixes applies all destructive kinds, continues after failure, and records error` は
  `flipGreenChannel` を含む4件を流している。撤去後は 3 件(`renameLayerGroup` 失敗、
  `deleteAlphaChannel` 成功、`exportRename` 成功)で同じ検証をする。
- `PluginShell/uxpDocument.ts` は 292 行で上限 300 行に近い。`flipGreenChannel` を消すと
  約 45 行減る。このタスクで行数が増えてはならない。
- `Profile.normalFormat` (`Profile/types.ts:52-53`) は「MVP では表示のみに使う」と
  決まっており、このタスクでも触らない。
- task 030 で `PluginShell/actions.ts` に Fix 失敗の通知が入っている。
  `flipGreenChannel` はどのルールも生成しないので、030 のテストは
  `renameLayerGroup` / `createLayerGroup` を使っており影響を受けない
  (念のため verify に含める)。

## インターフェイス契約

撤去後の `FixProposal` と `PhotoshopPort`:

```ts
// Validation/types.ts
export type FixProposal =
  | { kind: 'exportResize'; label: string; to: { width: number; height: number } }
  | { kind: 'exportRename'; label: string; to: string }
  | { kind: 'renameLayerGroup'; label: string; groupId: number; to: string }
  | { kind: 'deleteAlphaChannel'; label: string; channelName: string }
  | { kind: 'createLayerGroup'; label: string; groupName: string }
  | { kind: 'manual'; label: string; instruction: string }

// PhotoshopPort/port.ts (flipGreenChannel を削除。他は変更なし)
export interface PhotoshopPort {
  getDocumentSnapshot(): Promise<DocumentSnapshot | null>
  readGroupPixels(groupId: number, targetSize: { width: number; height: number }): Promise<SourceImage>
  encodeImage(image: RgbaImage, opts: EncodeOptions): Promise<Uint8Array>
  listExisting(relativeDir: string): Promise<ExistingFileInfo[]>
  writeFile(relativePath: string, bytes: Uint8Array): Promise<void>
  renameLayerGroup(groupId: number, to: string): Promise<void>
  deleteAlphaChannel(channelName: string): Promise<void>
  createLayerGroup(name: string): Promise<void>
}
```

`PluginShell/uxpDocument.ts` からは `export async function flipGreenChannel` を削除し、
`uxpPort.ts` の import と組み立てからも外す。

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `grep -rn flipGreenChannel workspace/` | `*.ts` からは 0 件。Summary.md には「撤去した」旨の記述のみ許す |
| `isDestructive({ kind: 'renameLayerGroup', ... })` / `deleteAlphaChannel` | 既存どおり true |
| `isDestructive` の非破壊4種 | 既存どおり false |
| `applyFixes(fake failOn renameLayerGroup, [renameLayerGroup, deleteAlphaChannel, exportRename], allowDestructive: true)` | outcomes は `['failed', 'applied', 'applied']`、`fake.mutations` は `['deleteAlphaChannel']`、`overrides.assetName` が反映 |
| `FakePhotoshop` の `mutations` / `calls` の記録テスト | `flipGreenChannel` を除いた形で同じ検証が通る |
| `node --test PluginShell/tests/uxpDocument.test.ts` | 変更なしで通る(`readGroupPixels` / `renameLayerGroup` の経路は触らない) |
| `PluginShell/uxpDocument.ts` の行数 | 292 行未満 |

## やらないこと

- Normal Map の DirectX/OpenGL 判定や、pixel レイヤー単位の緑反転を新たに実装しない。
- `renameLayerGroup` / `createLayerGroup` / `deleteAlphaChannel` / `readGroupPixels` の
  実装を変更しない(`findLayer` / `modal` / `withOnlyGroupVisible` もそのまま)。
- `Profile.normalFormat` を削除・変更しない。
- `PluginShell/actions.ts` / `tests/fixOutcome.test.ts` を変更しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりの型・インターフェイスになっている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] Validation_Summary.md / PhotoshopPort_Summary.md / PluginShell_Summary.md から
      `flipGreenChannel` の実装記述を削除し、PluginShell_Summary.md の「未解決」項を
      「撤去済み。必要になれば pixel レイヤー単位で再設計する」に置き換えている
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
