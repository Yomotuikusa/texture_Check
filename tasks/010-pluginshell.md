---
id: 010
title: UXP プラグイン本体(manifest・UXPアダプタ・状態遷移・ビルド)
feature: PluginShell
depends_on: [007, 009]
owns: [PluginShell/manifest.json, PluginShell/index.html, PluginShell/state.ts, PluginShell/actions.ts, PluginShell/main.ts, PluginShell/uxpPort.ts, PluginShell/uxpDocument.ts, PluginShell/uxpFiles.ts, PluginShell/uxpStorage.ts, PluginShell/png.ts, PluginShell/manifestCheck.ts, PluginShell/build.mjs, PluginShell/tests/manifest.test.ts, PluginShell/tests/build.test.ts, PluginShell/tests/state.test.ts, PluginShell/tests/png.test.ts, PluginShell/tests/actions.test.ts, PluginShell/PluginShell_Summary.md]
reads: [Profile/Profile_Summary.md, Profile/types.ts, Profile/index.ts, AssetModel/AssetModel_Summary.md, AssetModel/types.ts, AssetModel/index.ts, Validation/Validation_Summary.md, Validation/types.ts, Validation/index.ts, ExportPlan/ExportPlan_Summary.md, ExportPlan/types.ts, ExportPlan/index.ts, Packing/Packing_Summary.md, Packing/types.ts, Packing/index.ts, PhotoshopPort/PhotoshopPort_Summary.md, PhotoshopPort/port.ts, PhotoshopPort/fake.ts, PhotoshopPort/fixes.ts, PhotoshopPort/export.ts, PhotoshopPort/index.ts, ViewModel/ViewModel_Summary.md, ViewModel/types.ts, ViewModel/index.ts, PanelUI/PanelUI_Summary.md, PanelUI/actions.ts, PanelUI/index.ts]
verify: node --test PluginShell/tests/*.test.ts
status: done
---

## 目的
ここまでの純粋ロジックを UXP プラグインとして起動できる形にまとめる。
Photoshop に実際に触れるコードはこのタスクだけが持つ。
**実機での動作確認は人間が行う**ため、このタスクでは「実機なしで機械判定できること」
(manifest の妥当性・ビルドが通ること・状態遷移の正しさ・PNG バイト列の正しさ・
アクション実行の分岐)をすべてテストで固める。

## 前提
- 言語・テスト・依存の方針は Profile/Profile_Summary.md と同じ。
  ESM、相対 import に `.ts` 拡張子、`node:test` のみ、**npm 依存を追加しない**、
  `enum` / `namespace` を使わない
- Photoshop は UXP プラグインを CommonJS の `require()` で動かす。
  **`photoshop` / `uxp` を ESM の `import` 文で読んではならない**。
  必ず関数の中で `const { app } = require('photoshop')` の形で遅延取得する。
  静的 import すると Node 上のビルド検査が読み込めなくなり、verify が落ちる
- `PhotoshopPort` の契約は PhotoshopPort/port.ts:5-29。
  `applyFixes(port, fixes, base, {allowDestructive})` は PhotoshopPort/fixes.ts:45、
  `runExport(port, plan, onProgress?)` は PhotoshopPort/export.ts:60。
  テスト用の `FakePhotoshop` は PhotoshopPort/fake.ts:13
  (`calls` / `written` / `mutations` を記録し、`FakeConfig.failOn` に
  メソッド名を入れるとそのメソッドが投げる)
- `AppState` の定義は ViewModel/types.ts:9-22
- `PanelAction` の 10 種類は PanelUI/actions.ts:4-14。
  `renderPanel(vm)` は HTML 文字列を返し、`PANEL_CSS` は `<style>` の中身。
  `parseAction(raw)` / `serializeAction(a)` は PanelUI/index.ts
- `RgbaImage` / `SourceImage` の定義は Packing/types.ts:9,16
- 元仕様書は Export 先を絶対パスで持っていたが、**UXP は OS サンドボックス下にあり
  任意の絶対パスへ書き込めない**。ユーザーがフォルダピッカーで選んだエントリに
  persistent token を発行して保存し、以後はそのルートからの相対パスで解決する。
  トークンは永続を保証されず(ファイル移動・権限変更で失効)、失効時は
  使用時にエラーになるため、**再選択を促す経路を必ず用意すること**
- ドキュメントを変更する Photoshop 操作は `require('photoshop').core.executeAsModal()` の
  中で行う必要がある

### UXP API の確定事項(過去の実装で誤りが確認済み。この通りに実装すること)

以下は前回の実行でレビュー指摘を受けて確定した事実である。**推測で別の API を使わないこと**。

| 項目 | 確定事項 |
| --- | --- |
| レイヤ階層 | トップレベルは `document.layers`。`document.layerSets` は使わない。グループかどうかは `layer.kind` で判定する |
| 未保存判定 | `document.saved` は「最後の変更以降に保存済みか」であり未保存判定には使えない。**`document.path` の有無**で判定し、`saved` の値にかかわらず既存パスは保持する |
| パス→エントリ | `document.path` はネイティブパス。`getEntryWithUrl()` は `file:` 形式の URL を要求するため変換が必要 |
| 更新時刻 | `Entry` から直接は取れない。`(await entry.getMetadata()).dateModified.getTime()` を使う |
| ピクセル取得 | `imaging.getPixels` の `applyAlpha: true` は白背景でマットする指定でアルファを失う。透明を保持するため `applyAlpha: false` を使い、戻り値の `components` を実際の値で扱う |
| ImageData の解放 | `imaging.getPixels` / `createImageDataFromBuffer` が返した `PhotoshopImageData` は、成功時・例外時の双方で `finally` から `dispose()` を呼ぶ |
| PNG エンコード | **`imaging.encodeImageData` は PNG エンコーダではなく JPEG を返す。PNG 生成に使ってはならない**。後述の `png.ts` を自前で持つ |
| チャンネル判定 | コンポーネントチャンネル(RGB/Red/Green/Blue)の除外を名前文字列で行わない。名前はローカライズされる。`channel.kind` / `type` で判定する |
| アラート | `core.showAlert` は `{ message }` オブジェクトを取る**通知**であり、戻り値で可否を返さない。確認ダイアログには使えない |
| イベント購読 | `app.eventNotifier` は存在しない。購読は `require('photoshop').action.addNotificationListener` を使う |

## ファイル構成と責務

**1ファイル1責務とする。300行に近づいたら、行数ではなく責務の境界で分割する。
分割先は下表に挙がっているファイルだけを使い、それ以外の新規ファイルを作らない。**

| ファイル | 責務 | Photoshop/UXP に触れるか | DOM に触れるか |
| --- | --- | --- | --- |
| `manifestCheck.ts` | manifest の検証 | いいえ | いいえ |
| `png.ts` | RGBA → PNG バイト列のエンコード | いいえ | いいえ |
| `state.ts` | `AppState` の遷移 | いいえ | いいえ |
| `actions.ts` | `PanelAction` 1件の実行と次状態の決定 | いいえ(`ActionContext` 越し) | いいえ |
| `uxpDocument.ts` | ドキュメント / レイヤ / チャンネル / ピクセルの読み取りと変更 | はい | いいえ |
| `uxpFiles.ts` | export root 配下のファイル列挙と書き込み | はい | いいえ |
| `uxpStorage.ts` | export root の persistent token 管理とフォルダ解決 | はい | いいえ |
| `uxpPort.ts` | 上の3つと `png.ts` を `PhotoshopPort` に束ねる**組み立てだけ** | はい(委譲のみ) | いいえ |
| `main.ts` | 起動・描画・イベント委譲・ダイアログ・購読の**結線だけ** | はい(ダイアログ/購読) | はい |
| `build.mjs` | ビルド | いいえ | いいえ |

`uxpPort.ts` と `main.ts` にロジックを書かないこと。**この2つに分岐が増えていたら
責務が漏れている**ので、`actions.ts` / `uxpDocument.ts` / `uxpFiles.ts` へ移す。

### export root のエラー契約(ファイル系メソッドが投げる Error)

`uxpFiles.ts` は次の2種類の Error を投げる。**メッセージの接頭辞は判定に使うため
この文字列で固定する**。

| 状況 | 投げる Error |
| --- | --- |
| export root が未選択(`root === null`) | `new Error('ExportRootMissing: <詳細>')` |
| persistent token が失効している / エントリを解決できない | `new Error('ExportRootExpired: <詳細>')` |

`actions.ts` は、捕捉したエラーおよび `ExportOutcome.error`
(PhotoshopPort/export.ts:9-13)の文字列が `'ExportRootExpired'` で始まるかどうかで
失効を判定する。

## インターフェイス契約

```ts
// PluginShell/state.ts — Photoshop に触れない純粋な状態遷移
export function initialState(
  profile: Profile,
  availableProfiles: { id: string; displayName: string }[],
): AppState

export function withSnapshot(
  state: AppState,
  snapshot: DocumentSnapshot | null,
  textureSet: TextureSet | null,
): AppState

export function withValidation(state: AppState, validation: ValidationResult): AppState
export function withPlan(state: AppState, plan: ExportPlan): AppState
export function withOverrides(state: AppState, overrides: ExportOverrides): AppState
export function withTab(state: AppState, tab: TabId): AppState
export function withToggledIssue(state: AppState, issueId: string): AppState
export function withBusy(state: AppState, busy: AppState['busy']): AppState
export function withExportRoot(state: AppState, label: string | null): AppState
export function withLastExport(state: AppState, last: AppState['lastExport']): AppState
export function withProfile(state: AppState, profile: Profile): AppState
export function withToggledRule(state: AppState, ruleId: RuleId): AppState
```

```ts
// PluginShell/png.ts — Photoshop に触れない純粋な PNG エンコーダ。
// npm 依存も UXP API も使わない。Node 上で単体テストできること。
import type { RgbaImage } from '../Packing/types.ts'

/** RGBA 8bit 画像を PNG バイト列にエンコードする。可逆であること。 */
export function encodeRgbaPng(image: RgbaImage, embedProfile: boolean): Uint8Array
```

```ts
// PluginShell/actions.ts — PanelAction 1件の実行。DOM と UXP API に直接触れない。
import type { PanelAction } from '../PanelUI/index.ts'
import type { PhotoshopPort } from '../PhotoshopPort/index.ts'
import type { AppState } from '../ViewModel/index.ts'
import type { Profile } from '../Profile/types.ts'

