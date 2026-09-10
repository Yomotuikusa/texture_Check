---
id: 040
title: バレル経由の import に統一し、未使用 export と Summary の公開面記述を実態に合わせる
feature: PluginShell
depends_on: [033, 037, 038, 039]
owns: [ExportPlan/plan.ts, ExportPlan/ExportPlan_Summary.md, Validation/rules/assetNaming.ts, Validation/Validation_Summary.md, PhotoshopPort/export.ts, PhotoshopPort/PhotoshopPort_Summary.md, Naming/Naming_Summary.md, Packing/Packing_Summary.md, Profile/index.ts, Profile/Profile_Summary.md, ViewModel/types.ts, ViewModel/ViewModel_Summary.md, PluginShell/uxpEncode.ts, PluginShell/build.mjs, PluginShell/tests/build.test.ts, PluginShell/PluginShell_Summary.md]
reads: [Naming/index.ts, Packing/index.ts, PluginShell/manifestCheck.ts, PluginShell/manifest.json, PluginShell/tests/manifest.test.ts, PluginShell/tests/uxpEncode.test.ts, Profile/tests/profile.test.ts, Profile/tests/policy.test.ts, PluginShell/main.ts]
verify: node --test "*/tests/*.test.ts"
status: done
---

## 目的

レビューで見つかった「公開しているが誰も使わない」「バレルがあるのに素通しされている」
箇所を実態に合わせる。動作は一切変えない。

1. `Naming/index.ts` と `Packing/index.ts` は他フォルダから一度も import されず、利用側は
   内部ファイルを直接読んでいる。他の8フォルダは「値は index.ts、型は types.ts」で統一
   されているので、この2つもそれに揃える。
2. `Profile/index.ts` は内部検査関数(`checkMaps` 等5つ)を `export *` で公開しているが、
   Profile 外からの利用は無い(テストも `parseProfile` / `mergeProfile` 経由)。
3. `ViewModel/types.ts:164` の `export type { Issue, Severity }` は誰も経由しない。
4. `PluginShell/uxpEncode.ts:37` の `defaultImaging` は同ファイル内の既定引数でしか使わない。
5. `PluginShell/manifestCheck.ts` の `checkManifest` はテストからしか呼ばれず、バンドルには
   同梱される。ビルド時に `manifest.json` を検証する門にして役割を持たせる。
6. 各 Summary.md の「公開インターフェイス」が上記の実態と食い違っている。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- `Naming/index.ts` の内容は `template.ts` と `assetName.ts` の再エクスポート(3行)。
  利用側: `ExportPlan/plan.ts:1` (`expandTemplate, TemplateError` を `../Naming/template.ts` から)、
  `Validation/rules/assetNaming.ts:1` (`checkAssetName, suggestAssetName` を
  `../../Naming/assetName.ts` から)。
- `Packing/index.ts` は task 036 後、`extractPlane` / `toRgba` / `packChannels` と型を
  再エクスポートしている。利用側: `PhotoshopPort/export.ts:1-3, 6`
  (`extract.ts` / `pack.ts` / `convert.ts` / `types.ts` を直接)。型の `Plane` は
  `types.ts` から直接でよい(他フォルダと同じ流儀)。
- `PluginShell/build.mjs` は `sourceFolders` 配下の全 `.ts` を束ねるので、バレル経由に
  しても解決できる(他フォルダで既に実績あり)。循環 import の検出(`findCycle`)があり、
  バレル経由に変えて循環が生まれるとビルドが落ちる。`Naming` は `Profile` 以外に依存せず、
  `Packing` は `Profile/types.ts` にしか依存しないので循環は生じない。
- `Profile/index.ts` の現在の内容は `types / normalize / aliases / checks / sizeChecks /
  ruleChecks / validate / builtins` の8行の `export *`。`Profile/tests/*.ts` は
  `DEFAULT_MAP_ALIASES, getBuiltinProfile, listBuiltinProfiles, mergeProfile,
  normalizeMapName, parseProfile` と `MAP_KINDS` / `RULE_IDS`(task 034 のテスト)を
  `../index.ts` から import している。`checks.ts` / `sizeChecks.ts` / `ruleChecks.ts` の
  関数を index 経由で import する箇所は workspace に無い(`validate.ts` が相対 import する)。
