# 012 发布

> **当前分支快照（v0.13.0，2026-12-17，WS24 产品售后技术支持工程师预设；独立分支 `dsh-3f0bea02-9384`，基线 `main` `e06e1b2`；未合并、未打 tag、未发布）**：新增第三个并列的可选人设预设 `after-sales-support-engineer`（产品售后技术支持工程师），默认空人设与 `whale-maid` 蓝白鲸鱼女仆保持不变。`GET persona.presets` 依次返回两项；人设页遍历全部预设并显示 description，载入只改草稿、保存仍走 `PUT settings/persona`。管理 API 仍 27 条、设置仍 64 字段 / 11 block、面板仍 9 页签、`state.db` 仍 schema v3；版本在 `package.json` / `PLUGIN_VERSION` / `check-pack` 三处为 `0.13.0`。自动化门禁与未验证项见 [WS24 测试报告](test-reports/WS24.md) 与 [WS24 设计](pr/WS24-support-engineer-persona.md)；本次无真机/发布操作。
>
> **历史状态 v0.12.1（2026-12-17，WS23 审核历史目标会话纠正；已合并 `main` `c2ca023`；已构建/验证；未打 tag、未发布）**：已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`；独立规格/质量复审通过；合并前独立 verifier 在 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 在主检出 `E:\DSHWork\dsh-Whale-chan-Assistant` 于 `main` `c2ca023` 实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**，Duration **41.97s**；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN；本次仅文档合并坐标回填提交见 `git log`。版本 `0.12.1`（`package.json`、`PLUGIN_VERSION`、`check-pack` 三处）；管理 API 仍 **27 条**、面板仍 **9 页签**、设置仍 **64 字段 / 11 block**、`state.db` 仍 **schema v3**，`engines.dsh`/`dsh.compatibility`/依赖/`cordis.patch.yml` 未改。审核历史改读目标会话的 DWS 最近 5 条可读文本（群 `--group <conversationId>`、单聊按 peer `--open-dingtalk-id`/`--user`；时间升序、同秒按 raw desc 反转；空文本/媒体/系统跳过；不读本地 `messages`/`outbound`、无本地回退、不缓存/不落库）；`outbound.thread_key` 列/索引/回填保留仅 schema 兼容、不再是历史读源。详见下方 §0 历史快照与 [WS23-fix1 测试报告](test-reports/WS23-fix1.md)。
> **历史状态快照（v0.12.0，2026-12-16；审核历史口径已被 v0.12.1 替代）：v0.12.0（WS23 消息审核收件箱）已通过 [PR #3](https://github.com/Yeying-official/dsh-whale-chan/pull/3)（审核结论通过可合并）合并到 `main`，merge commit `c05a880`（parents `1d2702b` + `6d972c1`），提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`；已构建/验证；未打 tag、未发布 npm/GitHub Release；未修改用户运行态 `state.db`/设置**。合并后主检出独立验证：lead 在 `main` 检出 `c05a880` 实跑 `pnpm check` exit 0（Vitest 80 passed + 1 skipped 文件 / 1424 passed + 3 skipped tests，Duration 47.69s；stderr 仅 tsdown ESM 建议 WARN 与 vitest forks worker 清理告警 `passes.spec.ts`/`reply-review.spec.ts`，均 passed、整体 exit 0；`git status` 干净）。
> 以下 v0.11.0/v0.11.1、v0.10.1、v0.10.0 条目为历史发布记录/当时分支快照，保留不改写（v0.11.1 原“修复候选/未合并”状态已由历史状态段校正）；历史版本快照与合并后验证见下方 §0（v0.12.1，已合并 `main` `c2ca023`）；当前独立分支候选 v0.13.0 状态见文首快照。本次仅文档合并坐标回填提交见后续 `git log`。
>
> 历史状态（2026-12-15）：v0.10.1（WS21）已通过 PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）以 merge commit `8ab09072396ac01e18016d820f800ee10c380179`（`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）合并到 `main` 并同步 `origin/main`；用户已人工重启 DSH，运行中插件实际报告 `0.10.1`，健康检查全绿（09:20Z 只读 HTTP 核验；channel `idle: no enabled targets`）；磁盘/元数据/运行实例三者已对齐 `0.10.1`。**annotated tag `v0.10.1` 已创建并推送 `origin`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800）；未发布 npm、未创建 GitHub Release**。后续文档/坐标回填提交在 tag 之后，见 git log/PR；tag 保持固定。 来源分支 `fix/ws21-dws-body-stdin`（worktree 目录 `dsh-dd38669f-2b5e`）仍保留未删除；合并坐标回填提交见 git log。该修复只针对 Windows npm `dws.cmd` 截断多行文本正文且回执成功的问题：正文改经 stdin（`--body-stdin --markdown -`），不再进入 argv；无 schema/API/设置/locale/面板变化。门禁：提交后最终独立复核（`a3a8f63`，合并前最终树）`pnpm check` exit 0（**75 files（74 passed + 1 skipped）/ 1219 passed + 3 skipped**，Duration 25.14s；类型检查 0 错误，`lib/index.js` 492.50 kB、`lib/client.js` 330.13 kB），聚焦 7 files / 108 passed（6.19s），`pnpm format:check` 通过，`pnpm pack:check` 16 artifacts / icon 711 bytes / 版本断言 `0.10.1`，`pnpm docs:settings` 写 64 字段且 `docs/011` 零 diff，工作树干净；提交前实跑 Duration 54.86s / 6.27s，计数一致；合入后主检出已由 `main-rebuilder` 独立重建/验证（`main` `5f9f717`：`pnpm check` 25.34s / 1219 passed + 3 skipped、`pack:check` 16/711/0.10.1、`docs/011` 零 diff、重建产物静态核验通过；**官方 `pnpm format:check` 因被忽略的嵌套 worktree 副本 exit 1，属环境性非绿项，见 §2.1**）。\*\*真实钉钉多行送达/服务端渲染、真实文件发送、旧版 `dws` 1.0.66 的 stdin 支持、真实 profile+stdin 与 macOS/Linux 仍未验证\*\*；真实 CLI 只做了 v1.0.71 `.exe` / v1.0.72 `.cmd` 的非发送 dry-run（`executed:false`）。详见 §0、§2.1 与 [WS21 测试报告](test-reports/WS21.md) §4.6。
>
> **以下为 v0.10.0 的历史发布记录（2026-12-14，已合并到 `main` `039988a` 并打本地 tag `v0.10.0`；§2–§4、§6–§9 中写“本版/已执行/已完成”的内容均指 v0.10.0 当时状态，不是 v0.10.1 的发布声明）**：
>
> 当前状态：**v0.10.0 已 `--no-ff` 合并到 `main` 并打 annotated tag**——合并提交 `039988a`（`chore(merge): ws20 dsh 0.3 compatibility`，parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头），20 files / +2125 −1480），annotated tag `v0.10.0` 打在 `039988a` 上（message `v0.10.0: DSH 0.3.0-rc.1 compatibility`，本地、未 push）。分支 `feat/ws20-dsh-0.3-compat`（worktree `dsh-d1e7174a-2032`，基线 `0ff96ba`）的实现/文档提交为 `4585f15`（`chore(release): support DSH 0.3.0-rc.1 and bump to 0.10.0`）、`3f49059`（`fix(host): declare anonymous auth for the management route`）、`3e67cb4`（`fix(client): target the ui-slots client augmentation`）、`62495ab`（`docs(host): clarify the management route auth layers`）、`71d2ed0`、`d4dd934`、`95cc6ad`（文档）、`b29a1c4`（证据归属修正）、`949fa3d`（最终复跑回填）。管理 API 仍 **24 条**、设置仍 **64 字段 / 11 block**、`state.db` schema 仍 **2** 且无迁移，`npm pack` 仍 **16 个 artifacts**（icon 711 bytes）；`engines.dsh` 首次改为 `^0.2.1-rc.5 || ^0.3.0-rc.1`，`dsh.compatibility` 同时标记两个宿主版本。全量 **74 files（73 passed + 1 skipped）/ 1180 passed / 3 skipped**（v0.9.0 基线为 73 files / 1178 passed / 3 skipped，本版 +1 file / +2 passed）。
>
> 合并坐标：`039988a`（`039988adf6fbc76fa997f9ba21c9318a1152aeb0`，`--no-ff` 合并 `feat/ws20-dsh-0.3-compat` 到 `main`，parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头），20 files / +2125 −1480）；tag `v0.10.0`（annotated，打在 `039988a`，message `v0.10.0: DSH 0.3.0-rc.1 compatibility`，本地、未 push）；本次坐标回填提交后 `main` 比 `origin/main`（`0ff96ba`）多 **11** 个提交（9 个 WS20 分支提交 + 1 个 merge + 1 个坐标 docs 提交）。分支内坐标：基线 `0ff96ba`，实现/文档提交 `4585f15`、`3f49059`、`3e67cb4`、`62495ab`、`71d2ed0`、`d4dd934`、`95cc6ad`、`b29a1c4`、`949fa3d`。
>
> 版本 `0.10.0`，日期 `2026-12-14`。`private: true`，不发布到 npm。
>
> 真机：**已在本机 DSH Desktop `0.3.0-rc.1` 上完成装载、启用、面板与只读路由验活**（2026-12-14，Windows）：`list_bundles` 显示 `0.10.0` 且无 `incompatible-version`、`set_bundle(enabled=true)` → `application: applied`（无需重启）、侧栏出现「DSH助理」、8 个页签渲染、概览健康检查全绿（`dws` 可用 / 状态目录 writable / 数据库 schema v2）、`GET overview|tasks|audit|health` 全 200 `application/json`。**真实钉钉订阅/收发/任务执行未验证；`0.2.1-rc.5` 本轮未重跑；`0.2.2`–`0.2.9` 与 macOS/Linux 未验证。** 证据见 [WS20 测试报告](test-reports/WS20.md)。
>
> 门禁口径：`typecheck` 0 错误、`test` 1180 passed / 3 skipped / 74 files、`build` 成功、`pack:check` 16 artifacts / icon 711 bytes、`format:check` 通过、`docs/011` 生成无差异。**运行期出现过并行负载导致的 3 条 `channel-*` 用例超时（单独复跑 29 passed）与一次 vitest runner 级异常（68/74 执行后重跑通过）**；最终干净全量复跑于 **2026-12-14 11:02:06** 完成，`pnpm test` **exit 0**（74 files / 1180 passed / 3 skipped，Duration 32.30s），伴随一条 `[vitest-pool]` worker 回收告警（`channel-ttl.spec.ts`，该文件用例已通过）。详见 [WS20 报告](test-reports/WS20.md) §6/§10。
>
> 历史（v0.9.0，2026-12-03）：已 `--no-ff` 合并到 `main` `2383ad5`（`chore(merge): ws19 task result delivery`，parents `147cf50` + `b67ff18`，62 files / +5756 −393），annotated tag `v0.9.0` 打在 `2383ad5`（本地、未 push）；管理 API 24 条，schema 2，设置 64 / 11，测试 1178 / 73（+3 skipped），16 artifacts；任务成果外发只有单元/集成测试与 fake `dws` 证据，真实文件发送与面板投递区块未验证。历史（v0.8.0，2026-12-03）：合并 `main` `fbc0bf4`，tag `v0.8.0` 打在 `fbc0bf4`（本地、未 push），设置 60 / 10、测试 1048 / 70。历史（v0.7.0，2026-11-30）：合并 `main` `d3fc481`，tag `v0.7.0` 打在 `d3fc481`，知识库 HTTP 路径做过定向验活（真实 OntoRAG，3 条通过）。v0.6.0（2026-11-05）实现提交 `18ac297` / `c0d4b39`，未合并、未打 tag。v0.5.0（2026-11-04）合并 `main` `858f6fd`，tag `v0.5.0` 指向 `3a8c788`（本地、未 push）。更早：v0.4.0 合并 `main` `d0ed2e6`，tag `v0.4.0` 指向 `c82027a`。

## 0. 历史快照：v0.12.1（WS23 审核历史目标会话纠正 · 已通过 PR #5 合并到 `main` `c2ca023`；已构建/验证；未打 tag、未发布）

- **状态/坐标**：**v0.12.1 已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；未打 tag、未发布 npm/GitHub Release**。来源分支 `fix/ws23-review-history-conversation`（worktree `dsh-4a7cc911-900c`），基线 `main` `b68627d`（v0.12.0 历史合并 `c05a880`）；代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`；独立规格/质量复审通过；本次仅文档合并坐标回填提交见 `git log`。合并前独立 verifier 在 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 在主检出 `E:\DSHWork\dsh-Whale-chan-Assistant` 于 `main` `c2ca023` 实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**，Duration **41.97s**；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN。未改用户运行态 `state.db`/设置。
- **版本与合约**：目标版本 `0.12.1`（`package.json`、`src/shared/limits.ts#PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处 `0.12.0 → 0.12.1`）；管理 API 仍 **27 条**、面板仍 **9 页签**、设置仍 **64 字段 / 11 block**、`state.db` 仍 **schema v3**；`engines.dsh`（`^0.2.1-rc.5 || ^0.3.0-rc.1`）、`dsh.compatibility`、依赖、`cordis.patch.yml` 与 manifest 未改；无新增迁移、无字段/路由/表结构变更。
- **变更摘要**：真实根因：旧审核历史按 `decision.threadKey` 从本地 `messages`/`outbound` 拼，内部 `thread_key` 不是目标会话（真实 DM `thread_key` 可跨多个 `conversationId`，本地消息/出站落后；lead 只读 state.db+DWS 核实 `cidRk...` 本地最新 `05:33Z` 而 DWS 同 cid 最新 `09:41Z` 含本地没有的消息）。修复：`src/channel/chat-history.ts` 只读调用 `dws chat +chat-messages`——群聊 `--group <conversationId>`；单聊按目标 peer 经 `parsePeerAddress` 走 `--open-dingtalk-id <openId>`（`open:<id>`）或 `--user <userId>`，不再把存储 cid/peer 当群查询；另带 `--limit min(100,max(50,wanted*10)) --order desc --no-reactions --format json` 与 profile，无写命令/发送。`messages[]` 最新在前，同秒以 raw desc ordinal 为权威（升序旧→新、不按 messageId），切片最新 wanted、不按正文去重；合法空文本/媒体/系统消息跳过；partial/truncated/failedCount≠0/failures 非空/非 JSON/非零退出/超时/spawn error/跨群 cid/混合 DM cid/坏 id/坏时间/非 string-non-null text 整段失败→该目标 `unavailable`。`ChannelHistoryPort.recentMessages?(target, limit?)` 可选兼容，Runtime 懒注入（app 不直接 import channel）；`review-read.ts` DB 只读 `decisions`/`messages`/`threads`（无本地回退），每页不同目标并发上限 8、单目标超时 4s、整页 deadline 12s（< 客户端 15s），失败/畸形/超时只降级该目标卡、已完成结果保留、迟到结果不覆盖、同目标多卡 items 独立克隆；`ReplyReviewService.list` 异步、HTTP GET await（wire shape/错误码不变、历史不可用仍 200），POST approve/reject 同步边界不变；客户端/UI 文案不变（unavailable 与 target=null 禁用批准、保留驳回）。历史不落库、不缓存，不产生发送/状态变更。服务端批准 API 仍仅依持久 target/context 校验、不因历史不可用拒绝（既有语义），UI 保留禁用批准提示。完整设计见 [WS23 历史会话纠正设计](pr/WS23-history-conversation-fix.md)。
- **Schema v3 兼容**：`outbound.thread_key` 可空列、`outbound_thread_sent(thread_key,status,sent_at)` 索引与回填仍保留于 schema v3，但 **自 v0.12.1 起不再是审核历史读源**（旧本地 `thread_key` 审核历史投影已退役）；保留列/迁移兼容、不改 schema。v2→v3 单向迁移、升级前必须备份、旧程序（≤0.11.1）拒绝打开 v3、回退只能恢复升级前备份等既有规则不变（§0 v0.12.0 历史快照、006 §9.4）。
- **发布门禁实跑（修复分支；自动化 + 文档/版本 + 合并前后主检出）**：聚焦 `channel-chat-history` 16、`review-read` 25、`reply-review` 36、`pipeline-review` 13、`api-routes` 47、`contract` 15 → 相关 6 文件 **152 passed**；`client-reviews` 25 通过（客户端未改）。修复分支全量 `pnpm test` 独立复跑多次 **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**（唯一 skip 既有 `knowledge-live`）；审查时高负载偶发既有 5s timeout / vitest worker 清理提示，重跑全绿（如实记录）。真实 DWS **只读**冒烟：群 `cidRWVQA+…` 返回真实同秒顺序最新 5 条与 raw desc 反转一致；DM 两类（open-id/user 参数路径）成功，其中实际返回 cid 与本地存储 cid 不同仍成功；无真实发送/写入。文档/版本提交 `70e3ff0` 后实跑 `pnpm docs:settings`（exit 0，64 fields）、`pnpm format:check`（exit 0）、`pnpm pack:check`（exit 0，16 artifacts, icon 711 bytes）、`pnpm typecheck` 与全量 `pnpm test`（exit 0，Duration 33.87s；`pnpm check` 未单独复跑）见 [WS23-fix1 报告](test-reports/WS23-fix1.md) §5.2；**合并前独立 verifier 于 HEAD `70e3ff0` 全门禁通过（check exit 0、1450+3、format/pack/docs:settings 零差异）；合并后 lead 于 `main` `c2ca023` 主检出实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest 81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests，Duration 41.97s；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN**。
- **尚未验证/限制**：无真实钉钉发送/订阅/回执 E2E、无真实浏览器/DSH 桌面端面板 E2E、无真实读屏验证；未改用户运行态 `state.db`；已合并 `main` `c2ca023`，未打 tag、未发布。历史每次仅一页 DWS `desc` 窗口（`--limit` 50–100 行；wanted=5 时 50），一页可读不足 wanted 返回已有、未做第二页续读；历史不缓存、不落库，每次加载实时查询 DWS，失败仅该目标卡降级。服务端批准 API 不因历史不可用拒绝，UI 既有门禁不变。审查时高负载偶发既有 5s timeout / vitest worker 清理提示已如实记录、重跑通过。
- **下一步**：仅真实浏览器/面板 E2E、真实钉钉发送与读屏验收，以及发布流程可选 tag/发布（均未执行）；合并、坐标回填已完成，后续仅文档回填提交见 `git log`。v0.12.0 快照（含其本地 thread 历史口径与 1424 passed 等当时测试数字）作为历史记录保留在下方 §0 及 [WS23 测试报告](test-reports/WS23.md)/[WS23 设计](pr/WS23-review-inbox.md)。

## 0. 历史快照：v0.12.0（WS23 消息审核收件箱；已通过 PR #3 合并到 `main` `c05a880`，已构建/验证；未打 tag、未发布）

- **状态/坐标**：**v0.12.0 已通过 [PR #3](https://github.com/Yeying-official/dsh-whale-chan/pull/3)（lead 审核记录为 COMMENTED review，结论审核通过可合并；PR state MERGED，mergedAt `2026-12-16T09:19:07Z`）合并到 `main`，merge commit `c05a880`（`chore(merge): ws23 message review inbox`，parents `1d2702b` + `6d972c1`），提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`；全部 56 个文件 / 5 个原提交 + merge commit 已在 `main`；本地 `main` 已 fast-forward 同步至 `c05a880`；已构建/验证；未打 tag、未发布 npm/GitHub Release**。提交说明：`d470747` 设计文档、`cab2d86` 后端、`4286157` 前端、`b1cd704` 文档/版本（v0.12.0）、`6d972c1` 最终验证与提交坐标记录、`c05a880` 合并提交；未修改用户运行态 `state.db`/设置；未在运行中的 DSH 重载本版 bundle。本次合并坐标回填仅在分支 `docs/ws23-merge-coordinates`（基于 `c05a880`）修改文档、不执行 Git 写命令；后续仅文档坐标回填提交见 `git log`。
- **版本与合约**：目标版本 `0.12.0`（`package.json`、`src/shared/limits.ts#PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处）；管理 API 24 → **27 条**；面板 8 → **9 页签**（新增第 3 个「审核」页签，hash `#reviews`，位于会话之后）；设置仍 **64 叶子字段 / 11 block**；`state.db` schema v2 → **v3**（`outbound.thread_key` 可空列 + `outbound_thread_sent(thread_key,status,sent_at)` + 额外实现索引 `decisions_status_updated(status,updated_at,id)`，按精确证据回填）；`engines.dsh`（`^0.2.1-rc.5 || ^0.3.0-rc.1`）、`dsh.compatibility`、依赖、`cordis.patch.yml` 未改；无新增 npm 依赖。
- **变更摘要**：新增 `ReplyReviewService`（app 层唯一审核编排，HTTP 只调它）与只读投影 `review-read.ts`；`Engine.queueReply` 可选人工审核来源（追加 `reply.approved` 并保留 `reply.queued`，事件仅标识）、新增 `Engine.rejectDraftReply`（终态 `rejected`，零 Outbound/零 send）；批准只取库内 `decision.draft.text` 与 `threadTarget(thread, message)`，不信任请求体、不重跑模型/闸门，命令与 `effects.enqueue('send', …)` 同一同步片段无 `await`；成功只到 `sending` 已入队，`sent` 才表示通道确认，`unknown` 不重发。面板只读卡展示原文/目标/同线程最近 5 条升序历史（SQL Top5 后再合并），确认弹窗、pending 防重与焦点圈定、常驻 live region、跨页超时核对且不自动重发 POST、降级禁用批准但可驳回、加载更多失败保留旧卡。详见 [WS23 验收报告](test-reports/WS23.md) 与 [WS23 设计及实施审核记录](pr/WS23-review-inbox.md)。
- **升级前备份与回退（重要）**：schema v3 为单向迁移；**升级前必须停写并一致备份 `state.db`**（在线 `sqlite3 .backup` 或停机复制整目录含 WAL/SHM）。旧程序（≤0.11.1）拒绝打开 v3；回退只能停新版、保留 v3 文件用于排查、恢复升级前备份的 `state.db`（匹配 WAL/SHM）后再以旧版启动；不支持删列/降 `user_version`/忽略版本读写。迁移失败事务回滚、v3 重开幂等，已由 `tests/review-migration.spec.ts` 验证。详见 [006 部署](006-deployment.md) §9.4/§10.8 与 [013 安全](013-security.md) §17。
- **发布门禁实跑（2026-12-16，Windows，Node `v24.15.0`，pnpm `11.4.0`）**：`pnpm typecheck` exit 0；`pnpm test` exit 0——**80 passed + 1 skipped 文件（81）/ 1424 passed + 3 skipped tests（1427）**，Duration `52.27s`；`pnpm check` exit 0（同计数，Duration `33.44s`）；`pnpm build` exit 0——`lib/client.js` 377.46 kB / gzip 78.36 kB、`lib/index.js` 537.30 kB / gzip 152.29 kB、`lib/index.d.ts` 0.90 kB / gzip 0.43 kB；`pnpm pack:check` exit 0——`16 artifacts, icon 711 bytes`（版本断言 `0.12.0`）；`pnpm docs:settings` 两次 exit 0，`wrote docs/011-settings-contract.md with 64 fields`，产物哈希一致（`685bbe47…18af89`）；`pnpm format:check` exit 0（修改文档经 Prettier 格式化后全仓通过）。逐 spec 数字与关键行为证据见 [WS23 验收报告](test-reports/WS23.md)（收尾最终复跑 `pnpm check` exit 0、Duration `32.00s`；其间一次中段复跑因既有 WS22 `channel-supervisor` 时序抖动失败 1 例，未改代码立即重跑通过，详见报告 §7.4；本版未做真实钉钉/浏览器/读屏验收）。**final-verifier 于 HEAD `b1cd704` 最终独立实跑首次即通过：`pnpm check` exit 0（typecheck 0 错误；Vitest 80 passed + 1 skipped 文件（81）/ 1424 passed + 3 skipped tests（1427）；Duration 38.28s；构建 `lib/client.js` 377.46 kB / gzip 78.36 kB、`lib/index.js` 537.30 kB / gzip 152.29 kB、`lib/index.d.ts` 0.90 kB / gzip 0.43 kB）；`pnpm format:check` exit 0（`All matched files use Prettier code style!`）；`pnpm pack:check` exit 0（16 artifacts, icon 711 bytes, version 0.12.0）；`pnpm docs:settings` exit 0（64 fields）后 `git diff --exit-code docs/011-settings-contract.md` exit 0（28,290 bytes，SHA-256 `685bbe…8af89`）；完成后 `git status` 干净；本次 check 出现 `[vitest-pool]` 终止 `tests/state.spec.ts` forks worker 的清理告警（该文件 16/16 passed、整体 exit 0，是运行器清理告警非断言失败；最终 verifier 未遇到断言失败）。独立 verifier 结论：产品代码/测试/门禁/核心需求覆盖通过，仅 F1 文档状态由后续仅文档回填关闭；真实钉钉/真实浏览器/读屏仍未验证。详见报告 §10。** **合并后主检出独立验证（lead，2026-12-16，`main` `c05a880`，`E:\DSHWork\dsh-Whale-chan-Assistant`）**：`pnpm check` exit 0（typecheck 0 错误；Vitest 80 passed + 1 skipped 文件（81）/ 1424 passed + 3 skipped tests（1427）；Duration 47.69s；build 成功 `lib/client.js` 377.46 kB / gzip 78.36 kB、`lib/index.js` 537.30 kB / gzip 152.29 kB、`lib/index.d.ts` 0.90 kB / gzip 0.43 kB）；stderr 仅 tsdown ESM 建议 WARN 与 vitest forks worker 退出清理告警（`passes.spec.ts`、`reply-review.spec.ts`，均 passed、整体 exit 0）；`git status` 干净。详见 [WS23 验收报告](test-reports/WS23.md) §11。
- **尚未验证/限制**：无真实钉钉账号发送/订阅/回执验收、无真实浏览器/真机面板 E2E、无真实读屏软件验证（审核页仅 jsdom 组件/查询/静态 CSS）；真实 `dws` 人工批准后的发送与恢复未活验。批准不重查设置、不撤销已入队发送；不可编辑、换目标、批量、撤回、重发；历史每线程最多 5 条且只含同 `thread_key` 入站（排除 echo）与 `status='sent'` 且 `sent_at` 非空出站，旧无归属 Outbound 保持 NULL 不入历史；无实时推送；极少数损坏/不可解码草稿行的接口映射不一致为既有非阻断 Minor（如不可解码 draft 的 reject 可能 500，正常数据不可达）。
- **下一步**：真实钉钉发送、真实浏览器/DSH 桌面端 E2E、真实读屏验收仍待后续；可在发布流程中按需打 tag/发布（本任务未执行）。本次合并坐标回填文档提交后，后续仅文档状态回填提交见 `git log`。