export interface ActionContext {
  port: PhotoshopPort
  /** 破壊的 Fix の実行前に承認を取る。false なら実行しない。 */
  confirmDestructive: (message: string) => Promise<boolean>
  /** ユーザーにエラー等を表示する。 */
  notify: (message: string) => void
  /** フォルダピッカーを出し、選ばれたルートのラベルを返す。キャンセルは null。 */
  pickExportRoot: () => Promise<string | null>
  /** persistent token の失効を検出したときに呼ぶ(main.ts 側が root を捨てる)。 */
  clearExportRoot: () => void
  /** 長い処理の途中経過。呼ばれるたびに main.ts が再描画する。 */
  reportProgress: (busy: AppState['busy']) => void
  /** 組み込み Profile を id から引く。無ければ null。 */
  profileById: (profileId: string) => Profile | null
}

/** アクションを実行して次の AppState を返す。引数の state は変更しない。 */
export function applyAction(
  state: AppState,
  action: PanelAction,
  ctx: ActionContext,
): Promise<AppState>
```

```ts
// PluginShell/manifestCheck.ts
export interface ManifestProblem { field: string; message: string }
/** manifest.json の内容を検証する。問題なしなら空配列。 */
export function checkManifest(manifest: unknown): ManifestProblem[]
```

```ts
// PluginShell/uxpStorage.ts — export root の token 管理
export interface ExportRoot { label: string; token: string }
/** 保存済みトークンからルートを復元する。無い/失効しているなら null。 */
export function loadExportRoot(): Promise<ExportRoot | null>
/** フォルダピッカーを出してルートを選ばせ、persistent token を保存する。
 *  ユーザーがキャンセルしたら null。 */
