---
id: 006
title: Export 計画の生成(命名・リサイズ・カラースペース・既存差分)
feature: ExportPlan
depends_on: [001, 002, 003, 004, 005]
owns: [ExportPlan/types.ts, ExportPlan/size.ts, ExportPlan/plan.ts, ExportPlan/index.ts, ExportPlan/tests/size.test.ts, ExportPlan/tests/plan.test.ts, ExportPlan/tests/fixtures.ts, ExportPlan/ExportPlan_Summary.md]
reads: [Profile/Profile_Summary.md, Profile/types.ts, Profile/builtins.ts, Naming/Naming_Summary.md, Naming/template.ts, AssetModel/AssetModel_Summary.md, AssetModel/types.ts, Packing/Packing_Summary.md, Packing/types.ts, Validation/Validation_Summary.md, Validation/types.ts]
verify: node --test ExportPlan/tests/*.test.ts
status: done
---

## 目的
「何を、どんな名前で、どのサイズ・カラースペースで、どこへ書き出すか」を
純粋関数で決める。ファイル I/O も Photoshop API も使わないため、
書き出しの仕様がすべてテストで固定できる。

## 前提
- 言語・テスト・依存の方針は Profile/Profile_Summary.md と同じ。
  ESM、相対 import に `.ts` 拡張子、`node:test` のみ、**npm 依存を追加しない**、
  `enum` / `namespace` を使わない
- `expandTemplate(template, vars)` は未定義変数が残ると `TemplateError` を投げる。
  Naming/template.ts
- `Profile.outputs` は `{outputKey, source:{kind:'map', map}}` か
  `{outputKey, source:{kind:'packed', recipeIndex}}`。
  `Profile.export.colorSpace[outputKey]` と `Profile.naming.textureNames[outputKey]` は
  全 outputKey について存在することが 001 で保証されている。Profile/types.ts
- `ValidationResult.canExport` は blocksExport:true の Issue が無ければ true。
  Validation/types.ts
- `DocumentSnapshot.fileModifiedMs` は PSD の最終更新時刻(ミリ秒)。未保存なら null。
  AssetModel/types.ts
- 元仕様書は Export 先を絶対パスで持っていたが、UXP は OS サンドボックス下にあり
  任意の絶対パスへ書き込めない。**Export ルートはユーザーがフォルダピッカーで選び、
  Profile は相対サブパスだけを持つ**。ルートの解決は 010 の責務であり、
  このタスクが扱うのは相対パスのみである

## インターフェイス契約

```ts
// ExportPlan/types.ts
export interface ExistingFileInfo { fileName: string; mtimeMs: number }

export type ExportStatus = 'new' | 'overwriteOlder' | 'overwriteNewer' | 'overwriteUnknown'

/** 非破壊 Fix(exportResize / exportRename)の蓄積結果。 */
export interface ExportOverrides {
  /** null なら Profile 既定のサイズ解決を使う */
  size: { width: number; height: number } | null
  /** null なら snapshot 由来のアセット名を使う */
  assetName: string | null
}

export const NO_OVERRIDES: ExportOverrides

export type ItemSource =
  | { kind: 'map'; map: MapKind; groupId: number }
  | { kind: 'packed'; recipe: PackingRecipe; groupIds: Partial<Record<MapKind, number>> }

export interface ExportItem {
  outputKey: string
  /** 拡張子を含む。例 'Rock_Cliff_A_BC.png' */
  fileName: string
  /** Export ルートからの相対パス。区切りは '/' */
  relativePath: string
  width: number
  height: number
  source: ItemSource
  colorSpace: 'sRGB' | 'linear'
  /** sRGB のときだけ true */
  embedProfile: boolean
  /** リサイズが起きる場合の元サイズ。起きなければ null */
  resizedFrom: { width: number; height: number } | null
  status: ExportStatus
  /** fallback で埋まる MapKind(パッキング出力のみ) */
  substituted: MapKind[]
}

export interface ExcludedItem { outputKey: string; reason: string }

export interface ExportPlan {
  assetName: string
  /** Export ルートからの相対ディレクトリ。空文字なら直下 */
  rootRelativeDir: string
  items: ExportItem[]
  excluded: ExcludedItem[]
  /** validation.canExport が false なら true。items は作るが書き出してはならない */
  blocked: boolean
}
```

```ts
// ExportPlan/size.ts
/** 書き出しサイズを決める。overrides.size があればそれを優先する。
 *  なければ各辺を maxSize でクランプするだけ(2 の累乗への丸めは行わない)。 */
export function resolveExportSize(
  snapshot: DocumentSnapshot,
  profile: Profile,
  overrides: ExportOverrides,
): { width: number; height: number; resizedFrom: { width: number; height: number } | null }
```

```ts
// ExportPlan/plan.ts
export interface BuildPlanInput {
  snapshot: DocumentSnapshot
  textureSet: TextureSet
  profile: Profile
  validation: ValidationResult
  overrides: ExportOverrides
  /** rootRelativeDir 内に既に存在するファイル */
  existing: ExistingFileInfo[]
}

