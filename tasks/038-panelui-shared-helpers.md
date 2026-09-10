---
id: 038
title: PanelUI の actionAttr / toneClass を共有モジュールへ集約し、RuleId の複製を正本に置き換える
feature: PanelUI
depends_on: [034, 035]
owns: [PanelUI/markup.ts, PanelUI/check.ts, PanelUI/export.ts, PanelUI/settings.ts, PanelUI/profileEdit.ts, PanelUI/shell.ts, PanelUI/actions.ts, PanelUI/tests/markup.test.ts, PanelUI/PanelUI_Summary.md]
reads: [PanelUI/escape.ts, PanelUI/index.ts, PanelUI/tests/render.test.ts, PanelUI/tests/actions.test.ts, PanelUI/tests/fixtures.ts, Profile/types.ts, ViewModel/types.ts]
verify: node --test PanelUI/tests/markup.test.ts PanelUI/tests/render.test.ts PanelUI/tests/actions.test.ts PanelUI/tests/profileEdit.test.ts PanelUI/tests/escape.test.ts
status: todo
---

## 目的

`actionAttr()` が `check.ts` / `export.ts` / `settings.ts` / `profileEdit.ts` の4ファイルに
バイト単位で同一のまま複製され、`shell.ts:18` にも同じ式がインライン化されている。
`toneClass()` も `check.ts` と `export.ts` に重複している。`data-action` の組み立て方を
変えるとき5箇所を同期しなければならない。また `actions.ts:29-32` の `ruleIds` は
`RuleId` の複製で、他の複製と順序が違う。共有モジュールと正本の配列に置き換える。
HTML 出力は一切変えない。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- 複製の所在:
  - `actionAttr`: `check.ts:5-7`, `export.ts:5-7`, `settings.ts:6-8`, `profileEdit.ts:9-11`
    (すべて `data-action="${escapeAttr(serializeAction(action))}"`)。
    `shell.ts:15-19` の `tabButton` は同じ式を直接書いている。
  - `toneClass`: `check.ts:9-11`, `export.ts:9-11`(`tone-${escapeAttr(tone)}`)。
  - `ruleIds`: `actions.ts:29-32`。`isRuleId` (`:46-48`) が `includes` にしか使わない。
- task 034 により `Profile/types.ts` が `RULE_IDS: readonly RuleId[]` を export している。
  `actions.ts:1` は `import type { RuleId } from '../Profile/types.ts'` なので、値の import に
  変える(`import { RULE_IDS, type RuleId } from '../Profile/types.ts'`)。
- task 035 により `check.ts` の Issue 見出しと `settings.ts` の rule 行に要素が増えている。
  このタスクはその HTML を変えない。
- `PanelUI/index.ts` は `export *` で各ファイルを再エクスポートしている。新しい
  `markup.ts` は `index.ts` に**追加しない**(内部ヘルパであり公開面を増やさない)。
  `index.ts` は owns に含めず変更しない。
- `PanelUI/tests/render.test.ts` は HTML の文字列一致を多数検証しており、出力が1文字でも
  変わると落ちる。これが「HTML を変えない」ことの機械検証になる。
- `PanelUI/tests/actions.test.ts:5` は全 `PanelAction` の往復、`:33` は不正入力の拒否を
  検証しており、`toggleRule` の `ruleId` 検査も含む。

## インターフェイス契約

```ts
// PanelUI/markup.ts (新規)
import type { PanelAction } from './actions.ts'

/** `data-action="<escaped JSON>"` */
export function actionAttr(action: PanelAction): string
/** `tone-<escaped tone>` */
export function toneClass(tone: string): string
```

`check.ts` / `export.ts` / `settings.ts` / `profileEdit.ts` / `shell.ts` はローカル定義を
削除して `./markup.ts` から import する。`shell.ts` の `tabButton` は
`data-action="${escapeAttr(serializeAction(action))}"` の直書きを `actionAttr(action)` に
置き換える(属性の並び順は変えない)。

`actions.ts` は `ruleIds` を削除し、`isRuleId` が `RULE_IDS.includes(...)` を使う。

## 振る舞い

| 検査 | 期待する結果 |
| --- | --- |
| `grep -n "function actionAttr" PanelUI/*.ts` | `markup.ts` の1件のみ |
| `grep -n "function toneClass" PanelUI/*.ts` | `markup.ts` の1件のみ |
| `grep -n "escapeAttr(serializeAction" PanelUI/*.ts` | `markup.ts` の1件のみ |
| `grep -n "'resolution', 'powerOfTwo'" PanelUI/*.ts` | 0 件 |
| `actionAttr({ type: 'validate' })` | `data-action="{&quot;type&quot;:&quot;validate&quot;}"` |
| `toneClass('warn')` | `tone-warn` |
| `toneClass('a"b')` | `tone-a&quot;b` |
| `parseAction('{"type":"toggleRule","ruleId":"requiredMaps"}')` | `{ type: 'toggleRule', ruleId: 'requiredMaps' }` |
| `parseAction('{"type":"toggleRule","ruleId":"nope"}')` | `null` |
| 既存の `render.test.ts` / `actions.test.ts` / `profileEdit.test.ts` / `escape.test.ts` | 変更なしで通る |

## やらないこと

- HTML 出力・属性順・クラス名を変えない。
- `PanelUI/index.ts` / `escape.ts` / `style.ts` を変更しない。
- 既存テストを編集しない。新しいテストは `PanelUI/tests/markup.test.ts` に書く。
- ViewModel 側の複製は task 037 の仕事。触らない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PanelUI_Summary.md のファイル一覧に `markup.ts` を追加し、公開インターフェイスの記述を
      実態(`PluginShell/main.ts` が使う `renderPanel` / `parseAction` / `PANEL_CSS` /
      `PanelAction`)と、それ以外は内部利用である旨に改めている
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