## 0. v0.11.0（WS22 · 全部会话）已合并 `main` 6d7c3f8；v0.11.1（WS22-fix1）历史快照：当时为修复候选，现已合并 `main` `1d2702b` 并带 annotated tag `v0.11.1`

- **v0.11.0 合并坐标**：`main` merge commit `6d7c3f8`（`chore(merge): ws22 all conversations monitoring`），parents `5ad6e660f334c006baa45531434f72a3c81695c2`（`5ad6e66`，v0.10.1）+ `715f00676ab46a543b0bd3672f653b685a6b00ab`（`715f006`，WS22 审核修复后的实现头）。来源分支 `feat/ws22-all-conversations`（worktree `dsh-b90ea7bd-a7df`）。提交链：`5f74781`（合约/通道）→ `a75b839`（策略/app）→ `7090fb3`（目标页/契约）→ `docs(ws22)` → `23a5cb4 chore(release): v0.11.0` → `715f006 fix(ws22): address independent review findings`（独立审核修复：N-3 全量 DM 绑定只认 dm 行、N-4 all 选项单例禁用、SF-1/SF-2 文档与现状回归）→ `6d7c3f8` merge。**截至本修复分支起点未观察到 annotated tag `v0.11.0`（`git tag --points-at main` 为空），未发布 npm、未创建 GitHub Release。**
- **v0.11.0 本版能力**：目标页可添加/开启/关闭/删除「全部会话」目标（`kind='all'`，固定 id `@all`、至多一条，新行默认 `review` / `manual` / `mentionOnly=true`）。启用时通道启动两条独立单键订阅（`user_im_message_receive_group_all`、`user_im_message_receive_o2o_all`），在快照 `health()` 中聚合为一条逻辑目标 `@all` 记录；消息仍归一化为具体 `group`/`dm`，`targetId='@all'`。沿用既有策略（v0.11.0 旧规则：disabled 显式行在 `all` 启用时仍压住 `all`；`all-dm` 不继承自聊放行——这两点在 v0.11.1 已被修订，见下）。线程仍按会话惰性建工作区：无标题全量群标题 `@全部` 加线程摘要、任务/回复/执行器共用目录、`all` 行备注不当标题、`all` 不预建不归档；关闭/删除 `all` 不删历史。第一版不做开启时间水位；schema 仍 v2、设置 64 字段/11 block、管理 API 24 条、面板 8 页签；回退到 ≤0.10.1 前先停用/移除 `all` 行（旧 strict schema 会把整个 `targets` 块回退为默认 `rows=[]` 并记 warning）。
- **v0.11.0 真实运行态（由 lead 只读诊断核实，2026-12-16）**：运行实例报告 `0.11.0`；通道 `@all` 聚合 ready（两条全量流各自 ready）；`dws event status` 显示 `o2o_all` consumer `received=2 dropped=0`；插件 state.db 重启后只写入一条全量群流的未 @ 群消息并正确 `deferred / not_addressed`（group-all receiving 与 earlyGate 工作），**没有任何 DM 消息或决策**。用户反馈通过会话 `owner-staff-id` 发消息没有回复：该 id 等于 `dws auth status` 的 `user_id`（主人自己的账号），既有线程 `dm:owner-open-id` `targetId=owner-staff-id`；用户设置旧显式 dm 行 `{kind:'dm', id:'owner-staff-id', label:'测试主人', replyMode:'auto', approvalMode:'auto-approve', enabled:false}`，其它 at-me/group/dm 行都 disabled，all 行 `{kind:'all', id:'@all', label:'all', mentionOnly:true, replyMode:'review', approvalMode:'manual', enabled:true}`。根因 1：`normalizeEvent` 在 all-dm 流仅靠 `selfConversation`（只认 `target.kind==='dm' && target.id===ownerUserId`）放行，all-dm 未继承；`o2o_all` 事件 `sender_open_dingtalk_id` 与 auth staff `user_id` 命名空间不同，靠 `ownerNick='测试主人'` 命中 `selfByNick` 被 `skip:'self'` 丢弃（无消息/线程/决策）。根因 2：即使放行，既有线程 `thread.targetId` 仍指向旧的已 disabled dm 行，`findTargetRow` 的 all 上下文 DM 分支返回绑定行时不看 enabled → 闸门 `target_disabled`，all 不接管；更一般地 `all` 启用时任何 disabled 显式 group/dm 行仍压住 `all`。诊断全程只读，未改动用户运行态 state.db/设置。
- **v0.11.1（WS22-fix1）历史快照（当时为修复候选；现已合并 `main` `1d2702b` 并带 annotated tag `v0.11.1`）**：分支 `fix/ws22-all-self-chat`（worktree `ws22-self-chat-fix`，基线 `main` `6d7c3f8`）；修复提交 `99711b4 fix(ws22): accept all-dm self-chat input and ignore disabled explicit rows`；自动化 75 files / 1326 passed + 3 skipped（其中 `channel-normalize` 自聊矩阵、`pipeline-all-conversations`、`brain-policy` 修订覆盖，完整见 [WS22-fix1 报告](test-reports/WS22-fix1.md)）；真实钉钉发送/浏览器/读屏仍未验证。
  - **修复 1（`src/channel/normalize.ts`）**：`selfAccepted = selfConversation || (isAll && deliveryKind === 'dm')`——全量单聊流（`o2o_all`）中被既有 `selfById`/`selfByNick` 识别为主人的发送者不再 `skip:'self'`，作为自聊输入继续（`kind:'dm'`、`targetId:'@all'`、`addressed:true`、`threadKey:'dm:<sender>'`），按 `all`/enabled 显式行策略回复或草稿；助手回复回流由分类前 `isEcho` 判 `deferred/echo`（模型不调用）。全量群流（`all-group`）主人自己的消息仍 `skip:'self'`；普通显式 dm/group/at-me 与显式自聊 `dm` 行旧路径不变。识别不出主人时（如 staff ownerUserId 与事件 open id 不同且 `ownerNick` 缺失/不匹配）all-dm 消息不过滤，按普通 DM 进入（SF-2 边界保留）。放行只绕过 self 丢弃，不绕过发送者名单/广播/限流/防环/审批。
  - **修复 2（`src/brain/policy.ts#findTargetRow`）**：`overridesAll(row) = !allActive || row.enabled === true`。`allActive===true` 时：群消息 addressed 且存在 enabled at-me 行→该行（保持）；否则仅取同会话 enabled 显式 group 行；否则回落 enabled all 行；单聊全量上下文中 creator 绑定 dm 行仅 enabled 时返回，身份匹配也只匹配 enabled dm 行，否则回落 all 行。disabled 显式 group/dm/at-me 行在 `all` 启用时被忽略，不再返回 `target_disabled`。enabled 显式行（含 `replyMode='off'`）仍优先治理。`allActive===false`（all 禁用/不存在）时 `overridesAll` 恒真，旧逻辑/旧测试完全保留（disabled 显式行仍 `target_disabled`、fromAll fallback、旧三字段 lookup 不变）。`earlyGateForGroup` 判定框架不改，随 `findTargetRow` 治理行变化：`all` 启用时 disabled 显式 group 行不再挡早停（治理行 enabled all，未 @ 群消息可 `not_addressed`）；`all` 未启用时旧行为不变。
  - **用户场景结果**：旧 dm 行 disabled + `all` enabled（配置不变）→ 旧线程由 enabled `all` 治理（默认 `review` 草稿不发送；`all` 设 `auto` 则自动回复到 `open:owner-open-id`）；若保留显式测试主人 dm 行 enabled（`replyMode='auto'`/`approvalMode='auto-approve'`），则它优先于 `all` 并自动回复/审批。运行反馈的「开启全部会话后自聊无回复」的两个原因均已修复（本地逻辑）。安全/运营含义：`all` 启用期间停用单条旧行不再排除该会话；要停止全量监控须停用/删除 `all`，或使用 enabled 显式行的 `replyMode='off'` 等。