export function buildExportPlan(input: BuildPlanInput): ExportPlan
```

`ExportPlan/index.ts` は上記の再エクスポートのみ。
`ExportPlan/tests/fixtures.ts` はテスト用データを組むヘルパ(test runner の対象外)。

## 振る舞い

### resolveExportSize

profile は maxSize 2048 とする。

| 状況 | 期待する結果 |
| --- | --- |
| 2048×2048、overrides.size null | `{2048, 2048, resizedFrom: null}` |
| 4096×4096、overrides.size null | `{2048, 2048, resizedFrom: {4096,4096}}` |
| 4096×1024、overrides.size null | `{2048, 1024, resizedFrom: {4096,1024}}`(各辺独立) |
| 1800×2048、overrides.size null | `{1800, 2048, resizedFrom: null}`(丸めはしない) |
| 1800×2048、overrides.size `{1024,2048}` | `{1024, 2048, resizedFrom: {1800,2048}}` |
| 2048×2048、overrides.size `{2048,2048}` | `{2048, 2048, resizedFrom: null}`(同じなら null) |

### buildExportPlan — assetName と rootRelativeDir

| 状況 | 期待する結果 |
| --- | --- |
| overrides.assetName null | `textureSet.assetName` を使う |
| overrides.assetName `'Rock_Cliff_A'` | そちらを使う |
| `profile.export.relativePath` が `'Textures'` | `rootRelativeDir === 'Textures'` |
| `profile.export.relativePath` が `''` | `rootRelativeDir === ''` |

### buildExportPlan — ファイル名と相対パス

`fileName = expandTemplate(profile.naming.textureNames[outputKey], { Asset: assetName }) + '.png'`。
`relativePath` は `rootRelativeDir` が空文字なら `fileName`、そうでなければ
`${rootRelativeDir}/${fileName}`。

| 状況(UE5_Default、assetName `'Rock_Cliff_A'`) | 期待する結果 |
| --- | --- |
| outputKey `'BaseColor'` | fileName `'Rock_Cliff_A_BC.png'`, relativePath `'Textures/Rock_Cliff_A_BC.png'` |
| outputKey `'ORM'` | fileName `'Rock_Cliff_A_ORM.png'` |

`expandTemplate` が `TemplateError` を投げた場合、その出力は
`excluded` に `reason` 付きで入れ、`items` には入れない。

### buildExportPlan — 除外規則

| 状況 | 期待する結果 |
| --- | --- |
| map 出力で該当 MapKind が `resolved` に無い | `excluded` に入る。reason に MapKind 名を含む |
| packed 出力で、recipe の map source のうち**1つでも** `resolved` にある | `items` に入る。欠けた MapKind は `substituted` に入る |
| packed 出力で、recipe の map source が**すべて** `resolved` に無い | `excluded` に入る |
| packed 出力の recipe が `constant` のみで map source を持たない | `items` に入る。`substituted` は `[]` |

`excluded` の順序は `profile.outputs` の順に従う。

### buildExportPlan — source

| 状況 | 期待する結果 |
| --- | --- |
| map 出力 BaseColor(グループ id 3) | `{kind:'map', map:'BaseColor', groupId:3}` |
| packed 出力 ORM で AO=id5, Roughness=id6, Metallic 無し | `{kind:'packed', recipe, groupIds:{AO:5, Roughness:6}}` |

`groupIds` には `resolved` にある MapKind だけを入れる。

### buildExportPlan — カラースペース

| outputKey の colorSpace | 期待する結果 |
| --- | --- |
| `'sRGB'` | `colorSpace:'sRGB'`, `embedProfile: true` |
| `'linear'` | `colorSpace:'linear'`, `embedProfile: false` |

### buildExportPlan — status(既存ファイルとの差分)

`existing` から `fileName` が一致するものを探す。

| 状況 | 期待する結果 |
| --- | --- |
| 一致するものが無い | `'new'` |
| 一致あり、`snapshot.fileModifiedMs` が null | `'overwriteUnknown'` |
| 一致あり、`existing.mtimeMs < fileModifiedMs` | `'overwriteOlder'`(書き出しが古い) |
| 一致あり、`existing.mtimeMs >= fileModifiedMs` | `'overwriteNewer'` |

### buildExportPlan — blocked

| 状況 | 期待する結果 |
| --- | --- |
| `validation.canExport` false | `blocked: true`。`items` は通常どおり作られる |
| `validation.canExport` true | `blocked: false` |

### buildExportPlan — サイズ

すべての `ExportItem` の `width` / `height` / `resizedFrom` は
`resolveExportSize` の結果と一致する(出力ごとに変えない)。

## やらないこと
- ファイル I/O を行わない。`existing` は呼び出し側(007/010)が渡す
- 絶対パスを組み立てない。Export ルートの解決は 010 の責務
- ピクセルを読まない・パッキングを実行しない(007 が `Packing` を使って行う)
- PNG エンコードを行わない
- リサイズの実処理を行わない。サイズを決めるだけ
- Validation を再実行しない。`ValidationResult` は入力として受け取る

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] ExportPlan_Summary.md が作成されている
- [ ] npm 依存を追加していない
- [ ] すべてのファイルが300行以内
- [ ] `node --test ExportPlan/tests/*.test.ts` が成功する
