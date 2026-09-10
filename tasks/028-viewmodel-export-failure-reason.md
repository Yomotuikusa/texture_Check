---
id: 028
title: 書き出しの失敗理由をパネルに表示する
feature: ViewModel
depends_on: []
owns: [ViewModel/types.ts, ViewModel/export.ts, ViewModel/tests/export.test.ts, ViewModel/ViewModel_Summary.md, PanelUI/export.ts, PanelUI/tests/fixtures.ts, PanelUI/tests/render.test.ts, PanelUI/PanelUI_Summary.md, PluginShell/actions.ts, PluginShell/state.ts, PluginShell/tests/actions.test.ts, PluginShell/tests/state.test.ts, PluginShell/tests/exportOutcome.test.ts, PluginShell/PluginShell_Summary.md]
reads: [PhotoshopPort/export.ts, PhotoshopPort/fake.ts, PluginShell/uxpFiles.ts, ViewModel/tests/fixtures.ts, PanelUI/escape.ts, PanelUI/style.ts]
verify: node --test ViewModel/tests/export.test.ts PanelUI/tests/render.test.ts PluginShell/tests/actions.test.ts PluginShell/tests/state.test.ts PluginShell/tests/exportOutcome.test.ts
status: done
---

## 目的

書き出しが1件も成功しなくても、パネルには「0 件を書き出しました / N 件の書き出しに
失敗しました」としか出ず、原因が一切分からない。実際には各項目の例外メッセージが
`ExportOutcome.error` に入っているのに、途中で捨てられている。この経路を繋いで、
失敗理由を EXPORT タブと通知に出す。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- `PhotoshopPort/export.ts:9` の `ExportOutcome` は
  `{ relativePath: string; ok: boolean; error?: string }`。
  `runExport` (`PhotoshopPort/export.ts:73`) は各項目の例外を握って `error` に詰め、
  後続項目を止めずに **`plan.items` と同じ順序** で outcome を返す。
  このファイルは変更しない。
- `PluginShell/actions.ts:158-183` の `exportNow` が、`error` のうち
  `ExportRootMissing` / `ExportRootExpired` で始まるものだけを見て `ctx.notify` し、
  それ以外の `error` を **捨てている**。`lastExport` には件数と成功ファイル名しか入れない。
- `ViewModel/export.ts:36-43` の `lastExportLines` は件数と成功ファイル名しか組み立てない。
- `PanelUI/export.ts:37` が `lastExportLines` を `<p class="meta">` で描画する。
  `PANEL_CSS` には `.tone-error { color: #f18181; }` が既にある(`PanelUI/style.ts:53`)。
  スタイル追加は不要で、`PanelUI/style.ts` は変更しない。
- HTML 埋め込みは必ず `escapeHtml` (`PanelUI/escape.ts`) を通す。
- `PanelUI/tests/fixtures.ts:21` の `exportView()` は `ExportViewModel` を全フィールド
  リテラルで組み立てている。`ExportViewModel` にフィールドを足したらここも足す必要がある。
- `PluginShell/tests/actions.test.ts:196` は
  `assert.deepEqual(next.lastExport, { ok: 1, failed: 0, files: ['Textures/Doc.png'] })`
  という完全一致比較をしている。`lastExport` の形を変えるとこの行は実行時に落ちる。
- `PhotoshopPort/fake.ts` の `FakePhotoshop` は `failOn: string[]` を取り、
  該当メソッド呼び出しで `FakePhotoshop configured to fail on <method>` を投げる。
- `PluginShell/tests/actions.test.ts` は既に 251 行あり、上限 300 行に近い。
  **このタスクで追加するテストは新規 `PluginShell/tests/exportOutcome.test.ts` に書く。**
  `actions.test.ts` へは、形の変更で落ちる既存アサーションの最小修正だけを行う。

## インターフェイス契約

`ViewModel/types.ts`(`AppState.lastExport` にフィールドを1つ追加する):

```ts
export interface ExportFailureVM {
  /** 失敗した項目の相対パス。項目を特定できない全体失敗なら空文字 */
  relativePath: string
  message: string
}

// AppState 内
  lastExport: {
    ok: number
    failed: number
    files: string[]
    /** plan.items と同じ順序。失敗が無ければ空配列 */
    failures: ExportFailureVM[]
  } | null
```

`ViewModel/types.ts`(`ExportViewModel` にフィールドを1つ追加する):

```ts
// ExportViewModel 内
  /** 直近の書き出しで失敗した項目。未実行・全件成功なら空配列 */
  lastExportFailures: ExportFailureVM[]
```

`ViewModel/export.ts`(公開シグネチャは変更なし。`lastExportLines` の中身も変更しない):

```ts
export function buildExportView(state: AppState): ExportViewModel
```

`PluginShell/state.ts`(公開シグネチャは変更なし。`failures` も配列コピーする):