- **v0.11.1 版本与契约**：`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 断言三处 `0.11.0 → 0.11.1`；`engines.dsh`、`dsh.compatibility`、依赖、`cordis.patch.yml`、schema、设置字段、路由、locale、面板 UI 均未改（仍 schema v2、64 字段/11 block、24 条 API、8 页签）。回退到 v0.11.0 无数据障碍但会恢复上述两个缺陷；回退 ≤0.10.1 前仍须先停用/移除 `all` 行。
- **v0.11.1 验证（自动化/fake dws 与真实 normalizeEvent + Runtime/SQLite/effects；不是活体验收）**：`pnpm typecheck` 通过；`pnpm test` **75 passed + 1 skipped（76 files）/ 1326 passed + 3 skipped（1329）**（v0.11.0 为 75/1317/3，净增 9 条：`brain-policy` 53→57、`pipeline-all-conversations` 19→24；`channel-normalize` 仍 41 条但修订 2 条旧断言并扩充矩阵；另改写旧 disabled-group 期望 2 条、pipeline 1 条）；原 16-spec 聚焦组 **430 passed**（v0.11.0 421+9；另扩展 17 spec 含 brain-classifier/core-engine 447 passed）；`pnpm build` 成功；`pnpm pack:check` 16 artifacts / icon 711 bytes（版本断言 `0.11.1`）；`pnpm format:check` 全绿；`pnpm docs:settings` 生成 64 字段且 `docs/011-settings-contract.md` 零差异。逐条命令、实际输出、改动理由与限制见 [WS22-fix1 报告](test-reports/WS22-fix1.md)，v0.11.0 完整历史见 [WS22 报告](test-reports/WS22.md)。
- **尚未验证/风险**：v0.11.1 修复后的真实账号验证尚未进行（由 lead 之后做）：真实 `o2o_all` 自聊事件入库、真实回复发送/送达、真实回帖回流被 `deferred/echo`、全量群流主人消息仍 `skip:'self'`、真实任务/审批、停止、`--ttl` 回放、并发权限/限流、真实字段与名单稳定性等；本轮仅在本地测试环境验证，不构成真机结论。v0.11.1 无 UI 改动，未在运行中的 DSH 重载。SF-2 身份命名空间边界仍在（识别主人依赖 id 等值或昵称严格相等；识别不出时 all-dm 按普通 DM 进入）；SF-1 名单只按交付 `senderId` 匹配的限制未改；未新增 review 草稿发送入口。
- **后续**：本修复分支不合并 `main`、不推送 tag、不发布 npm；由 lead 复跑门禁、审核并在真机验收后决定合并/版本发布。

## 0. v0.10.1（WS21）合并与 tag 后状态（已合并到 main，已创建并推送 annotated tag v0.10.1，未发布 npm）

日期 `2026-12-15`；`private: true`，不发布到 npm。

| 项                                                                                            | 合并后状态                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 版本                                                                                          | `0.10.1`（`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处一致；`engines`/依赖/`dsh.compatibility` 均未改）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 合并                                                                                          | **已完成**：PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）以 merge commit `8ab09072396ac01e18016d820f800ee10c380179`（`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）合并到 `main` 并同步 `origin/main`；来源分支 `fix/ws21-dws-body-stdin`（worktree 目录 `dsh-dd38669f-2b5e`）仍保留未删除；合并坐标回填提交见 git log                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 实现/文档切片                                                                                 | 基线 `609f7df`；实现 `b8cd762` + `0d48439`（生产仅改 `src/channel/{index,process,sender,types}.ts`）；文档/版本 `a3a8f63` + `84b4071`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 合约                                                                                          | 管理 API 仍 **24 条**；设置仍 **64 字段 / 11 block**；schema 仍 **2**、无迁移；面板仍 **8 页签**；`cordis.patch.yml` 未改；`docs/011` 仅生成、零 diff                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 自动化门禁（提交后最终独立复核，a3a8f63）                                                     | `pnpm check` exit 0，一次通过、无失败/复跑：75 files（74 passed + 1 skipped）/ 1222 tests（1219 passed + 3 skipped），Duration **25.14s**；tsdown build 成功（`lib/index.js` 492.50 kB、`lib/client.js` 330.13 kB）；聚焦 7 files / **108 passed**，6.19s；`pnpm format:check` 通过；`pnpm pack:check` → 16 artifacts / icon 711 bytes（断言 `0.10.1`）；`pnpm docs:settings` → 64 fields 且 `git diff --exit-code docs/011` 零差异；工作树干净。提交前取证实跑为 54.86s / 6.27s，计数一致（不同运行）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 真实 CLI 证据等级                                                                             | **非发送 dry-run**：v1.0.71 `.exe` 与 v1.0.72 npm shim 经生产 stdin 接缝、`--dry-run`、合成目标/key、默认配置；4 次运行全部 exit 0、`executed:false`、`preview_kind:"plan"`，98-byte 合成正文 SHA-256 `2005496666d14ca9bb2bdaee817b5e96cac451bda843f5253b6f7632ea043f31` 与计划回显逐字节相等。**未真实发送/订阅/改设置/授权**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 真机验收                                                                                      | **未做真实送达/渲染验收**；运行时版本/健康已于 2026-12-15 09:20Z 只读 HTTP 核验（运行实例 `0.10.1`、健康全绿，见 §2.1 与 §4.6），但**不等同真实钉钉消息验收**。真实钉钉送达、服务端渲染、真实文件发送、真实 256 KiB 超限、旧版 `dws` 1.0.66 的 stdin 支持、真实 `--profile`+stdin、macOS/Linux 均未验证；channel `idle: no enabled targets`，未真实发送/订阅                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 合入后主检出重建/独立验证（已核验；main `5f9f717`，2026-12-15，由 `main-rebuilder` 独立执行） | `pnpm install --frozen-lockfile` exit 0（Already up to date，无锁改动）；`pnpm check` **exit 0 一次通过**：typecheck 0 错误，vitest 75 files（74 passed + 1 skipped）/ 1222 tests（1219 passed + 3 skipped），Duration **25.34s**（08:58:51–08:59:30 UTC）；tsdown 成功（`lib/index.js` 492.50 kB / gzip 139.04 kB、`lib/index.d.ts` 0.90 kB、`lib/client.js` 330.13 kB / gzip 68.75 kB），仅通用 WARN 建议 ESM，无失败/超时/复跑；`pnpm pack:check` exit 0（16 artifacts / icon 711 bytes / version `0.10.1`）；`pnpm docs:settings` 64 fields 且 `docs/011` 零差异。重建产物静态核验：`lib/index.js` 492503 bytes，mtime UTC `2026-12-15T08:59:30.191Z`，SHA-256 `c778d4e4bae20d8f47b9fb8e49aa6bba5a97f74a9b49fb3f9e80776cc50bc0eb`，含 0.10.1/`--body-stdin`/`runWithInput`/`buildSendRequest`/`runWithInput is missing`/新发送形态，不含旧 `buildSendArgs` 与旧 `args.push('--markdown', outbound.text)`；`lib/client.js` 330126 bytes，SHA-256 `aca397dff4c0236a01c88a7de2c6c395f4ef51b1cd7bfcdce4b7c15f40ea34f6`（client 不内嵌版本串）。工作树干净，HEAD=origin/main=`5f9f717`（本次回填前）；合并 `8ab0907` + docs 回填 `5f9f717` 已推送 `origin/main`。详见 [WS21 测试报告](test-reports/WS21.md) §4.5 |
| 官方 `pnpm format:check`（主检出）                                                            | **exit 1（环境性非绿项）**：Prettier 扫描到被 `.gitignore` 忽略的 `.agents/worktrees/*/docs/011-settings-contract.md` 10 个嵌套 worktree 副本有格式问题，不是主检出跟踪文件被改；未运行 `--write`、未改 `.prettierignore`。限定主检出跟踪文本文件检查通过（`All matched files use Prettier code style!`）；不能写成全门禁绿。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| tag                                                                                           | **已完成**：annotated tag `v0.10.1` 已创建并推送 `origin`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，peeled 指向 `a895bf6cb0ad091e64159ef339dc23eb44836b34`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800）；本地与 `origin` 均已存在；后续文档/坐标回填提交在 tag 之后，见 git log/PR，tag 保持固定                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 发布 / 发布后验证                                                                             | **未发布 npm、未创建 GitHub Release**；仅创建并推送 tag；发布后独立验证未做（用户报告已人工验证；助手未独立查看具体消息，自动化/运行时激活证据不等同独立消息验收）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 运行时复核（2026-12-15 09:20Z）                                                               | **用户已人工重启 DSH，运行中插件实际报告 `0.10.1`，健康检查全绿；磁盘/元数据/运行实例三者已对齐 `0.10.1`**。`GET /whale-chan/api/state` 返回 `ok:true,name:"dsh-whale-chan-assistant",version:"0.10.1",startedAt:"2026-12-15T09:17:57.002Z"`（=17:17:57 Asia/Shanghai，晚于重建产物 mtime；旧实例 `05:59:43.984Z`/`0.10.0`）；`GET /health` 为 `ok:true,status:"ok"`，各项检查 ok（channel `idle: no enabled targets`、effects 0 pending/0 dead、`dws.available/authenticated:true`、`binaryPath:"dws"` 为运行时自报、不推断具体 `dws.exe` 版本）。真实钉钉送达/渲染仍未验证；channel idle 无启用目标，未真实发送/订阅；annotated tag `v0.10.1` 已创建并推送 `origin`（指向 `a895bf6`，tag 对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`）；未发布 npm、未创建 GitHub Release                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 文档                                                                                          | `CHANGELOG.md` 顶部新增 `## [0.10.1] - 2026-12-15`（保留旧版本）；README、006/007/008/009/010/012/013/兼容矩阵/PROGRESS 更新当前口径；新增 [WS21 设计](pr/WS21-dws-body-stdin.md) 与 [WS21 测试报告](test-reports/WS21.md)；WS2 设计与 WS8 真机报告中的旧 `buildSendArgs`/argv 描述只加“历史，已被 WS21 取代”注记，不改当时结论；`docs/011` 不手改；`docs/005` 无关未改                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 回退                                                                                          | 代码/数据可回到 0.10.0（schema 仍 2、无迁移）；但会重新暴露 Windows shim 多行正文截断且回执成功的缺陷。回退期间避免经 `.cmd` 发多行正文                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## 1. 发布决策（v0.10.0 历史）

| 项         | 规则                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 版本       | `0.10.0`；`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处一致                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 版本真源   | `tests/contract.spec.ts` 断言 manifest 版本等于 `PLUGIN_VERSION`；`check-pack` 再断言一次                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 宿主兼容   | `engines.dsh = "^0.2.1-rc.5 \|\| ^0.3.0-rc.1"`；`dsh.compatibility.dshReleases` 同时标记 `0.2.1-rc.5` 与 `0.3.0-rc.1`。**注意**：0.3.0 的 `DshManifest` 已不读 `dsh.compatibility`，实际门禁只有 `engines.dsh`；该 map 是本项目自有的人类可读声明 + `check-pack` 断言，不要删除                                                                                                                                                                                                                                                                         |
| 合约       | 管理 API 仍 **24 条**（本版不加路由、不改路由语义）；设置仍 **64 字段 / 11 block**；schema 仍 **2**、无迁移；面板仍 **8 个页签**；`cordis.patch.yml` 未改                                                                                                                                                                                                                                                                                                                                                                                               |
| 发布渠道   | `private: true`，**不发 npm**；以本地目录或归档 bundle 安装到 DSH                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 产物       | `pnpm build` 生成 `lib/`；`npm pack --dry-run` 为 **16 个 artifacts**（与 v0.9.0 相同），icon 711 bytes                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 文档       | `docs/` 与 `CHANGELOG.md` **只在仓库/发行页**；npm 包只含 `README.md` 与运行产物，README 里的 docs 链接包内不可达                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 合并与发布 | **已完成**：`--no-ff` 合并到 `main` `039988a`（`chore(merge): ws20 dsh 0.3 compatibility`，parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头），20 files / +2125 −1480）；annotated tag `v0.10.0` 打在 `039988a`（message `v0.10.0: DSH 0.3.0-rc.1 compatibility`，本地、未 push）；合并后主检出 `pnpm install --frozen-lockfile && pnpm build && node scripts/check-pack.mjs` 成功（16 artifacts / icon 711 bytes），`set_bundle(enabled=true)` → `applied`、`list_bundles` 显示 `0.10.0` 且无错误、面板仍渲染、`GET /whale-chan/api/health` 仍 200 |

## 2. 发布门禁

在干净工作区（`git status --porcelain` 为空）按顺序执行：

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm format:check
pnpm build
node scripts/check-pack.mjs
pnpm docs:settings
git diff --exit-code docs/011-settings-contract.md
git status --porcelain
```

本次在 WS20 工作树（`dsh-d1e7174a-2032`，分支 `feat/ws20-dsh-0.3-compat`，基线 `0ff96ba`）实跑 `pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm pack:check`、`pnpm format:check`、`pnpm docs:settings`；数字如下（**本分支实测，2026-12-14**）：

- `pnpm typecheck`：0 错误；
- `pnpm test`：**74 files（73 passed + 1 skipped）/ 1180 passed / 3 skipped**（跳过的是 `tests/knowledge-live.spec.ts` 的 3 条真机用例）；
- `pnpm build`：成功（宿主 ESM + 客户端 CJS）；ESM `lib/index.js` **490.66 kB**（gzip **138.43 kB**）、`index.d.ts` **0.90 kB**；CJS `lib/client.js` **330.13 kB**；
- `pnpm format:check`：`All matched files use Prettier code style!`；
- `pnpm pack:check`：`pack check passed: 16 artifacts, icon 711 bytes`，版本断言 `0.10.0`；
- `pnpm docs:settings`：`wrote docs/011-settings-contract.md with 64 fields`；
- `git diff --exit-code docs/011-settings-contract.md`：无输出（生成器输出与已提交的 011 一致；本版**没有**手改 011）；
- `git diff --check`：无空白错误。

**运行期的红与复跑（如实记录，不当成“从未失败”）**：

| 序  | 场景                             | 结果                                                                                                                                                                                               |
| --- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a   | 10:25 全量（协调者独立复核）     | exit 0：74 files / 1180 passed / 3 skipped；伴随一条 `[vitest-pool]` worker 回收告警（`client-audit.spec.ts`，用例已通过）                                                                         |
| b   | 10:33 全量（文档任务并行负载下） | **exit 1**：`channel-facade` / `channel-review` / `channel-supervisor` 各一条用例 5000 ms 超时；本版未改 `src/channel`                                                                             |
| c   | 10:35 单独复跑上述 3 个 spec     | exit 0：29 passed                                                                                                                                                                                  |
| d   | 实现期另一次全量                 | 6 个 vitest runner 级错误（只执行 68/74），随后重跑通过（来自实施报告）                                                                                                                            |
| e   | 11:02 最终干净全量复跑（协调者） | **exit 0**：74 files（73 passed + 1 skipped）/ 1180 passed / 3 skipped，Duration 32.30s；伴随一条 `[vitest-pool]: Timeout terminating forks worker ... channel-ttl.spec.ts` 告警，该文件用例已通过 |

测试数相对 v0.9.0（**73 files / 1178 passed / 3 skipped**）增加 **+2 passed、+1 file**：新增 `tests/host-route.spec.ts`（2 例，钉住管理路由的 `kind`/`path`/`auth` 与“缺头即 403”）；`tests/contract.spec.ts` 数量不变（14 例），只把 manifest 断言同步成双区间与两条 `compatibility`。逐项见 [WS20 报告](test-reports/WS20.md) §4。

### 2.1 v0.10.1 合入后主检出独立重建/验证（已核验；2026-12-15，main `5f9f717`）

由 `main-rebuilder` 在主检出独立执行：

- `pnpm install --frozen-lockfile` exit 0（`Already up to date`，无锁文件改动）。
- `pnpm check` **exit 0，一次通过**：typecheck 0 错误；vitest 75 files（74 passed + 1 skipped）/ 1222 tests（1219 passed + 3 skipped），Duration **25.34s**（08:58:51–08:59:30 UTC）；tsdown 成功：`lib/index.js` 492.50 kB（gzip 139.04 kB）、`lib/index.d.ts` 0.90 kB、`lib/client.js` 330.13 kB（gzip 68.75 kB）；仅 tsdown 通用 `WARN`（建议 ESM 代替 CommonJS），无测试失败/超时/复跑。
- `pnpm pack:check` exit 0：16 artifacts / icon 711 bytes / version 断言 `0.10.1`；`pnpm docs:settings` 生成 64 fields，`git diff --exit-code docs/011-settings-contract.md` exit 0 零差异。
- **官方 `pnpm format:check` 在主检出 exit 1（环境性非绿项）**：Prettier 扫描到被忽略的 `.agents/worktrees/*/docs/011-settings-contract.md` 10 个嵌套 worktree 副本有格式问题，不是主检出跟踪文件被改；未运行 `--write`、未改 `.prettierignore`。限定主检出跟踪文本文件检查通过（`All matched files use Prettier code style!`）。不写成全门禁绿；分支 worktree 此前通过，但主检出官方命令本次 exit 1。
- 重建产物静态核验：`lib/index.js` 492503 bytes，mtime UTC `2026-12-15T08:59:30.191Z`，SHA-256 `c778d4e4bae20d8f47b9fb8e49aa6bba5a97f74a9b49fb3f9e80776cc50bc0eb`；包含 0.10.1、`--body-stdin`、`runWithInput`、`buildSendRequest`、`runWithInput is missing` 与新发送形态；不含旧 `buildSendArgs`、不含旧 `args.push('--markdown', outbound.text)`。`lib/client.js` 330126 bytes，SHA-256 `aca397dff4c0236a01c88a7de2c6c395f4ef51b1cd7bfcdce4b7c15f40ea34f6`（client 不内嵌版本串，不影响 host 版本）。
- 工作树与产物：`main = origin/main = a4faed7`、`git status --short --branch` 干净（当前文档回填提交坐标见 git log/PR）；`lib/index.js` 为重建产物（mtime UTC `2026-12-15T08:59:30.191Z`，492503 bytes，含 0.10.1/`--body-stdin`/`runWithInput`，不含旧 `buildSendArgs`）。合并 `8ab0907` + docs 回填 `5f9f717`/`a4faed7` 已推送 `origin/main`。
- 运行时复核（2026-12-15 09:20Z / 17:20 Asia/Shanghai，`lead` 只读 HTTP，新 GUI URL `http://127.0.0.1:62313`）：**用户已人工重启 DSH，运行中插件实际报告 `0.10.1`，健康检查全绿；磁盘/元数据/运行实例三者已对齐 `0.10.1`**。`GET /whale-chan/api/state`（带 `x-whale-chan-request: 1`）返回 `ok:true`、`name:"dsh-whale-chan-assistant"`、`version:"0.10.1"`、`stateDir:"C:\\Users\\admin\\.dsh-whale-chan"`、`startedAt:"2026-12-15T09:17:57.002Z"`（=2026-12-15 17:17:57 Asia/Shanghai；晚于重建产物 mtime `2026-12-15T08:59:30.191Z`，旧实例为 `05:59:43.984Z`/`0.10.0`）。`GET /health`（`observedAt:2026-12-15T09:20:23.040Z`）返回 `ok:true,status:"ok"`，checks 全部 ok：state/stateDir writable/database schema v2/lock/settings/prompts/effects（0 pending/0 dead）/channel（`idle: no enabled targets`）/auth（`dws authorization valid`）/executor idle；`dws.available:true,authenticated:true,binaryPath:"dws"`（运行时自报解析结果，不推断具体 `dws.exe` 版本）。真实钉钉多行送达/服务端渲染与真实文件发送仍未验证，channel idle 无启用目标，未真实发送/订阅。详见 [WS21 测试报告](test-reports/WS21.md) §4.6。

