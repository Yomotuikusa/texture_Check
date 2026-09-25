---
id: 039
title: 誰も読まない LayerGroupInfo.visible と DocumentSnapshot.filePath を撤去する
feature: AssetModel
depends_on: [031, 036]
owns: [AssetModel/types.ts, AssetModel/tests/assetModel.test.ts, AssetModel/AssetModel_Summary.md, Validation/tests/fixtures.ts, Validation/tests/policyRules.test.ts, ExportPlan/tests/fixtures.ts, ViewModel/tests/fixtures.ts, PluginShell/uxpDocument.ts, PluginShell/tests/actions.test.ts, PluginShell/tests/state.test.ts, PluginShell/PluginShell_Summary.md, PhotoshopPort/tests/port.test.ts, PluginShell/tests/fixOutcome.test.ts, Validation/Validation_Summary.md, Validation/rules/edgeSize.ts, Validation/rules/powerOfTwo.ts, Validation/rules/powerOfTwoMath.ts]
reads: [AssetModel/textureSet.ts, AssetModel/assetName.ts, PluginShell/tests/uxpDocument.test.ts, Validation/rules/layerNaming.ts, Validation/rules/alpha.ts]
verify: node --test "*/tests/*.test.ts"
status: done
---

## 目的

`PluginShell/uxpDocument.ts` は `LayerGroupInfo.visible` と `DocumentSnapshot.filePath` を
Photoshop から取得してスナップショットに入れるが、workspace 全体でこの2つを読む本番コードは
存在しない(全 `.ts` を grep 済み。テストのフィクスチャが値を**設定**しているだけ)。
`readGroupPixels` は対象グループを強制的に可視化して合成するので、可視性は書き出しにも
影響しない。取得して捨てているだけのフィールドを型から外し、フィクスチャを追従させる。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- `AssetModel/types.ts:13` (`visible: boolean`) と `:27` (`filePath: string | null`)。
- 参照箇所(すべてフィクスチャの設定側。読む側は無い):
  - `AssetModel/tests/assetModel.test.ts:22, 32` と、`:111-116` の
    `resolveTextureSet ignores visibility and handles empty input` テスト。
    このテストは「`visible: false` でも解決される」ことを検証しており、フィールド撤去後は
    `assertEmptyResult(resolveTextureSet(snapshot([]), profile))` の部分だけを残す
    (テスト名は `resolveTextureSet handles empty input` に変える)。
  - `Validation/tests/fixtures.ts:10, 19`、`Validation/tests/policyRules.test.ts:66`
  - `ExportPlan/tests/fixtures.ts:11, 20`
  - `ViewModel/tests/fixtures.ts:8, 15`
  - `PluginShell/tests/actions.test.ts:13`、`PluginShell/tests/state.test.ts:17`
  - `PhotoshopPort/tests/port.test.ts:240`
  - `PluginShell/tests/fixOutcome.test.ts:12` (`filePath: null`)、`:15` (`visible: true`)。
    task 030 が追加したフィクスチャ。
  - `PluginShell/uxpDocument.ts:21-33` (`groupInfo` の `visible`)、`:145-153`
    (`filePath` の計算と格納)
- `uxpDocument.ts:145-148` では `filePath` を `fileName` の判定
  (`filePath === null ? null : String(document.name ?? '') || null`)にも使っている。
  スナップショットから `filePath` を外しても、`document.path` が空でないときだけ
  `fileName` を入れる**この判定は維持する**(ローカル変数として残す)。
- `modifiedTime()` (`uxpDocument.ts:64-75`) は `document.path` を直接読んでおり、
  `filePath` フィールドには依存しない。
- `AssetModel_Summary.md:15-30` の表に `filePath` 行と `topLevelGroups` の「可視性」記述がある。
- `PluginShell_Summary.md` の `getDocumentSnapshot` の説明に `filePath` / `visible` への
  言及があれば同時に消す(`grep -n "filePath\|visible\|可視" PluginShell/PluginShell_Summary.md`
  で確認する。`withOnlyGroupVisible` の説明は別物なので残す)。
- task 031 で `uxpDocument.ts` から `flipGreenChannel` が消えているので、行数には余裕がある。
- verify は全テストを走らせる(型は node の type-stripping では検査されないため、
  撤去漏れは `grep` の振る舞い行で確認する)。
