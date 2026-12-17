# WS23-fix1 验收报告：v0.12.1 审核历史按目标会话只读纠正

> 合并结果：已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`）；本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）。原修复分支：`fix/ws23-review-history-conversation`；worktree：`dsh-4a7cc911-900c`；基线：`main` `b68627d`（v0.12.0 已通过 PR #3 合并到 `main` `c05a880`）。
> 报告日期：2026-12-16。执行环境：Windows 开发机，Node `v24.15.0`，pnpm `11.4.0`。
> 代码修复提交：`83271d41f6b4a74e1129cbe6fa663301ca208313`（`83271d4 fix(ws23): read review history from target conversation`，15 files / +2575 −704）；文档/版本提交：`70e3ff0`（`docs(ws23): document target conversation history fix and bump v0.12.1`）；提交链 `83271d4→70e3ff0→c2ca023`；本次仅文档合并坐标回填提交见 `git log`。版本 `0.12.1`（`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 版本断言三处，`engines.dsh`/`dsh.compatibility`/依赖/manifest/`cordis.patch.yml` 未改）。**当前状态：已合并 `main` `c2ca023`，主检出检查通过；未打 tag、未发布 npm/GitHub Release；未改用户运行态 `state.db`/设置。** 真实浏览器/钉钉发送/读屏仍未验证；后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行）。
> **脱敏说明**：报告中的账号/线程占位（如 `dm:DO2...`、`cidRk...`、`cidv7...`、群 `cidRWVQA+…`）均为截断占位，不代表完整真实标识；真实群冒烟只保留可区分的前缀用于说明。

## 1. 目标与范围

用户纠正：「审核」页显示的历史对话应该是目标会话中的最近 5 条历史对话。v0.12.0 页面按本地 `decision.threadKey` 投影历史，与目标会话真实最近消息不一致。本次修复目标：

- 审核历史只来自**目标会话**的真实最近消息（只读 DWS `chat +chat-messages`），不再从本地 `messages`/`outbound` 拼历史、无本地回退。
- 每卡返回最近 5 条可读文本消息，时间升序；群聊按 `--group <conversationId>`，单聊按目标 peer 走 `--open-dingtalk-id`（`open:<id>`）或 `--user <userId>`，不再把存储 cid/peer 当群查询。
- 目标必须与批准/发送同源（持久 message+thread、`threadKey` 一致；DM 能证明 peer），不可证明则 `unavailable`、不猜、不调 reader。
- 历史不落库、不缓存、不产生发送/状态变更；失败/超时/畸形只降级该目标卡，其它卡仍工作。
- 版本补丁 `0.12.0 → 0.12.1`；管理 API 仍 27 条、设置仍 64 字段/11 block、面板仍 9 页签、schema 仍 v3；客户端/UI 行为与文案不变；`outbound.thread_key` 列/索引/回填保留仅 schema 兼容、不再是审核历史读源。

## 2. 真实根因与只读数据证据

- **旧实现**：`review-read.ts` 按 `decision.threadKey` 查本地 `messages`（排除对应决策 `deferred` 且 `reason='echo'` 的回流）与 `outbound`（`thread_key` 匹配、`status='sent'`、`sent_at` 非空），每线程每方向 SQL Top5 后合并为最新 5 条。该方法是内部 `thread_key` 投影，假设本地数据能代表目标会话最近消息。
- **内部 `thread_key` 不等于目标会话**：真实单聊的 `thread_key` 可以跨多个 DWS `conversationId`；本地消息/出站按事件与本地状态累积，可能滞后，缺少目标会话里的新消息。
- **运行态证据（lead 只读 `state.db` + 只读 DWS 核实；无写入/无发送）**：
  - 真实 `dm:DO2...` 同时关联 `cidRk...` 与 `cidv7...` 两个 `conversationId`；
  - 对 `cidRk...`，本地最新消息只到 `05:33Z`，DWS 直接读同一 `cid` 最新到 `09:41Z`，包含本地没有的新消息；
  - 因此旧页面显示的「最近历史」可能缺新消息或跨会话混入，不能再用本地库冒充目标会话历史。
- 结论：审核历史读源改为外部目标会话的只读 DWS 查询；旧本地 `thread_key` 历史投影在 v0.12.1 退役（`outbound.thread_key` 只保留 schema 兼容）。

## 3. 实现摘要（提交 `83271d4`）

### 3.1 新通道只读模块 `src/channel/chat-history.ts`