## 3. 版本与变更日志

> **当前版本注记（v0.12.1，2026-12-17）**：当前版本为 `0.12.1`，已通过 PR #5 合并到 `main` `c2ca023`，主检出检查通过；未打 tag、未发布 npm/GitHub Release（变更见 [CHANGELOG](../CHANGELOG.md) `[0.12.1]`、[WS23-fix1 报告](test-reports/WS23-fix1.md)）。下方 §3 的 `0.10.0` 检查清单与历史发布记录保留不改写；v0.12.1 仅版本三处 `0.12.0 → 0.12.1` 与审核历史读源纠正，管理 API 仍 27、设置仍 64/11、面板仍 9 页签、schema 仍 v3。

- [x] `package.json` → `"version": "0.10.0"`；`engines.dsh` 双区间；`dsh.compatibility` 新增 `0.3.0-rc.1`；devDeps 对齐 `0.3.0-rc.1`、`cordis 4.2.0`、`schemastery 3.20.0`、React 19；peerDeps 改双区间
- [x] `src/shared/limits.ts` → `PLUGIN_VERSION = '0.10.0'`
- [x] `scripts/check-pack.mjs` → 版本断言 `0.10.0`；`engines.dsh` 断言改双区间；`compatibility` 改为逐条校验两个宿主版本
- [x] `src/app/http.ts` → 新增导出 `managementRoute()`（`prefix` / `/whale-chan` / `auth: 'anonymous'`），`registerHttp` 改用它，并补三层鉴权注释（`62495ab`，+6/−2）
- [x] `src/client/locale.ts` → 类型增强说明符改为 `@deepseek-ai/dsh-client-ui-slots/client`
- [x] `tests/host-route.spec.ts` → 新增 2 例（路由形状与缺头 403）
- [x] `tests/contract.spec.ts` → manifest 断言同步（14 例不变）
- [x] `CHANGELOG.md` → `## [0.10.0] - 2026-12-14`，含摘要、Added / Changed / Fixed / Security / Migration / Known limitations；`0.9.0` 及更早段落保留
- [x] `docs/compatibility.md` → 适用版本 `0.10.0`、最后核对 2026-12-14、§2 版本表新增 `0.3.0-rc.1` 与 §2.1 真实装载证据、§5.10 兼容修复小节、判定流程更新
- [x] `docs/PROGRESS.md` → 快照时间 2026-12-14、WS20 行（分支/提交/门禁/真机）、发布坐标已回填（`039988a` / `v0.10.0`）
- [x] `README.md` → v0.10.0 状态、DSH 兼容表、架构与路由说明补 `managementRoute`、安装后验证版本 `0.10.0`、WS20 PR/报告索引、文末当前版本
- [x] `docs/006-deployment.md` → §1 宿主要求、§10.5 升级到 0.10.0（DSH 0.3.0-rc.1 要求、重载生效、无迁移、`auth` 语义、回退注意）
- [x] `docs/007-architecture.md` → §6.5 `managementRoute()` 与三层准入、§8 测试索引加 `tests/host-route.spec.ts`、§9 两条宿主兼容限制、状态行
- [x] `docs/010-design.md` → 版本 `0.10.0`、§7 路由暴露面的同源威胁模型、§8 管理路由只对本机同源开放、§10 兼容声明
- [x] `docs/013-security.md` → §2 控制表同源 API 行、§14 管理路由的鉴权分层（不是新增匿名面、`anonymous` 只跳过凭据认证）
- [x] `docs/008-cookbook.md` → 门禁数字（74 / 1180、16 artifacts、64 字段）、§6.0 改宿主兼容声明的步骤、宿主接缝测试策略
- [x] `docs/011-settings-contract.md` → **未改**；`pnpm docs:settings` 重新生成后无差异（64 字段）
- [x] `docs/005-panel.md` / `docs/009-dws-protocol.md` → **未改**：本版没有面板页签/字段变化，也没有 `dws` 协议变化
- [x] `docs/pr/WS20-dsh-0.3-compat.md` → 需求、根因证据、决策与取舍、文件级改动、测试证据、安全影响、兼容/回退、已知限制
- [x] `docs/test-reports/WS20.md` → 代表性通过运行、逐 spec 增量、运行异常与复跑、真机装载与面板/网络证据、覆盖矩阵、未覆盖项
- [x] 合并坐标：`039988a`（`chore(merge): ws20 dsh 0.3 compatibility`，parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头），20 files / +2125 −1480）；分支提交 `4585f15`、`3f49059`、`3e67cb4`、`62495ab`、`71d2ed0`、`d4dd934`、`95cc6ad`、`b29a1c4`、`949fa3d`；坐标回填提交见 `git log`
- [x] 发布 tag：`v0.10.0`（annotated，打在 `039988a`，message `v0.10.0: DSH 0.3.0-rc.1 compatibility`，本地、未 push）
- [x] 最终干净全量复跑：2026-12-14 11:02:06 `pnpm test` exit 0（74 files / 1180 passed / 3 skipped，Duration 32.30s；`channel-ttl` 的 worker 回收告警不影响结论）；运行期异常见 §2 a–e 与 [WS20 报告](test-reports/WS20.md) §6/§10
- [ ] 真实钉钉链路：订阅、收发、任务批准/执行与文件投递仍未在 0.3.0 上验证（本版未做）

