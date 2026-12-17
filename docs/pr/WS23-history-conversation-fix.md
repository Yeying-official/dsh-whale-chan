# WS23-fix1 · 审核历史按目标会话只读纠正（v0.12.1）

> 状态：**v0.12.1 已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5) 合并到 `main`（merge commit `c2ca023`，parents `b68627d` + `70e3ff0`；已构建/验证；未打 tag、未发布 npm/GitHub Release）** — 来源分支 `fix/ws23-review-history-conversation`（worktree `dsh-4a7cc911-900c`），基线 `main` `b68627d`（v0.12.0 已通过 PR #3 合并到 `main` `c05a880`），代码修复提交 `83271d4`（`fix(ws23): read review history from target conversation`），文档/版本提交 `70e3ff0`（`docs(ws23): document target conversation history fix and bump v0.12.1`）；提交链 `83271d4→70e3ff0→c2ca023`。PR #5 state MERGED，mergedAt `2026-12-17T00:47:42Z`，评论审核 COMMENTED、结论审核通过可合并；本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）。独立规格审核与质量复审通过（首轮 Important 已修复，复审无 Critical/Important、Ready to merge Yes，规格再复审 PASS）；合并前独立 verifier 在 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 在主检出 `E:\DSHWork\dsh-Whale-chan-Assistant` 于 `main` `c2ca023` 实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**，Duration **41.97s**；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN；本次仅文档合并坐标回填提交见 `git log`。真实浏览器/钉钉发送/读屏仍未验证；后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行）。
>
> 关联：[WS23 原设计与历史快照](WS23-review-inbox.md)、[WS23 原测试报告](../test-reports/WS23.md)、[WS23-fix1 验收报告](../test-reports/WS23-fix1.md)、[007 架构](../007-architecture.md) §6.16、[013 安全](../013-security.md) §17.1。

## 1. 症状与用户纠正

用户在「审核」页查看待审草稿时指出：**这里显示的历史对话应该是目标会话中的最近 5 条历史对话**，而 v0.12.0 页面显示的内容与目标会话里实际最新消息不一致（例如本地只看到较早的消息，目标会话中已有更新的消息缺失）。

原设计（[WS23 设计](WS23-review-inbox.md) §4.2/§6）把审核历史定义为同一本地 `thread_key` 的 `messages`/`outbound` 投影；本次纠正确认该前提不成立，本地历史投影根因错误，不能继续作为当前口径。

## 2. 真实根因与只读证据

- **旧实现**：`review-read.ts` 按 `decision.threadKey` 查本地 `messages`（排除 `deferred/echo` 回流）与 `outbound`（`thread_key` 精确匹配、`status='sent'`、`sent_at` 非空），每线程每方向取 Top5 后合并为 5 条。它把内部 `thread_key` 当成目标会话，并假定本地消息/出站覆盖了目标会话的最近消息。
- **内部 `thread_key` ≠ 目标会话**：真实单聊的 `thread_key` 可跨多个 DWS `conversationId`；本地消息/出站按事件与本地状态累积，可能落后，也可能缺少目标会话里的新消息。
- **运行态证据（lead 只读 `state.db` + 只读 DWS 核实；无写入、无发送）**：
  - 真实 `dm:DO2...` 曾同时关联 `cidRk...` 与 `cidv7...` 两个 `conversationId`；
  - 对 `cidRk...`，本地最新消息只到 `05:33Z`，而 DWS 直接读同一 `cid` 最新到 `09:41Z`，且包含本地没有的新消息。
- **结论**：不能再由本地 `messages`/`outbound` 拼出并冒充目标会话历史；审核历史必须来自目标会话本身，且只能是外部只读查询。旧本地 `thread_key` 历史投影在 v0.12.1 退役，无本地回退。

## 3. 决定与取舍