- 仅调用只读 `dws chat +chat-messages`；参数数组、无 shell、无写命令/发送。超时 `CHAT_HISTORY_TIMEOUT_MS=4000`；stdout 上限沿用 runner 默认 `1 MiB`；wanted 默认 5、显式范围 1..50 整数。
- 目标类型 `ChatHistoryTarget = { kind:'group'; conversationId:string } | { kind:'dm'; peer:string; conversationId?:string }`。
- 参数：群聊 `--group <conversationId>`；单聊按目标 peer 经 `parsePeerAddress` 解析——`open:<id>` → `--open-dingtalk-id <openId>`，`userId` → `--user <userId>`；公共只读参数 `--limit min(100,max(50,wanted*10))`、`--order desc`、`--no-reactions`、`--format json`、可选 profile。调用端 wanted=5 时 fetchLimit=50。
- 参数校验：空/仅空白、以 `-` 开头的 conversationId/peer/open peer 与坏 `open:` 值拒绝为 `invalid-target`。命令解析失败、超时、spawn/退出非零等按通道错误失败关闭。
- 解析：`messages[]` 最新在前；`createTime` 支持本地 wall-clock 严格日历/带时区严格日历/epoch 秒毫秒/数字字符串（输出 canonical ISO）；`sender` 支持字符串或身份对象（常见 name/nick/displayName/userName 与 userId/openDingTalkId/staffId/id 等及顶层 senderId 别名）；`text` 合法空/媒体/系统行跳过，非 string-non-null 整段 fail；`messageAiSendFlag` 明确真值（真实 `'DWS'`、`true` 等）判助手 outgoing，`false`/`'0'`/`'no'`/空判 incoming；incoming 无 sender 身份 fail-closed，outgoing 允许缺 sender。
- 排序/切片：同秒以 DWS raw desc ordinal 为权威——`atMs` 升序、同 `atMs` 按 raw ordinal 降序（旧→新），**不按 messageId 排**；`slice(-wanted)` 取最新 wanted 条升序；不按正文去重。
- 失败关闭：`partial`/`truncated`/`failedCount≠0`/非空 `failures`/非 JSON/非零退出/超时/spawn error/跨群 cid/混合 DM cid/坏 id/坏时间/非 string-non-null text → 整段失败，该目标 `unavailable`；`--order desc` 的 `complete:false/hasMore:true` 属正常。DM 返回行必须共享同一个非空 cid（实际 cid 可与本地存储不同）；group 行 cid 必须等于目标 cid。
- 投影 `ChatHistoryMessage`：`{ id, conversationId, senderId, senderName, text, at(ISO), outgoing }`；额外响应字段丢弃。

### 3.2 端口/组合根与读取边界

- `ChannelHistoryPort.recentMessages?(target, limit?): Promise<readonly ChatHistoryMessage[]>`（`src/app/channel-port.ts`）为**可选**兼容方法；旧 channel fakes 不实现即全部卡片 unavailable、不影响页面其它路径。`DingTalkChannel.recentMessages`（`src/app/dingtalk-channel.ts`）委托 `channel.recentMessages`；`src/channel/index.ts` 的 `DingTalkChannel.recentMessages` 委托 `recentChatMessages` 并导出 `buildChatHistoryArgs`/`parseChatHistoryPayload`/`parseChatHistoryTime`/`recentChatMessages` 与常量/类型。
- Runtime 懒注入（`src/app/runtime.ts`）：每次调用读取当前 `this.channel`，缺 `recentMessages` 方法则抛错降级；**app 不直接 import `src/channel`**（contract 分层测试）。
- `src/app/review-read.ts`：DB 只查 `decisions`/`messages`/`threads`；`reviewTargetOf` 要求 message+thread 存在且 `threadKey` 一致，目标由 `threadTarget(thread, message)` 推导；`historyTargetOf` 对 DM 要求非空、不以 `-` 开头、`open:` 后非空的 peer，group 要求非空非 `-` 的 cid；不可证明则不调用 reader。历史目标去重 key `group:<cid>` / `dm:<peer>`（同 peer 多卡只读一次、不同 peer/cid 隔离）；每页不同目标并发上限 8、单目标超时 4s、整页 deadline 12s（< 客户端 15s）；失败/超时/畸形/缺 reader 仅该目标卡 `unavailable`，其它卡仍工作；已完成结果保留、迟到 resolve/reject 不覆盖；同目标多卡 `items` 独立克隆。`normalizeHistory` 再校验 reader 输出（id/cid/布尔 outgoing/非空 text/可解析 at/身份），按 ordinal 稳定排序取最新 5 条并投影：outgoing `authorId='assistant'`、`authorName='assistant'`（UI 本地化显示助手），incoming 保留 DWS sender id/name；不按正文去重。
- `src/app/reply-review.ts`：`ReplyReviewService.list` 变 `async`，新增可选 `history`/`historyConcurrency`/`historyTimeoutMs`/`historyDeadlineMs` 注入并转交 `readReviewPage`；approve/reject 路径不变。
- `src/app/http.ts`：`listReviews`/`reviews` GET 路由变 async 并 `await reviews.list(...)`；wire shape/错误码/`cache-control: no-store` 不变，**历史不可用仍返回 200**（仅该卡 `history.status='unavailable'`）；POST approve/reject 同步边界（校验→命令→effects.enqueue 同一同步片段）不变。
- `src/client/**` 未改；历史 `unavailable` 与 `target=null` 仍禁用批准、保留驳回并显示既有提示/禁用原因；`client-reviews` 25 条未改照常通过。

