---
id: 009
title: パネル HTML の生成とアクション直列化
feature: PanelUI
depends_on: [008]
owns: [PanelUI/escape.ts, PanelUI/actions.ts, PanelUI/style.ts, PanelUI/check.ts, PanelUI/export.ts, PanelUI/settings.ts, PanelUI/shell.ts, PanelUI/index.ts, PanelUI/tests/escape.test.ts, PanelUI/tests/actions.test.ts, PanelUI/tests/render.test.ts, PanelUI/tests/fixtures.ts, PanelUI/PanelUI_Summary.md]
reads: [ViewModel/ViewModel_Summary.md, ViewModel/types.ts, Profile/types.ts]
verify: node --test PanelUI/tests/*.test.ts
status: done
---

## 目的
ViewModel から HTML 文字列を組み立てる。DOM API を呼ばず**文字列を返す**設計にすることで、
UI の描画結果を実機なしでテストできるようにする。操作は `data-action` 属性による
イベント委譲で表現し、その直列化・復元もここで担保する。

## 前提
- 言語・テスト・依存の方針は Profile/Profile_Summary.md と同じ。
  ESM、相対 import に `.ts` 拡張子、`node:test` のみ、**npm 依存を追加しない**、
  `enum` / `namespace` を使わない
- `CheckViewModel` / `ExportViewModel` / `SettingsViewModel` / `BadgeVM` / `Tone` /
  `TabId` は ViewModel/types.ts
- `document` や `window` は Node のテスト環境に存在しない。**このタスクのどのファイルも
  DOM API を参照してはならない**。生成した HTML を要素に流し込むのは 010 の責務
- 画面は Photoshop 右側にドッキングする縦長パネル。Dark UI、情報密度は高め
- Photoshop の UXP では `innerHTML` が使える前提で設計する。
  使えないことが実機で判明した場合は 010 側で DOM 構築に差し替える

## インターフェイス契約

```ts
// PanelUI/escape.ts
/** HTML テキストノード用のエスケープ。& < > " ' を実体参照にする。 */
export function escapeHtml(value: string): string
/** 属性値用のエスケープ。escapeHtml と同じ集合を処理する。 */
export function escapeAttr(value: string): string
```

```ts
// PanelUI/actions.ts
export type PanelAction =
  | { type: 'selectTab'; tab: TabId }
  | { type: 'validate' }
  | { type: 'fixSafe' }
  | { type: 'toggleIssue'; issueId: string }
  | { type: 'applyFix'; issueId: string; fixIndex: number }
  | { type: 'chooseExportRoot' }
  | { type: 'previewExport' }
  | { type: 'runExport' }
  | { type: 'selectProfile'; profileId: string }
  | { type: 'toggleRule'; ruleId: RuleId }

