---
id: 013
title: createLayerGroup を PhotoshopPort 契約と Fix 実行に結線
feature: PhotoshopPort
depends_on: [012]
owns: [PhotoshopPort/port.ts, PhotoshopPort/fake.ts, PhotoshopPort/fixes.ts, PhotoshopPort/tests/port.test.ts, PhotoshopPort/PhotoshopPort_Summary.md]
reads: [Validation/types.ts]
verify: node --test PhotoshopPort/tests/*.test.ts
status: done
---

## 目的
012 で追加した `FixProposal` の `createLayerGroup` 種別を、実際に Photoshop 操作として
実行できるよう `PhotoshopPort` の契約に加え、`applyFixes` から呼び出せるようにする。

## 前提
- `PhotoshopPort` インターフェイスは `PhotoshopPort/port.ts`。`renameLayerGroup` /
  `deleteAlphaChannel` / `flipGreenChannel` が `port.ts:24-26` に並んでいる。
- `FakePhotoshop`(`PhotoshopPort/fake.ts`)は `PhotoshopPort` を実装するテスト用スタブ。
  `renameLayerGroup` の実装(`fake.ts:74-77`)は `this.call(method, args)` で呼び出し記録、
  `this.mutations.push({ method, args })` で変更操作の記録を両方行う、という2行の定型パターン。
- `applyFixes`(`PhotoshopPort/fixes.ts:45-81`)は `fixes` を順に処理する。
  `exportResize` / `exportRename` は `overrides` を書き換えて `result: 'applied'`、
  `manual` は `result: 'skippedManual'`。それ以外(`isDestructive(fix)` が `true` の種別)は
  `opts.allowDestructive` が `true` のときだけ `applyDestructive()` 経由で `port` を呼ぶ。
- 012 で `isDestructive({ kind: 'createLayerGroup', ... })` は `false` を返すよう変更済み
  (`Validation/types.ts`)。そのため `createLayerGroup` は `isDestructive` チェックより手前に
  専用の分岐を追加しないと、実行されずスキップされてしまう。

## インターフェイス契約

```ts
// PhotoshopPort/port.ts の PhotoshopPort インターフェイスに追加
createLayerGroup(name: string): Promise<void>
```

```ts
// PhotoshopPort/fixes.ts の applyFixes 内、`fix.kind === 'manual'` 分岐の直後に追加
if (fix.kind === 'createLayerGroup') {
  try {
    await port.createLayerGroup(fix.groupName)
    outcomes.push({ fix, result: 'applied' })
  } catch (error) {
    outcomes.push({ fix, result: 'failed', error: errorMessage(error) })
  }
  continue
}
```

```ts
// PhotoshopPort/fake.ts に追加(renameLayerGroup と同型)
async createLayerGroup(name: string): Promise<void> {
  this.call('createLayerGroup', [name])
  this.mutations.push({ method: 'createLayerGroup', args: [name] })
}
```

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `applyFixes(port, [{kind:'createLayerGroup', label:'', groupName:'BaseColor'}], overrides, {allowDestructive:false})` | `port.createLayerGroup('BaseColor')` が1回呼ばれ、戻り値の `outcomes[0]` が `{ fix, result: 'applied' }` |
| 同上を `allowDestructive:true` で呼ぶ | 結果は変わらず実行される(`createLayerGroup` は `allowDestructive` の値を見ない) |
| `FakePhotoshop` を `failOn: ['createLayerGroup']` で構成して同じ fix を実行 | `outcomes[0]` が `{ fix, result: 'failed', error: <string> }` になる(例外を投げない) |
| `FakePhotoshop.createLayerGroup('X')` を直接呼ぶ | `calls` に `{ method: 'createLayerGroup', args: ['X'] }`、`mutations` にも同内容が積まれる |
| `applyFixes` に `createLayerGroup` と他の fix(例: `exportResize`)を混在させて渡す | 各 fix が対応する分岐どおりに処理され、順序どおり `outcomes` に積まれる |

## やらないこと
- UXP 実機での `createLayerGroup` 実装(`PluginShell/uxpDocument.ts` への追加、
  `PluginShell/uxpPort.ts` での結線)は行わない。別タスク(014)で行う。
- グループ名の重複チェックやリトライは行わない。`port.createLayerGroup` が失敗したら
  そのまま `outcomes` に `failed` として反映するだけでよい。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PhotoshopPort_Summary.md が更新されている
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