export function chooseExportRoot(): Promise<ExportRoot | null>
/** ルート配下の相対パスに対応する UXP のフォルダエントリを返す(必要なら作る)。
 *  トークンが失効していたら Error('ExportRootExpired: ...') を投げる。 */
export function resolveFolder(root: ExportRoot, relativeDir: string): Promise<unknown>
```

```ts
// PluginShell/uxpDocument.ts — Photoshop ドキュメントの読み書き。ファイル I/O を含まない。
export function getDocumentSnapshot(): Promise<DocumentSnapshot | null>
export function readGroupPixels(
  groupId: number,
  targetSize: { width: number; height: number },
): Promise<SourceImage>
export function renameLayerGroup(groupId: number, to: string): Promise<void>
export function deleteAlphaChannel(channelName: string): Promise<void>
export function flipGreenChannel(groupId: number): Promise<void>
```

```ts
// PluginShell/uxpFiles.ts — export root 配下のファイル入出力。
// root が null なら ExportRootMissing、token 失効なら ExportRootExpired を投げる。
import type { ExportRoot } from './uxpStorage.ts'
export function listExisting(
  root: ExportRoot | null,
  relativeDir: string,
): Promise<ExistingFileInfo[]>
export function writeFile(
  root: ExportRoot | null,
  relativePath: string,
  bytes: Uint8Array,
): Promise<void>
```

```ts
// PluginShell/uxpPort.ts — 組み立てだけ。ロジックを書かない。
// 各メソッドは uxpDocument / uxpFiles / png へ委譲する。
// encodePng は encodeRgbaPng を呼ぶだけで UXP API を使わない。
export function createUxpPort(getRoot: () => ExportRoot | null): PhotoshopPort
```

```ts
// PluginShell/build.mjs — 依存ゼロのビルド。node PluginShell/build.mjs [outDir]
// 既定の outDir は 'dist'。
```

`PluginShell/main.ts` はエントリ。`index.html` から読み込まれ、
初期化・描画・`data-action` のイベント委譲・ダイアログ・購読だけを行う。
アクションの中身は `applyAction` に渡し、**main.ts では分岐しない**。

## 振る舞い

### manifest.json(この内容で作成する)

```json
{
  "manifestVersion": 5,
  "id": "com.gametexture.assistant",
  "name": "Game Texture Assistant",
  "version": "0.1.0",
  "main": "index.html",
  "host": [{ "app": "PS", "minVersion": "24.0.0" }],
  "entrypoints": [
    {
      "type": "panel",
      "id": "gtaPanel",
      "label": { "default": "Game Texture Assistant" },
      "minimumSize": { "width": 260, "height": 400 },
      "maximumSize": { "width": 800, "height": 2400 },
      "preferredDockedSize": { "width": 320, "height": 640 },
      "preferredFloatingSize": { "width": 360, "height": 720 }
    }
  ],
  "requiredPermissions": {
    "localFileSystem": "request"
  }
}
```

### checkManifest

| 状況 | 期待する結果 |
| --- | --- |
| 上記の manifest.json をそのまま渡す | `[]` |
| `manifestVersion` が 5 でない | 該当 field の problem |
| `id` が空 / 文字列でない | 該当 field の problem |
| `main` が `'index.html'` でない | 該当 field の problem |
| `host` が空配列 | 該当 field の problem |
| `host[0].app` が `'PS'` でない | 該当 field の problem |
| `host[0].minVersion` が無い | 該当 field の problem |
| `entrypoints` に `type:'panel'` が無い | 該当 field の problem |
| panel に `id` が無い | 該当 field の problem |
| `requiredPermissions.localFileSystem` が `'plugin'`/`'request'`/`'fullAccess'` 以外 | 該当 field の problem |
| オブジェクトでない入力 | problem が1件以上 |

`PluginShell/tests/manifest.test.ts` は **実ファイル `PluginShell/manifest.json` を
読み込んで `checkManifest` に通し、`[]` であること**を検証する。

### png.ts(PNG の生成方式はこれで確定。他の方式を検討しない)

`PhotoshopPort.encodePng` (PhotoshopPort/port.ts:16) が返す PNG バイト列は、
**依存ゼロの自前エンコーダで生成する**。UXP の `imaging.encodeImageData` は JPEG を
返すため使わない。一時ドキュメントの `saveAs.png` も使わない(実機でしか検証できず、
verify で担保できないため)。

出力フォーマットは次のとおり。圧縮率は要件ではないので **zlib の非圧縮 stored ブロック
(BTYPE=00)で構わない**。Deflate の実装は不要。

| 要素 | 仕様 |
| --- | --- |
| シグネチャ | `137 80 78 71 13 10 26 10` |
| IHDR | 幅・高さ、bit depth 8、color type 6 (RGBA)、compression 0、filter 0、interlace 0 |
| sRGB チャンク | `embedProfile === true` のときだけ出力し、中身は `[0]` (perceptual)。false のときは出力しない |
| IDAT | 各行の先頭に filter type `0` を付けた生 RGBA を、zlib(0x78 0x01 + stored ブロック + adler32)で包んだもの |
| IEND | 空 |
| 各チャンク | `長さ(4) + type(4) + data + CRC32(type+data)(4)` |

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| 2x1 の RGBA、`embedProfile: true` | 先頭 8 バイトが PNG シグネチャ。`sRGB` チャンクの中身が `[0]`。IDAT を `node:zlib` の `inflateSync` で展開すると `[0, ...元ピクセル]` に一致する |
| 1x1 の RGBA、`embedProfile: false` | `sRGB` チャンクを含まない |
| 複数行の画像 | 展開結果が行ごとに `0` + その行の RGBA になる(可逆であること) |
| 65535 バイトを超える IDAT 元データ | stored ブロックが複数に分かれても `inflateSync` が成功し、可逆であること |

`PluginShell/tests/png.test.ts` は **`node:zlib` の `inflateSync` で IDAT を展開して
元ピクセルと一致することを検証する**(チャンク境界を自前で走査してよい)。

### state.ts

`initialState` は `activeTab:'check'`、`snapshot`/`textureSet`/`validation`/`plan`/
`lastExport`/`busy`/`exportRootLabel` がすべて null、`overrides` が `NO_OVERRIDES`、
`expandedIssueIds` が空配列。

| 操作 | 期待する結果 |
| --- | --- |
| `withSnapshot(s, snap, ts)` | snapshot/textureSet が入り、`validation`・`plan`・`lastExport` が null に戻る |
| `withSnapshot(s, null, null)` | すべて null。`overrides` も `NO_OVERRIDES` に戻る |
| `withValidation` | validation が入り、`plan` は null に戻る |
| `withPlan` | plan が入る。他は変わらない |
| `withTab(s, 'export')` | activeTab が `'export'` |
| `withToggledIssue(s, 'a')` を1回 | `expandedIssueIds` に `'a'` |
| 同じ id で2回 | `expandedIssueIds` から消える |
| `withToggledRule(s, 'powerOfTwo')` | `profile.enabledRules.powerOfTwo` が反転し、`validation` と `plan` が null に戻る |
| `withProfile` | profile が差し替わり、`validation` と `plan` と `overrides` が初期化される |
| `withOverrides` | overrides が入り、`plan` は null に戻る |
| 全操作 | 引数の `state` を変更しない(新しいオブジェクトを返す) |

### actions.ts

`applyAction` は `PanelAction` の 10 種類すべてを扱う。状態だけで完結するものは
`state.ts` の関数へ委譲し、Photoshop が要るものは `ctx.port` を使う。

- `validate` は **`ctx.port.getDocumentSnapshot()` で取り直してから**
  `resolveTextureSet` → `validate` → `buildExportPlan` を行う
- 破壊的 Fix は `ctx.confirmDestructive` が `true` を返したときだけ
  `{allowDestructive:true}` で実行する。`false` なら port を一切呼ばない
- `runExport` の進捗は `ctx.reportProgress` に流し、終了時に `busy` を null へ戻す

`PluginShell/tests/actions.test.ts` は `FakePhotoshop` (PhotoshopPort/fake.ts:13) を
`ctx.port` に渡し、`ctx` の各コールバックは呼び出しを記録するだけのスタブにする。
`ValidationResult` や `AppState` はテスト内で直接組み立ててよい。
`ExportRootExpired` を投げるケースだけは `FakePhotoshop` の `writeFile` を
差し替えた薄い実装を使う(`failOn` は独自メッセージで投げるため使えない)。

| 入力 / 状況 | 期待する結果 |
| --- | --- |
| `selectTab` / `toggleIssue` / `toggleRule` | `state.ts` の対応する関数と同じ結果。`port.calls` が空 |
| `selectProfile` で `profileById` が Profile を返す | `withProfile` と同じ結果 |
| `selectProfile` で `profileById` が null | state が変わらない |
| `validate`、fake の snapshot が非 null | `getDocumentSnapshot` が呼ばれ、snapshot・textureSet・validation・plan がすべて非 null |
| `validate`、fake の snapshot が null | snapshot・textureSet・validation・plan がすべて null。`notify` が1回呼ばれる |
| `fixSafe` | 非破壊 Fix だけが実行される。`confirmDestructive` が呼ばれない。`applyFixes` の戻りの `overrides` が state に入る |
| `applyFix` が非破壊 | `confirmDestructive` を呼ばずに実行され、`port.mutations` に記録される |
| `applyFix` が破壊的 + `confirmDestructive` が false | `port.mutations` が空。state が変わらない |
| `applyFix` が破壊的 + `confirmDestructive` が true | 実行され `port.mutations` に記録される |
| `applyFix` の `issueId` / `fixIndex` が範囲外 | 何もせず state が変わらない。`port.calls` が空 |
| `chooseExportRoot` で `pickExportRoot` が null | `exportRootLabel` が変わらない |
| `chooseExportRoot` でラベルが返る | `exportRootLabel` がそのラベルになる |
| `previewExport`、plan を作れる state | `listExisting` が呼ばれ、`plan` が入れ替わる |
| `runExport` が全件成功 | `lastExport.ok` が書き出し件数、`failed` が 0。`reportProgress` が1回以上呼ばれ、返る state の `busy` が null |
| `runExport` で `writeFile` が `'ExportRootExpired: ...'` を投げる | `clearExportRoot()` が呼ばれ、返る state の `exportRootLabel` が null。`notify` に再選択を促すメッセージが渡る |
| `runExport` がそれ以外の理由で失敗 | `clearExportRoot()` を呼ばない。`lastExport.failed` が 1 以上 |
| すべてのアクション | 引数の `state` を変更しない(新しいオブジェクトを返す) |

### build.mjs

- `Profile` / `Naming` / `AssetModel` / `Validation` / `Packing` / `ExportPlan` /
  `PhotoshopPort` / `ViewModel` / `PanelUI` / `PluginShell` の各フォルダ配下の
  `.ts` を走査する。**`tests/` 配下と `*.test.ts` は除外する**
- `node:module` の `stripTypeScriptTypes` で型を落とし、拡張子 `.js` で
  outDir に同じ階層構造で出力する
- 出力した JS の中の相対 import 指定子の末尾 `.ts` を `.js` に書き換える
- `PluginShell/manifest.json` と `PluginShell/index.html` を outDir 直下にコピーする
  (`main.ts` の出力は `outDir/PluginShell/main.js` になるので、`index.html` からは
  `./PluginShell/main.js` を参照する)
- 既に outDir があれば中身を消してから出力する

### build.test.ts(すべて一時ディレクトリへビルドして検証する)

**`dist/` をリポジトリ内に作らないこと**。`node:os` の `tmpdir()` 配下に出力する。

| 検証 | 期待する結果 |
| --- | --- |
| `build.mjs` を子プロセスで実行 | exit 0 |
| `outDir/manifest.json` / `outDir/index.html` | 存在する |
| `outDir/PluginShell/main.js` | 存在する |
| 出力された全 `.js` | 相対 import 指定子が `.ts` で終わらない |
| 出力された全 `.js` | 相対 import 指定子の解決先ファイルが outDir 内に存在する |
| 出力された全 `.js` | 構文として妥当(下記の方法で検査する) |
| 出力された全 `.js` | `from 'photoshop'` / `from 'uxp'` の静的 import を含まない |
| 出力された全 `.js` | `tests/` 由来のファイルを含まない |

構文検査は `node --check` が ESM の誤りを見逃すため使わない。
子プロセスを `spawnSync(process.execPath, ['--experimental-vm-modules', helper, file])`
の形で起動し、`new (require('vm').SourceTextModule)(source, { identifier })` が
例外を投げないことで判定する(ヘルパは `build.test.ts` から一時ファイルとして
書き出してよい)。

### index.html

`<style>` に `PANEL_CSS` を差し込むための空の `<style id="gta-style">` と、
`renderPanel()` の出力先である `<div id="gta-root">` を持つ。
`main.js` は `<script type="module" src="./PluginShell/main.js">` で読み込む。
**外部の CSS / JS / フォントを参照しない**(UXP では読み込めない)。

### main.ts の結線(実機でのみ確認できる部分)

- 起動時: `PANEL_CSS` を `#gta-style` に入れ、組み込み Profile を読み、
  `loadExportRoot()` を試し、`applyAction` で初回の `validate` 相当を行って描画する
