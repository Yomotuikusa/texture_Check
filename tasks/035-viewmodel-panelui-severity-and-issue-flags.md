---
id: 035
title: ルールの重大度と Issue のルール名・書き出しブロックをパネルに表示する
feature: ViewModel
depends_on: []
owns: [ViewModel/types.ts, ViewModel/ruleLabels.ts, ViewModel/settings.ts, ViewModel/check.ts, ViewModel/tests/check.test.ts, ViewModel/tests/issueFlags.test.ts, ViewModel/ViewModel_Summary.md, PanelUI/settings.ts, PanelUI/check.ts, PanelUI/style.ts, PanelUI/tests/render.test.ts, PanelUI/PanelUI_Summary.md]
reads: [Validation/types.ts, Validation/engine.ts, Profile/types.ts, ViewModel/badge.ts, ViewModel/profileEdit.ts, ViewModel/tests/fixtures.ts, ViewModel/tests/settings.test.ts, PanelUI/escape.ts, PanelUI/tests/fixtures.ts, PluginShell/state.ts]
verify: node --test ViewModel/tests/check.test.ts ViewModel/tests/issueFlags.test.ts ViewModel/tests/settings.test.ts PanelUI/tests/render.test.ts
status: done
---

## 目的

2つの「計算しているのに画面に出ない」値を描画する。

1. `RuleToggleVM.severity` は `ViewModel/settings.ts:26` で計算されるが
   `PanelUI/settings.ts` はチェックボックスの on/off しか描かない。プロファイル編集で
   `warning` にしたルールと `error` のルールが SETTINGS 画面で見分けられない。
2. `Issue.ruleId` と `Issue.blocksExport` は `IssueVM` に渡されない。ヘッドラインが
   `EXPORT BLOCKED` でも、どの Issue がブロック要因かを一覧から判別できず、
   Issue から SETTINGS のどのルールを緩めればよいかも辿れない。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- `ViewModel/types.ts:102-107` の `RuleToggleVM` は `{ ruleId, label, severity, enabled }`。
  `severity` は `RuleSeverity`(`'error' | 'warning' | 'off'`)。**この型は変更しない**。
  `ViewModel/tests/settings.test.ts:43-53` が `severity` を検証している(変更しない)。
- `PanelUI/settings.ts:21-24` の rule 行は
  `<label class="rule-row"><input type="checkbox"{checked} {actionAttr}><span>{label}</span></label>`。
- `ViewModel/types.ts:45-55` の `IssueVM` と `ViewModel/check.ts:50-77` の `issueViews`。
  `Issue` (`Validation/types.ts:23-32`) には `ruleId: RuleId` と `blocksExport: boolean` がある。
- ルールの日本語ラベルは `ViewModel/settings.ts:6-15` (`ruleLabels`) と
  `ViewModel/profileEdit.ts:12-21` (`RULE_LABELS`) に同一内容で2つある。このタスクでは
  共有モジュール `ViewModel/ruleLabels.ts` を作り、`settings.ts` と新しい `check.ts` の
  参照をそこへ向ける。`profileEdit.ts` 側の置き換えは task 037 が行う(触らない)。
- `ViewModel/tests/check.test.ts:108-120` は `view.issues[0]` / `[1]` を **`deepEqual` で
  完全一致比較**している。`IssueVM` にフィールドを足すとこの2箇所が落ちるので、
  この2つのリテラルに新フィールドを足す最小修正だけを行う。同ファイルは 223 行なので
  新しいテストは `ViewModel/tests/issueFlags.test.ts` に書く。
  `check.test.ts:100-105` を見ると `baseIssue` / `secondIssue` の `ruleId` が分かる
  (それに応じた `ruleLabel` を書く)。
- `PanelUI/tests/render.test.ts:105` の `ruleToggles` フィクスチャは `severity` を
  持っておらず、`tsc` では型エラーになる(実行は通る)。このタスクで `severity` を
  足して型を合わせる。同テストは `data-action=` の総数を 15 と数えている
  (`render.test.ts:107`)。severity 表示は `data-action` を増やしてはならない。
- `PanelUI/tests/render.test.ts:34-37, 47, 56, 66` の `IssueVM` リテラルにも `ruleLabel` /
  `blocksExport` が無い。`renderIssue` が `escapeHtml(issue.ruleLabel)` を呼ぶと
  `undefined.replaceAll` で落ちるので、これらのリテラルにも2フィールドを足す
  (`ruleLabel: '解像度'`, `blocksExport: false` 等)。
- `PANEL_CSS` (`PanelUI/style.ts`) には `.tone-error` / `.tone-warn` / `.tone-info` /
  `.muted` が既にある。`.issue-toggle` のスタイルは無い。
- `escapeHtml` / `escapeAttr` は `PanelUI/escape.ts`。HTML に埋め込む値は必ず通す。
- `PanelUI/check.ts:23-34` の `renderIssue` が Issue 1件の HTML を組み立てる。

## インターフェイス契約

