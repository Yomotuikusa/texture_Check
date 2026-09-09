---
id: 008
title: 3タブ分の表示モデル(状態 → ViewModel の純粋関数)
feature: ViewModel
depends_on: [004, 006, 007]
owns: [ViewModel/types.ts, ViewModel/badge.ts, ViewModel/check.ts, ViewModel/export.ts, ViewModel/settings.ts, ViewModel/index.ts, ViewModel/tests/fixtures.ts, ViewModel/tests/check.test.ts, ViewModel/tests/export.test.ts, ViewModel/tests/settings.test.ts, ViewModel/ViewModel_Summary.md]
reads: [Profile/Profile_Summary.md, Profile/types.ts, Profile/builtins.ts, AssetModel/AssetModel_Summary.md, AssetModel/types.ts, Validation/Validation_Summary.md, Validation/types.ts, ExportPlan/ExportPlan_Summary.md, ExportPlan/types.ts, PhotoshopPort/PhotoshopPort_Summary.md]
verify: node --test ViewModel/tests/*.test.ts
status: done
---

## 目的
アプリ状態から「画面に出す文字列とフラグ」だけを組み立てる。DOM に一切触れないため、
UI の表示ルール(バッジ・活性条件・警告文言)を全部テストで固定できる。

## 前提
- 言語・テスト・依存の方針は Profile/Profile_Summary.md と同じ。
  ESM、相対 import に `.ts` 拡張子、`node:test` のみ、**npm 依存を追加しない**、
  `enum` / `namespace` を使わない
- `Issue` は `id` / `ruleId` / `severity` / `title` / `detail` / `target` /
  `blocksExport` / `fixes` を持つ。`isDestructive(fix)` は Validation/types.ts
- `ExportPlan` は `assetName` / `rootRelativeDir` / `items` / `excluded` / `blocked`。
  `ExportItem` は `outputKey` / `fileName` / `relativePath` / `width` / `height` /
  `source` / `colorSpace` / `embedProfile` / `resizedFrom` / `status` / `substituted`。
  ExportPlan/types.ts
- 画面文言は日本語とする
- タブ構成は `CHECK` / `EXPORT` / `SETTINGS` の3つ

## インターフェイス契約

```ts
// ViewModel/types.ts
export type TabId = 'check' | 'export' | 'settings'
export type Tone = 'pass' | 'warn' | 'error' | 'info'

export interface AppState {
  activeTab: TabId
  profile: Profile
  availableProfiles: { id: string; displayName: string }[]
  snapshot: DocumentSnapshot | null
  textureSet: TextureSet | null
  validation: ValidationResult | null
  plan: ExportPlan | null
  overrides: ExportOverrides
  /** 展開中の Issue の id */
  expandedIssueIds: string[]
  /** Export ルートの表示名。未選択なら null */
  exportRootLabel: string | null
  /** 処理中の進捗。無ければ null */
  busy: { label: string; done: number; total: number } | null
  /** 直近の Export 結果。無ければ null */
  lastExport: { ok: number; failed: number; files: string[] } | null
}

export interface BadgeVM { symbol: '✓' | '⚠' | '✕' | '●'; tone: Tone }
export interface FixVM { label: string; destructive: boolean; issueId: string; fixIndex: number }
export interface IssueVM {
  id: string
  badge: BadgeVM
  title: string
  detail: string
  expanded: boolean
  fixes: FixVM[]
}
export interface TextureRowVM { label: string; badge: BadgeVM; note: string }

export interface CheckViewModel {
  /** ドキュメント未オープン時のみ文言。それ以外は null */
  emptyMessage: string | null
  profileLine: string
  assetName: string
  documentLine: string
  resolutionLine: string
  textureSetRows: TextureRowVM[]
  headline: { text: string; tone: Tone }
  summaryLine: string
  issues: IssueVM[]
  validateEnabled: boolean
  fixSafeEnabled: boolean
}

export interface ExportRowVM {
  outputKey: string
  fileName: string
  sizeLine: string
  colorSpaceLine: string
  statusLabel: string
  statusTone: Tone
  noteLines: string[]
}
export interface PackingRowVM { channel: 'R' | 'G' | 'B' | 'A'; description: string }
export interface PackingVM { outputKey: string; rows: PackingRowVM[] }

export interface ExportViewModel {
  emptyMessage: string | null
  assetName: string
  destinationLine: string
  rootChosen: boolean
  packings: PackingVM[]
  items: ExportRowVM[]
  excluded: { outputKey: string; reason: string }[]
  blockedMessage: string | null
  countLine: string
  previewEnabled: boolean
  exportEnabled: boolean
  progress: { label: string; done: number; total: number } | null
  lastExportLines: string[]
}

