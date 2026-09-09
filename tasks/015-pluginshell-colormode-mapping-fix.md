---
id: 015
title: ドキュメントスナップショットのカラーモード/ビット深度マッピング修正
feature: PluginShell
depends_on: []
owns: [PluginShell/uxpDocument.ts, PluginShell/tests/uxpDocument.test.ts, PluginShell/PluginShell_Summary.md]
reads: [AssetModel/types.ts, Validation/rules/documentFormat.ts]
verify: node --test PluginShell/tests/*.test.ts
status: done
---

## 目的
`getDocumentSnapshot()`(`PluginShell/uxpDocument.ts:104-126`)が `document.mode` /
`document.bitsPerChannel` を単純に `String()` / `Number()` しているため、実際の Photoshop が
正しく RGB・8bit に設定されていても `Validation/rules/documentFormat.ts` のチェックが常に
エラー/警告を出してしまう不具合がある。UXP の `document.mode` は `constants.DocumentMode` の
列挙値(文字列化すると `"RGBColorMode"` 等になり `"RGB"` とは一致しない)、
`document.bitsPerChannel` は `constants.BitsPerChannelType` の列挙値(文字列化すると
`"Eight"` 等になり数値 `8` とは一致しない)を返すため。これらを `AssetModel/types.ts` の
`ColorMode` / `8 | 16 | 32` へ正しく変換する。

## 前提
- `AssetModel/types.ts:18-20` で `ColorMode` は
  `'RGB' | 'Grayscale' | 'CMYK' | 'Lab' | 'Indexed' | 'Bitmap' | 'Duotone' | 'Multichannel'` の
  閉じた union として定義されている。`DocumentSnapshot.bitsPerChannel`(同ファイル34行目)は
  `8 | 16 | 32` の閉じた union。
- `Validation/rules/documentFormat.ts:5` は `snapshot.colorMode !== 'RGB'` で、21行目は
  `snapshot.bitsPerChannel !== 8` で判定している。この判定ロジック自体は変更しない。
- `require('photoshop').constants` オブジェクトの正確なキー名(`DocumentMode.RGBColorMode` 等)
  は、このリポジトリ内で検証できていない。そのためキー名を決め打ちにせず、後述のとおり
  「渡された constants オブジェクトを走査して値の一致を探す」実装にすること。
- `getDocumentSnapshot()` は `require('photoshop')` を関数内で呼ぶため UXP 環境でしか実行
  できない(`uxpDocument.ts:105`)。一方、本タスクで追加する変換関数は生値と constants
  オブジェクトを引数で受け取る純粋関数として書けば、`require` を呼ばずに Node の
  `node --test` でユニットテストできる。

## インターフェイス契約

```ts
// PluginShell/uxpDocument.ts に追加(export する)
import type { ColorMode } from '../AssetModel/types.ts'

/**
 * document.mode の生値(文字列 or 数値 enum)を ColorMode へ変換する。
 * documentModeConstants は require('photoshop').constants.DocumentMode 相当のオブジェクト
 * (キー名は既知の DocumentMode 名、値は実行時の enum 値)。未定義でもよい。
 *
 * 変換手順:
 * 1. documentModeConstants が渡されていれば、その entries を走査し、
 *    value === mode となるキーを探す。見つかればそのキー文字列を以後の照合対象にする。
 *    見つからなければ String(mode) を照合対象にする。
 * 2. 照合対象の文字列に対し、大小文字を区別せず、以下の順で部分一致を試す。
 *    最初に一致したものを返す:
 *    'RGB' -> 'RGB'
 *    'CMYK' -> 'CMYK'
 *    'Lab' -> 'Lab'
 *    'Gray' -> 'Grayscale'
 *    'Indexed' -> 'Indexed'
 *    'Bitmap' -> 'Bitmap'
 *    'Duotone' -> 'Duotone'
 *    'Multi' -> 'Multichannel'
 * 3. どれにも一致しなければ、照合対象の文字列をそのまま ColorMode として返す
 *    (型としては `as ColorMode` でキャストしてよい。Validation 側でどの既知値とも
 *    一致しないため結果的にエラー扱いになるが、それは想定内の挙動とする)。
 */
export function mapColorMode(
  mode: unknown,
  documentModeConstants: Record<string, unknown> | undefined,
): ColorMode