1. **唯一历史来源是目标会话的 DWS 只读查询**。由新增 `src/channel/chat-history.ts` 调用 `dws chat +chat-messages`；不读本地 `messages`/`outbound` 拼历史、不在 DWS 失败时回退本地投影。
2. **目标与发送同源**：历史目标由 `ReviewTarget`/`threadTarget(thread, message)` 推导（与批准/发送同一来源）：必须持久 message+thread 且 `threadKey` 一致；单聊（DM）必须能证明 peer；thread/message/peer 不可证明则该卡 `unavailable`、不猜、不调用 reader。
3. **群聊用 conversationId、单聊按 peer**：群聊 `--group <conversationId>`；单聊按目标 peer 经 `parsePeerAddress` 得 `--open-dingtalk-id <openId>`（`open:<id>`）或 `--user <userId>`，**不再把存储 cid/peer 当群查询**。真实 DM 实际返回的 cid 可以与本地 all-dm 存储的 `conversationId` 不同，因此 DM 只要求返回行属于同一个非空 cid，group 要求每行 cid 等于目标 cid。
4. **最近 5 条可读文本**：利用 `--order desc --limit` 宽窗口查询；响应 `messages[]` 最新在前，按原始 desc 位置（raw ordinal）与时间排序后取最新 wanted 条（wanted=5）升序返回。同文不按正文去重；合法无可读正文的媒体/系统消息（`text` null/undefined/空/空白）跳过，而不是让整个会话历史不可用。
5. **同秒顺序以 DWS 原始顺序为权威**：同一秒内不能按 `messageId` 排（规格审核首轮 Important）；`atMs` 升序、同秒按 raw desc ordinal 反向（旧→新），`slice` 最新 wanted。
6. **畸形/部分成功整段失败**：DWS 返回 `partial`/`truncated`/`failedCount≠0`/非空 `failures`、非 JSON、非零退出、超时、spawn error、跨群 cid、混合 DM cid、坏 id、坏时间、非 string-non-null `text` 整段 fail→该目标 `unavailable`；`--order desc` 的 `complete:false/hasMore:true` 属正常。合法的空文本/媒体/系统行跳过（质量审核 Important 修复）；结构校验先于空文本跳过，坏 id/坏时间不会被空正文掩盖。
7. **读取有界、失败隔离、无副作用**：`review-read.ts` 的 DB 只查 `decisions`/`messages`/`threads`；历史按不同目标去重（`group:<cid>` 或 `dm:<peer>`；同 peer 多卡只读一次、不同 peer/cid 隔离），每页并发上限 8、单会话超时 4s、整页 deadline 12s（< 客户端 15s）；失败/超时/畸形只令该目标卡 `history={status:'unavailable', items:[]}`，其它卡仍工作；已完成结果保留、迟到 resolve/reject 不覆盖、同目标多卡 items 独立克隆。历史不落库、不缓存，不产生发送/状态变更/模型调用。
8. **最小改动兼容面**：新增可选 `ChannelHistoryPort.recentMessages?(target, limit?)`（旧 channel fakes 缺方法即全部卡片 unavailable）；`DingTalkChannel.recentMessages` 委托、adapter 委托、Runtime 懒注入（app 不直接 import channel）。`ReplyReviewService.list` 变 async、HTTP GET await，wire shape/错误码不变（历史不可用仍返回 200）；POST approve/reject 同步边界不变。**客户端未改**：`unavailable` 与 `target=null` 仍禁用批准、保留驳回，文案不变。
9. **服务端批准语义不变**：批准 API 仍仅依持久 target/context 校验，**不因历史不可用拒绝**；历史不可用的批准禁用只由 UI 既有门禁承担并提示。批准仍不重跑模型/分类/检索/闸门、不重查设置、不撤销已入队发送、`review` 不自动发送、`unknown` 不重发。
10. **schema v3 兼容**：`outbound.thread_key` 可空列、`outbound_thread_sent(thread_key,status,sent_at)` 索引与回填仍保留于数据库 schema，但 **v0.12.1 起不再是审核历史读源**；不改 schema、不删列、不新增迁移。API 仍 27、面板仍 9 页签、设置仍 64 叶子字段/11 block。
11. **一次只读一页窗口**：本次只取一页 `desc` 窗口（`--limit min(100,max(50,wanted*10))`；wanted=5 时 50 行）；若一页可读不足 wanted 返回已有，不做第二页续读（明确已知限制，换取有界、简单、可预测）。历史不缓存不落库，每次列表加载实时查询外部 DWS。

