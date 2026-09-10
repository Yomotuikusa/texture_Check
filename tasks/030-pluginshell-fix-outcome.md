---
id: 030
title: Fix の実行結果を通知し、ドキュメントを変更した Fix の後に再検証する
feature: PluginShell
depends_on: []
owns: [PluginShell/actions.ts, PluginShell/tests/fixOutcome.test.ts, PluginShell/PluginShell_Summary.md]
reads: [PhotoshopPort/fixes.ts, PhotoshopPort/fake.ts, PhotoshopPort/PhotoshopPort_Summary.md, PluginShell/state.ts, PluginShell/tests/actions.test.ts, Validation/types.ts]
verify: node --test PluginShell/tests/fixOutcome.test.ts PluginShell/tests/actions.test.ts
status: done
---

## 目的

`applyFixes` は Fix ごとの成否(`FixOutcome`)を返すが、`PluginShell/actions.ts` は
`overrides` だけを取り出して `outcomes` を捨てている。そのため Photoshop 側で
レイヤー名変更やグループ作成が例外になってもパネルには何も出ず、成功したように見える。
さらに Fix 後に再検証しないため、レイヤー名変更が成功しても CHECK タブの Issue は
古いまま残る。この2つの経路を繋ぐ。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- `PhotoshopPort/fixes.ts:6-15` の `FixOutcome` は
  `{ fix: FixProposal; result: 'applied' | 'skippedManual' | 'skippedDestructive' | 'failed'; error?: string }`。
  `applyFixes` (`fixes.ts:45`) は `{ outcomes, overrides }` を返し、`outcomes` は入力
  `fixes` と同じ順序。`renameLayerGroup` / `deleteAlphaChannel` / `flipGreenChannel` /
  `createLayerGroup` の例外はここで捕捉され `result: 'failed'` と `error` になる
  (`fixes.ts:69-87`)。このファイルは変更しない。
- Photoshop ドキュメントを変更する Fix は `isDestructive(fix)` が true のものと
  `kind === 'createLayerGroup'` の2種類(`Validation/types.ts:15-21`)。
  `exportResize` / `exportRename` は `overrides` に蓄積されるだけでドキュメントを変えない。
- `PluginShell/actions.ts:122-138` の `applySelectedFix` と `:218-223` の `fixSafe` 分岐が
  `result.overrides` しか使っていない。`ctx.notify` は呼ばれない。
- 再検証は `PluginShell/actions.ts:94` の `validateDocument(state, ctx)` が担う。
  `withSnapshot` (`state.ts:45-62`) は snapshot が非 null なら `overrides` を保持するので、
  再検証しても `exportResize` / `exportRename` の上書きは失われない。
  `getDocumentSnapshot` が例外なら `Could not read the document: ...` を通知して
  `unchanged(state)` を返し、null なら `No Photoshop document is open.` を通知して
  `withSnapshot(state, null, null)` を返す(この挙動は変えない)。
- `PhotoshopPort/fake.ts` の `FakePhotoshop` は `failOn: string[]` に含めたメソッド名で
  `FakePhotoshop configured to fail on <method>` を投げる。`snapshot` を渡せば
  `getDocumentSnapshot` がそれを返す。`calls` に全呼び出しが、`mutations` に
  ドキュメント変更系の呼び出しが記録される。
- `PluginShell/tests/actions.test.ts:130-137` の既存テストは、破壊的 Fix を承認したあと
  `fake.mutations.length === 1` だけを検証している。`FakePhotoshop` に snapshot を渡して
  いないので、再検証を足すと `getDocumentSnapshot` が null を返し
  `No Photoshop document is open.` が通知されるが、既存アサーションは通る。
- `PluginShell/tests/actions.test.ts` は 251 行で上限 300 行に近い。
  **このタスクのテストは新規 `PluginShell/tests/fixOutcome.test.ts` に書く。**
  `actions.test.ts` は変更しない(owns に含めない)。テストの `makeState` /
  `context` ヘルパは `actions.test.ts:33-70` を参考に新ファイル内で定義する。

## インターフェイス契約

公開シグネチャは変更しない。`applyAction` の `fixSafe` と `applyFix` の両経路が
次の内部関数を通るようにする。

