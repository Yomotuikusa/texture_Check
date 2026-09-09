---
id: 016
title: manual 修正提案を押せないボタンから手動指示テキストへ変更する
feature: ViewModel
depends_on: []
owns: [ViewModel/types.ts, ViewModel/check.ts, ViewModel/tests/check.test.ts, ViewModel/ViewModel_Summary.md, PanelUI/check.ts, PanelUI/style.ts, PanelUI/tests/render.test.ts, PanelUI/PanelUI_Summary.md]
reads: [Validation/types.ts, Validation/rules/assetNaming.ts, PluginShell/actions.ts, PhotoshopPort/fixes.ts, PanelUI/tests/fixtures.ts, ViewModel/tests/fixtures.ts]
verify: node --test ViewModel/tests/*.test.ts PanelUI/tests/*.test.ts
status: done
---

## 目的

Issue の修正提案のうち `kind: 'manual'` のものが、押しても何も起きないボタンとして
描画されている(例: 「アセット名を手動で修正」)。`manual` はボタンから除外し、
提案が持つ `instruction` を手動対応の指示テキストとして表示する。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- 修正提案の型は `Validation/types.ts:13` に
  `{ kind: 'manual'; label: string; instruction: string }` として定義済み。
  `manual` を返すルールは assetNaming / alpha / resolution / documentFormat /
  layerNaming の5つで、いずれも `instruction` に日本語の指示文を入れている。
- `PhotoshopPort/fixes.ts:65` は `manual` を `skippedManual` として何もせずに読み飛ばす。
  これは仕様どおりであり、変更しない。
- `PluginShell/actions.ts:118-119` は
  `state.validation.issues.find(id 一致).fixes[action.fixIndex]` で提案を取り出す。
  つまり `FixVM.fixIndex` は **Validation の `Issue.fixes` 配列における元の添字**である。
  ViewModel 側で `manual` を除外しても、残った FixVM の `fixIndex` は
  元の添字のままでなければならない(詰め直してはならない)。PluginShell は変更しない。
- `ViewModel/check.ts:75` の `hasSafeFix` は `!isDestructive(fix)` で判定しており、
  `manual` も「安全な fix」に数えている。そのため manual しか提案が無い Issue でも
  「Safe fixes」ボタンが活性化し、押しても何も起きない。これも本タスクで直す。
- PanelUI の Issue 描画は `PanelUI/check.ts:24` の `renderIssue`。
  `expanded` が true のときだけ `<p class="detail">` と `<div class="actions issue-fixes">`
  を出力する。HTML 埋め込みは必ず `escapeHtml` / `escapeAttr`(`PanelUI/escape.ts`)を通す。
- PanelUI テストの `checkView` fixture (`PanelUI/tests/fixtures.ts`) は `IssueVM` を
  組み立てない(`issues: []`)。IssueVM は各テスト内にリテラルで書かれている。
  fixture 側の変更は不要。

## インターフェイス契約

`ViewModel/types.ts`(`FixVM` は変更なし。`IssueVM` にフィールドを1つ追加する):

```ts
export interface FixVM { label: string; destructive: boolean; issueId: string; fixIndex: number }

export interface IssueVM {
  id: string
  badge: BadgeVM
  title: string
  detail: string
  expanded: boolean
  /** kind:'manual' を含まない。fixIndex は Issue.fixes 内の元の添字を保つ。 */
  fixes: FixVM[]
  /** kind:'manual' の instruction を Issue.fixes の出現順に並べたもの。 */
  manualInstructions: string[]
}
```

`ViewModel/check.ts`(公開シグネチャは変更なし。`issueViews` と `hasSafeFix` の内部挙動のみ変更):

```ts
export function buildCheckView(state: AppState): CheckViewModel
```

`PanelUI/check.ts`(公開シグネチャは変更なし):

```ts
export function renderCheckTab(vm: CheckViewModel): string
```

`renderIssue` は `expanded` が true かつ `manualInstructions.length > 0` のときだけ、
`<p class="detail">` の直後・`<div class="actions issue-fixes">` の直前に次を出力する
(instruction は `escapeHtml` を通す):

```html
<ul class="manual-fixes"><li class="manual-fix">手動対応: {instruction}</li>...</ul>
```

`PanelUI/style.ts` の `PANEL_CSS` に、既存の `.detail, .note` と同じ字下げ・
`.meta, .muted, .note` と同じ淡色(`#aaa`)に揃えた `.manual-fixes` / `.manual-fix`
のルールを追加する(リストマーカーは出さない)。

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| Issue.fixes が `[exportRename, manual]` | `IssueVM.fixes` は exportRename 1件のみ、その `fixIndex` は 0。`manualInstructions` は manual の instruction 1件 |
| Issue.fixes が `[manual, exportResize]` | `IssueVM.fixes` は exportResize 1件のみ、その `fixIndex` は **1**(詰め直さない)。`manualInstructions` は 1件 |
| Issue.fixes が manual 2件のみ | `IssueVM.fixes` は空配列、`manualInstructions` は出現順に2件 |
| Issue.fixes が manual を含まない | `IssueVM.fixes` は従来どおり全件、`manualInstructions` は空配列 |
| 全 Issue の fix が manual だけ | `CheckViewModel.fixSafeEnabled` は false |
| ある Issue に非破壊の非 manual fix が1件でもある | `fixSafeEnabled` は従来どおり true(`state.busy === null` かつ `validation !== null` の既存条件も維持) |
| 破壊的 fix しか無い | `fixSafeEnabled` は false(既存挙動を維持) |
| `state.snapshot === null` | `issues` は空、`fixSafeEnabled` は false(既存挙動を維持) |
| `expanded: false` の IssueVM を描画 | 手動指示は出力されない(detail・fix ボタンと同じ扱い) |
| `expanded: true` かつ `manualInstructions` が空 | `<ul class="manual-fixes">` を出力しない |
| `expanded: true` かつ `manualInstructions` に `<script>` を含む文字列 | エスケープされて出力され、生タグは含まれない |
| `expanded: true` かつ manualInstructions と fixes の両方がある | 手動指示の `</ul>` が `class="actions issue-fixes"` より前に現れる |

## やらないこと

- `PhotoshopPort/fixes.ts` の `skippedManual` の扱いを変えない。manual を実行可能にしない。
- `PluginShell/actions.ts` を変更しない(`fixIndex` の意味を保つことで無改修にする)。
- `Validation/` 配下のルールや `instruction` の文言を変更しない。
- manual をトースト通知や別ダイアログで見せる方式にしない。
- `PanelUI/tests/fixtures.ts` と `ViewModel/tests/fixtures.ts` を変更しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] ViewModel_Summary.md と PanelUI_Summary.md を更新している
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
