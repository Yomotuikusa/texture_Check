# Profile

## 目的

プラグイン全体で共有するテクスチャ規則の型、JSON検証、既定プリセットを提供する。

## ファイル一覧と役割

- `types.ts`: Profile とその構成要素の公開型、および MapKind の正本配列 `MAP_KINDS` と
  RuleId の正本配列 `RULE_IDS` を定義する。
- `normalize.ts`: マップ名の照合キーを正規化する。
- `aliases.ts`: 標準マップ別名表を提供する。
- `checks.ts`: Profile のマップ、出力、命名・出力先を検査する。packed output と
  packing recipe の `outputKey` 対応も検査する。
- `sizeChecks.ts`: サイズ範囲、許可サイズ列挙、2のべき乗、正方形強制を検査する。
- `ruleChecks.ts`: ルール重大度のキー集合と値を検査する。
- `validate.ts`: 未知入力の検証と1階層マージを提供する。
- `builtins.ts`: UE5 と Unity URP の既定Profileを生成する。
- `index.ts`: 型、正規化、別名、Profile の検証入口、既定Profileの公開インターフェイスを再エクスポートする。
  `checks.ts`、`sizeChecks.ts`、`ruleChecks.ts` の検査関数は `validate.ts` から使う内部実装であり、公開しない。
- `tests/profile.test.ts`: 既存Profileの正常系・異常系を検証する。
- `tests/policy.test.ts`: 解像度、ビット深度、出力形式、上書き、重大度ポリシーを検証する。

Profile は `allowedSizes` (null または昇順の許可辺長)、`requireSquare` (正方形強制)、
`bitsPerChannel` (8/16 bit) を持つ。`export` には PNG/JPEG の `format`、JPEG品質、
`overwritePolicy` (overwrite/skip) を持ち、`ruleSeverity` は各 RuleId に対する
`error` / `warning` / `off` の上限を定義する。

## 公開インターフェイス

`Profile/index.ts` から、型、`normalizeMapName`、`DEFAULT_MAP_ALIASES`、
`parseProfile`、`mergeProfile`、`listBuiltinProfiles`、`getBuiltinProfile` を公開する。
`checks.ts`、`sizeChecks.ts`、`ruleChecks.ts` の検査関数は Profile 内部でのみ利用する。

## 他機能との関係

他機能は `Profile/index.ts` または個別モジュールからProfile型を参照する。
Profile自身はファイルI/Oやエクスポート処理、個別ルールの判定処理を持たない。