```ts
// PluginShell/actions.ts (非公開)
import type { FixRunResult } from '../PhotoshopPort/index.ts'

/**
 * applyFixes の結果を状態へ反映する。
 * 1. result: 'failed' が1件以上あれば ctx.notify を1回だけ呼ぶ
 * 2. overrides を withOverrides で反映する
 * 3. ドキュメントを変更する Fix(isDestructive または createLayerGroup)が
 *    1件以上 'applied' なら validateDocument で再検証した状態を返す
 */
async function settleFixes(
  state: AppState,
  result: FixRunResult,
  ctx: ActionContext,
): Promise<AppState>
```

`FixRunResult` は `PhotoshopPort/index.ts` から型として import できることを確認し、
できなければ `PhotoshopPort/fixes.ts` から `import type` する。

通知文言:

```
修正に失敗しました: {failed[0].fix.label}: {failed[0].error ?? '不明なエラー'}
```

失敗が複数あっても通知は先頭の1件だけ、1回だけ。

## 振る舞い

### `applyFix`(単一 Fix)

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `exportResize` を適用 | `overrides.size` が更新される。`notify` は呼ばれない。`fake.calls` に `getDocumentSnapshot` は含まれない |
| `exportRename` を適用 | `overrides.assetName` が更新される。再検証しない |
| `renameLayerGroup` を承認して適用、fake に snapshot あり | `fake.mutations` に1件。その後 `fake.calls` に `getDocumentSnapshot` が1回。戻り値の `validation` は再計算された値(`null` ではない)。`notify` は呼ばれない |
| `createLayerGroup` を適用(確認ダイアログなし) | `fake.mutations` に1件。`getDocumentSnapshot` が1回呼ばれる |
| `renameLayerGroup` を承認、fake が `failOn: ['renameLayerGroup']` | `notify` が1回、`修正に失敗しました: {label}: FakePhotoshop configured to fail on renameLayerGroup`。`getDocumentSnapshot` は呼ばれない。`overrides` は入力と同値 |
| `renameLayerGroup` を承認、適用は成功、fake が `failOn: ['getDocumentSnapshot']` | `notify` が1回(`Could not read the document: ...`)。戻り値の `overrides` は適用後の値 |
| `confirmDestructive` が false | `fake.calls` は空。状態は入力と同値 |
| `issueId` / `fixIndex` が見つからない | 既存どおり `unchanged(state)`。`fake.calls` は空 |

### `fixSafe`(安全な Fix をまとめて適用)

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `exportResize` と `exportRename` のみ | 両方が `overrides` に反映。再検証しない。`notify` なし |
| `createLayerGroup` と `exportResize` が混在、両方成功 | `overrides.size` 更新かつ `getDocumentSnapshot` が1回 |
| `createLayerGroup` が2件、1件目が失敗、2件目が成功(fake の `failOn` は全呼び出しで投げるので、失敗は `port` を差し替えた手製の `PhotoshopPort` で作ってよい) | `notify` が1回(1件目の label)。成功が1件あるので `getDocumentSnapshot` が1回 |
| `renameLayerGroup`(破壊的)が Issue にある | `fixesForValidation(state, true)` で除外されるので呼ばれない(既存どおり)。`fake.mutations` は空 |
| `manual` のみ | `applyFixes` の対象にならず `unchanged(state)`(既存どおり) |

## やらないこと

- `PhotoshopPort/fixes.ts` / `fake.ts` を変更しない。
- `AppState` / `ViewModel` / `PanelUI` にフィールドや描画を足さない。結果は通知と再検証で
  伝える。CHECK タブに Fix 履歴を表示する機能は作らない。
- 成功時の通知(「レイヤー名を変更しました」等)は出さない。
- `flipGreenChannel` の実機での失敗(`PluginShell_Summary.md:83-85` の未解決事項)は
  別タスク(031)で扱う。ここでは触らない。
- `PluginShell/main.ts` / `state.ts` を変更しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストが `PluginShell/tests/fixOutcome.test.ts` にあり、通る
- [ ] `PluginShell/tests/actions.test.ts` の既存テストが変更なしで通る
- [ ] PluginShell_Summary.md の `actions.ts` の説明に「Fix 失敗の通知」と「再検証」を追記している
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