/** data-action 属性に入れる文字列にする。JSON 直列化でよい。 */
export function serializeAction(action: PanelAction): string
/** 復元する。未知・不正なら null(例外を投げない)。 */
export function parseAction(raw: string): PanelAction | null
```

```ts
// PanelUI/style.ts
/** パネル全体の CSS。<style> の中身としてそのまま使える文字列。 */
export const PANEL_CSS: string
```

```ts
// PanelUI/check.ts
export function renderCheckTab(vm: CheckViewModel): string
// PanelUI/export.ts
export function renderExportTab(vm: ExportViewModel): string
// PanelUI/settings.ts
export function renderSettingsTab(vm: SettingsViewModel): string
```

```ts
// PanelUI/shell.ts
export interface PanelViewModel {
  activeTab: TabId
  check: CheckViewModel
  export: ExportViewModel
  settings: SettingsViewModel
}
/** タブバー + 現在のタブの本体を返す。<style> は含めない。 */
export function renderPanel(vm: PanelViewModel): string
```

`PanelUI/index.ts` は再エクスポートのみ。
`PanelUI/tests/fixtures.ts` はテスト用 ViewModel を組むヘルパ(test runner の対象外)。

## 振る舞い

### escapeHtml / escapeAttr

| 入力 | 期待する結果 |
| --- | --- |
| `'a<b>c'` | `'a&lt;b&gt;c'` |
| `'a&b'` | `'a&amp;b'` |
| `'a"b'` | `'a&quot;b'` |
| `"a'b"` | `'a&#39;b'` |
| `'&lt;'` | `'&amp;lt;'`(二重エスケープを許す。元に戻さない) |
| `''` | `''` |
| `'普通の文字'` | そのまま |

`&` を最初に置換すること(後から置換すると二重に壊れる)。

### serializeAction / parseAction

| 入力 | 期待する結果 |
| --- | --- |
| `{type:'validate'}` を serialize して parse | 元と等価 |
| 全 `PanelAction` 種を1つずつ往復 | すべて元と等価 |
| `parseAction('')` | null |
| `parseAction('not json')` | null |
| `parseAction('{"type":"unknown"}')` | null |
| `parseAction('{"type":"applyFix"}')` | null(必須フィールド欠落) |
| `parseAction('{"type":"applyFix","issueId":"a","fixIndex":"x"}')` | null(型不一致) |
| `parseAction('{"type":"selectTab","tab":"nope"}')` | null |
| `parseAction('[]')` | null |

### renderCheckTab

| 状況 | 期待する結果 |
| --- | --- |
| `emptyMessage` が非 null | 出力に `emptyMessage` を含み、`data-action` を1つも含まない |
| `emptyMessage` が null | `serializeAction({type:'validate'})` を属性値にした要素を含む |
| `validateEnabled` false | Validate ボタンに `disabled` 属性が付く |
| `fixSafeEnabled` true | `serializeAction({type:'fixSafe'})` を含み `disabled` が付かない |
| `issues` 1件 | その `title` と `id` に対応する `toggleIssue` アクションを含む |
| `issue.expanded` true | その `detail` が出力に含まれる |
| `issue.expanded` false | その `detail` が出力に含まれない(アコーディオンは閉じている) |
| `fix` が1件、expanded true | `applyFix` アクションを含み、`fixIndex` が正しい |
| `fix.destructive` true | その要素に `data-destructive="true"` が付く |
| `headline.tone` `'error'` | 出力に `class` として `tone-error` を含む |
| `title` に `<script>` を含む Issue | 出力に生の `<script>` が現れない(エスケープされる) |
| `textureSetRows` 3件 | 3行分の `label` と `badge.symbol` を含む |

### renderExportTab

| 状況 | 期待する結果 |
| --- | --- |
| `rootChosen` false | `chooseExportRoot` アクションを含み、`destinationLine` を表示する |
| `exportEnabled` false | Export ボタンに `disabled` 属性が付く |
| `exportEnabled` true | `runExport` アクションを含み `disabled` が付かない |
| `previewEnabled` true | `previewExport` アクションを含む |
| `items` 2件 | 各 `fileName` / `sizeLine` / `statusLabel` を含む |
| `item.statusTone` `'warn'` | その行に `tone-warn` を含む |
| `item.noteLines` 2件 | 2行とも出力に含まれる |
| `blockedMessage` 非 null | その文言を含む |
| `excluded` 1件 | その `outputKey` と `reason` を含む |
| `packings` 1件(4行) | R/G/B/A の `description` をすべて含む |
| `progress` 非 null | `done` と `total` を含む表示がある |
| `lastExportLines` 2件 | 2行とも含まれる |

### renderSettingsTab

| 状況 | 期待する結果 |
| --- | --- |
| `profileOptions` 2件 | 各 `id` に対応する `selectProfile` アクションを含む |
| `selected` が true の選択肢 | その要素に `selected` 属性(または `data-selected="true"`)が付く |
| `ruleToggles` 8件 | 8件分の `label` と、各 `ruleId` の `toggleRule` アクションを含む |
| `ruleToggles[i].enabled` true | その要素に `checked` 属性が付く |
| `packingSummaryLines` 2件 | 2行とも含まれる |

### renderPanel

| 状況 | 期待する結果 |
| --- | --- |
| `activeTab` `'check'` | `renderCheckTab` の出力を含み、`renderExportTab` の固有文字列を含まない |
| `activeTab` `'export'` | `renderExportTab` の出力を含む |
| `activeTab` `'settings'` | `renderSettingsTab` の出力を含む |
| 任意 | 3タブ分の `selectTab` アクションを常に含む |
| `activeTab` に対応するタブ要素 | `data-active="true"` が付く |

### PANEL_CSS

| 状況 | 期待する結果 |
| --- | --- |
| 文字列である | 空でない |
| `tone-pass` / `tone-warn` / `tone-error` / `tone-info` | 4つとも定義されている |
| 中身 | `</style>` を含まない(埋め込み先を壊さないため) |

## やらないこと
- `document` / `window` / `addEventListener` を使わない。DOM への流し込みとイベント購読は
  010 の責務
- 状態を持たない。すべての関数は引数だけから出力を決める
- ViewModel を組み立てない(008 の責務)
- Photoshop API を呼ばない
- 外部の CSS/JS/フォントを読み込まない(UXP では読めない)

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PanelUI_Summary.md が作成されている
      (`data-action` によるイベント委譲の仕組みを、010 の実装者向けに記すこと)
- [ ] npm 依存を追加していない
- [ ] すべてのファイルが300行以内
- [ ] `node --test PanelUI/tests/*.test.ts` が成功する