## 4. 安装与卸载

本版**没有**安装方式变化（不新增 profile 步骤、不改 bundle 结构、不改打包文件清单），但**宿主版本要求变了**：v0.9.0 在 `0.3.0-rc.1` 上会被 `plugin-compatibility` 拒绝装载，必须先换成本版。

### 4.1 桌面端（推荐）

1. 启动 DSH Desktop `0.2.1-rc.5` 或 `0.3.0-rc.1`，打开侧栏「插件」→「添加插件」。
2. 选择「安装第三方插件」，在「包名或地址」填本仓库的绝对路径（本地目录会以 `link:` 依赖写入 `desktop` profile）。
3. 安装完成后按提示重启 DSH，或停用→启用一次 bundle；在 `0.3.0-rc.1` 上实测 `set_bundle(enabled=true)` 返回 `application: applied`，无需重启。
4. 侧栏出现「DSH助理」，面板显示 `0.10.0`。
5. 卸载/停用：「插件」→「已安装」→ 停用或卸载，重启 DSH。状态目录与工作区目录**不会**自动删除。

> 从 v0.9.0 升级时注意顺序：**先升插件到 0.10.0，再升 DSH 到 0.3.0-rc.1**，中间没有插件被停用的窗口；反过来升级会有一段“bundle 被 `incompatible-version` 停用”的窗口。

