---
id: 032
title: 解像度系ルールの exportResize 提案を1つの推奨サイズ計算に統一する
feature: Validation
depends_on: [031]
owns: [Validation/rules/edgeSize.ts, Validation/rules/resolution.ts, Validation/rules/powerOfTwo.ts, Validation/tests/edgeSize.test.ts, Validation/Validation_Summary.md]
reads: [Validation/types.ts, Validation/engine.ts, Validation/tests/rules.test.ts, Validation/tests/policyRules.test.ts, Validation/tests/fixtures.ts, Profile/types.ts, Profile/builtins.ts]
verify: node --test Validation/tests/edgeSize.test.ts Validation/tests/rules.test.ts Validation/tests/policyRules.test.ts Validation/tests/engine.test.ts
status: done
---

## 目的

`resolutionRule` の `resolution:max` / `resolution:allowed` と `powerOfTwoRule` は、
それぞれ独立に「推奨サイズ」を計算している。`powerOfTwo` は `allowedSizes` を見ず、
`resolution` は 2 の累乗を見ないため、`requirePowerOfTwo: true` と
`allowedSizes: [512, 1024, 4096]` を同時に設定したプロファイルで 2000×2000 を検証すると、
片方は 2048、もう片方は 1024 を提案し、どちらを適用しても相手の Issue が残る。
また `powerOfTwo` は `maxSize` でクランプした結果が 2 の累乗でなくなる場合がある
(`maxSize: 2000` で 3000 → 2048 → 2000)。
3箇所の `exportResize` が同じ「プロファイルの全制約を満たすサイズ」を提案するよう、
計算を1つの関数に集約する。

## 前提

実装者が知らない、このタスクの外側で既に決まっている事実:

- `Validation/rules/resolution.ts:16-23` (`max` の fix は `Math.min(edge, maxSize)`)、
  `:62-63, 72-76` (`allowed` の fix は allowedSizes 内で切り下げ、無ければ最小値)、
  `Validation/rules/powerOfTwo.ts:25-32` (`roundToPowerOfTwo(edge, rounding)` を
  `maxSize` でクランプ) が現在の3つの計算。
- `isPowerOfTwo` / `roundToPowerOfTwo` は `Validation/rules/powerOfTwo.ts:3-19` にあり、
  この2つのシグネチャと export は変更しない(テストが直接 import している)。
- `Profile.allowedSizes` は「昇順・重複なし」が `parseProfile` で保証されている
  (`Profile/types.ts:40`)。`null` は列挙しない、`[]` は `resolution:allowed` が
  error Issue にする(`resolution.ts:46-60`。この分岐は変えない)。
- 組み込みプロファイル (`Profile/builtins.ts:22-26`) は `maxSize: 2048, minSize: 64,
  allowedSizes: null, requirePowerOfTwo: true, powerOfTwoRounding: 'down'`。
  テストの `profile()` fixture はこれを基にしている(`Validation/tests/fixtures.ts:44`)。
- 既存テストのうち exportResize の値を検証しているもの:
  - `rules.test.ts:13-28`: 4096×32 → max fix `{2048, 32}`(32 は 2 の累乗なので新計算でも同値)
  - `rules.test.ts:30-54`: 3000×3000, rounding 'up' → powerOfTwo fix `{2048, 2048}`
  - `policyRules.test.ts:90-111`: allowedSizes `[256, 512, 1024]`(すべて 2 の累乗)で
    1000×1000 → `{512, 512}`、1024×700 → `{1024, 512}`、100×100 → `{256, 256}`
  これらは新しい計算でも同じ値になるよう仕様を定めている(下の振る舞い表)。
  **既存テストは変更しない**(owns に含めない)。
- Issue の `id` / `title` / `detail` / `label` / `severity` / `blocksExport` / `target` は
  一切変更しない。変わるのは `fixes[0].to` の値だけ。
- `ExportPlan/size.ts` の `resolveExportSize` は overrides が無いときに `maxSize` で
  クランプするだけで、2 の累乗や allowedSizes を考慮しない。これは書き出し時の既定値
  であり、このタスクでは触らない。

## インターフェイス契約