### 3.3 Schema v3 兼容与不变量

- `outbound.thread_key` 可空列、`outbound_thread_sent(thread_key,status,sent_at)` 索引与回填仍保留于数据库 schema v3，但 **v0.12.1 起不再是审核历史读源**；旧本地 thread 历史投影退役，无本地回退。`SCHEMA_VERSION` 仍 3，不新增/删除列、不改迁移。升级前备份、旧程序（≤0.11.1）拒绝打开 v3、回退恢复备份等 v0.12.0 既有规则不变。
- 历史不落库、不缓存、不写回 `messages`/`outbound`/审计/领域事件，不触发发送/入队/状态变更/模型调用；正文不进入 URL/日志/错误文案。
- 服务端批准 API 仍仅依持久 target/context 校验、**不因历史不可用拒绝**（既有语义）；UI 保留历史 `unavailable`/`target=null` 时禁用批准并提示、仍可驳回。`review` 不自动发送、批准不重跑模型/分类/检索/闸门、不重查设置、不撤销已入队发送、`unknown` 不自动重发等不变量不变。

## 4. 独立审核与修复

- **规格审核首轮（Independent spec review）**：Important——同秒消息排序依赖 `messageId`，会与 DWS 的真实同秒顺序不一致。修复：移除按 id 排序，改为以 DWS 原始 `desc` 数组 ordinal 为同秒权威（`atMs` 升序、同秒旧→新；`ordinal` 为 desc 文件原始下标，更大的 ordinal 更旧），保留稳定排序、`slice` 最新 wanted。复审：**PASS**。
- **质量审核（Independent quality review）**：Important 两项——① DM 查询参数误用 `--group`（单聊应按目标 peer 查询）；② 合法媒体/系统消息的空文本让整个会话历史失败。修复：① 按 `parsePeerAddress` 的 `address.flag/value` 分派 `--open-dingtalk-id` 或 `--user`，DM 返回值只要求同一非空 cid（实际 cid 可与本地存储不同），group 仍要求等于目标 cid；② 在完成 cid/`messageId`/时间/结构校验后，跳过合法无可读正文行（`text` null/undefined/空/空白），保留非 string-non-null `text` 的结构失败关闭。质量复审：无 Critical/Important、**Ready to merge Yes**。
- **规格再复审（Spec re-review after fixes）**：**PASS**。
- 两组审核期间对测试与实现均以真实 DWS 只读冒烟佐证（见 §4.1）；无真实发送/写入。

### 4.1 真实 DWS 只读冒烟结果

- 环境：Windows 开发机，本机 `dws` 个人授权；修复分支生产模块/CLI 只读路径；全程未执行写命令或发送。
- **群聊**：目标 `cidRWVQA+…`（真实 openConversationId 脱敏前缀）。`dws chat +chat-messages --group <cid> --limit 50 --order desc --no-reactions --format json` 只读返回真实最近 5 条；解析排序（同秒 raw desc ordinal 反转）与 DWS raw `desc` 反转一致。
- **单聊两类参数路径**：`open:<openId>` → `--open-dingtalk-id <openId>` 与 `userId` → `--user <userId>` 两条真实只读查询均成功。其中实际返回的 `cid` 与本地 all-dm 存储的 `conversationId` **不同**仍成功（因此 DM 只校验同一非空返回 cid，不要求等于存储 cid）；未把存储 cid/peer 当群查询。
- 结论：真实 DWS 只读链路证明目标会话最近消息、群/单聊参数分派、DM cid 兼容性与同秒顺序修复；**未验证真实发送、订阅或回执**，也不能替代真实浏览器/面板 E2E。