### 4.2 自建 profile（CLI）

```bash
# 安装本地目录；CLI 把参数转发给 profile 内的 pnpm
dsh plugin --profile <name> add <repo-path>

# 卸载
dsh plugin --profile <name> remove dsh-whale-chan-assistant
```

`desktop` profile 由桌面端保留，不走这个入口；不要在桌面端运行时手动改 profile 的 `package.json`。

### 4.3 安装后验证

- `GET /whale-chan/api/state` 返回 200，版本 `0.10.0`，管理请求带 `x-whale-chan-request: 1`。**这一条同时验证管理路由的 `auth` 声明**（本轮真机实际取样的是 `overview`/`tasks`/`audit`/`health` 四条只读路由，`/state` 没有单独取样）：在 `0.3.0-rc.1` 上漏声明会让请求进入宿主凭据认证链（是否被放行取决于 `dsh-client-connection` 的认证实现，未做对照实验）。
- 面板有**八个页签**，顺序为概览、会话、任务、目标、人设、知识库、设置、审计。
- 设置页有 **8 个子块**（监控/回复/检索/任务/任务成果投递/模型/DWS 通道/高级），保存草稿后回读 revision 正常；`GET settings` 仍返回 64 个叶子字段 / 11 个 block。
- 概览健康检查：`dws` 可用、`stateDir` 可写、数据库 schema **v2**、`lock`/`settings`/`prompts` 正常；`channel` 在没有启用目标时为 `idle`，这是正常状态。
- `API_ROUTES` 仍为 **24 条**；`GET channel` / `GET knowledge` / `GET persona` / `GET targets` 的响应形状与 v0.9.0 相同。
- 插件管理器里 `dsh-whale-chan-assistant` 版本为 `0.10.0` 且**没有** `incompatible-version`；本插件的 `dsh.compatibility` 标记了当前宿主版本。
- `cordis.patch.yml` 已生效：面板出现，两套 preset 行 active（日志无 `agent-preset/not-found`）。

