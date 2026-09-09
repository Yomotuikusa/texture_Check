---
id: 003
title: DocumentSnapshot 型と Texture Set 解決
feature: AssetModel
depends_on: [001]
owns: [AssetModel/types.ts, AssetModel/assetName.ts, AssetModel/textureSet.ts, AssetModel/index.ts, AssetModel/tests/assetName.test.ts, AssetModel/tests/textureSet.test.ts, AssetModel/AssetModel_Summary.md]
reads: [Profile/Profile_Summary.md, Profile/types.ts, Profile/normalize.ts]
verify: node --test AssetModel/tests/*.test.ts
status: done
---

## 目的
Photoshop から取得した情報を、Photoshop API に一切依存しない `DocumentSnapshot` として
表現し、そこから Profile のエイリアス表を使って Texture Set を解決する。
この型が「Photoshop 依存層」と「純粋ロジック層」の境界になる。

## 前提
- 言語・テスト・依存の方針は Profile/Profile_Summary.md と同じ。
  ESM、相対 import に `.ts` 拡張子、`node:test` のみ、**npm 依存を追加しない**、
  `enum` / `namespace` を使わない
- `normalizeMapName(raw)` は小文字化し英数字以外を除去する。Profile/normalize.ts
- `Profile.mapAliases` のキーは `normalizeMapName()` 済みの形で格納されている。
  Profile/types.ts
- **このファイルの型は 004〜010 のすべてが参照する。フィールドを勝手に増減しないこと**

## インターフェイス契約

```ts
// AssetModel/types.ts
export interface Bounds { left: number; top: number; right: number; bottom: number }

export interface LayerGroupInfo {
  id: number
  name: string
  visible: boolean
  /** グループの描画範囲。ドキュメント座標。空グループは4値すべて0 */
  bounds: Bounds
}

export type ColorMode =
  | 'RGB' | 'Grayscale' | 'CMYK' | 'Lab' | 'Indexed' | 'Bitmap' | 'Duotone' | 'Multichannel'

export interface DocumentSnapshot {
  documentId: number
  /** 保存済みなら 'Rock_Cliff_A.psd'、未保存なら null */
  fileName: string | null
  /** 保存済みなら絶対パス、未保存なら null */
  filePath: string | null
  /** Photoshop のタブに表示される名前。未保存でも必ず入る */
  title: string
  /** PSD ファイルの最終更新時刻(ミリ秒)。未保存/取得不可なら null */
  fileModifiedMs: number | null
  width: number
  height: number
  bitsPerChannel: 8 | 16 | 32
  colorMode: ColorMode
  /** チャンネルパネルの、RGB 合成チャンネル以外のアルファ/スポットチャンネル名 */
  alphaChannelNames: string[]
  /** トップレベルのレイヤーグループのみ。通常レイヤーは含めない */
  topLevelGroups: LayerGroupInfo[]
}

export interface DuplicateMatch { kind: MapKind; groups: LayerGroupInfo[] }

export interface TextureSet {
  assetName: string
  /** 一意に解決できた MapKind だけが入る */
  resolved: Partial<Record<MapKind, LayerGroupInfo>>
  /** どの MapKind にも一致しなかったグループ。入力順を保つ */
  unmatched: LayerGroupInfo[]
  /** 2つ以上のグループが同じ MapKind に一致した場合。resolved には入れない */
  duplicates: DuplicateMatch[]
}
```

```ts
// AssetModel/assetName.ts
/** 末尾の拡張子を1つだけ落とす。'Rock.psd' -> 'Rock'、'Rock' -> 'Rock'、
 *  'a.b.psd' -> 'a.b'、'.gitignore' -> '.gitignore'(先頭ドットは拡張子でない) */
export function stripExtension(fileName: string): string

/** fileName があれば stripExtension(fileName)、無ければ stripExtension(title) を返す。 */
export function deriveAssetName(snapshot: DocumentSnapshot): string
```

```ts
// AssetModel/textureSet.ts
/** グループ名を正規化して profile.mapAliases と照合し Texture Set を組む。 */
export function resolveTextureSet(snapshot: DocumentSnapshot, profile: Profile): TextureSet

