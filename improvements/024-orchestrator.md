# 改善提案 (タスク 024 の失敗より)

- 分類: orchestrator
- 確度: medium
- 要約: 前回失敗した task/024 ブランチが残存し、再実行がフェーズ開始前に無言で落ちた
- 診断: /home/ojin/adobe_plugin/texture_Check/logs/024/diagnosis.md

## 何が起きたか

**今回の実行はフェーズを1つも実行していない。**

- `logs/024/` にあるのは今回の診断が書いた `diagnosis.log`(16バイト、中身は `--- stderr ---` のみ)だけで、`loop1-1-implement.log` も `loop1-verify.log` も存在しない。
- 比較として、同じく再実行された 017 は `logs/017-prev1/` を残したうえで `logs/017/loop1-1-implement.log` 以下を正常に書いている。つまり再実行時のログ回転自体は動いており、024 は**回転後に実装フェーズへ入る前で終わっている**。
- `.worktrees/` は空。024 用のワークツリーは残っていない。
- エラーメッセージはどこにも残っていない(orch は失敗理由を一切ファイルに書かなかった)。

前回の失敗(`logs/024-prev1/diagnosis.md`)は verify が `node --test PluginShell/tests/*.test.ts` という glob で owns 外の赤テストを巻き込んだことが原因だった。人間はその推奨1(verify を `profileStore.test.ts` に絞る)を適用済み(`tasks/024-pluginshell-profile-store.md:8`)。**しかし推奨2(汚染されたブランチを捨てる)は適用されていない。**

- `task/024` が `e51bc12 task 024: loop1 修正` のまま残存(他の完了タスクのブランチは削除済みで、残っているのは `main` と `task/024` だけ)。
- そのブランチの差分は owns を大きく外れている: `Profile/types.ts`・`Profile/builtins.ts`・`Validation/engine.ts`・`ViewModel/settings.ts`・`PluginShell/state.ts` と各 Summary.md(`git diff --name-only main...task/024`)。
- 分岐元は `5ac8fde`(020 マージ時点)で、その後 main には 019・021・023・022・025 が入り、`Validation/engine.ts`・`ViewModel/settings.ts`・`Validation_Summary.md`・`ViewModel_Summary.md` を**双方が編集した状態**になっている。

## 根本原因

orch は失敗したタスクのブランチ(と、その汚染された内容)を再実行時にリセットせず、そのまま再利用しようとする。024 のブランチには前回の fix 役が owns 外に書き込んだ変更が残っており、main 側では 019/021/025 が同じファイルを正しい形で直して先に入っている。再実行のセットアップ段階(ワークツリー作成、あるいは main の取り込み)がこの状態で成立せず、そこで停止した。

前回診断が「捨てなければ競合する」と予告した競合が、今回はマージ時ではなく**再実行の入口で**顕在化した形である。人間は verify だけ直して再投入したので、ブランチの汚染は前回のまま持ち越された。

さらに問題を悪くしているのは、orch がこの失敗について**何も記録しなかった**ことである。ログが空なので、人間から見ると「024 がまた失敗した、理由は不明」としか映らない。前回の失敗が task-spec 由来だったこととは無関係に、これは orch のライフサイクル管理の欠落である。

**未確認:** 具体的にどのコマンドで落ちたか(`git worktree add -b task/024` がブランチ既存で失敗したのか、既存ブランチへの main 取り込みが競合したのか)は特定できていない。orch 本体(`src/*.rs`・`README.md`)は指定されたパスに存在せず(このリポジトリ直下は `config/ logs/ tasks/ workspace/ improvements/` のみ)、セッションの作業ディレクトリ外のため読めなかった。`git merge-tree` による競合の実地確認も権限が下りず未実施のため、競合の発生は「双方が同一ファイルを編集している」という事実からの推定である。

## 推奨する対応

1. **汚染ブランチを捨てる。** `git branch -D task/024` を実行する。再利用したい実装は owns の5ファイル(`PluginShell/profileStore.ts`・`profileFiles.ts`・`uxpStorage.ts`・`tests/profileStore.test.ts`・`PluginShell_Summary.md`)だけで、`git checkout task/024 -- <その5つ>` のように取り出せる(`state.ts`・`Profile`・`Validation`・`ViewModel` の変更は main 側が既に正しく直しているので取り込まないこと)。前回の verify ログで profileStore テストは全件パス済み。
2. **その後 024 を再実行する。** verify は既に `node --test PluginShell/tests/profileStore.test.ts` に絞られているので、前回の直接原因は解消している。
3. **同じ地雷が残っていないか点検する。** 未実行の 026・027 の verify 行が `PluginShell/tests/*.test.ts` の glob になっていないか、および過去に失敗して残ったタスクブランチが他に無いか(`git branch -v`)を確認する。

## オーケストレータ側の改善

### 理由

`config/orch.toml` のどのキーを変えてもこの失敗は防げない(`max_loops`・`max_file_lines`・タイムアウトのいずれも無関係で、そもそもフェーズが1つも動いていない)。必要なのは orch 本体の改修である。

**(a) 失敗タスクの再実行時に、タスクブランチとワークツリーを既定でリセットする。** 現状は前回失敗時の汚染された `task/NNN` をそのまま再利用しようとする。再実行の入口で「既存の `task/NNN` を検出したら、main から作り直すか、明示フラグ(`--resume` 相当)がある場合のみ再利用する」に変えれば、今回の停止は起きなかった。副作用として、途中まで進んだ実装を意図的に引き継ぐ運用ができなくなるが、失敗ブランチの引き継ぎは今回のように高確率で害になるため、明示オプト・インにするのが妥当。

**(b) セットアップ段階の失敗を必ずログに落とす。** フェーズ開始前に落ちた場合でも `logs/NNN/setup.log`(コマンド・stdout/stderr・exit code)を書くこと。今回はエラーが一切残らず、診断が原因を推定でしか埋められない状態になった。ログさえあれば「ブランチが既にある」なのか「main 取り込みで競合」なのかが一意に決まり、人間の対応が1手で済む。

**(c) 前回診断の推奨が未消化のまま再実行されたことを検出する。** `improvements/024-task-spec.md` は「ブランチから owns 外の変更を捨てる」と明記していたが、orch は verify 行だけ直った状態で無警告に再投入した。再実行前に「前回の診断があり、かつ該当ブランチがまだ存在する」なら警告して止めるだけでも、この往復は防げた。