- `PluginShell/tests/uxpEncode.test.ts` は `encodeImage` に `imaging` 関数を明示的に渡して
  おり、`defaultImaging` を import していない。
- `PluginShell/tests/manifest.test.ts` は `checkManifest` を直接 import している(変更しない)。
- `PluginShell/tests/build.test.ts:9-21` の `build()` は `node PluginShell/build.mjs <tmpdir>`
  を `spawnSync` で実行し、exit 0 と3ファイルの生成を確認する。同ファイルは 144 行。
- Node 24 は `.ts` を type-stripping で直接 import できる(build.mjs 自身が
  `stripTypeScriptTypes` を使っている環境)。`build.mjs` から
  `import { checkManifest } from './manifestCheck.ts'` が可能。

## インターフェイス契約

```ts
// ExportPlan/plan.ts
import { expandTemplate, TemplateError } from '../Naming/index.ts'
// Validation/rules/assetNaming.ts
import { checkAssetName, suggestAssetName } from '../../Naming/index.ts'
// PhotoshopPort/export.ts
import { extractPlane, packChannels, toRgba } from '../Packing/index.ts'
import type { Plane } from '../Packing/types.ts'

// Profile/index.ts (5行)
export * from './types.ts'
export * from './normalize.ts'
export * from './aliases.ts'
export * from './validate.ts'
export * from './builtins.ts'

// ViewModel/types.ts: 末尾の `export type { Issue, Severity }` を削除。
//   import 文の `Issue, Severity` が未使用になるなら import からも外す。

// PluginShell/uxpEncode.ts: `export function defaultImaging` → `function defaultImaging`

// PluginShell/build.mjs: manifest.json を読み、問題があれば
//   `manifest.json: <field>: <message>` を改行で連結した Error を投げて exit code 非 0 にする。
//   問題が無ければ従来どおりコピーする。
```

## 振る舞い

| 検査 | 期待する結果 |
| --- | --- |
| `grep -rn "Naming/template.ts\|Naming/assetName.ts" --include=*.ts . \| grep -v "^./Naming/"` | 0 件 |
| `grep -rn "Packing/extract.ts\|Packing/pack.ts\|Packing/convert.ts" --include=*.ts . \| grep -v "^./Packing/"` | 0 件 |
| `grep -n "checks.ts\|sizeChecks.ts\|ruleChecks.ts" Profile/index.ts` | 0 件 |
| `grep -n "export type { Issue" ViewModel/types.ts` | 0 件 |
| `grep -n "export function defaultImaging" PluginShell/uxpEncode.ts` | 0 件 |
| `node PluginShell/build.mjs <tmpdir>`(現在の manifest.json) | exit 0、従来どおり3ファイル生成 |
| `checkManifest` が問題を返すケース | `PluginShell/tests/manifest.test.ts` の既存テストで担保する。`build.test.ts` には正常系(exit 0 と3ファイル生成)のみを維持し、失敗系の spawn テストは追加しない(`build.mjs` は自フォルダの `manifest.json` を固定で読むため) |
| `node --test "*/tests/*.test.ts"` | 全件成功 |

## やらないこと

- `Naming/index.ts` / `Packing/index.ts` の中身を変えない(利用側を変えるだけ)。
- `*/types.ts` への `import type` 直接参照は「型は types.ts から」という既存の流儀なので
  変えない。
- `ExportPlan/index.ts` 等の未使用の**型**再エクスポート(`ExcludedItem`、`ItemSource`、
  `BuildPlanInput`、`PackResult` 等)は削除しない(型の公開は害が無く、削ると
  テストや将来の利用側が困る)。
- `ViewModel/badge.ts` / `PanelUI` の内部 render 関数を index.ts から外さない
  (Summary の記述だけを「内部利用」に改める)。
- `manifestCheck.ts` の検査内容を変えない。
- `PluginShell/main.ts` を変更しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりの import / export になっている
- [ ] 振る舞い表の全行を満たし、全テストが通る
- [ ] Naming_Summary.md / Packing_Summary.md に「利用側は index.ts を経由する」旨、
      Profile_Summary.md に「検査関数は内部利用」、ViewModel_Summary.md /
      PhotoshopPort_Summary.md / ExportPlan_Summary.md / Validation_Summary.md の
      import 先記述、PluginShell_Summary.md に `build.mjs` の manifest 検証を反映している
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