/** グループの bounds がドキュメント全体を覆っているか。
 *  覆っていなければ、その出力には必ず透明部分がある。 */
export function coversDocument(group: LayerGroupInfo, snapshot: DocumentSnapshot): boolean
```

`AssetModel/index.ts` は上記の再エクスポートのみ。

## 振る舞い

### stripExtension

| 入力 | 期待する結果 |
| --- | --- |
| `'Rock_Cliff_A.psd'` | `'Rock_Cliff_A'` |
| `'Rock_Cliff_A'` | `'Rock_Cliff_A'` |
| `'a.b.psd'` | `'a.b'` |
| `'.gitignore'` | `'.gitignore'` |
| `'Rock.'` | `'Rock'` |
| `''` | `''` |

### deriveAssetName

| 状況 | 期待する結果 |
| --- | --- |
| fileName `'Rock.psd'`、title `'別名'` | `'Rock'` |
| fileName `null`、title `'無題-1'` | `'無題-1'` |
| fileName `null`、title `'無題-1.psd'` | `'無題-1'` |

### resolveTextureSet(グループ名の照合)

profile は `UE5_Default`(`DEFAULT_MAP_ALIASES` を使用)とする。

| topLevelGroups の name | 期待する結果 |
| --- | --- |
| `['BaseColor','Normal','Roughness','Metallic','AO']` | 5件すべて resolved。unmatched・duplicates は空 |
| `['color','norm','rough','metal','occlusion']` | 同じ5件が resolved(エイリアス経由) |
| `['Base Color','base_color','BASECOLOR']` | 3件とも BaseColor に一致 -> duplicates に BaseColor(3グループ)。resolved は空 |
| `['BaseColor','Notes','Ref']` | resolved は BaseColor のみ。unmatched は `['Notes','Ref']` を入力順で |
| `['BaseColor']` かつ BaseColor が `visible:false` | resolved に入る(可視性は解決に影響しない) |
| `[]` | resolved 空、unmatched 空、duplicates 空 |
| `['Emissive']` | resolved に Emissive が入る(optionalMaps でも解決する) |

`duplicates` の順序は MapKind が最初に登場したグループの入力順に従う。
`duplicates[i].groups` は入力順を保つ。

### resolveTextureSet(assetName)

| 状況 | 期待する結果 |
| --- | --- |
| fileName `'Rock_Cliff_A.psd'` | `textureSet.assetName === 'Rock_Cliff_A'` |

### coversDocument

ドキュメントは 2048 × 2048 とする。

| bounds | 期待する結果 |
| --- | --- |
| `{left:0,top:0,right:2048,bottom:2048}` | `true` |
| `{left:0,top:0,right:2047,bottom:2048}` | `false` |
| `{left:1,top:0,right:2048,bottom:2048}` | `false` |
| `{left:0,top:0,right:0,bottom:0}` | `false` |
| `{left:-10,top:-10,right:3000,bottom:3000}` | `true`(はみ出しは覆っているとみなす) |

## やらないこと
- Photoshop API を呼ばない。`DocumentSnapshot` を**作る**のは 010 の責務であり、
  ここでは型の定義と、与えられたスナップショットの解釈だけを行う
- 検証(Issue の生成)は行わない。004 の責務である
- ピクセルを読まない。透明の有無は `bounds` からの必要条件判定に留める
- ネストしたグループを走査しない。`topLevelGroups` に入っているものだけを見る

## 完了条件
- [ ] owns: に挙げたファイルだけを変更している
- [ ] インターフェイス契約どおりのシグネチャで実装されている
- [ ] 振る舞い表の全行に対応するテストがあり、通る
- [ ] AssetModel_Summary.md が作成されている(DocumentSnapshot の各フィールドが
      Photoshop のどの情報に対応するかを表で残すこと。010 の実装者が読む)
- [ ] npm 依存を追加していない
- [ ] すべてのファイルが300行以内
- [ ] `node --test AssetModel/tests/*.test.ts` が成功する
