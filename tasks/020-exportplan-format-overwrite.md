---
id: 020
title: 出力形式・JPEG品質・上書きポリシーを ExportPlan に反映する
feature: ExportPlan
depends_on: [018]
owns: [ExportPlan/types.ts, ExportPlan/plan.ts, ExportPlan/tests/policy.test.ts, ExportPlan/ExportPlan_Summary.md]
reads: [Profile/types.ts, ExportPlan/tests/fixtures.ts, ExportPlan/tests/plan.test.ts]
verify: node --test ExportPlan/tests/*.test.ts
status: done
---

## 目的

タスク018で Profile に追加された `export.format` / `export.jpegQuality` /
`export.overwritePolicy` を書き出し計画に反映し、後続の PhotoshopPort(023)が
計画の各項目だけを見てエンコードできるようにする。

## 前提

- `ExportPlan/types.ts:24` の `ExportItem` にはエンコード形式の情報が無く、
  `ExportPlan/plan.ts:80` の `fileNameFor()` が拡張子 `.png` を決め打ちしている。
- `ExportPlan/plan.ts:23` の `statusFor()` は既存ファイルの有無と更新時刻から
  `'new' | 'overwriteOlder' | 'overwriteNewer' | 'overwriteUnknown'` を返す。
  上書きの是非は判定していない。
- 除外項目は `ExportPlan.excluded: { outputKey, reason }[]` に積む。
  既存の除外理由の書式は `Missing resolved map: X` のような英語1文。
- `ExportPlan/tests/plan.test.ts` は172行。既存の期待値(`.png` 拡張子など)は
  既定プロファイルが png のままなので変わらない。**新テストは `policy.test.ts` に書く**。
- `Profile.export.jpegQuality` は format が png のときも値を持つ(018)。

## インターフェイス契約

`ExportPlan/types.ts`(`ExportItem` に2フィールド追加。他は変更なし):

```ts
import type { ExportFormat, MapKind, PackingRecipe } from '../Profile/types.ts'

export interface ExportItem {
  outputKey: string
  /** 拡張子を含む。png なら '.png'、jpeg なら '.jpg' */
  fileName: string
  relativePath: string
  width: number
  height: number
  source: ItemSource
  colorSpace: 'sRGB' | 'linear'
  embedProfile: boolean
  resizedFrom: { width: number; height: number } | null
  status: ExportStatus
  substituted: MapKind[]
  /** Profile.export.format をそのまま写す */
  format: ExportFormat
  /** Profile.export.jpegQuality をそのまま写す(png でも保持) */
  jpegQuality: number
}
```

`ExportPlan/plan.ts`(公開シグネチャは変更なし):

```ts
export interface BuildPlanInput { snapshot; textureSet; profile; validation; overrides; existing }
export function buildExportPlan(input: BuildPlanInput): ExportPlan
```

- 拡張子は `profile.export.format` が `'png'` なら `.png`、`'jpeg'` なら `.jpg`。
- `profile.export.overwritePolicy === 'skip'` のとき、`statusFor()` が `'new'` 以外を
  返す項目は `items` に入れず `excluded` に
  `{ outputKey, reason: 'Existing file skipped: <fileName>' }` として積む。
  除外の判定は fileName の決定・source の解決の**後**に行う(テンプレート失敗や
  マップ不足の除外理由が優先される)。
- `'overwrite'` のときは現行どおり `items` に入れ、`status` で上書き種別を伝える。

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| 既定プロファイル(png) | 全 item の `fileName` が `.png` で終わり、`format === 'png'`、`jpegQuality === 90` |
| `export.format: 'jpeg'`, `jpegQuality: 75` | 全 item の `fileName` が `.jpg` で終わり、`relativePath` も `.jpg`、`format === 'jpeg'`、`jpegQuality === 75` |
| jpeg で `existing` に `.png` 名のファイルだけがある | `.jpg` 名とは一致しないので status は `'new'` |
| overwritePolicy `'overwrite'`、既存ファイルあり | 現行どおり items に含まれ status は `overwriteOlder/Newer/Unknown` |
| overwritePolicy `'skip'`、BaseColor だけ既存ファイルあり | BaseColor は `excluded` に `Existing file skipped: <fileName>` として入り、他の出力は items に残る |
| overwritePolicy `'skip'`、既存ファイルなし | 全出力が items に入り、excluded は空 |
| overwritePolicy `'skip'`、既存ファイルあり かつ そのマップが未解決 | 除外理由は `Missing resolved map: ...` (skip より優先) |
| overwritePolicy `'skip'` で全出力が既存 | items は空、excluded に全出力、`blocked` は validation.canExport にのみ従う |
| `plan.test.ts` の既存テスト | 期待値がすべて維持される |

## やらないこと

- PhotoshopPort / PluginShell のエンコード処理は書かない(023 / 026)。
- `ExportPlan/size.ts` を変更しない(allowedSizes による丸めは Fix 提案側 019 の責務であり、
  overrides.size 経由で計画に入る)。
- `ExportPlan/tests/fixtures.ts` を変更しない。
- `.jpeg` 拡張子や大文字拡張子の生成をオプション化しない。
- `ExportPlan/tests/plan.test.ts` に test() を追加しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストが `policy.test.ts` にあり、通る
- [ ] ExportPlan_Summary.md を更新している
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