> **0.10.0 的真机证据只到“装得上、打得开、读得通”**：装载/启用/8 页签/四条只读路由 200 已观察；**真实钉钉订阅、收发、任务执行与文件投递没有在 0.3.0 上跑过**，`0.2.1-rc.5` 也没有在本轮重跑。上面列的是安装后**应当看到**的形态，除已标注为真机观察的项外，其余由自动化门禁与 v0.9.0 的历史证据支撑。

## 5. 打包与产物

```bash
pnpm build
npm pack --dry-run --json --ignore-scripts
```

16 个 artifacts（与 v0.9.0 相同；列表自 v0.7.0 新增 `prompts/knowledge.md` 后未变；WS20 没有新增打包文件，`managementRoute()` 打进 `lib/index.js`）：

```text
package.json
README.md
LICENSE
cordis.patch.yml
assets/icon.svg
lib/index.js
lib/index.d.ts
lib/client.js
prompts/safety.md
prompts/persona.md
prompts/classifier.md
prompts/reply.md
prompts/research.md
prompts/knowledge.md
locale/zh.json
locale/en.json
```

- `src/`、`tests/`、`docs/`、`CHANGELOG.md` 不在包内；不要为了 README 的 docs 链接把 docs 加进 `files`，否则会改变 16 artifacts 的约定。
- `npm pack` 产物只用于归档/内部分发；仓库 `private: true`，不执行 `npm publish`。

## 6. 真机验收

真机只允许在测试群进行，按级别放行；每级失败都停在该级，不跳级。

> **v0.10.1（WS21）说明（2026-12-15）**：v0.10.1 已通过 PR #2 合并到 `main`（合并已完成；annotated tag `v0.10.1` 已创建并推送 `origin`，指向 `a895bf6`；未发布 npm、未创建 GitHub Release），但**没有做真实送达验收**，合并也不等同真机送达。已有证据是自动化（含 Windows `.cmd` 包装对照）与真实 CLI **非发送** `--dry-run`（`executed:false`）；真实送达/渲染、真实超限、真实 `--profile` 组合、旧版 `dws` 1.0.66 的 stdin 支持与 macOS/Linux 均未验证。正式放量前应在获授权的测试目标按 T2 发送一条多行正文，核对钉钉端完整显示、无截断、回执与实际一致。以下 v0.10.0 表格为历史记录。

**v0.10.0 不重跑 T0–T4**（回复、分类、任务与投递逻辑均未改）。本版新增的真机证据只有“宿主兼容”一条，**已通过**；真实钉钉链路仍未验证。

| 级别              | 目标                                         | 本版处理                                                                                                                                                                                                                                                       | 证据/通过标准                                                                                      |
| ----------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 宿主兼容（本版）  | 在 DSH `0.3.0-rc.1` 上装载、启用、打开面板   | **已做（2026-12-14）**：`list_bundles` → `0.10.0`、无 `incompatible-version`；`set_bundle(enabled=true)` → `application: applied`；8 页签渲染；概览健康全绿；`overview`/`tasks`/`audit`/`health` 全 200 `application/json`；无插件相关 4xx/5xx 与 console 错误 | [WS20 报告](test-reports/WS20.md) §7                                                               |
| T0–T2             | 认证/发现、目标校验、单条文本发送            | 不重跑（通道与发送逻辑未改）；`0.2.1-rc.5` 未在本轮重跑                                                                                                                                                                                                        | [WS8 报告](test-reports/WS8-live.md)；v0.5.0 的订阅/单聊待补验见 [WS15 报告](test-reports/WS15.md) |
| T3                | 群内 @ 自动回复                              | 不重跑（分类/策略未改）                                                                                                                                                                                                                                        | [WS8 报告](test-reports/WS8-live.md)                                                               |
| T4                | 任务批准与执行                               | 不重跑（执行器与投递逻辑未改）                                                                                                                                                                                                                                 | 同 v0.5.0；清单解析由 `executor-task` 覆盖                                                         |
| 真实钉钉链路      | 订阅 → 收发 → 分类 → 回复 → 任务 → 回帖/投递 | **未做**：本轮只读页面与插件管理器，没有在 0.3.0 上跑过真实消息                                                                                                                                                                                                | —                                                                                                  |
| 任务成果外发      | 真实任务写清单 → 文件经 `dws` 发到人/群      | 历史（v0.9.0）：仍**未做**，只有 fake `dws` 与单元/集成测试                                                                                                                                                                                                    | [WS19 报告](test-reports/WS19.md) §5                                                               |
| 自聊单 / 审批模式 | 真实账号往返、自动派工                       | 历史（v0.8.0）：仍未做真实账号验证                                                                                                                                                                                                                             | [WS18 报告](test-reports/WS18.md) §5                                                               |
| 知识库（HTTP）    | 真实 MCP：探测、检索、错误 key、不泄漏       | 历史（v0.7.0，2026-11-30）：`tools=14`、`toolFound=true`、探测 54 ms、检索 416 ms、面板 338 ms；错误 key → `unauthorized`                                                                                                                                      | [WS17 报告](test-reports/WS17.md)                                                                  |
| 归档/恢复         | 归档当前回复器后下一条消息换会话             | 沿用 v0.4.0 的定向真机验活                                                                                                                                                                                                                                     | [WS14-live](test-reports/WS14-live.md)                                                             |

v0.10.0 下次真机窗口建议（不要把结果提前写成既成事实）：

1. **只读对照**：在 `0.3.0-rc.1` 上分别用 0.10.0 与“临时去掉 `auth` 声明”的构建各发起一次 `GET /whale-chan/api/state`，记录宿主凭据认证链的实际行为（本轮没做这个对照实验，因此文档只写“语义变化”，不写“已观察失败”）。**只在测试 profile 做，验完还原。**
2. **真实链路**：按 T1 → T2 → T3 → T4 顺序在测试群跑一遍，重点确认 0.3.0 下 `dws event consume` 子进程、发送回执与任务会话创建没有变化。
3. **回退演练**：先记录 0.9.0 在 `0.3.0-rc.1` 上确实会被 `incompatible-version` 拒绝（预期），再验证 0.10.0 可重新启用；同时确认 `state.db` schema 未被改写。
4. 补验前先备份 `stateDir`，只在测试群或自己的单聊执行。

记录要求：

- 证据写入 `docs/test-reports/WS20.md`：口令式命令、脱敏输出与结论齐全，日期、DSH 版本、`dws` 版本、OS、Node 一个不少。
- 截图必须裁掉真实群名、成员昵称、账号 id 与消息正文；本版没有新增浏览器截图。
- 验收后把测试群目标设为 `enabled=false`（保留该行与工作区），让通道回到 `idle: no enabled targets`。
- v0.9.0 及更早的真机待办不变（文件发送、自聊单、审批模式、知识库面板、订阅/单聊、回复预算/重试），本版没有补验。

## 7. 打 tag（v0.10.1 已执行 annotated tag；v0.10.0 历史记录保留）

