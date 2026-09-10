---
id: 037
title: ViewModel 内で複製された定数・ヘルパを共有モジュールへ集約する
feature: ViewModel
depends_on: [034, 035]
owns: [ViewModel/draftValues.ts, ViewModel/editFields.ts, ViewModel/profileDraft.ts, ViewModel/packingDraft.ts, ViewModel/profileEdit.ts, ViewModel/packingEdit.ts, ViewModel/settings.ts, ViewModel/format.ts, ViewModel/index.ts, ViewModel/tests/shared.test.ts, ViewModel/ViewModel_Summary.md]
reads: [Profile/types.ts, Profile/Profile_Summary.md, ViewModel/ruleLabels.ts, ViewModel/types.ts, ViewModel/tests/profileDraft.test.ts, ViewModel/tests/profileEdit.test.ts, ViewModel/tests/settings.test.ts, PluginShell/profileActions.ts, PluginShell/main.ts]
verify: node --test ViewModel/tests/shared.test.ts ViewModel/tests/profileDraft.test.ts ViewModel/tests/profileEdit.test.ts ViewModel/tests/settings.test.ts ViewModel/tests/check.test.ts ViewModel/tests/export.test.ts ViewModel/tests/badge.test.ts ViewModel/tests/issueFlags.test.ts
status: done
---

## 目的

ViewModel の4ファイルに同じ定数・関数がコピーされている。`MapKind` を1つ増やすと
最大4箇所を同期する必要があり、型検査では漏れを検出できない。task 034 で
`Profile/types.ts` に置いた正本の配列と、task 035 で作った `ruleLabels.ts` を使い、
残りの複製を2つの共有モジュールに集約する。動作は一切変えない。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- task 034 により `Profile/types.ts` が `MAP_KINDS: readonly MapKind[]` と
  `RULE_IDS: readonly RuleId[]` を export している(順序は BaseColor, Normal, Roughness,
  Metallic, AO, Emissive, Opacity / resolution, powerOfTwo, documentFormat, requiredMaps,
  assetNaming, layerNaming, outputAlpha, documentAlphaChannels)。
  ViewModel 内の複製と同じ順序なので、置き換えで並び順は変わらない。
- task 035 により `ViewModel/ruleLabels.ts` が `RULE_LABELS` を export し、
  `settings.ts` と `check.ts` はそれを使っている。`profileEdit.ts:12-21` の
  `RULE_LABELS` だけがまだ複製として残っている。
- 複製の所在(置き換え対象):
  - `MAP_KINDS`: `profileDraft.ts:12-14`, `packingDraft.ts:4-6`, `profileEdit.ts:5-7`, `packingEdit.ts:5-7`
  - `RULE_IDS`: `profileDraft.ts:15-18`, `profileEdit.ts:8-11`
  - `ruleOrder`: `settings.ts:17-20`(内容は `RULE_IDS` と同じ)
  - `invalid()` / `integer()` / `isMapKind()`: `profileDraft.ts:21-31` と `packingDraft.ts:11-21`
  - `field()`: `profileEdit.ts:39-49` と `packingEdit.ts:19-29`
  - `MAP_LABELS` / `MAP_OPTIONS`: `profileEdit.ts:22-27` と `packingEdit.ts:8-13`
- `DraftEditResult` は `profileDraft.ts:7-10` で定義され `packingDraft.ts` が import している。
  `invalid()` の戻り型はこれ。共有モジュールに移す際は `profileDraft.ts` から型を import する
  (循環 import を避けるため、`draftValues.ts` は `profileDraft.ts` から **型だけ** import する)。
- `format.ts:19` の `packingRows` は export されているが、外部からの参照は無く
  同ファイル内の `packingViews` / `packingSummaryLines` だけが使う。export を外す。
- `ViewModel/index.ts` は各ファイルを `export *` している。`ruleLabels.ts` /
  `draftValues.ts` / `editFields.ts` を足すかどうかは、`PluginShell/main.ts:3` と
  `PluginShell/profileActions.ts` が必要としない限り**足さない**(公開面を増やさない)。
  `index.ts` を owns に含めるのは、`packingRows` の export 削除で `export *` に
  影響が無いことを確認するためで、原則変更しない。
