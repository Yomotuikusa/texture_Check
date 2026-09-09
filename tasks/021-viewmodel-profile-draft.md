---
id: 021
title: プロファイル編集の下書き状態と編集リデューサを ViewModel に追加する
feature: ViewModel
depends_on: [018]
owns: [ViewModel/types.ts, ViewModel/settings.ts, ViewModel/profileDraft.ts, ViewModel/packingDraft.ts, ViewModel/index.ts, ViewModel/tests/fixtures.ts, ViewModel/tests/settings.test.ts, ViewModel/tests/profileDraft.test.ts, ViewModel/ViewModel_Summary.md]
reads: [Profile/types.ts, Profile/normalize.ts, Profile/validate.ts, ViewModel/format.ts]
verify: node --test ViewModel/tests/*.test.ts
status: done
---

## 目的

ユーザーがプロファイルを編集するための「下書き(draft)」を AppState に持たせ、
フォームからの1項目の変更を draft に適用する純粋関数(リデューサ)を提供する。
編集フォームの表示(022)と PanelUI(025)、結線(027)はこのリデューサを前提にする。

## 前提

- `AppState` は `ViewModel/types.ts:9`。`availableProfiles` は
  `{ id: string; displayName: string }[]`。
- Profile の新フィールドと `ruleSeverity` は 018 で定義済み(`Profile/types.ts`)。
- `Profile/normalize.ts` の `normalizeMapName(name: string): string` は
  マップ別名の照合キーを正規化する。`mapAliases` のキーは正規化済みでなければ
  `parseProfile` がエラーにする(`Profile/checks.ts` の `mapAliases key X is not normalized`)。
- `ViewModel/settings.ts:32` の `buildSettingsView` は `enabledRules` を参照している。
  `ViewModel/tests/settings.test.ts:38` も boolean 前提。両方を追随修正する。
- フォームの入力値はすべて **文字列** で届く(`<input>` / `<select>` の value)。
  チェックボックスは `'on'` / `'off'` の2値で届く(PanelUI 側 025 の契約)。
- 数値の妥当性は最終的に `parseProfile`(保存時、027)が検査する。ただし draft は
  `Profile` 型なので、数値に変換できない文字列を入れることはできない。そのため
  リデューサは「変換できない入力は draft を変えずにエラー文字列を返す」方針をとる。

## インターフェイス契約

`ViewModel/types.ts`(追加・変更部分のみ):

```ts
export interface AppState {
  activeTab: TabId
  profile: Profile
  /** builtin が true の項目は編集・削除できない */
  availableProfiles: { id: string; displayName: string; builtin: boolean }[]
  snapshot: DocumentSnapshot | null
  textureSet: TextureSet | null
  validation: ValidationResult | null
  plan: ExportPlan | null
  overrides: ExportOverrides
  expandedIssueIds: string[]
  exportRootLabel: string | null
  busy: { label: string; done: number; total: number } | null
  lastExport: { ok: number; failed: number; files: string[] } | null
  /** 編集中の下書き。null なら閲覧モード */
  draft: Profile | null
  /** 複製して編集を始めた場合は null。既存ユーザープロファイルの編集なら元の id */
  draftOriginalId: string | null
  /** 直近の編集操作・保存試行で出たエラー。編集操作のたびに置き換える */
  draftErrors: string[]
}

export interface RuleToggleVM { ruleId: RuleId; label: string; severity: RuleSeverity; enabled: boolean }

export interface SettingsViewModel {
  profileOptions: { id: string; displayName: string; selected: boolean }[]
  /** 選択中のプロファイルがユーザー定義なら true(編集・削除ボタンの活性) */
  currentIsUser: boolean
  /** draft !== null のとき true。PanelUI は true なら閲覧用セクションの代わりに編集フォームを出す */
  editing: boolean
  ruleToggles: RuleToggleVM[]
  maxSizeLine: string
  /** 例: '許可: 256 / 512 / 1024' または '許可: 制限なし' */
  allowedSizesLine: string
  powerOfTwoLine: string
  /** 例: '正方形: 必須' / '正方形: 任意' */
  squareLine: string
  /** 例: 'ビット深度: 8 bit' */
  bitDepthLine: string
  normalFormatLine: string
  /** 例: '出力形式: PNG' / '出力形式: JPEG (品質 90)' */
  exportFormatLine: string
  /** 例: '既存ファイル: 上書き' / '既存ファイル: スキップ' */
  overwriteLine: string
  destinationLine: string
  packingSummaryLines: string[]
}
```

`ViewModel/profileDraft.ts`(新規):

```ts
import type { Profile } from '../Profile/types.ts'

