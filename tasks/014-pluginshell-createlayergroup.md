---
id: 014
title: createLayerGroup の UXP 実装と結線
feature: PluginShell
depends_on: [013]
owns: [PluginShell/uxpDocument.ts, PluginShell/uxpPort.ts, PluginShell/PluginShell_Summary.md]
reads: [PhotoshopPort/port.ts]
verify: node --test PluginShell/tests/*.test.ts
status: done
---

## 目的
013 で `PhotoshopPort` 契約に追加した `createLayerGroup(name)` を、実際の UXP Photoshop API で
実装し、`createUxpPort` から結線する。これにより「BaseColorを追加」等のボタンが実際に空の
レイヤーグループを作成するようになる。

## 前提
- `PluginShell/uxpDocument.ts` の `renameLayerGroup`(164-172行付近)、`deleteAlphaChannel`
  (176-185行付近)は、いずれも `modal(commandName, operation)`(`uxpDocument.ts:98`)で
  `core.executeAsModal()` によるドキュメント変更操作をラップし、`documentOrNull()`
  (`uxpDocument.ts:6-10`)で対象ドキュメントを取得する、という共通パターンで書かれている。
  新規実装もこのパターンに倣うこと。
- `PluginShell/uxpPort.ts` は `PhotoshopPort` の各メソッドを `uxpDocument.ts` 等からの
  named import で束ねているだけの薄い結線ファイル(25行)。
  `renameLayerGroup` 等と同様の書き方で `createLayerGroup` を追加する。
- **UXP の Document オブジェクトに新規レイヤーグループを作る高レベル API
  (`document.createLayerGroup({ name })` 相当)が実在するかどうかは、このリポジトリ内では
  未検証**(`PluginShell_Summary.md` の「実機でしか確認できない事項」に本タスクの範囲を追記
  すること)。Adobe UXP Photoshop scripting API のドキュメント、または UXP Developer Tool +
  実機の Photoshop で存在と正確なシグネチャを確認してから実装すること。同名 API が存在しない
  場合は、レイヤー1枚を追加してグループ化する等、UXP が提供する手段で同等の結果(指定名の
  空グループが最上位に1つ増える)を得られる実装に置き換えてよい。

## インターフェイス契約

```ts
// PluginShell/uxpDocument.ts に追加。renameLayerGroup 等と同じパターンで実装する。
/** 指定名の空レイヤーグループを最上位に作成する。 */
export async function createLayerGroup(name: string): Promise<void>
```

```ts
// PluginShell/uxpPort.ts の createUxpPort が返すオブジェクトに追加
createLayerGroup,
```
(`import` 文にも `createLayerGroup` を `./uxpDocument.ts` から追加すること)

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| 開いているドキュメントがない状態で `createLayerGroup('BaseColor')` を呼ぶ | `Error('No Photoshop document is open')` を送出する(`renameLayerGroup` 等と同じ文言パターン) |
| ドキュメントが開いている状態で `createLayerGroup('BaseColor')` を呼ぶ | ドキュメント最上位に名前が `'BaseColor'` の空レイヤーグループが1つ増える(実機でのみ確認可能) |
| `createUxpPort(...)` が返すオブジェクト | `createLayerGroup` プロパティを持ち、`PhotoshopPort` 型を満たす(型チェックで検証) |

## やらないこと
- グループの挿入位置(選択レイヤーの上/最上位など)の作り込みは行わない。最上位に追加できれば十分。
- 命名テンプレートや重複時のリネームは行わない(013 の `createLayerGroup(name)` は与えられた
  `name` をそのまま使う)。
- `manifestCheck.ts` や `main.ts` の変更は行わない(結線対象はあくまで `PhotoshopPort` 実装)。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] `createUxpPort` が `PhotoshopPort` 型を満たし、型エラーがない
- [ ] PluginShell_Summary.md が更新されている(実機でしか確認できない事項への追記を含む)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