## 5. 测试与文档/版本门禁实跑

### 5.1 修复分支自动化（lead 提供并复核的修复分支实跑结果；本次文档子智能体另独立复跑见 §5.2）

- 聚焦：`tests/channel-chat-history.spec.ts` **16**（新增）、`tests/review-read.spec.ts` **25**、`tests/reply-review.spec.ts` **36**、`tests/pipeline-review.spec.ts` **13**、`tests/api-routes.spec.ts` **47**、`tests/contract.spec.ts` **15** → 相关 6 文件 **152 passed**；`tests/client-reviews.spec.tsx` **25** 通过（客户端未改）。
- 全量 `pnpm test` 独立复跑多次：**81 passed + 1 skipped 文件（82）/ 1450 passed + 3 skipped tests（1453）**（唯一 skip 为既有 `tests/knowledge-live.spec.ts` 3 条，需 `WHALE_KNOWLEDGE_LIVE=1` 与真实 OntoRAG）。较 v0.12.0 的 80 passed + 1 skipped 文件 / 1424 passed + 3 skipped：新增 `channel-chat-history.spec.ts`（16）并改写/增补既有审核 spec（净增 26 passed tests、1 个 test file）。
- **审查期间偶发（如实记录）**：高负载下出现既有 5s timeout / vitest worker 清理提示；重跑全绿。该现象不归因于本次逻辑修改，也不伪报为一次全绿；最终以上述多次复跑中均通过的结果为准。
- 未运行真实钉钉发送 E2E、真实浏览器/面板 E2E、读屏验证；真实只读 DWS 冒烟见 §4.1。

### 5.2 文档/版本提交后的本次实际运行（2026-12-16，文档子智能体，同 worktree；Node `v24.15.0`，pnpm `11.4.0`）

- `pnpm docs:settings`：**exit 0**，输出 `wrote docs/011-settings-contract.md with 64 fields`；生成后 `docs/011-settings-contract.md` 32,370 bytes、SHA-256 `9680ec1685c0993812db65191af3081f5af398a7f1f388d05a162daf67dde804`；重复生成哈希一致（见下方说明）。字段表仍 64 字段 / 11 block，管理 API 仍 27 条，schema 仍 v3；当前状态、审核历史读源说明与测试引用由 `scripts/generate-settings-docs.mjs` 更新后生成。
- `pnpm format:check`：**exit 0**，`All matched files use Prettier code style!`（临时编辑脚本已清理后重跑；首次失败仅因仓库工作树里存在本次临时 `.tmp.mjs` 脚本，不是跟踪文件格式问题，清理后通过，如实记录）。
- `pnpm pack:check`：**exit 0**，`pack check passed: 16 artifacts, icon 711 bytes`（版本断言已更新为 `0.12.1`）。
- `pnpm typecheck`：**exit 0**（`tsc --noEmit`，0 错误）。
- `pnpm test`（文档/版本提交后本次独立全量复跑）：**exit 0**，一次通过；`Test Files 81 passed | 1 skipped (82)`、`Tests 1450 passed | 3 skipped (1453)`、Duration **33.87s**；未出现失败/超时/worker 清理告警（唯一 skip 为既有 `knowledge-live` 3 条）。`pnpm test` 输出与本报告 §5.1 计数一致，证明文档/版本改动未破坏测试。
- `pnpm check`（typecheck+test+build）本次文档子智能体未单独复跑（避免改动已跟踪的构建产物）；随后由 lead 完成最终门禁：**合并前独立 verifier 于 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 于 `main` `c2ca023` 主检出实跑 `pnpm check` exit 0（Vitest 81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests，Duration 41.97s；build 成功 `lib/client.js` 377.46 kB/gzip 78.36 kB、`lib/index.js` 550.53 kB/gzip 155.85 kB、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN）**。详细记录见 §7.1。

## 6. 未验证项与已知限制

