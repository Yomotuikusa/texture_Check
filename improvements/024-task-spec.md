# 改善提案 (タスク 024 の失敗より)

- 分類: task-spec
- 確度: high
- 要約: verifyのglobがowns外の既存赤テストを拾い、修正が他タスク領域へ波及
- 診断: /home/ojin/adobe_plugin/texture_Check/logs/024/diagnosis.md

## 何が起きたか

loop1 の verify が最初から失敗している(`logs/024/loop1-verify.log:2` 結果: 失敗、exit code 1、36件中7件失敗)。

ただし失敗しているのは 024 の成果物ではない。profileStore 系のテストは全件パスしている(`logs/024/loop1-verify.log:26-35`: 空/保存の往復、不正JSON、allProfiles、upsert、duplicate、JSON直列化)。落ちたのは owns 外の既存テストだけで、原因は 2 種類の同じ例外である:

- `TypeError: Cannot read properties of undefined (reading 'powerOfTwo')` at `PluginShell/state.ts:114`(`loop1-verify.log:56-57`)
- `TypeError: Cannot read properties of undefined (reading 'resolution')` at `Validation/engine.ts:25`(`loop1-verify.log:65-66`)

レビュー役もこれを owns 外と判定して PASS を出している(`logs/024/loop1-2-review.md:13`)。それでも verify が赤のままなので fix フェーズが起動し、fix 役は verify を通すために owns 外の `Profile`・`Validation`・`ViewModel` を自ら修正した(`logs/024/loop1-3-fix.md:5-13`「verify 失敗箇所が owns 外だったため、必要最小限の範囲で `Profile`・`Validation`・`ViewModel` も修正しています」)。

その結果、main 取り込み時に `Validation/engine.ts`・`ViewModel/settings.ts`・両 Summary.md が競合した。これは 019(owns に `Validation/engine.ts`)と 021(owns に `ViewModel/settings.ts`)が実行中に main へ入ったため、同じファイルを二重に直したことによる。

## 根本原因

三段構えである。

1. **018 が Profile のスキーマを `enabledRules` から `ruleSeverity` へ変えたが、消費側は別タスク(019/021/027)に分割されている。** 018 の verify は `node --test Profile/tests/*.test.ts` なので自機能内では緑のまま main に入り、main 上で `Validation/engine.ts:25` と `PluginShell/state.ts:114` が旧フィールドを参照したまま赤になった(fix ログ 1588 行目に `input.profile.enabledRules[rule.id]`、1552 行目に `state.profile.enabledRules[ruleId]` が残っているのが確認できる)。これは分割設計上、一時的に赤が残る状態が想定内だったはず。
2. **しかし 024 の verify は `node --test PluginShell/tests/*.test.ts` というディレクトリ全体の glob である**(`tasks/024-pluginshell-profile-store.md:8`)。024 が owns するテストは `PluginShell/tests/profileStore.test.ts` だけなのに、この glob は他タスク由来で既に赤い `actions.test.ts` / `state.test.ts` / `build.test.ts` まで巻き込む。**024 は自分の担当範囲を完璧に実装しても、構造上 verify を緑にできない。** これが直接の失敗原因。
3. **緑にできない verify を突きつけられた fix 役は、合理的に振る舞った結果として owns の外へ出た。** 「verify を通せ」という指示と「owns だけ触れ」という制約が両立しない状況で、前者が勝った。そこで直した内容は 019/021 が並行して直していた内容と本質的に同じもので、コンフリクトは必然だった。

つまり報告された「owns の切り方か depends_on を見直せ」は症状としては正しいが、真因は owns ではなく **verify コマンドの粒度が owns の粒度と一致していない** ことにある。owns を広げても、024 が他タスクの担当領域を奪うだけで解決しない。

## 推奨する対応

1. **024 の verify を owns に合わせて絞る。** `verify: node --test PluginShell/tests/profileStore.test.ts` に書き換えて再実行する。これだけで 024 は loop1 で緑になる(verify ログの通り profileStore テストは既に全件パス)。ワークツリー `.worktrees/024/workspace` の profileStore 実装はそのまま使える。
2. **024 のブランチから owns 外の変更(`Profile`・`Validation`・`ViewModel`・各 Summary.md)を捨ててから作り直す。** 019/021 が既に main で同じ問題を正しく直しているため、024 側の重複修正は不要。捨てれば競合も消える。
3. **他の未実行タスクの verify 行を横断的に点検する。** `tasks/*.md` の verify が `<Feature>/tests/*.test.ts` の glob になっていて、その feature 内に他タスク owns のテストが混ざっているものは 024 と同じ失敗をする。特に 025・026・027(PluginShell 配下)は同じ glob だと再発する。

## オーケストレータ側の改善

### 理由

orch_fix は `code`。config/orch.toml のどのキーを変えてもこの失敗は防げない(`max_file_lines` も `max_loops` も無関係で、実際 300 行制限には全ファイル収まっている)。必要なのは orch 本体の 2 点である。

**(a) owns 外の変更を機械的に検出してフェーズを差し戻す。** 現状 orch は fix 役が owns 外を書き換えても素通しし、main 取り込みで初めて競合として顕在化する。実装フェーズ終了時に `git diff --name-only main...HEAD` を owns と照合し、外れたファイルがあればそのフェーズを失敗させて「verify の失敗は owns 外にある。タスク定義側の問題として報告せよ」と差し戻せば、今回は fix ループが暴走せず、競合も起きず、失敗理由が「verify のスコープがおかしい」と正しく人間に届いた。副作用として、意図的に owns 外へはみ出す必要がある正当なケースが弾かれるが、その場合は owns を直すのが本来の運用なので望ましい方向。

**(b) verify の失敗箇所が owns 外だったことをレビュー役の判定と突き合わせて、失敗種別を分ける。** 今回レビュー役は `loop1-2-review.md:13` で「owns 外」と明示的に申し送りしているのに、orch はそれを使わず fix を回した。レビューが PASS かつ verify が赤という組み合わせは「実装不足」ではなく「タスク定義の verify が壊れている」ことのほぼ確実なシグナルなので、fix を回さず即座に task-spec 起因として停止するのが正しい。

なお、ワークツリーへの `git diff` 実行は権限が下りなかったため、024 ブランチが最終的に変更したファイルの正確な一覧は**未確認**である。上記は fix 役の自己申告(`loop1-3-fix.md`)と orch が報告した競合ファイル一覧からの推定に基づく。