## 4. DWS 只读契约

### 4.1 命令与参数

- 模块：`src/channel/chat-history.ts`，通过既有 runner 执行参数数组（无 shell、无命令字符串拼接）；命令前缀固定只读查询 `dws chat +chat-messages`，**无任何写命令/发送**。
- 目标形态：`ChatHistoryTarget = { kind:'group'; conversationId: string } | { kind:'dm'; peer: string; conversationId?: string }`。
- 群聊参数：`--group <conversationId>`。
- 单聊参数：按目标 peer 经 `parsePeerAddress` 解析——`open:<openDingtalkId>` → `--open-dingtalk-id <openId>`；`userId` → `--user <userId>`；不把存储 cid/peer 当群查询。
- 公共只读参数：`--limit min(100, max(50, wanted*10))`、`--order desc`、`--no-reactions`、`--format json`；按设置追加 profile（`withProfile`）。wanted 默认 5、范围 1..50 整数；调用端传 `REVIEW_HISTORY_LIMIT=5` 时即 `--limit 50`。
- 校验与错误：空/仅空白、以 `-` 开头的 conversationId/peer、空或坏的 `open:` peer 抛 `ChannelError('invalid-target')`；超时/退出非零/spawn 错误等映射为相应通道错误。命令超时请求 `CHAT_HISTORY_TIMEOUT_MS=4000`，runner 默认 stdout 上限 1 MiB（`DEFAULT_MAX_OUTPUT_BYTES`）。

### 4.2 响应解析与投影

- 要求响应为 JSON 对象且 `messages` 为数组；`partial!==true`、`truncated!==true`、`failedCount` 若存在则必须为 0/null、`failures` 若存在则必须为空数组/null。
- 每行要求对象、非空 `messageId`、非空字符串 `conversationId`、可解析 `createTime`；group 的每行 cid 必须等于目标 cid；DM 行必须共享同一个非空 cid（可与存储的不同，混合/缺失 fail）。
- `createTime` 支持：本地 wall-clock `YYYY-MM-DD HH:mm:ss[.SSS]`（按运行主机本地时区严格日历校验）、带时区的严格日历 ISO 字符串（`Z` 或 `±HH:MM`，校验日期时间不溢出）、epoch 秒/毫秒数字、纯数字 epoch 字符串（≤10 位按秒）；输出 canonical ISO。
- `text`：`null`/`undefined`/空/仅空白跳过（媒体/系统消息合法行）；非 `null` 且非 string 整段 fail。跳过前已完成 cid/`messageId`/时间校验。
- `messageAiSendFlag`：明确真值（如真实 `'DWS'`、`true`、`1` 等）判助手 outgoing；`false`/`'0'`/`'no'`/空串判 incoming。incoming 无 sender 身份 fail-closed；outgoing 允许缺 sender。
- `sender`：支持字符串或身份对象；名称尝试常见 `name`/`nick`/`nickname`/`nickName`/`displayName`/`userName`，id 尝试 `userId`/`openDingTalkId`/`staffId`/`id` 及顶层 `senderId` 别名；对象缺 name 时可用 id 作为显示名。
- 排序/切片：`messages[]` 最新在前；保留原始数组位置 ordinal；按 `atMs` 升序、同 `atMs` 按 raw ordinal 降序（即在 desc 文件中更靠前=更新，升序输出时旧→新）；**不按 messageId 排**；`slice(-wanted)` 取最新 wanted 条升序返回；不按正文去重。
- 投影：`{ id, conversationId, senderId, senderName, text, at(ISO), outgoing }`；额外响应字段丢弃。`review-read.ts` 再白名单校验 reader 输出：outgoing→`authorId='assistant'`、`authorName='assistant'`（UI 本地化显示「助手」为 `localizeAuthor`），incoming 保留 DWS sender id/name；`direction` 为 outgoing/incoming；`at` 规范 ISO；再次按目标 cid 校验（group 每行等于目标；DM 同一非空 cid）并按稳定 ordinal 排序取最新 5 条；不按正文去重；`items` 深拷贝。