/**
 * フォームの1項目の識別子。ドット区切りの文字列。
 *   スカラー: 'id' 'displayName' 'maxSize' 'minSize' 'allowedSizes' 'requirePowerOfTwo'
 *             'powerOfTwoRounding' 'requireSquare' 'bitsPerChannel' 'normalFormat'
 *             'naming.assetPattern' 'export.format' 'export.jpegQuality'
 *             'export.relativePath' 'export.overwritePolicy'
 *   マップ:   'maps.<MapKind>'                値 'required' | 'optional' | 'ignored'
 *   ルール:   'ruleSeverity.<RuleId>'          値 'error' | 'warning' | 'off'
 *   出力:     'naming.textureNames.<outputKey>' 'export.colorSpace.<outputKey>' 'alphaPolicy.<outputKey>'
 *   別名:     'mapAliases.add'                 値 = 追加する別名(正規化前でよい)。MapKind は 'BaseColor' で仮置き
 *             'mapAliases.remove.<key>'        値は無視
 *             'mapAliases.set.<key>'           値 = MapKind
 *   パッキング: 'packing.<index>.<r|g|b|a>.kind'     値 'map' | 'constant' | 'none'(none は a のみ)
 *               'packing.<index>.<r|g|b|a>.map'      値 MapKind
 *               'packing.<index>.<r|g|b|a>.extract'  値 'luminance' | 'red'
 *               'packing.<index>.<r|g|b|a>.invert'   値 'on' | 'off'
 *               'packing.<index>.<r|g|b|a>.fallback' 値 0〜255 の整数文字列
 *               'packing.<index>.<r|g|b|a>.value'    値 0〜255 の整数文字列(constant のとき)
 */
export type DraftField = string

export interface DraftEditResult {
  draft: Profile
  /** 変換できない入力など。null なら適用済み */
  error: string | null
}