```ts
export function withLastExport(state: AppState, last: AppState['lastExport']): AppState
```

`PanelUI/export.ts`(公開シグネチャは変更なし):

```ts
export function renderExportTab(vm: ExportViewModel): string
```

`Last export` セクションは、`lastExportLines` と `lastExportFailures` の
**両方が空のときだけ** 出力しない。出力する場合、既存の `lastExportLines` の
`<p class="meta">` 群の直後に、`lastExportFailures` を出現順に次の形で並べる:

```html
<p class="tone-error">{relativePath}: {message}</p>
```

`relativePath` が空文字のときだけ `: ` を挟まず `<p class="tone-error">{message}</p>` とする。
`relativePath` と `message` は `escapeHtml` を通す。

## 振る舞い

### `PluginShell/actions.ts` の `exportNow`

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| 全件成功 | `lastExport = { ok: N, failed: 0, files: [...], failures: [] }`、`notify` は呼ばれない |
| 1件が `Error('boom')` で失敗 | `failures` は `[{ relativePath: その項目の relativePath, message: 'boom' }]` |
| 2件失敗 | `failures` は plan.items と同じ順序で2件 |
| `outcome.ok === false` かつ `error` が undefined | `message` は `'不明なエラー'` |
| いずれかが `ExportRootExpired` で失敗 | 既存どおり `clearExportRoot` と「expired」通知。**加えて** `failures` にもその項目が入る。失敗理由の追加通知は出さない |
| いずれかが `ExportRootMissing` で失敗 | 既存どおり「Choose an export root」通知。`failures` にも入る。追加通知は出さない |
| `ExportRootMissing` / `ExportRootExpired` 以外の失敗が1件以上 | `ctx.notify` を1回だけ呼び、`書き出しに失敗しました: {failures[0].message}` を渡す |
| `runExport` 自体が例外を投げた(項目単位でなく全体失敗) | `lastExport = { ok: 0, failed: Math.max(1, plan.items.length), files: [], failures: [{ relativePath: '', message: 例外メッセージ }] }`。既存の通知条件は変更しない |
| `plan === null` または `plan.blocked` | 既存どおり `unchanged(state)` を返す。`lastExport` は変化しない |

### `PluginShell/state.ts` の `withLastExport`

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `null` を渡す | `lastExport` は `null` |
| `failures` を持つ値を渡す | `files` と `failures` の **両方が新しい配列**(入力側を後から変更しても影響しない) |

### `ViewModel/export.ts` の `buildExportView`

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `state.lastExport === null` | `lastExportFailures` は空配列、`lastExportLines` も空配列(既存どおり) |
| `lastExport.failures` が2件 | `lastExportFailures` は同じ順序で2件。各要素は元オブジェクトと **別インスタンス**(state を共有しない) |
| `lastExport` があり `failures` が空 | `lastExportFailures` は空配列。`lastExportLines` は既存どおり |
| `lastExport.ok === 3, failed === 1` | `lastExportLines` は既存どおり `['3 件を書き出しました', '1 件の書き出しに失敗しました', ...files]` のまま(変更しない) |

### `PanelUI/export.ts` の `renderExportTab`

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `lastExportLines` と `lastExportFailures` が両方空 | `class="last-export"` を含まない |
| `lastExportLines` が空、`lastExportFailures` が1件 | `class="last-export"` を出力し、その中に `<p class="tone-error">` が1つ |
| 両方ある | `lastExportLines` の `<p class="meta">` が `<p class="tone-error">` より前に現れる |
| `relativePath: 'Textures/A.png', message: 'boom'` | `<p class="tone-error">Textures/A.png: boom</p>` |
| `relativePath: '', message: 'boom'` | `<p class="tone-error">boom</p>` |
| `message` に `<script>` を含む | エスケープされ、生の `<script>` は出力に含まれない |

## やらないこと

- `PhotoshopPort/export.ts` を変更しない。`ExportOutcome` の形も `runExport` の
  「1件失敗しても後続を続ける」挙動も現状のままでよい。
- `PluginShell/uxpFiles.ts` の「あらゆる例外を `ExportRootExpired:` に付け替える」
  問題(`uxpFiles.ts:52,72`)は **別タスク**。ここでは触らない。
- `lastExportLines` の文言や構成を変えない。失敗行は別フィールドとして足す。
- `PanelUI/style.ts` に CSS を足さない(`.tone-error` は既存のものを使う)。
- `ViewModel/tests/fixtures.ts` を変更しない(`lastExport: null` のままで足りる)。
- 失敗した項目を再試行する仕組みを作らない。
- `PluginShell/main.ts` を変更しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
      (PluginShell 分の新規テストは `PluginShell/tests/exportOutcome.test.ts` に置く)
- [ ] ViewModel_Summary.md / PanelUI_Summary.md / PluginShell_Summary.md を更新している
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