```ts
// Validation/rules/edgeSize.ts
import type { Profile } from '../../Profile/types.ts'

/**
 * value(ドキュメントの1辺)に対して、profile の maxSize / allowedSizes /
 * requirePowerOfTwo をすべて満たす推奨の辺の長さを返す。
 * resolution:max / resolution:allowed / powerOfTwo の exportResize はすべてこれを使う。
 *
 * allowedSizes が非 null かつ非空のとき:
 *   1. requirePowerOfTwo なら 2 の累乗だけに絞る。絞った結果が空なら絞らない
 *   2. maxSize 以下だけに絞る。絞った結果が空なら絞らない
 *   3. value 以下の最大値。無ければ候補の最小値(powerOfTwoRounding は使わない)
 * それ以外:
 *   v = min(value, maxSize)
 *   requirePowerOfTwo でなければ v
 *   p = roundToPowerOfTwo(v, powerOfTwoRounding)
 *   p <= maxSize なら p、超えるなら roundToPowerOfTwo(maxSize, 'down')
 */
export function recommendedEdge(value: number, profile: Profile): number
```

`resolutionRule` / `powerOfTwoRule` の export 名・シグネチャは変更なし。
`isPowerOfTwo` / `roundToPowerOfTwo` も変更なし。

## 振る舞い

### `recommendedEdge`

| value / profile | 期待する結果 |
| --- | --- |
| 4096 / 既定(max 2048, pow2, down) | 2048 |
| 32 / 既定 | 32 |
| 3000 / 既定 + rounding 'up' | 2048 |
| 1800 / 既定 + rounding 'up' | 2048 |
| 1800 / 既定 + rounding 'nearest' | 2048 |
| 1800 / maxSize 2000, pow2, rounding 'up' | 1024(2048 は上限超過なので maxSize を切り下げ) |
| 3000 / maxSize 2000, pow2, rounding 'down' | 1024 |
| 1000 / maxSize 2048, requirePowerOfTwo false | 1000 |
| 3000 / maxSize 2048, requirePowerOfTwo false | 2048 |
| 1000 / allowedSizes [256, 512, 1024], pow2 | 512 |
| 700 / allowedSizes [256, 512, 1024], pow2 | 512 |
| 100 / allowedSizes [256, 512, 1024], pow2 | 256 |
| 2000 / allowedSizes [512, 1000, 1024, 4096], maxSize 4096, pow2 | 1024(1000 は除外) |
| 2000 / allowedSizes [500, 1000, 1500], pow2 | 1500(2 の累乗が無いので絞らない) |
| 2000 / allowedSizes [512, 1024, 4096], maxSize 2048, pow2 | 1024(4096 は上限超過で除外) |
| 5000 / allowedSizes [4096], maxSize 2048, pow2 | 4096(上限で絞ると空なので絞らない) |
| 2000 / allowedSizes [512, 1024, 4096], requirePowerOfTwo false, rounding 'up' | 1024(allowedSizes では rounding を使わない) |

### ルール側

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| 2000×2000、allowedSizes [512, 1024, 4096]、maxSize 4096、pow2、rounding 'nearest' | `resolution:allowed` と `powerOfTwo:-` の両 Issue が出て、両方の fix.to が `{1024, 1024}` で一致する |
| 3000×1000、既定(pow2, down, max 2048) | `resolution:max` の fix.to は `{2048, 512}`、`powerOfTwo:-` の fix.to も `{2048, 512}` |
| 3000×3000、maxSize 2000、pow2 | `powerOfTwo:-` の fix.to は `{1024, 1024}`(2 の累乗でない値を提案しない) |
| 既存テスト(前提に列挙)の期待値 | 変更なしで通る |

## やらないこと

- Issue の文言・ID・severity・blocksExport を変えない。
- 両ルールが同時に出るときに片方を抑制しない(それぞれの理由を別 Issue として残す)。
- `ExportPlan/size.ts` の `resolveExportSize` を変えない。
- `Profile` の検証(`parseProfile`)に「allowedSizes に 2 の累乗が必要」等の制約を足さない。
- 既存テストファイル(`rules.test.ts` / `policyRules.test.ts`)を編集しない。
  新しいテストはすべて `Validation/tests/edgeSize.test.ts` に書く。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストが `Validation/tests/edgeSize.test.ts` にあり、通る
- [ ] Validation_Summary.md のファイル一覧に `rules/edgeSize.ts` を追加し、
      ルール表の `exportResize` の説明を「recommendedEdge による推奨サイズ」に揃えている
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
