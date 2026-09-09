---
id: 012
title: 必須マップ不足の Fix を自動レイヤーグループ作成に変更
feature: Validation
depends_on: []
owns: [Validation/types.ts, Validation/rules/requiredMaps.ts, Validation/tests/rules.test.ts, Validation/Validation_Summary.md]
reads: []
verify: node --test Validation/tests/*.test.ts
status: done
---

## 目的
必須マップ不足(`requiredMaps`)の Fix が `kind: 'manual'` のため、押しても画面上どこにも
フィードバックが出ず「反応がない」ように見える不具合がある。ユーザーの手間を減らすため、
「押すと空のレイヤーグループを自動作成する」新しい Fix 種別 `createLayerGroup` に置き換える。

## 前提
- `FixProposal` は判別共用体。`Validation/types.ts:6-12` に列挙されている。
- `isDestructive(fix)` は `Validation/types.ts:15-19` で
  `fix.kind !== 'exportResize' && fix.kind !== 'exportRename' && fix.kind !== 'manual'` として
  定義されている(この3種のみ非破壊)。
- `requiredMapsRule` は `Validation/rules/requiredMaps.ts`。`textureSet.resolved[map]` が
  `undefined` のとき、その `map`(`MapKind`、例: `'BaseColor'`)を対象に issue を作る。
- レイヤーグループの検出は `AssetModel/textureSet.ts:24-27` が
  `normalizeMapName(group.name)` を `Profile.mapAliases`(`Profile/aliases.ts`)と突き合わせて
  行う。`normalizeMapName` は小文字化と非英数字除去のみ(`Profile/normalize.ts`)。
  つまり新規グループ名を `map` の値そのまま(例: `"BaseColor"`)にすれば、
  `mapAliases` に既に登録済みのため、次回 Validate 時に自動で解決される。
  命名テンプレート展開は不要かつ行わない。

## インターフェイス契約

```ts
// Validation/types.ts
export type FixProposal =
  | { kind: 'exportResize'; label: string; to: { width: number; height: number } }
  | { kind: 'exportRename'; label: string; to: string }
  | { kind: 'renameLayerGroup'; label: string; groupId: number; to: string }
  | { kind: 'deleteAlphaChannel'; label: string; channelName: string }
  | { kind: 'flipGreenChannel'; label: string; groupId: number }
  | { kind: 'createLayerGroup'; label: string; groupName: string }
  | { kind: 'manual'; label: string; instruction: string }

/** exportResize / exportRename / createLayerGroup / manual 以外は Photoshop を破壊的に変更する提案。 */
export function isDestructive(fix: FixProposal): boolean
```

```ts
// Validation/rules/requiredMaps.ts の fixes を次の内容に置き換える
fixes: [{
  kind: 'createLayerGroup' as const,
  label: `${map} を追加`,
  groupName: map,
}],
```

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `requiredMapsRule` に `requiredMaps: ['BaseColor']`、`resolved` に `BaseColor` がない | `issues[0].fixes` が `[{ kind: 'createLayerGroup', label: 'BaseColor を追加', groupName: 'BaseColor' }]` と一致する(`assert.deepEqual`) |
| `requiredMapsRule` に複数の不足マップ(例: `['BaseColor', 'AO']` のうち `AO` のみ未解決) | `AO` の issue の `fixes[0].groupName === 'AO'` |
| `isDestructive({ kind: 'createLayerGroup', label: '', groupName: 'BaseColor' })` | `false` を返す |
| `isDestructive` の他の kind(`renameLayerGroup`、`deleteAlphaChannel`、`flipGreenChannel`) | 従来通り `true` のまま変化しない |
| `isDestructive` の `exportResize` / `exportRename` / `manual` | 従来通り `false` のまま変化しない |

既存テスト `Validation/tests/rules.test.ts` の
`'required maps follow profile order and do not block export'`(84行目付近)と
`'destructive fix classification matches the contract'`(184行目付近)を、上表の内容が
検証されるよう更新すること。

## やらないこと
- `PhotoshopPort` へのメソッド追加(`port.ts`)や `applyFixes`(`fixes.ts`)での実行結線は行わない。別タスク(013)で行う。
- UXP 実機でのレイヤーグループ作成処理は行わない。別タスク(014)で行う。
- `groupName` を命名テンプレート(`{Asset}_BaseMap` 等)から生成する処理は行わない。`map` の値をそのまま使う。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] Validation_Summary.md が更新されている
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