> **v0.10.1 已合并到 `main`（`8ab0907`）并已创建、推送 annotated tag `v0.10.1`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6cb0ad091e64159ef339dc23eb44836b34`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800；本地与 `origin` 均已存在，peeled=`a895bf6`）；后续文档/坐标回填提交在 tag 之后，见 git log/PR，tag 保持固定。** 本节及以下命令/坐标是 v0.10.0 的历史发布记录，不适用于 v0.10.1；v0.10.1 仅完成打 tag，未发布 npm、未创建 GitHub Release，未做发布后独立验证。

`v0.10.0` 的合并与 tag **已由协调者执行**：`--no-ff` 合并到 `main` `039988a`（parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头）），annotated tag `v0.10.0` 打在该提交上（本地、未 push）。实际命令形状：

```bash
# 最终门禁（干净工作区）
pnpm check
pnpm format:check
node scripts/check-pack.mjs
git status --porcelain

# 合并（--no-ff）
git switch main
git merge --no-ff feat/ws20-dsh-0.3-compat

# annotated tag（合并提交产生后执行）
git tag -a v0.10.0 -m "v0.10.0: DSH 0.3.0-rc.1 compatibility"
git show --stat v0.10.0
```

- tag message 为 `v0.10.0: DSH 0.3.0-rc.1 compatibility`（见文首）；合并提交与 tag 坐标均为 `039988a`。
- 分支内坐标：基线 `0ff96ba`，实现 `4585f15` / `3f49059` / `3e67cb4` / `62495ab`，其后为 `71d2ed0` / `d4dd934` / `95cc6ad` / `b29a1c4` / `949fa3d` 五个文档提交（共 9 个分支提交 + 1 个 merge）。
- tag 指向的提交应包含版本 bump、`engines.dsh` 与 `compatibility`、路由 `auth` 声明、客户端说明符、`host-route` 测试，以及 README / CHANGELOG / 006 / 007 / 008 / 010 / 012 / 013 / 兼容矩阵 / PROGRESS / WS20 PR 与报告；`docs/011` 无差异（不需要改动）。
- 打 tag 后如需归档，再执行 `npm pack --ignore-scripts`；产物不入库（`.gitignore` 已忽略 `*.tgz`）。

## 8. 回滚

发布出问题时按“先停、再保数据、最后换版本”的顺序：

1. **停用/卸载 bundle**：DSH 桌面端「插件」→ 已安装 → 停用或卸载，重启 DSH；侧栏入口消失，面板路由不再挂载。
2. **保留状态目录**：不要卸载时顺手删 `~/.dsh-whale-chan`。其中是消息、任务、批准、审计与设置历史，删除不可恢复；会话工作区默认也在其下的 `workspaces/`。
3. **备份**：停机后等 `state.db-wal` 消失（或已合并），复制整个 `stateDir`（含 `workspaces/`）；在线备份用 `sqlite3 state.db ".backup '<backup>.db'"`。
4. **回退版本（关键）**：0.10.0 与 0.9.0 **没有 schema 差异**（仍是 2），`state.db`、工作区与会话 generation 都能被 0.9.0 打开；但 **0.9.0 在 `0.3.0-rc.1` 上会被 `incompatible-version` 重新拒绝装载**（它的 `engines.dsh` 只有 `^0.2.1-rc.5`）。因此：
   - 如果宿主仍是 `0.2.1-rc.5`：直接换回 0.9.0 即可，行为与发布前一致；
   - 如果宿主已经是 `0.3.0-rc.1`：必须**同时把 DSH 降回 `0.2.1-rc.5`**，否则只能停留在 0.10.0 或更新版本。
5. **回退后的行为差异**：管理路由不再有显式 `auth` 声明——在 `0.2.1-rc.5` 上没有影响（`register` 本来就忽略该键）；客户端槽位说明符回到旧路径，也只影响 0.2.1 类型下的编译（本仓库的 0.2.1 依赖版本已不在 devDeps 中，回退代码时应连 `package.json` 与锁文件一起回退）。消息、任务、批准、审计、归档与会话 generation 都不受影响。
6. **回退到更早版本**：v0.8.0 及更早同样能打开同一个库（schema 仍 2），但 `delivery`（v0.9.0）与 `knowledge`（v0.7.0）等 block 的规则见 [兼容矩阵](compatibility.md) §5.7–§5.9；它们与 DSH 版本无关。
7. **恢复**：把备份放回一个没有 `.lock` 的目录；确认没有进程占用后再启动。
8. **通知**：在发布记录与 CHANGELOG 中写明回滚原因、影响版本与数据处置（尤其是“回退到 0.9.0 必须同时降 DSH 到 `0.2.1-rc.5`”这一点，避免误以为换回旧插件就能继续在 0.3.0 上用）。

v0.10.1（WS21，已合并到 `main` 并打 annotated tag `v0.10.1` @ `a895bf6`，未发布 npm）若需回退：可回到 v0.10.0，无 schema/设置/API 差异；但会重新暴露 Windows npm `dws.cmd` 截断多行正文且回执成功的缺陷，回退期间应避免经 `.cmd` 发送多行正文。**合入后主检出已独立重建为 0.10.1 产物**（`lib/index.js` SHA-256 `c778d4e4bae20d8f47b9fb8e49aa6bba5a97f74a9b49fb3f9e80776cc50bc0eb`），用户已于 2026-12-15 人工重启 DSH，运行实例只读 HTTP 核验为 `0.10.1`、健康检查全绿（重启前旧实例为 `0.10.0`，详见 [WS21 报告](test-reports/WS21.md) §4.6）；文档回填提交坐标见 git log/PR。若需回退，应先停用/重载并核对实际加载版本与产物。详见 [WS21 设计](pr/WS21-dws-body-stdin.md) §8。

## 9. 发布后验证

> **v0.10.1 已合并到 `main`（`8ab0907`），并已创建、推送 annotated tag `v0.10.1`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800；peeled=`a895bf6`）；未发布 npm、未创建 GitHub Release；发布后独立验证未做**。合入后主检出独立重建/验证已由 `main-rebuilder` 实跑并核验（见 §2.1 与 [WS21 报告](test-reports/WS21.md) §4.5、§4.6；官方 `pnpm format:check` 在主检出因被忽略的嵌套 worktree 副本 exit 1，属环境性非绿项）。**用户已于 2026-12-15 人工重启 DSH**；重启后 09:20Z 只读 HTTP 核验运行实例报告 `0.10.1`、健康检查全绿（channel `idle: no enabled targets`），磁盘/元数据/运行实例三者已对齐 `0.10.1`（详见 [WS21 报告](test-reports/WS21.md) §4.6）。真实钉钉多行送达/服务端渲染与真实文件发送未由助手独立验收（用户报告已人工验证；助手未独立查看具体消息，自动化/运行时激活证据不等同独立消息验收）；未真实发送/订阅；发布后独立验证未做（真实送达等仍需在授权测试目标补验，v0.10.1 未发布 npm/GitHub Release）。以下为 v0.10.0 历史记录。

**v0.10.0 的合并与 tag 已完成，发布后复核已部分完成**：合并前的真机装载/启用/面板/只读路由验活通过；合并后主检出重建并复验——`pnpm install --frozen-lockfile && pnpm build && node scripts/check-pack.mjs` 成功（16 artifacts / icon 711 bytes）、`set_bundle(enabled=true)` → `applied`、`list_bundles` 显示 `0.10.0` 且无错误、面板仍渲染、`GET /whale-chan/api/health` 仍 200。下列其余项仍需按清单核对：

- 插件管理器显示版本 `0.10.0`、无 `incompatible-version`；`set_bundle(enabled=true)` 返回 `applied`。
- 面板显示 `0.10.0`，健康检查全绿或仅 channel idle（未配置目标）；页签仍为 8 个；设置页仍为 8 个子块。
- `GET /whale-chan/api/state` 版本 `0.10.0`；`API_ROUTES` 仍为 24 条；`GET /whale-chan/api/settings` 仍为 64 字段 / 11 block。
- `state.db` 的 `PRAGMA user_version` 仍为 2，没有新表；设置、任务、审批与审计行数与升级前一致（至少抽查）。
- 日志里没有 `agent-preset/not-found`、没有 `incompatible-version`、没有路由注册错误；`effects` 无 dead 行。
- 记录发布日期、tag、安装来源与验证人（合并与 tag 坐标已在本文 §1/§3 与 [PROGRESS](PROGRESS.md) 回填）。

历史（v0.9.0，2026-12-03）：未做发布后活体复核（插件没有为 0.9.0 重载），任务成果外发与投递面板区块至今没有真机证据。历史（v0.8.0，2026-12-03）：用户手动重启 DSH 并重载插件，`GET state` → `0.8.0`、`GET health` → `ok`、自聊单订阅 `ready`、`GET targets` 带 `approvalMode`；真实账号往返未验证。

## 相关文档

- [004 提示词](004-prompts.md)
- [005 面板](005-panel.md)
- [006 部署](006-deployment.md)
- [007 架构](007-architecture.md)
- [009 DWS 协议](009-dws-protocol.md)
- [011 设置合约](011-settings-contract.md)
- [013 安全基线](013-security.md)
- [014 人设默认值与预设](014-persona-defaults.md)
- [015 本地知识库 MCP](015-knowledge-mcp.md)
- [兼容矩阵](compatibility.md)
- [WS20 验收报告](test-reports/WS20.md)
- [WS20 PR](pr/WS20-dsh-0.3-compat.md)
- [WS21 验收报告](test-reports/WS21.md)
- [WS21 PR](pr/WS21-dws-body-stdin.md)
- [WS19 验收报告](test-reports/WS19.md)
- [WS19 PR](pr/WS19-delivery.md)
- [WS18 验收报告](test-reports/WS18.md)
- [WS18 PR](pr/WS18-self-dm-approval-modes.md)
- [WS17 验收报告](test-reports/WS17.md)
- [WS17 PR](pr/WS17-knowledge-mcp.md)
- [WS16 验收报告](test-reports/WS16.md)
- [WS16 PR](pr/WS16-reply-budget.md)
- [WS15 验收报告](test-reports/WS15.md)
- [WS15 PR](pr/WS15-target-subscriptions.md)
- [WS14 验收报告](test-reports/WS14.md)
- [WS14 PR](pr/WS14-archive-sessions.md)
- [WS12 人设报告](test-reports/WS12-persona.md)
- [WS9/WS10 真机报告](test-reports/WS9-10.md)
- [WS8 真机报告](test-reports/WS8-live.md)
- [WS6 测试报告](test-reports/WS6.md)