```ts
// ViewModel/ruleLabels.ts (新規)
import type { RuleId } from '../Profile/types.ts'
/** SETTINGS のトグル、プロファイル編集、CHECK の Issue で共通に使う日本語ラベル */
export const RULE_LABELS: Record<RuleId, string> = {
  resolution: '解像度',
  powerOfTwo: '2の累乗',
  documentFormat: 'ドキュメント形式',
  requiredMaps: '必須マップ',
  assetNaming: 'アセット名',
  layerNaming: 'レイヤー名',
  outputAlpha: '出力アルファ',
  documentAlphaChannels: 'ドキュメントアルファチャンネル',
}

// ViewModel/types.ts の IssueVM にフィールドを2つ追加(他は変更なし)
export interface IssueVM {
  id: string
  badge: BadgeVM
  title: string
  detail: string
  /** RULE_LABELS[issue.ruleId] ?? issue.ruleId(未知の ruleId でも空文字にしない) */
  ruleLabel: string
  /** Issue.blocksExport をそのまま */
  blocksExport: boolean
  expanded: boolean
  fixes: FixVM[]
  manualInstructions: string[]
}
```

`ViewModel/index.ts` は `export *` なので `ruleLabels.ts` の追加行が必要
(`index.ts` は owns に無いので**追加しない**。`settings.ts` / `check.ts` は相対 import で使う)。

PanelUI の描画(公開シグネチャ `renderSettingsTab` / `renderCheckTab` は変更なし):

```html
<!-- SETTINGS の rule 行。severity ごとに末尾の span を変える -->
<label class="rule-row"><input type="checkbox"{checked} {actionAttr}><span>{label}</span><span class="rule-severity tone-error">エラー</span></label>
<!-- warning → class="rule-severity tone-warn" 警告、off → class="rule-severity muted" 無効 -->

<!-- CHECK の Issue 見出し。title の後にルール名、blocksExport のときだけ末尾に追加 -->
<button class="issue-toggle" {actionAttr}><span class="badge {toneClass}">{symbol}</span><span>{title}</span><span class="issue-rule">{ruleLabel}</span><span class="issue-blocks tone-error">書き出し不可</span></button>
```

`PANEL_CSS` に `.issue-toggle`(横並び・左寄せ・幅100%)、`.issue-rule`(`#aaa`、
右寄せ)、`.issue-blocks`、`.rule-severity`(右寄せ)を追加する。値は既存の配色に合わせる。

## 振る舞い

### `buildCheckView`

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `ruleId: 'layerNaming', blocksExport: false` の Issue | `issues[0].ruleLabel === 'レイヤー名'`、`blocksExport === false` |
| `ruleId: 'resolution', blocksExport: true` | `ruleLabel === '解像度'`、`blocksExport === true` |
| 8種すべての `ruleId` | `ruleLabel` が `RULE_LABELS` と一致し、空文字にならない |
| `RULE_LABELS` に無い `ruleId`(`ViewModel/tests/check.test.ts:215` の `'alpha'` のようなテスト用の値) | `ruleLabel` は `ruleId` の文字列そのもの |
| `snapshot === null` | `issues` は空配列(既存どおり) |

### `buildSettingsView`

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| 任意 | `ruleToggles` の内容・順序は既存テストどおり(`RULE_LABELS` へ差し替えても値が変わらない) |

### `renderSettingsTab`

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `severity: 'error', enabled: true` | 行に `class="rule-severity tone-error">エラー<` を含む |
| `severity: 'warning', enabled: true` | `class="rule-severity tone-warn">警告<` |
| `severity: 'off', enabled: false` | `class="rule-severity muted">無効<`、checkbox に `checked` なし |
| 既存テスト `renders SETTINGS profiles, rules, ...` | `severity` を足したフィクスチャで、`data-action=` が 15 のまま通る |

### `renderCheckTab`

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `ruleLabel: '解像度', blocksExport: false` | `<span class="issue-rule">解像度</span>` を含み、`issue-blocks` を含まない |
| `blocksExport: true` | `<span class="issue-blocks tone-error">書き出し不可</span>` を含む |
| `ruleLabel` に `<b>` を含む | エスケープされ、生の `<b>` は出力に含まれない |
| 折りたたみ(`expanded: false`)でも | ルール名とブロック表示は見出し行に出る(detail の中ではない) |

## やらないこと

- `RuleToggleVM` の形を変えない。トグルの挙動(off ↔ error)も変えない。
  3値の切り替え UI は作らない。
- `ViewModel/profileEdit.ts` の `RULE_LABELS` は削除しない(037 の仕事)。
- `ViewModel/index.ts` / `PanelUI/index.ts` を変更しない。
- `ViewModel/tests/settings.test.ts` / `ViewModel/tests/fixtures.ts` /
  `PanelUI/tests/fixtures.ts` を変更しない。
- Issue から SETTINGS へ遷移するリンクやボタンは作らない(表示のみ)。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりの型・HTML で実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る(ViewModel 分の新規テストは
      `ViewModel/tests/issueFlags.test.ts`、PanelUI 分は `render.test.ts` に追加)
- [ ] `ViewModel/tests/check.test.ts` の変更が deepEqual リテラルへの2フィールド追加だけである
- [ ] ViewModel_Summary.md に `ruleLabels.ts` を追加し、PanelUI_Summary.md に
      重大度表示と Issue 見出しの追加要素を記載している
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