### 4.3 真实只读冒烟（2026-12-16，修复分支，无发送/写入）

- 群 `cidRWVQA+…`：只读查询返回真实同秒顺序最新 5 条；解析排序结果与原始 `desc` 反转一致。
- DM 两类参数路径（`open:`→`--open-dingtalk-id` 与 userId→`--user`）：真实只读查询成功；其中实际返回 cid 与本地 all-dm 存储 cid 不同仍成功（验证不能要求 DM 行 cid 等于存储 cid）。
- 全程未触发任何真实发送/写命令；未改用户运行态 `state.db`/设置。

## 5. 代码边界与变更文件

修复提交 `83271d4` 改动 15 个文件（+2575 / −704；其中测试与 fixtures 为大部分行数）：

- 新增/通道：`src/channel/chat-history.ts`（392 行，只读查询、参数构造、解析、排序、fail-closed）；`src/channel/types.ts`（`ChatHistoryMessage`/`ChatHistoryTarget` 等类型）；`src/channel/index.ts`（导出 `buildChatHistoryArgs`/`parseChatHistoryPayload`/`parseChatHistoryTime`/`recentChatMessages` 与常量/类型，`DingTalkChannel.recentMessages` 委托）。
- App/读取边界：`src/app/channel-port.ts`（可选 `ChannelHistoryPort.recentMessages?`）；`src/app/dingtalk-channel.ts`（委托）；`src/app/review-read.ts`（异步历史 reader、目标/去重、并发/超时/deadline、降级/clone、无本地历史查询；DB 只读 `decisions`/`messages`/`threads`）；`src/app/reply-review.ts`（`list` 变 async、注入可选 history 与边界参数）；`src/app/http.ts`（`listReviews`/route 变 async await，promise rejection 仍由既有路由错误处理收敛）；`src/app/runtime.ts`（懒注入持 `ChannelRuntime` 的 history reader；app 不直接 import channel）；无 `src/client/**` 改动。
- 测试/夹具：新增 `tests/channel-chat-history.spec.ts`（16）；更新 `tests/review-read.spec.ts`（25）、`tests/reply-review.spec.ts`（36）、`tests/pipeline-review.spec.ts`（13）、`tests/api-routes.spec.ts`（47）、`tests/contract.spec.ts`（15）、`tests/fixtures/pipeline.ts`。`tests/client-reviews.spec.tsx`（25）未改、通过。
- 版本/文档：`package.json`、`src/shared/limits.ts`（`PLUGIN_VERSION`）、`scripts/check-pack.mjs` 三处 `0.12.0 → 0.12.1`；文档生成脚本与 `docs/011-settings-contract.md`、README/CHANGELOG 及 001/002/005/006/007/008/010/012/013/PROGRESS/compatibility、WS23 设计 §13.8、本文件与 `docs/test-reports/WS23-fix1.md`。`engines.dsh`、`dsh.compatibility`、依赖、manifest、`cordis.patch.yml`、设置字段、路由/locale/客户端均未改。

分层不变量（`tests/contract.spec.ts` 覆盖）：`channel` 只读调用 DWS，不写库；`app` 通过 `ChannelHistoryPort` 可选接缝调用，不直接 import `src/channel`；`core` 无 I/O；`client` 不导入宿主实现。`ReviewHistoryReader` 接口的 `recentMessages(target, limit?)` 返回 Promise；旧 fake 缺方法时所有卡 `unavailable`、不影响页面其它逻辑。

## 6. 测试与独立审核