- **main には task 032 が持ち込んだ循環 import がある**: `Validation/rules/powerOfTwo.ts:2` が
  `edgeSize.ts` の `recommendedEdge` を、`edgeSize.ts:2` が `powerOfTwo.ts` の
  `isPowerOfTwo` / `roundToPowerOfTwo` を相互に import している。`PluginShell/build.mjs:133` が
  バンドル時に循環を検出して throw するため、このままでは `PluginShell/tests/build.test.ts` の
  3 件が落ち、verify(全テスト)が通らない。このタスクで同時に解消する。解消方法は
  インターフェイス契約に示す(`powerOfTwoMath.ts` を新設し、`powerOfTwo.ts` は再エクスポートで
  公開インターフェイスを維持する)。
- 前回の実行分のワークツリー(`.worktrees/039`)には上記をすべて満たした差分が verify 合格の
  状態で残っている。再実行時にそれが引き継がれていれば、そのまま採用してよい。

## インターフェイス契約

```ts
// Validation/rules/powerOfTwoMath.ts (新設。powerOfTwo.ts から本体をそのまま移動する)
export function isPowerOfTwo(v: number): boolean
/** 2 の累乗への丸め。nearest の同距離は小さい値を選ぶ。 */
export function roundToPowerOfTwo(v: number, mode: 'down' | 'up' | 'nearest'): number

// Validation/rules/powerOfTwo.ts (本体を powerOfTwoMath.ts へ移し、再エクスポートで互換を保つ)
import { recommendedEdge } from './edgeSize.ts'
import { isPowerOfTwo, roundToPowerOfTwo } from './powerOfTwoMath.ts'
export { isPowerOfTwo, roundToPowerOfTwo } from './powerOfTwoMath.ts'
export const powerOfTwoRule: Rule   // 変更なし

// Validation/rules/edgeSize.ts (import 元だけ powerOfTwoMath.ts に変える。他は変更なし)
import { isPowerOfTwo, roundToPowerOfTwo } from './powerOfTwoMath.ts'
```

```ts
// AssetModel/types.ts (visible / filePath を削除。他は変更なし)
export interface LayerGroupInfo {
  id: number
  name: string
  /** グループの描画範囲。ドキュメント座標。空グループは4値すべて0 */
  bounds: Bounds
}

export interface DocumentSnapshot {
  documentId: number
  /** 保存済みならファイル名、未保存なら null */
  fileName: string | null
  /** Photoshop のタブに表示される名前。未保存でも必ず入る */
  title: string
  /** PSD ファイルの最終更新時刻(ミリ秒)。未保存/取得不可なら null */
  fileModifiedMs: number | null
  width: number
  height: number
  bitsPerChannel: 8 | 16 | 32
  colorMode: ColorMode
  alphaChannelNames: string[]
  topLevelGroups: LayerGroupInfo[]
}
```

## 振る舞い

| 検査 | 期待する結果 |
| --- | --- |
| `grep -rn "visible:" --include=*.ts .` | `PluginShell/uxpDocument.ts` の `withOnlyGroupVisible` 内(`layer.visible` の退避・復元)以外に 0 件 |
| `grep -rn "filePath" --include=*.ts .` | 0 件 |
| `uxpDocument.ts` の `getDocumentSnapshot` | `document.path` が非空文字列なら `fileName` に `document.name`、それ以外は `null`(現行どおり) |
| `node --test "*/tests/*.test.ts"` | 全件成功 |
| `AssetModel/tests/assetModel.test.ts` | `visible` を設定するコードが無く、空入力のテストが残っている |
| `PluginShell/tests/build.test.ts` | 3 件とも成功(循環 import が無い) |
| `Validation/rules/edgeSize.ts` | `./powerOfTwo.ts` を import していない |

## やらないこと

- `readGroupPixels` / `withOnlyGroupVisible` の可視性制御は変えない。
- 「非表示グループを警告する」ルールを追加しない(必要になれば別タスクで
  `visible` を再導入し、読む側を先に作る)。
- `AssetModel/textureSet.ts` / `assetName.ts` のロジックを変えない。
- `Bounds` / `DuplicateMatch` 等、他の型は変えない。
- `powerOfTwoRule` / `recommendedEdge` の振る舞いと、`isPowerOfTwo` / `roundToPowerOfTwo` の
  中身は変えない(ファイルを移すだけ)。`powerOfTwo.ts` からの import を使っている既存コードは
  そのままで動く。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりの型になっている
- [ ] 振る舞い表の全行を満たし、全テストが通る
- [ ] AssetModel_Summary.md の対応表から `filePath` 行と可視性の記述を削除し、
      PluginShell_Summary.md の該当記述も更新している
- [ ] Validation_Summary.md のファイル一覧に `rules/powerOfTwoMath.ts` の行を追加している
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