- **未验证**：真实钉钉账号发送/订阅/回执验收；批准后的真实 `sent`/`unknown`/恢复链路；真实浏览器/DSH 桌面端面板 E2E；真实读屏软件验证（审核 UI 仍只有既有 jsdom 组件/查询/静态 CSS 测试）；未在运行中的 DSH 重载本修复分支 bundle；未改用户运行时 `state.db`/设置；已合并 `main` `c2ca023`，未打 tag、未发布 npm/GitHub Release。真实浏览器/钉钉发送/读屏仍未验证；后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行）。
- **历史有界与外部依赖**：每卡每次只读一页 DWS `desc` 窗口（`--limit min(100,max(50,wanted*10))`；wanted=5 时 50 行，可达 50–100 行范围）。若一页可读不足 wanted 条则返回已有，**未做第二页续读**。历史不缓存、不落库，每次列表加载实时查询外部 DWS；单目标失败/超时/畸形/缺 reader 仅降级该卡为 `unavailable`，不阻断其它卡，不保留已完成结果之外的迟到返回。
- **服务端批准语义**：批准 API 仍仅依持久 target/context 校验，不因历史不可用拒绝（既有语义）；历史降级时批准禁用只由 UI 既有门禁承担并在界面提示原因，驳回仍可用。`target=null` 时同样 UI 禁用批准、保留驳回。
- **schema v3 兼容**：`outbound.thread_key` 列、`outbound_thread_sent` 索引与回填保留，但自 v0.12.1 起不再是审核历史读源；schema 仍 v3，升级前备份/旧程序不能打开/回退恢复备份等既有约束与 `dryRun`/发送层规则不变。
- **运行器抖动**：审查时高负载偶发既有 5s timeout / vitest worker 清理提示；重跑通过，如实记录。文档子智能体本次完整 `pnpm test` 一次通过（Duration 33.87s，无清理告警）。

## 7. 交付坐标、合并结果与合并后验收（已完成）

- **合并坐标**：v0.12.1 已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；未打 tag、未发布 npm/GitHub Release。
- **PR 审核**：[PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)，state **MERGED**，mergedAt `2026-12-17T00:47:42Z`；评论审核 **COMMENTED**，结论审核通过可合并。
- **提交链/版本**：代码修复 `83271d4` → 文档/版本 `70e3ff0` → 合并 `c2ca023`；版本 `0.12.1` 为 `package.json`、`PLUGIN_VERSION`、`check-pack` 三处；管理 API 仍 27、设置仍 64/11、面板仍 9 页签、schema 仍 v3；无 schema/API/设置/客户端变更；升级前备份/旧程序不能打开 v3/回退恢复备份等既有规则不变。
- **合并前独立 verifier（HEAD `70e3ff0`）**：全门禁通过——`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异。
- **当前状态与后续**：**已合并 `main` `c2ca023`，主检出检查通过；未打 tag、未发布 npm/GitHub Release；真实浏览器/钉钉发送/读屏仍未验证**。后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行）；本次仅文档合并坐标回填提交见 `git log`。

### 7.1 合并后主检出验证（lead，2026-12-17，`main` `c2ca023`）

- **命令与结果**：`pnpm check` → **exit 0**；在 `E:\DSHWork\dsh-Whale-chan-Assistant` 主检出执行；本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）。
- **typecheck**：0 错误。
- **Vitest**：**81 passed + 1 skipped 文件（82）/ 1450 passed + 3 skipped tests（1453）**，Duration **41.97s**；唯一 skip 为既有 `knowledge-live`。
- **构建**：成功——`lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB。
- **告警**：无 worker 清理告警、仅 tsdown ESM 建议 WARN。
- **结论**：合并前独立 verifier 于 HEAD `70e3ff0` 全门禁通过；合并后主检出 `pnpm check` 再次通过。

### 7.1 合并后主检出验证（lead，2026-12-17，`main` `c2ca023`）

- **命令与结果**：`pnpm check` → **exit 0**；在 `E:\DSHWork\dsh-Whale-chan-Assistant` 主检出执行；本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）。
- **typecheck**：0 错误。
- **Vitest**：**81 passed + 1 skipped 文件（82）/ 1450 passed + 3 skipped tests（1453）**，Duration **41.97s**；唯一 skip 为既有 `knowledge-live`。
- **构建**：成功——`lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB。
- **告警**：无 worker 清理告警、仅 tsdown ESM 建议 WARN。
- **结论**：合并前独立 verifier 于 HEAD `70e3ff0` 全门禁通过；合并后主检出 `pnpm check` 再次通过。