/**
 * document.bitsPerChannel の生値(文字列 or 数値 enum)を 8 | 16 | 32 へ変換する。
 * bitsPerChannelConstants は require('photoshop').constants.BitsPerChannelType 相当の
 * オブジェクト。未定義でもよい。
 *
 * 変換手順:
 * 1. Number(bits) が 8, 16, 32 のいずれかであれば、その数値をそのまま返す。
 * 2. bitsPerChannelConstants が渡されていれば、その entries を走査し、
 *    value === bits となるキーを探す。見つかればそのキー文字列を以後の照合対象にする。
 *    見つからなければ String(bits) を照合対象にする。
 * 3. 照合対象の文字列に対し、大小文字を区別せず、以下の順で部分一致を試す。
 *    最初に一致したものを返す:
 *    'Sixteen' or '16' -> 16
 *    'ThirtyTwo' or '32' -> 32
 *    'One' -> 8  (※ 1bit(Bitmapモード)は 8/16/32 の型を満たせないため 8 にフォールバックする)
 * 4. どれにも一致しなければ 8 を返す(デフォルトフォールバック)。
 */
export function mapBitsPerChannel(
  bits: unknown,
  bitsPerChannelConstants: Record<string, unknown> | undefined,
): 8 | 16 | 32
```

`getDocumentSnapshot()` 内(`uxpDocument.ts:121-122`)の代入を、これらの関数呼び出しに置き換える:

```ts
bitsPerChannel: mapBitsPerChannel(document.bitsPerChannel, constants?.BitsPerChannelType),
colorMode: mapColorMode(document.mode ?? document.colorMode, constants?.DocumentMode),
```

## 振る舞い

| 入力 | 期待する結果 |
| --- | --- |
| `mapColorMode('RGBColorMode', undefined)` | `'RGB'` |
| `mapColorMode('CMYKColorMode', undefined)` | `'CMYK'` |
| `mapColorMode('rgbcolormode', undefined)`(小文字) | `'RGB'` |
| `mapColorMode('GrayscaleMode', undefined)` | `'Grayscale'` |
| `mapColorMode('IndexedColorMode', undefined)` | `'Indexed'` |
| `mapColorMode('Bitmap', undefined)` | `'Bitmap'` |
| `mapColorMode('DuotoneMode', undefined)` | `'Duotone'` |
| `mapColorMode('MultiChannelMode', undefined)` | `'Multichannel'` |
| `mapColorMode(1, { RGBColorMode: 1, CMYKColorMode: 2 })`(数値 enum を constants で照合) | `'RGB'` |
| `mapColorMode('Unknown', undefined)`(どれにも一致しない) | `'Unknown'`(`as ColorMode` キャスト値) |
| `mapBitsPerChannel(8, undefined)` | `8` |
| `mapBitsPerChannel(16, undefined)` | `16` |
| `mapBitsPerChannel('Eight', undefined)` | `8` |
| `mapBitsPerChannel('Sixteen', undefined)` | `16` |
| `mapBitsPerChannel('ThirtyTwo', undefined)` | `32` |
| `mapBitsPerChannel(2, { Sixteen: 2, ThirtyTwo: 4 })`(数値 enum を constants で照合) | `16` |
| `mapBitsPerChannel('One', undefined)` | `8` |
| `mapBitsPerChannel(undefined, undefined)` | `8` |

## やらないこと
- `Validation/rules/documentFormat.ts` の判定ロジック自体の変更は行わない(判定対象の値を
  正しくするのが本タスクの範囲)。
- `document.mode` / `document.bitsPerChannel` 以外のフィールド(`document.channels` 等)の
  マッピング見直しは行わない。
- UXP 実機での動作確認は行わない(実行不可能な環境のため)。`PluginShell_Summary.md` の
  「実機でしか確認できない事項」に、本修正で使った `DocumentMode` / `BitsPerChannelType` の
  想定キー名が実機の実際の値と一致するかは未検証である旨を追記すること。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで `mapColorMode` / `mapBitsPerChannel` が実装され、
      `export` されている
- [ ] `getDocumentSnapshot()` がこれらの関数を使うように変更されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] PluginShell_Summary.md が更新されている(上記「やらないこと」の追記を含む)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