/** draft を変更せず、新しい Profile を返す。未知の field は error を返し draft は同一内容 */
export function applyDraftEdit(draft: Profile, field: DraftField, value: string): DraftEditResult
```

`ViewModel/packingDraft.ts`(新規。`applyDraftEdit` は `packing.` で始まる field をここへ委譲する):

```ts
/** field は 'packing.' を除いた残り(例 '0.r.map')。戻り値の意味は applyDraftEdit と同じ */
export function applyPackingEdit(draft: Profile, rest: string, value: string): DraftEditResult
```

変換規則:
- 整数項目(`maxSize` `minSize` `export.jpegQuality` `fallback` `value`): `/^-?\d+$/` に
  一致しなければ error `<field> must be an integer`。範囲検査はしない(保存時の parseProfile に任せる)。
- `allowedSizes`: 空文字または空白のみ → `null`。それ以外はカンマ区切りで各要素を
  trim して整数に変換し、1つでも整数でなければ error `allowedSizes must be a comma-separated list of integers`。
  並び順はそのまま(昇順検査は parseProfile に任せる)。
- 真偽項目(`requirePowerOfTwo` `requireSquare` `invert`): `'on'` → true、`'off'` → false、
  それ以外は error `<field> must be on or off`。
- 列挙項目(`powerOfTwoRounding` `bitsPerChannel` `normalFormat` `export.format`
  `export.overwritePolicy` `maps.*` `ruleSeverity.*` `export.colorSpace.*` `alphaPolicy.*`
  `kind` `map` `extract`): 許容値以外は error `<field> has an invalid value <value>`。
  `bitsPerChannel` は `'8'` / `'16'` を数値に変換する。
- `maps.<MapKind>`: `required` → requiredMaps に追加し optionalMaps から除去、
  `optional` → その逆、`ignored` → 両方から除去。配列内の順序は
  `Profile/checks.ts` の `MAP_KINDS` の順(BaseColor, Normal, Roughness, Metallic, AO, Emissive, Opacity)に正規化する。
- `mapAliases.add`: `normalizeMapName(value)` をキーにする。空文字に正規化される場合は
  error `alias must not be empty`。既に存在するキーなら error `alias <key> already exists`。
- `mapAliases.remove.<key>`: 存在しないキーなら error `alias <key> does not exist`。
- `packing.<index>...`: index が範囲外なら error `packing index <index> is out of range`。
  `kind` を `map` に切り替えたとき、以前 constant だったなら
  `{ kind: 'map', map: 'BaseColor', extract: 'luminance', invert: false, fallback: 0 }` で初期化する。
  `constant` に切り替えたときは `{ kind: 'constant', value: 0 }`。`none` は a のみ有効で `null` にする。
  r/g/b に `none` を指定したら error `channel <r|g|b> cannot be none`。
  `map` / `extract` / `invert` / `fallback` は現在の kind が `map` でなければ
  error `channel <ch> is not a map source`。`value` は kind が `constant` でなければ
  error `channel <ch> is not a constant source`。
- 出力ごとの項目(`naming.textureNames.<k>` 等)は `<k>` が `draft.outputs` に無ければ
  error `unknown output <k>`。
- `id` / `displayName` / `naming.assetPattern` / `export.relativePath`: 文字列をそのまま入れる
  (空文字も入れる。妥当性は parseProfile に任せる)。

`ViewModel/settings.ts`(シグネチャ変更なし):

```ts
export function buildSettingsView(state: AppState): SettingsViewModel
```

- `ruleToggles[].enabled` は `severity !== 'off'`。
- `currentIsUser` は `availableProfiles` で `id === profile.id` の項目の `builtin === false`。
  該当項目が無ければ false。
- `editing` は `state.draft !== null`。

`ViewModel/tests/fixtures.ts` の `state()` は `draft: null, draftOriginalId: null, draftErrors: []`
と `availableProfiles` 各項目に `builtin: true` を持つ。

## 振る舞い

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `applyDraftEdit(d, 'maxSize', '4096')` | 返り値の draft.maxSize === 4096、error null、入力 d は変更されない |
| `'maxSize', '4k'` | error に `maxSize must be an integer`、draft は d と deepEqual |
| `'allowedSizes', ''` および `'  '` | allowedSizes === null |
| `'allowedSizes', '256, 512,1024'` | allowedSizes deepEqual [256, 512, 1024] |
| `'allowedSizes', '256,abc'` | error、draft 不変 |
| `'requireSquare', 'on'` / `'off'` | true / false |
| `'requireSquare', 'yes'` | error `requireSquare must be on or off` |
| `'bitsPerChannel', '16'` | bitsPerChannel === 16(数値) |
| `'bitsPerChannel', '32'` | error |
| `'export.format', 'jpeg'` | export.format === 'jpeg'、他の export フィールドは不変 |
| `'export.jpegQuality', '75'` | export.jpegQuality === 75 |
| `'export.overwritePolicy', 'skip'` | 反映 |
| `'maps.Emissive', 'required'`(既定では optional) | requiredMaps に Emissive が入り optionalMaps から消える。requiredMaps の順序は MAP_KINDS 順 |
| `'maps.Normal', 'ignored'` | requiredMaps と optionalMaps の両方に Normal が無い |
| `'maps.Normal', 'both'` | error |
| `'ruleSeverity.resolution', 'warning'` | ruleSeverity.resolution === 'warning'、他ルール不変 |
| `'naming.textureNames.BaseColor', '{Asset}_D'` | 反映 |
| `'naming.textureNames.Nope', 'x'` | error `unknown output Nope` |
| `'export.colorSpace.Normal', 'sRGB'` | 反映 |
| `'alphaPolicy.ORM', 'required'` | 反映 |
| `'mapAliases.add', 'Diffuse Map'` | `normalizeMapName('Diffuse Map')` をキーに `'BaseColor'` が入る |
| `'mapAliases.add', '<既存キー>'` | error `alias ... already exists` |
| `'mapAliases.set.<key>', 'Roughness'` | そのキーの値が Roughness に |
| `'mapAliases.remove.<key>', ''` | キーが消える |
| `'mapAliases.remove.nope', ''` | error |
| `'packing.0.r.map', 'Metallic'` | packing[0].r.map === 'Metallic'、他チャンネル不変 |
| `'packing.0.r.invert', 'on'` | invert true |
| `'packing.0.r.fallback', '300'` | fallback === 300(範囲検査は保存時) |
| `'packing.0.b.kind', 'constant'` | packing[0].b deepEqual { kind: 'constant', value: 0 } |
| `'packing.0.b.value', '128'`(b が constant) | value === 128 |
| `'packing.0.b.map', 'AO'`(b が constant) | error `channel b is not a map source` |
| `'packing.0.a.kind', 'none'`(既定 UE5 の a は null) | a === null、error null |
| `'packing.0.a.kind', 'map'` | a deepEqual { kind:'map', map:'BaseColor', extract:'luminance', invert:false, fallback:0 } |
| `'packing.0.r.kind', 'none'` | error `channel r cannot be none` |
| `'packing.5.r.map', 'AO'` | error `packing index 5 is out of range` |
| `'nonsense', 'x'` | error、draft 不変 |
| `buildSettingsView` で全ルール 'error' | ruleToggles の enabled が全て true、severity 'error' |
| `ruleSeverity.powerOfTwo: 'off'` | その項目だけ enabled false |
| `allowedSizes: null` | allowedSizesLine が `許可: 制限なし` |
| `allowedSizes: [256, 512]` | allowedSizesLine が `許可: 256 / 512` |
| `requireSquare: true` | squareLine に `必須` |
| `bitsPerChannel: 16` | bitDepthLine に `16` |
| `export.format: 'jpeg', jpegQuality: 80` | exportFormatLine が `出力形式: JPEG (品質 80)` |
| `export.format: 'png'` | exportFormatLine が `出力形式: PNG`(品質を含まない) |
| `overwritePolicy: 'skip'` | overwriteLine に `スキップ` |
| `availableProfiles` に `{ id: profile.id, builtin: false }` | currentIsUser true |
| `draft` が非 null | editing true |

## やらないこと

- 編集フォームのビューモデル(`ProfileEditViewModel`)は作らない(022)。
- 保存時の `parseProfile` 呼び出しや永続化は行わない(024 / 027)。
- 出力(`outputs`)やレシピ(`packing`)の追加・削除は扱わない。既存項目の編集のみ。
- `ViewModel/check.ts` / `export.ts` / `format.ts` を変更しない。
- PanelUI / PluginShell を変更しない。

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る(リデューサは `profileDraft.test.ts`、表示は `settings.test.ts`)
- [ ] ViewModel_Summary.md を更新している(DraftField の一覧と変換規則を記載)
- [ ] すべてのファイルが300行以内
- [ ] verify: に書いたコマンドが成功する