- 各ファイルの行数: `profileDraft.ts` 189、`packingDraft.ts` 103、`profileEdit.ts` 158、
  `packingEdit.ts` 74、`settings.ts` 69、`format.ts` 38。

## インターフェイス契約

```ts
// ViewModel/draftValues.ts (新規)
import type { MapKind, Profile } from '../Profile/types.ts'
import type { DraftEditResult } from './profileDraft.ts'

/** 編集を拒否し、draft をそのまま返す */
export function invalid(draft: Profile, error: string): DraftEditResult
/** 10進整数なら number、それ以外は `${field} must be an integer` */
export function integer(field: string, value: string): number | string
export function isMapKind(value: string): value is MapKind

// ViewModel/editFields.ts (新規)
import type { MapKind } from '../Profile/types.ts'
import type { FieldVM } from './types.ts'

export const MAP_LABELS: Record<MapKind, string>   // 現行の値をそのまま
export const MAP_OPTIONS: { value: MapKind; label: string }[]  // MAP_KINDS 順
export function field(
  name: string,
  label: string,
  kind: FieldVM['kind'],
  value: string,
  options?: { value: string; label: string }[],
): FieldVM
```

既存の公開関数(`applyDraftEdit`、`applyPackingEdit`、`buildProfileEditView`、
`buildPackingEditViews`、`buildSettingsView`、`channelDescription`、`packingViews`、
`packingSummaryLines`、`destinationLine`)のシグネチャと戻り値は変更しない。

## 振る舞い

| 検査 | 期待する結果 |
| --- | --- |
| `grep -n "'BaseColor', 'Normal'" ViewModel/*.ts` | 0 件(`Profile/types.ts` の `MAP_KINDS` を import) |
| `grep -n "'resolution', 'powerOfTwo'" ViewModel/*.ts` | 0 件 |
| `grep -n "function invalid\|function integer\|function isMapKind" ViewModel/*.ts` | `draftValues.ts` の各1件のみ |
| `grep -n "function field(" ViewModel/*.ts` | `editFields.ts` の1件のみ |
| `grep -n "MAP_LABELS\s*:" ViewModel/*.ts` | `editFields.ts` の1件のみ |
| `grep -n "RULE_LABELS\s*:" ViewModel/*.ts` | `ruleLabels.ts` の1件のみ |
| `grep -n "export function packingRows" ViewModel/format.ts` | 0 件(`function packingRows` は残る) |
| `integer('maxSize', '12')` | `12` |
| `integer('maxSize', '1.5')` | `'maxSize must be an integer'` |
| `isMapKind('AO')` / `isMapKind('ao')` | `true` / `false` |
| `MAP_OPTIONS.map(o => o.value)` | `MAP_KINDS` と同じ配列 |
| `field('a', 'A', 'text', 'v')` | `{ field: 'a', label: 'A', kind: 'text', value: 'v' }`(`options` キーを持たない) |
| `field('a', 'A', 'select', 'v', [])` | `options: []` を持つ |
| 既存の ViewModel テスト(verify 列挙分) | 変更なしで通る |

## やらないこと

- 公開関数の挙動・文言・順序を変えない。
- `ViewModel/check.ts` / `ruleLabels.ts` / `types.ts` / `badge.ts` / `export.ts` を変更しない。
- 既存テストファイルを編集しない。新しいテストは `ViewModel/tests/shared.test.ts` に書く。
- PanelUI 側の複製(`actionAttr` 等)は task 038 の仕事。触らない。
- `PluginShell/profileActions.ts` の import 先を変えない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] ViewModel_Summary.md のファイル一覧に `draftValues.ts` / `editFields.ts` を追加し、
      公開インターフェイスの記述を実態(`main.ts` が使う4つ + `profileActions.ts` が使う
      `applyDraftEdit`)に合わせている
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