export interface RuleToggleVM { ruleId: RuleId; label: string; enabled: boolean }
export interface SettingsViewModel {
  profileOptions: { id: string; displayName: string; selected: boolean }[]
  ruleToggles: RuleToggleVM[]
  maxSizeLine: string
  powerOfTwoLine: string
  normalFormatLine: string
  exportFormatLine: string
  destinationLine: string
  packingSummaryLines: string[]
}
```

```ts
// ViewModel/badge.ts
export function badgeFor(tone: Tone): BadgeVM
export function toneForSeverity(s: Severity): Tone
```

```ts
// ViewModel/check.ts
export function buildCheckView(state: AppState): CheckViewModel
// ViewModel/export.ts
export function buildExportView(state: AppState): ExportViewModel
// ViewModel/settings.ts
export function buildSettingsView(state: AppState): SettingsViewModel
```

`ViewModel/index.ts` は再エクスポートのみ。
`ViewModel/tests/fixtures.ts` はテスト用 `AppState` を組むヘルパ(test runner の対象外)。

## 振る舞い

### badgeFor / toneForSeverity

| 入力 | 期待する結果 |
| --- | --- |
| tone `'pass'` | `{symbol:'✓', tone:'pass'}` |
| tone `'warn'` | `{symbol:'⚠', tone:'warn'}` |
| tone `'error'` | `{symbol:'✕', tone:'error'}` |
| tone `'info'` | `{symbol:'●', tone:'info'}` |
| severity `'error'` | `'error'` |
| severity `'warning'` | `'warn'` |
| severity `'info'` | `'info'` |

### buildCheckView

| 状況 | 期待する結果 |
| --- | --- |
| `snapshot` null | `emptyMessage` `'ドキュメントが開かれていません'`、`issues` 空、`validateEnabled` false、`fixSafeEnabled` false |
| `snapshot` あり / `validation` null | `emptyMessage` null、`headline` `{text:'NOT VALIDATED', tone:'info'}`、`summaryLine` `''`、`issues` 空、`validateEnabled` true、`fixSafeEnabled` false |
| `busy` が非 null | `validateEnabled` false、`fixSafeEnabled` false |
| `snapshot.fileName` `'Rock.psd'` | `documentLine` `'Rock.psd'` |
| `snapshot.fileName` null | `documentLine` `'(未保存)'` |
| width 2048, height 2048 | `resolutionLine` `'2048 × 2048'` |
| `textureSet` あり | `assetName` は `textureSet.assetName` |
| `textureSet` null | `assetName` は `snapshot.title` |

`headline` の判定順(先に一致したものを採用):

| 状況 | headline |
| --- | --- |
| `canExport` false | `{text:'EXPORT BLOCKED', tone:'error'}` |
| `errorCount > 0` | `{text:'NEEDS ATTENTION', tone:'error'}` |
| `warningCount > 0` | `{text:'NEEDS ATTENTION', tone:'warn'}` |
| それ以外 | `{text:'READY TO EXPORT', tone:'pass'}` |

`summaryLine` は `Errors ${e} / Warnings ${w} / Info ${i}`。

`textureSetRows` は `profile.requiredMaps` の順、続いて `optionalMaps` の順:

| 状況 | 行 |
| --- | --- |
| requiredMaps の MapKind が `resolved` にある | badge pass、note はグループ名 |
| requiredMaps の MapKind が無い | badge error、note `'未検出'` |
| requiredMaps の MapKind が `duplicates` にある | badge error、note `'重複 (2件)'` のように件数を含む |
| optionalMaps の MapKind が `resolved` にある | badge pass、note はグループ名 |
| optionalMaps の MapKind が無い | **行を出さない** |
| `textureSet` が null | `textureSetRows` は空 |

`issues` は `validation.issues` と同じ順序。`expanded` は
`expandedIssueIds.includes(issue.id)`。`fixes[i]` は
`{label: fix.label, destructive: isDestructive(fix), issueId: issue.id, fixIndex: i}`。

`fixSafeEnabled` は `validation` が非 null かつ `busy` が null かつ
**非破壊 Fix(`isDestructive` が false)が1つ以上ある**とき true。

### buildExportView

| 状況 | 期待する結果 |
| --- | --- |
| `snapshot` null | `emptyMessage` `'ドキュメントが開かれていません'`、`items` 空、`previewEnabled` false、`exportEnabled` false |
| `exportRootLabel` null | `destinationLine` `'書き出し先ルートが未選択です'`、`rootChosen` false |
| `exportRootLabel` `'/Game'`、`rootRelativeDir` `'Textures'` | `destinationLine` `'/Game/Textures'`、`rootChosen` true |
| `exportRootLabel` `'/Game'`、`rootRelativeDir` `''` | `destinationLine` `'/Game'` |
| `plan` null | `items` 空、`countLine` `'0 テクスチャ'` |
| `plan.items` 3件 | `countLine` `'3 テクスチャ'` |
| `plan.blocked` true | `blockedMessage` に「Error」と「CHECK」を含む文言、`exportEnabled` false |
| `plan` あり・blocked false・items 1件以上・rootChosen true・busy null | `exportEnabled` true |
| `busy` が非 null | `previewEnabled` false、`exportEnabled` false、`progress` が `busy` と同じ |
| `lastExport` null | `lastExportLines` 空 |
| `lastExport` `{ok:3, failed:0, files:['a.png']}` | `lastExportLines` の先頭が `'3 件を書き出しました'`、続いてファイル名 |
| `lastExport.failed` が 1 以上 | `lastExportLines` に失敗件数を含む行がある |

`ExportRowVM`:

| 状況 | 期待する結果 |
| --- | --- |
| width 2048 height 2048 | `sizeLine` `'2048 × 2048'` |
| colorSpace `'sRGB'` | `colorSpaceLine` `'sRGB(プロファイル埋め込み)'` |
| colorSpace `'linear'` | `colorSpaceLine` `'Linear(埋め込みなし)'` |
| status `'new'` | `statusLabel` `'新規'`、`statusTone` `'info'` |
| status `'overwriteOlder'` | `statusLabel` `'上書き(書き出しが古い)'`、`statusTone` `'warn'` |
| status `'overwriteNewer'` | `statusLabel` `'上書き(書き出しが新しい)'`、`statusTone` `'warn'` |
| status `'overwriteUnknown'` | `statusLabel` `'上書き(更新時刻不明)'`、`statusTone` `'warn'` |
| `resizedFrom` `{4096,4096}` | `noteLines` に `'4096 × 4096 から縮小'` を含む |
| `resizedFrom` null | 縮小の行を含まない |
| `substituted` `['AO']` | `noteLines` に `'既定値で補完: AO'` を含む |

`packings` は `profile.packing` の順。各 recipe の R/G/B/A を行にする:

| ChannelSource | description |
| --- | --- |
| map AO / luminance / invert false | `'AO(輝度)'` |
| map Roughness / luminance / invert true | `'Roughness(輝度)反転'` |
| map Metallic / red / invert false | `'Metallic(R)'` |
| constant 0 | `'定数 0'` |
| `a` が null | `'なし(255)'` |

### buildSettingsView

| 状況 | 期待する結果 |
| --- | --- |
| `availableProfiles` 2件、`profile.id` が2件目 | `profileOptions` 2件、2件目の `selected` が true |
| maxSize 2048 / minSize 64 | `maxSizeLine` に `'2048'` と `'64'` を含む |
| requirePowerOfTwo true / rounding `'down'` | `powerOfTwoLine` に `'必須'` と `'切り下げ'` を含む |
| requirePowerOfTwo false | `powerOfTwoLine` に `'任意'` を含む |
| normalFormat `'DirectX'` | `normalFormatLine` に `'DirectX'` を含む |
| export.format `'png'` | `exportFormatLine` に `'PNG'` を含む |
| `ruleToggles` | 8件。順序は `resolution, powerOfTwo, documentFormat, requiredMaps, assetNaming, layerNaming, outputAlpha, documentAlphaChannels`。`enabled` は `profile.enabledRules` の値。`label` は日本語 |
| `packing` が1件 | `packingSummaryLines` に outputKey と R/G/B/A の内容を含む行がある |
| `packing` が空 | `packingSummaryLines` 空 |

`destinationLine` は `buildExportView` と同じ規則で作る。

## やらないこと
- HTML を作らない・DOM に触れない。文字列とフラグを返すだけ(HTML 生成は 009 の責務)
- 状態を書き換えない。`state` を変更せず新しいオブジェクトを返す
- Validation や ExportPlan を再計算しない。すべて `state` から受け取る
- Photoshop API を呼ばない
- Profile の編集機能は作らない(表示のみ)

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] ViewModel_Summary.md が作成されている
- [ ] npm 依存を追加していない
- [ ] すべてのファイルが300行以内
- [ ] `node --test ViewModel/tests/*.test.ts` が成功する