- 聚焦（修复分支实跑）：`channel-chat-history` 16、`review-read` 25、`reply-review` 36、`pipeline-review` 13、`api-routes` 47、`contract` 15 → 相关 6 文件 **152 passed**；`client-reviews` 25 通过（客户端未改）。全量 `pnpm test` 独立复跑多次：**81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**（唯一 skip 为既有 `knowledge-live`）。审查时高负载下偶发既有 5s timeout / vitest worker 清理提示，重跑全绿，报告如实记录。
- 真实 DWS 只读冒烟：见 §4.3；无真实发送/写入。
- 独立规格审核：首轮 Important——同秒消息按 `messageId` 排序导致乱序；修复为以 DWS 原始 desc ordinal 为同秒权威（不按 id 排）→ 复审 **PASS**。
- 独立质量审核：Important——DM 错误使用 `--group` 参数、以及合法媒体/系统消息的空文本让整段历史失败；修复为按目标 peer 分派 `--open-dingtalk-id`/`--user`（DM 返回 cid 只要求同一非空 cid），并将合法无可读正文行在结构校验后跳过 → 第二轮无 Critical/Important、**Ready to merge Yes**。
- 规格再复审：**PASS**。
- 合并前后门禁：合并前独立 verifier 于 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 于 `main` `c2ca023` 主检出实跑 `pnpm check` exit 0（typecheck 0 错误，Vitest 81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests，Duration 41.97s；build 成功 `lib/client.js` 377.46 kB/gzip 78.36 kB、`lib/index.js` 550.53 kB/gzip 155.85 kB、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN）；文档/版本提交后的 `docs:settings`/`format:check`/`pack:check`/`typecheck`/`test` 实际结果见 [WS23-fix1 验收报告](../test-reports/WS23-fix1.md) §5 与 §7.1。已合并 `main` `c2ca023`；未打 tag、未发布；后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行），本次仅文档合并坐标回填提交见 `git log`。

## 7. 已知限制与未验证

- 未做真实浏览器/DSH 桌面端面板 E2E、真实钉钉发送/回执 E2E、真实读屏软件验证；本次仅真实 DWS **只读**冒烟（群 + 两类 DM），不能当作发送/订阅/回执验收。
- 未改用户运行时 `state.db`/设置；已合并 `main` `c2ca023`，未打 tag、未发布 npm/GitHub Release。后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行），本次仅文档坐标回填提交见 `git log`。
- 每次只读一页 DWS `desc` 窗口（`--limit` 50–100 行；wanted=5 时为 50）；一页可读不足 wanted 返回已有，未做第二页续读。
- 历史不缓存、不落库，每次列表加载实时查询外部 DWS；失败/超时按目标卡降级为 `unavailable`，不阻断其它卡、不清空已完成的其它目标结果。DOM 中历史正文属于本机管理面敏感内容，仅在 no-store API 响应与只读 DOM 中存在。
- 服务端批准 API 仍仅依持久 target/context 校验、不因历史不可用拒绝（既有语义）；UI 保留历史 `unavailable`/`target=null` 时禁用批准并提示、仍可驳回。
- 高负载偶发既有 5s timeout / vitest worker 清理提示是测试运行器现象，已如实记录并重跑通过。

## 8. 回退与兼容

- 无 schema/API/设置/客户端变更、无新依赖、无宿主兼容声明变化；从 v0.12.0 的代码回退到本修复前只需还原代码与三处版本，不涉及数据迁移（v0.12.1 与 v0.12.0 都使用 schema v3）。回退会恢复旧本地 `thread_key` 历史口径（不正确），不推荐；schema v3 与旧程序的兼容/备份规则照旧由 0.12.0 决定。
- 版本 `0.12.1` 为已合并 `main` `c2ca023` 的补丁修复版本（未打 tag、未发布 npm/GitHub Release）；`engines.dsh`、`dsh.compatibility`、dependencies/devDependencies、manifest、`cordis.patch.yml` 均未改；管理 API 仍 27、设置仍 64 叶子字段/11 block、面板仍 9 页签、schema 仍 v3、`outbound.thread_key`/索引/回填仅保留 schema 兼容。
