# Profile

## 目的

プラグイン全体で共有するテクスチャ規則の型、JSON検証、既定プリセットを提供する。

## ファイル一覧と役割

- `types.ts`: Profile とその構成要素の公開型を定義する。
- `normalize.ts`: マップ名の照合キーを正規化する。
- `aliases.ts`: 標準マップ別名表を提供する。
- `checks.ts`: Profile のサイズ、マップ、出力、命名・出力先、ルールを検査する。
- `validate.ts`: 未知入力の検証と1階層マージを提供する。
- `builtins.ts`: UE5 と Unity URP の既定Profileを生成する。
- `index.ts`: 上記モジュールの公開インターフェイスを再エクスポートする。
- `tests/profile.test.ts`: 契約された正常系・異常系を検証する。

## 公開インターフェイス

`Profile/index.ts` から、型、`normalizeMapName`、`DEFAULT_MAP_ALIASES`、各検査関数、
`parseProfile`、`mergeProfile`、`listBuiltinProfiles`、`getBuiltinProfile` を公開する。

## 他機能との関係

他機能は `Profile/index.ts` または個別モジュールからProfile型を参照する。
Profile自身はファイルI/Oやエクスポート処理、個別ルールの判定処理を持たない。