- `#gta-root` に1つだけ `click` / `change` リスナを付け、
  `event.target` から最も近い `[data-action]` を辿って `parseAction()` し、
  結果を `applyAction(state, action, ctx)` に渡して、返った state で再描画する。
  **ここでアクション種別による分岐を書かない**
- `ActionContext` の実装:
  - `port` は `createUxpPort(() => exportRoot)`
  - `confirmDestructive` は **OK/キャンセルを返す UXP ダイアログ**を使う
    (`core.showAlert` は戻り値で可否を返さないので使えない)
  - `notify` は `core.showAlert({ message })` または `app.showAlert(message)` を
    契約どおりの形で呼ぶ
  - `pickExportRoot` は `chooseExportRoot()` を呼び、ラベルだけ返す
  - `clearExportRoot` は保持している `exportRoot` を null にする
  - `reportProgress` は `withBusy` を適用して再描画する
  - `profileById` は組み込みプリセットから引く
- ドキュメント切り替えの購読は `action.addNotificationListener` を使う。
  購読できなかった場合だけ、パネルにフォーカスが戻ったときの再取得にフォールバックする

## やらないこと
- Profile の JSON ファイル読み込み / Profile Editor を作らない。
  組み込みプリセットの切り替えだけで動くこと
- TGA など PNG 以外の書き出しを実装しない
- Normal Map の形式判定を実装しない
- Dashboard / 統計表示 / Engine 連携用 meta.json を作らない
- `dist/` をリポジトリにコミットしない(テストは一時ディレクトリへビルドする)
- npm 依存(esbuild / webpack / React / Spectrum)を追加しない。
  UXP が ESM を読めないことが実機で判明した場合は、**勝手に導入せず申し送りに書く**
- PNG エンコードを `imaging.encodeImageData` や一時ドキュメントの `saveAs.png` で
  実装しない。方式は `png.ts` で確定している
- Deflate 圧縮を実装しない(stored ブロックで足りる)
- 「ファイル構成と責務」の表に無いファイルを新規に作らない

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] 「ファイル構成と責務」の表どおりに責務が分かれている。
      `uxpPort.ts` は委譲だけ、`main.ts` はアクション種別で分岐していない
- [ ] 「UXP API の確定事項」の表に反する実装が無い
- [ ] `photoshop` / `uxp` を静的 import しているファイルが1つも無い
- [ ] PluginShell_Summary.md が作成されている。以下を必ず含めること:
      - `PhotoshopPort` の各メソッドを UXP のどの API で実装したか
      - **実機でしか確認できない事項の一覧**(UXP の ESM 対応、`innerHTML` の可否、
        `executeAsModal` の必要範囲、persistent token の失効時の挙動、
        2048×2048 での所要時間)。人間がこの一覧を見て実機テストを行う
      - UXP Developer Tool での読み込み手順(ビルドコマンドと、どのフォルダを
        プラグインとして指定するか)
- [ ] npm 依存を追加していない
- [ ] すべてのファイルが300行以内
- [ ] `node --test PluginShell/tests/*.test.ts` が成功する

### レビュー方針(このタスク固有)
上記「実機でしか確認できない事項」は、**Summary の一覧に記載されていることをもって
完了とする**。実機がなければ真偽を判定できないため、**これらを理由にレビューを
不合格としてはならない**。実機確認の結果を受けた修正は、人間が別タスクとして起票する。
