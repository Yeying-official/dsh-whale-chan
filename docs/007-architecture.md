# 007 架构

> 当前状态：WS1 建立 core 领域层、SQLite 存储、持久 effect 队列与 pass 调度器；WS2 实现 dws 通道；WS3 实现人设、提示、分类、检索与回复策略；WS4 实现 DSH 任务执行器、会话式回复模型与两套 agent preset；WS5a 实现持久化设置服务（schema v2）、管理 API、视图与状态目录锁；WS5b 完成组合根：通道订阅、回复流水线、任务执行与结果回帖、暂停/恢复、过期清扫与真实健康；WS6 实现面板；WS14 增加会话归档、回复器/worker generation 与工作区记录重建；WS15 增加按目标的订阅健康（`GET channel`）、服务端拒绝的可观测性与单聊 open id 出站规则；WS17 增加本地知识库 MCP 通道（`src/knowledge`）、`composeReply` 的知识库提示段与 3 条管理路由，管理 API 增至 **24 条**；WS19 增加任务成果投递（`deliver` effect、`DeliveryStore`、`channel.sendFile` 与 `GET tasks/:id` 的 `delivery` 字段），设置增至 **64 字段 / 11 block**，schema 仍 2、无迁移；WS20（v0.10.0）做宿主契约适配：`engines.dsh` 改为双区间、管理路由由 `managementRoute()` 显式声明 `auth: 'anonymous'`、客户端槽位类型增强改指 `dsh-client-ui-slots/client`，**分层规则与数据面均未改变**（24 条路由、64/11、schema 2 不变）；**WS21（v0.10.1，已合并到 `main` 并打 annotated tag `v0.10.1`，未发布 npm、未创建 GitHub Release）只改 `src/channel` 的文本发送传输**：`CommandRunner` 增加可选 `runWithInput`，`buildSendRequest` 返回 `{ args, stdin }`，普通回复与任务结果回帖的正文经 stdin 而非 argv 传给 `dws`；分层、数据面（24 条路由、64/11、schema 2、8 页签）与设置/前端均未改变。**本文是各层整合的统一入口**：每层对外提供什么端口、依赖允许指向哪里，以本文为准。

> **WS25（v0.14.0，2026-12-30；已通过 PR #8 合并 `main` `93480b67`（文档回填 PR #9（head `44500d7`，state MERGED，mergedAt `2026-12-30T06:11:31Z`，远程 merge commit `7ead6d75fe5f27d5d7928ef6f53501947b72d992`）已合并 `main`；本机主检出已同步 `origin/main` `7ead6d7`；PR head `a8c14cc`）补充 §6.17**：适配 DSH `0.4.0-rc.2` 的 Host 工作区形状——新增纯模块 `src/executor/workspace-registry.ts`（无 import，app 按既有纯命名模块例外复用、executor 不反向依赖 app），统一旧 `Workspace.path` 与 0.4 `defaultEnvironmentId + environments.mainDirectory(id)`、`findByMainDirectory`/`resolveByPath` 分派与精确标题选择；`workspaces.ts`/`session-recovery.ts`/`session-host.ts` 在同目录多工作区时绝不误改名；`session-archive.ts` 按 0.4 环境目录与显式 `sessionIds` 归档并对 header `cwd` 回退做属主过滤；`MessageSourceMap` 增强迁到 `@deepseek-ai/dsh-llm/types`。版本 `0.14.0`、`engines.dsh` 三区间、devDeps 对齐 `0.4.0-rc.2`；管理 API 仍 27、设置仍 64/11、面板仍 9 页签、schema 仍 v3；已通过 PR #8 合并 `main` `93480b67`，并完成真实 DSH `0.4.0-rc.2` 装载/启用、只读 HTTP 与浏览器面板验收（真实钉钉/模型/任务执行未验收，实际会话归档操作未执行，仅自动化覆盖）。
>
> **WS22-fix1（v0.11.1，分支 `fix/ws22-all-self-chat`，基于已合并的 `main` `6d7c3f8`）补充 §6.14**：`all-dm` 流在识别到主人发送者时继承显式自聊输入放行（`all-group` 仍过滤 self）；`findTargetRow` 在 `all` 启用时只让 **enabled** 的显式行覆盖（disabled 显式行被忽略、由 `all` 接管；`all` 未启用时旧行为不变），`earlyGateForGroup` 随治理行变化（disabled group 行不再挡早停）。版本 `0.11.1`；契约计数不变。原 v0.11.0 说明保留如下。
>
> WS22（v0.11.0，分支 `feat/ws22-all-conversations`）补充：`channel` 的 `all` 目标按物理订阅规格展开为两条独立单键订阅并聚合健康；`brain/policy` 按消息来源解析治理行并新增治理行判定的分类前群 @ 早停；`workspace` 仍按具体 `threadKey` 惰性建目录，`all` 行不预建、不归档。详见 §6.12。

> **WS23（v0.12.0，已通过 [PR #3](https://github.com/Yeying-official/dsh-whale-chan/pull/3) 合并到 `main`，merge commit `c05a880`（parents `1d2702b` + `6d972c1`）；提交链 `d470747` 设计 / `cab2d86` 后端 / `4286157` 前端 / `b1cd704` 文档与版本 / `6d972c1` 最终验证记录 / `c05a880` 合并；已构建/验证；未打 tag、未发布 npm/GitHub Release）补充 §6.15**：app 层新增 `ReplyReviewService`（`reply-review.ts`）与只读投影 `review-read.ts`，管理 HTTP 新增 3 条审核路由并只调用该服务；`Engine.queueReply` 增加可选人工审核来源（同一命令追加 `reply.approved` 并保留 `reply.queued`），新增 `Engine.rejectDraftReply`（`drafted → rejected`）；`Outbound` 增加可选 `threadKey`，`state.db` schema 由 v2 → **v3**（可空列 `outbound.thread_key`、`outbound_thread_sent(thread_key,status,sent_at)` 与实现索引 `decisions_status_updated(status,updated_at,id)`，只按可证明归属回填）。管理 API 24 → **27 条**、面板 8 → **9 页签**；设置仍 64 字段 / 11 block；`engines.dsh`/`dsh.compatibility`/依赖/`cordis.patch.yml` 未改。
>
> **v0.12.1 勘误（2026-12-17，审核历史目标会话纠正；已合并 `main` `c2ca023`）**：已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；未打 tag、未发布 npm/GitHub Release；本次仅文档合并坐标回填提交见 `git log`。合并前独立 verifier 在 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 在主检出 `E:\DSHWork\dsh-Whale-chan-Assistant` 于 `main` `c2ca023` 实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**，Duration **41.97s**；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN。版本 `0.12.1`。**下文 §6.15（及顶部 WS23/v0.12.0 注记）中关于审核历史由本地 `messages`/`outbound` 按 `thread_key` 投影、同步列表、每线程 Top5 的表述是 v0.12.0 历史实现，已被 §6.16 勘误替代**：v0.12.1 起历史只读目标会话的 DWS 最近消息，不读本地历史、无本地回退；`outbound.thread_key`/`outbound_thread_sent` 索引/回填保留仅 schema 兼容、不再是历史读源。管理 API 仍 27、设置仍 64/11、面板仍 9 页签、schema 仍 v3，无 schema/API/设置/客户端变更。

## 1. 分层与依赖方向

| 层                      | 职责                                                                                                                                                                                                                                                             | 允许依赖                                                                                                                                                                                                                                                                              | 禁止                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `src/shared`            | 设置 schema、API 合约（27 条管理路由与审核 query/targeted 类型）、字段表、边界常量、投递清单解析、审核 wire 类型（`ReviewItem`/`ReviewTarget`/`ReviewHistoryItem`/`ReviewPage`/`ReviewAction`）                                                                  | 浏览器与 Node 通用的纯模块                                                                                                                                                                                                                                                            | Node 内置模块、宿主实现、DSH 包                                   |
| `src/core`              | 领域类型与规则（`Engine`）                                                                                                                                                                                                                                       | 本层、`src/shared` 的纯类型                                                                                                                                                                                                                                                           | I/O、`node:*`、`@deepseek-ai/*`、app/channel/executor/client      |
| `src/app`               | 存储、迁移、effect 队列、pass 调度、KV（含 `DeliveryStore`）、只读查询、会话工作区服务、会话归档与恢复、任务成果投递（`effects-delivery.ts`）、**人工审核编排 `ReplyReviewService`（`reply-review.ts`）与审核只读投影 `review-read.ts`**、组合根（`runtime.ts`） | core、shared、Node 本地能力；**仅组合根**可 import channel/executor；`workspaces.ts`、`session-recovery.ts`、`session-archive.ts` 可 import `executor/workspace.ts` / `executor/reply-session.ts` 的纯命名函数与 `executor/workspace-registry.ts` 的纯工作区形状适配（无任何 import） | 除上述例外，app 模块不得依赖 channel、executor、client、HTTP 宿主 |
| `src/channel`（WS2）    | dws 子进程、事件解码、发送请求（argv + stdin）、目标发现                                                                                                                                                                                                         | shared、core 类型                                                                                                                                                                                                                                                                     | 领域决策、绕过 sender 直接写库                                    |
| `src/brain`（WS3）      | 人设/提示渲染、分类、回复策略与生成、检索预算、限流                                                                                                                                                                                                              | shared 设置类型、自有端口                                                                                                                                                                                                                                                             | I/O 直连、DSH 包、core                                            |
| `src/knowledge`（WS17） | 本地知识库 MCP 客户端（HTTP JSON-RPC/SSE）、结果归一化、服务器探测与状态缓存、与 web 检索合并                                                                                                                                                                    | shared 的设置/视图类型、brain 的端口与常量、Node 内置（`fetch`/`Buffer`）                                                                                                                                                                                                             | 宿主包、app/channel/executor/client、磁盘与会话副作用             |
| `src/executor`（WS4）   | DSH 会话与任务执行、回复器模型、检索适配、preset；纯工作区形状适配 `workspace-registry.ts`（与 app 共享，无宿主/Node 依赖） core/brain 的端口类型、DSH 服务、Node                                                                                                | 直接发钉钉消息、写领域存储                                                                                                                                                                                                                                                            |
| `src/client`            | Web 面板                                                                                                                                                                                                                                                         | shared 类型与字段表                                                                                                                                                                                                                                                                   | 宿主实现、Node 模块、发送层                                       |

```text
                              ┌────────────────────────────────────────────────┐
                              │              src/app/runtime.ts                │
                              │  组合根：启动探测、设置热应用、暂停/恢复、健康  │
                              └───┬───────────┬───────────────┬────────────┬───┘
                                  │           │               │            │
   dws 子进程 ◄───────────────────┘           │               │            │
        │                                     │               │            │
        │ InboundMessage                      │               │            │
        ▼                                     ▼               ▼            ▼
 ┌─────────────┐   receive    ┌──────────────┐  enqueue  ┌──────────┐   ┌────────────┐
 │   channel   │─────────────►│    engine    │◄─────────│ effects  │◄──│   passes   │
 └─────────────┘              └──────┬───────┘  (domain) └────┬─────┘   └────────────┘
        ▲                            │ 领域事件/状态           │ 处理器
        │ send(outbound)             ▼                        │
        │                     ┌──────────────┐                 │
        │                     │  store (SQLite)│  events / kv     │
        │                     └──────────────┘                 │
        │                            │ 读 / 写                  │
        │                            ▼                        ▼
        │                     ┌──────────────┐          ┌──────────────┐
        │                     │   brain      │◄─────────│   executor   │
        │                     │ policy/reply │  ports   │  DSH 会话    │
        │                     └──────┬───────┘          └──────┬───────┘
        │                            │                         │
        └──────── outbox ◄───────────┴───── SessionHost ────────┘
                    （Outbound 表 · 幂等键 · send effect）
```

更准确地说，`effects` 是唯一的异步驱动者：`classify → research → compose → send` 与 `launch → finish → send` 都是持久 effect；`passes` 只负责「到期」与「启动恢复」，不解释业务。`channel` 不知道领域，`engine` 不做 I/O，`brain` 与 `executor` 只经端口看见彼此。

`src/knowledge`（WS17）不在上面的主图里：它挂在 `brain` 的 `ResearchPort` 出口上，由 `KnowledgeAwareResearch` 把一次 `search` 分给「网页」与「本地 MCP」两条来源（见 §6.10）。因此知识库既不是新的一条 effect，也不是新的领域状态——它只是检索端口的一个实现细节，未配置时对主流程零影响。

WS19 的投递同样没有打破分层：`src/shared/delivery.ts` 是**纯解析模块**（无 `node:*`、无 Zod），执行器与浏览器按同一套规则读清单；编排在 app（`effects-delivery.ts` 校验与收件人解析、`delivery-store.ts` 写 KV），启动 `dws` 只在 channel（`file-send.ts`）。因此 app 仍然只在组合根里 import channel，`shared` 仍然浏览器与 Node 通用。

依赖方向固定为 `client → shared`、`channel / brain / executor → core → shared`，`src/app` 的存储与调度模块只依赖 core/shared/Node，**只有组合根** `runtime.ts`（及其 `dingtalk-channel.ts` 适配器）可以 import `src/channel` 与 `src/executor`；`src/knowledge` 是**并列的适配器层**，只依赖 brain/shared 与 Node 内置，由组合根 import 并注入给 `ResearchPort`（见 §6.10）。app 层另有一组**纯命名例外**，只复用 executor 中的无 I/O 模块：`src/app/workspaces.ts` 用 `src/executor/workspace.ts` 的目录/标题命名；`src/app/session-recovery.ts` 用 `src/executor/reply-session.ts` 的 `replySessionIdForGeneration`/`threadDigest`；`src/app/session-archive.ts` 用 `src/executor/workspace.ts` 的 `isSameWorkspacePath`；`workspaces.ts`/`session-recovery.ts`/`session-archive.ts` 另复用 `src/executor/workspace-registry.ts` 的纯工作区形状适配（无任何 import，不碰 DSH 服务、HTTP 或会话，executor 也不反向依赖 app）。这些被复用的模块只有纯函数（`workspace-registry.ts` 无 import，其余仅 `crypto` + `path`），不碰 DSH 服务、HTTP 或会话；若让 app 各写一份，“会话 id 怎么算”“两个路径算不算同一个目录”就会有两套实现并悄悄漂移。`brain` 与 `executor` 只通过端口互相看见（`executor` 复用 `brain` 的 `ModelPort`/`ResearchPort` 类型，`brain` 不认识 `executor`）。`tests/contract.spec.ts` 强制检查：

- core 不包含 `require`；每个 import 只能是 `./…` 或 `../shared/…`，不得是 `node:*`、`@deepseek-ai/*` 或 `../app|channel|executor|client`；
- `store`、`store-read`、`migration`、`effects`、`passes`、`kv` 不依赖 channel、executor、client 或 HTTP 宿主；
- client 不依赖宿主实现，shared 不含 Node 内置模块；
- knowledge 不包含 `require`；每个 import 只能是 `node:*`、`./…`、`../brain/…` 或 `../shared/…`，不得是 `@deepseek-ai/*` 或 `../app|channel|executor|client`。

## 2. 端到端数据流

一次群聊消息的完整路径：

1. **通道（WS2）**：`DingTalkChannel` 为每个启用目标维持一个 `dws event consume` 子进程，按行解码成 `InboundMessage`，过滤自己发出的消息、广播与无效行，投给 `EventSink`。
2. **领域（WS1）**：app 调用 `engine.receive(message)` 落库并建 Decision（`queued`），随后的写命令各自一个事务。
3. **分类（WS3）**：`classify()` 用 `ModelPort` 判定 `chat|question|task|ignore` 与置信度，app 调 `engine.classify`。
4. **回复（WS3/WS17）**：`gateReply()` 读设置与计数器决定是否回、是否需要检索；需要检索时 `research` effect 调用注入的 `ResearchPort`——生产实现是 `KnowledgeAwareResearch`，并发跑网页检索与本地知识库，合并成 `ResearchHit{facts, sources, knowledge?}`（见 §6.10）。`composeReply()` 用这个结果拼提示词（联网说明 + 知识库说明）并生成、清洗文本（正文按 `persona.maxReplyChars` 截断，引用脚注按 `CITATIONS_MAX_CHARS` 逐行取舍或整体丢弃）；可重试失败（`empty`/`sanitized_empty`/`model_error`）在 `reply.autoRetry` 开启时**最多重试一次**，重试携带上一次的 `research` 结果，只累加 `decisions.attempts` 并写 host 日志；第二次仍失败才 `defer`。app 调 `engine.draft` 与 `engine.queueReply`，领域写入 Outbound（`pending`）。
5. **任务（WS4）**：`intent: 'task'` 时领域建 Task + Approval，等人在面板批准；批准后 app 交给 `DshTaskExecutor.execute()`，`onStarted`/`onFinished` 映射为 `assignmentStarted`/`assignmentEnded`。
6. **投递（outbox）**：`Effects` 的 `send` handler 取 `pending` Outbound，交给 `DingTalkChannel.send()`；`sent` / `unknown` / `failed` 分别由 `replySent`/`replyUnknown`/`replyFailed` 或 `outboundSent`/`outboundUnknown`/`outboundFailed` 落库。任务结果也走这条路——执行器不自己发消息。
7. **观察与清扫**：`store-read` 的分页查询与 `/whale-chan/api/*` 路由供面板读状态；`Passes` 负责批准过期扫描（60 s）、授权探测（5 min）与启动时的 outbox 恢复。

- **审核（WS23）的分叉只在人工节点**：`review` 模式经既有 compose/draft 落成 `drafted` 后即停，不入队 `send`。人工在面板「审核」页批准时，走 `POST reviews/:id/approve → ReplyReviewService.approve → Engine.queueReply → effects.enqueue('send', outboundId, …)` 接入既有 outbox/发送层；驳回走 `Engine.rejectDraftReply`，不产生 Outbound/effect。完整边界见 §6.15。

## 3. core 内部

| 模块        | 内容                                                                                                                    |
| ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| `model.ts`  | 领域类型：`InboundMessage`、`Thread`、`Decision`、`Draft`、`Task`、`Approval`、`Assignment`、`Outbound`，全部为只读纯值 |
| `errors.ts` | `UserError` 与稳定错误码表；`missing`/`invalid`/`refused` 区分「找不到」「输入可纠正」「状态不允许」                    |
| `ports.ts`  | `Repositories`（同步、事务化）、`Ids`、`Clock`、领域事件类型、`EngineOptions`                                           |
| `engine.ts` | 唯一写入口；每个命令一个事务；读查询不开事务                                                                            |
| `index.ts`  | 唯一公开出口，供 app/channel/executor 引用                                                                              |

`Engine` 构造参数是 `{ repos, ids, clock, emit? }`。它不持有数据库、定时器或日志器，所以可以在纯内存实现上完整测试。

对外签名中与执行器直接相关的两个细节：`assignmentStarted(taskId, assignmentId, { sessionId? })` 在启动派工时绑定执行器会话；`assignmentEnded(taskId, assignmentId, { outcome, result? })` 的 `outcome` 与执行器的 `ExecutorResult.outcome` 是同一套词表。

## 4. app：持久化

### 4.1 `Store`

- `Store.open(stateDir)` 打开 `<stateDir>/state.db`，创建父目录，设置 `journal_mode=WAL`、`synchronous=FULL`、`foreign_keys=ON`、`busy_timeout=5000`。
- 用 `PRAGMA user_version` 记录 schema 版本（当前 `SCHEMA_VERSION = 3`）。`migrate()` 是前向、幂等的：版本相同直接返回，版本更低逐级升级，版本更高直接拒绝（不降级）。v1→v2 新增设置三表；**v2→v3（WS23）在迁移事务内给 `outbound` 加可空列 `thread_key`、建立 `outbound_thread_sent(thread_key,status,sent_at)` 与 `decisions_status_updated(status,updated_at,id)`，并按精确证据回填旧 Outbound 的线程归属**（规则见 §6.15）；失败整体回滚，重开已是 v3 的库不重复建列/回填/改写。旧程序拒绝打开 v3；升级前须备份 `state.db`，回退只能恢复该备份（见 [006 部署](006-deployment.md) §9.4/§10.8）。
- `atomic(fn)`：`BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`；嵌套调用抛错。
- JSON 列读取失败抛 `StoreCorruptionError(table, column, id)`，消息不含 SQL 与文件路径。
- `close()` 关闭句柄；`trimThread(key, keep)` 只裁剪消息，不删 Decision/Task；`appendEvent` 写审计事件。
- `Store` 实现 core 的 `Repositories`，另暴露 `read`（只读查询）与 `db`（供 Effects 使用）。

### 4.2 表与索引

| 表                 | 关键列                                                                                                                                            | 索引                                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `messages`         | `id` PK、`thread_key`、`kind`、`sender_*`、`text`、`addressed`、`at`、`received_at`、`mentions_json`；WS1 增列 `sender_open_id`、`title`          | `messages(thread_key, at)`                                                                                                                         |
| `threads`          | `key` PK、`peer_json`、`last_message_at`、`counts_json`                                                                                           | —                                                                                                                                                  |
| `decisions`        | `id` PK、`message_id UNIQUE`、`status`（含 WS23 终态 `rejected`）、`draft_json`、`outbound_id`、`task_id`、`confidence`（WS1 增列）、`updated_at` | `decisions(thread_key, at)`、`decisions_status_updated(status, updated_at, id)`（WS23 实现索引，服务审核键集分页）                                 |
| `tasks`            | `id` PK、`status`、`approval_id`、`assignment_id`、`result_json`、`reason`（WS1 增列）、`updated_at`                                              | `tasks(status, updated_at)`                                                                                                                        |
| `approvals`        | `id` PK、`task_id UNIQUE`、`status`、`expires_at`                                                                                                 | `approvals(status, expires_at)`                                                                                                                    |
| `assignments`      | `id` PK、`task_id`、`state`、`session_id`、`workspace`、`outcome`                                                                                 | —                                                                                                                                                  |
| `outbound`         | `id` PK、`idempotency_key UNIQUE`、`kind`、`thread_key`（WS23 可空，新回复/回帖写入，旧行仅按证据回填）、`status`、`attempts`、目标/正文/回执列   | `outbound(status)`、`outbound_thread_sent(thread_key, status, sent_at)`（WS23 建立；v0.12.1 起列/索引/回填仅保留 schema 兼容，不再是审核历史读源） |
| `events`           | `seq` 自增 PK、`type`、`at`、`data_json`                                                                                                          | `events(at)`                                                                                                                                       |
| `kv`               | `k` PK、`v_json`                                                                                                                                  | —                                                                                                                                                  |
| `settings`         | `block` PK、`value_json`、`revision`、`updated_at`                                                                                                | —                                                                                                                                                  |
| `settings_history` | `id` 自增 PK、`block`、`value_json`、`revision`、`source`、`saved_at`                                                                             | `settings_history(block, id)`                                                                                                                      |
| `settings_meta`    | `id`（固定 1）、`revision`、`updated_at`                                                                                                          | —                                                                                                                                                  |
| `effects`          | 见 §5                                                                                                                                             | `effects(state, due_at)`、部分唯一索引                                                                                                             |

标量列只用于索引与筛选，聚合的嵌套值以 JSON 列为准；写入时由 Store 同时维护两者。

### 4.3 只读查询（`store-read.ts`）

`listThreads`、`threadMessages`（`before` 为排他时间游标）、`listTasks`（状态筛选）、`pendingApprovals(now)`、`pendingOutbound`、`audit`。全部分页返回 `{ items, nextOffset | nextBefore }`，不写库。行映射与 JSON 解码也在这里，`Store` 复用同一套映射，避免读写两套形状。**WS23 的审核只读投影独立在 `src/app/review-read.ts`**：`readReviewPage(store, { cursor?, limit? })` 选 `drafted` 且可读草稿、批量加载目标上下文与历史并投影 `ReviewPage`；`encodeReviewCursor`/`decodeReviewCursor` 生成并校验带 SHA-256 校验的键集游标；`readableDraft` 是列表与批准共用的唯一可读性规则；`REVIEW_PAGE_DEFAULT_LIMIT=20`、`REVIEW_PAGE_MAX_LIMIT=100`、`REVIEW_HISTORY_LIMIT=5`。

### 4.4 KV（`kv.ts`）

`kv` 表是通用持久键值区。`Kv` 提供 `get/set/delete/keys`；`record`/`family` 给后续工作流（设置、游标）注册类型化键。WS1 不预设业务键，避免与 WS5 的设置键冲突。当前有三类业务键：限流计数、会话 generation（WS14），以及 WS19 的投递记录——`delivery.item:<taskId>:<assignmentId>:<recipientIndex>:<fileIndex>`（单个文件投递，先写 `sending` 再回写回执）与 `delivery.task:<taskId>`（整次摘要，存在即表示不再投递）。投递记录没有新表、没有 TTL。

### 4.5 设置服务（`settings.ts`，WS5a）

- `SettingsService(store, clock)`：启动时把 `settings` 表读入内存；缺失/损坏/不再匹配 schema 的行回退默认值并记入 `warnings()`，启动不失败，`view()` 仍包含全部 **11** 个 block。
- `update(block, patch, expectedRevision)`：块内深合并（数组/标量/null 替换）+ `SettingsSchema` strict 校验 + **单事务**写 `settings`、`settings_history`、`settings_meta`；revision 不匹配抛 `SettingsConflictError`（HTTP 409）。
- `patchInternal(block, patch, source = 'internal')`：宿主系统写入（如暂停），不要求 expected revision，仍校验、仍记 history。
- `view()`、`persona()`、`current()`、`history(block?)`、`onChange(listener)`；全局 revision 缺失或落后时启动会向上修复。

## 5. app：Effects（持久副作用队列）

表：

```text
effects(id PK, kind, key, payload_json, state CHECK IN ('waiting','running','dead'),
        attempts, due_at, last_error, created_at, updated_at, generation)
UNIQUE INDEX effects_active ON effects(kind, key) WHERE state IN ('waiting','running')
```

语义：

- `enqueue(kind, key, payload)`：同键的 `waiting` 行直接覆盖为最新载荷并立即到期；同键 `running` 行被覆盖载荷、`generation + 1`，当前尝试结束后该行回到 `waiting` 并以新载荷重跑；否则插入新行。**运行中的重排不会丢任务**，也不会让当前尝试误删新载荷。
- **为什么不是“插入新的 waiting 行”**：部分唯一索引保持 `UNIQUE(kind, key) WHERE state IN ('waiting','running')`，SQLite 不允许同键同时存在一条 `running` 与一条 `waiting`。在运行中 enqueue 时，覆盖该活动行的载荷并递增 `generation`，让结束时的尝试发现代际变化并把行放回 `waiting`，语义上等价于新排队一条任务，同时保留唯一约束与崩溃安全；当前尝试按自己开始时读到的载荷执行，不会读到半更新的数据。
- **attempts 规则**：`waiting` 行被覆盖、或 `running` 行被覆盖时都重置为 0；一次失败 `attempts + 1` 并按 `attempts` 计算退避；`Later` 不计数；成功删除行；达到 `maxAttempts` 转 `dead` 并记录最后一次错误。
- `handle(kind, run, { maxAttempts, baseDelayMs })`：每种 kind 只能注册一个处理器。
- `start({ concurrency })`：并发上限为全局上限；按 `due_at`、行序取到期行。
- 失败退避：`min(5 分钟, baseDelayMs × 2^(attempts-1))` 再加不超过 10% 的抖动；`Later` 延后 1 秒且不计失败次数；达到 `maxAttempts` 置 `dead` 并保留错误。
- `drain()`：先领取当前到期工作，然后停止新的领取，等待运行中的尝试结束；`waiting` 行留给下一次 `start`。
- `idle()`：等到没有运行中的尝试也没有可立即开始的到期行。
- `pending()`/`dead()`：供面板与测试查看状态，返回解码后的载荷。

Effects 不感知领域事务：调用方必须在命令事务提交后入队。这样「先落库、后发送」的顺序在崩溃后仍成立。

### 5.1 已注册的 effect 种类（WS5b）

| kind       | key            | 输入 payload                                                            | 下一步                                                                                                                                                  | 幂等依据                                                                                  |
| ---------- | -------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `classify` | `decisionId`   | `{decisionId}`                                                          | `research` / `compose` / 终点（task、ignore、defer）                                                                                                    | `decision.status === 'queued'`                                                            |
| `research` | `decisionId`   | `{decisionId}`                                                          | `compose`（带 `ResearchResult`，降级也继续）                                                                                                            | `classified` + `intent === 'question'`                                                    |
| `compose`  | `decisionId`   | `{decisionId, research?}`（重试原样携带同一 `research`）                | `draft`；`auto` 再 `queueReply` 并 enqueue `send`；可重试失败在 `reply.autoRetry` 开启时重试一次（只累加 `attempts`），第二次仍失败或不可重试则 `defer` | 只处理 `classified`；闸门拒绝或失败终态一律 `defer`                                       |
| `send`     | `outboundId`   | `{outboundId, decisionId?, threadKey?}`                                 | `replySent`/`outboundSent`（或 unknown/failed）                                                                                                         | 只处理 `outbound.status === 'pending'`                                                    |
| `decide`   | `taskId`       | `{taskId, approvalMode}`                                                | `launch`（`auto-approve`）或终点（`auto-reject` / 已决定 / 拒绝）；`task_decision_refused` 通知                                                         | 只处理 `awaiting-approval`；模式来自 payload                                              |
| `launch`   | `taskId`       | `{assignmentId?, workspace?}`                                           | `finish`（成功）或 `notify`（失败/拒绝）                                                                                                                | 只处理 `approved` + `approved` 批准 + `pending` 派工                                      |
| `finish`   | `taskId`       | `{taskId, assignmentId, summary, sessionId}`                            | `queueFollowup` 后 enqueue `send`                                                                                                                       | 任务必须 `succeeded`；外发键固定                                                          |
| `deliver`  | `taskId`       | `{taskId, assignmentId, manifest?}` 或 `{taskId, assignmentId, error?}` | 终点：校验文件、解析收件人、`channel.sendFile` 逐文件发送，写投递摘要与审计（WS19）                                                                     | 任务必须 `succeeded`；`delivery.task:<taskId>` 摘要存在即 no-op；已存在的 item 槽位不重发 |
| `probe`    | `auth`         | 无                                                                      | 更新健康；授权失效则停通道                                                                                                                              | 探测只读；重复执行无副作用                                                                |
| `notify`   | `kind:目标 id` | `{kind, taskId?, outboundId?, decisionId?, …}`                          | 写一条 `notice` 审计事件（v1 不建 DSH 会话）                                                                                                            | 事件追加，重复写只影响审计                                                                |

`finish` 的群回复只渲染任务标题与面向发起人的摘要：按行剔除 `Route:`、`Aegis Reason Note:`、`会话：`、`Session:` 等内部行后再折叠、截断；`sessionId` 只留在任务结果/审计与面板，不进入 outbound 文本。

任务结果回帖**不经过 Decision**：`Engine.queueFollowup` 直接落一条 `Outbound`，`outbound.queued/sent/unknown/failed/dropped` 是它自己的生命周期（见 §6.4）。

**人工审核批准（WS23）是 `queueReply` 的第三条调用来源**：只由 `ReplyReviewService.approve` 传入可选 `{ by: 'owner' }`，`Engine.queueReply` 在同一领域命令里写 `draft → sending`、唯一 `pending` Outbound 与 `thread_key`、追加 `reply.approved` 并保留 `reply.queued`；服务随后在同一同步片段内 `effects.enqueue('send', outboundId, …)`（无 `await`）。自动回复与审核批准共用同一个 `send` handler、Outbound 表和回执规则；审核功能不新增 effect 类型、不直接调用 channel。重复/并发批准或已有 Outbound 状态/归属不一致时 `queueReply` fail-closed（`notReviewable`）；命令提交后未 enqueue 即崩溃时，重启 `resumeOutbox` 只按既有规则为 `pending` Outbound 重建一次 `send`。

## 6. 各层的端口与职责

### 6.1 channel（WS2）

| 端口/类型                                                      | 作用                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CommandRunner.run`                                            | 执行一次 `dws` 命令（参数数组，无 stdin）；测试替换它，生产用 `cross-spawn` 起子进程                                                                                                                                                                                                                                                                         |
| `CommandRunner.runWithInput?`                                  | 执行一次需要 stdin 的 `dws` 命令：`{ stdin, timeoutMs?, cwd? }`；可选以兼容旧替身，`createRunner` 始终提供。`runOnce` 无 `stdin` 时仍 `ignore` stdin，提供时以 UTF-8 原文写入并 `end`（EOF）；沿用超时、输出上限、背压与清理语义，EPIPE 等输入侧错误不改变以退出码/回执为准的结果分类。缺此方法时 `sendDetailed` 在 spawn 前 `failed`，绝不回退到 `run`/argv |
| `SendRequest` / `buildSendRequest(outbound, settings)`         | `src/channel/sender.ts` 是文本发送请求的唯一所有者：返回不可拆分的 `{ args: readonly string[], stdin: string }`；argv 固定含 `--body-stdin --markdown -` 且不含正文，`stdin` 是 Outbound 原文（不 trim、不增删换行）。旧 `buildSendArgs` 与 argv 正文已退役；文件发送参数仍归 `channel/file-send.ts`（未改）                                                 |
| `EventSink`                                                    | 接收解码后的 `InboundMessage`；由 app 层提供，负责落库                                                                                                                                                                                                                                                                                                       |
| `ChannelLogger`                                                | 已脱敏的日志接口                                                                                                                                                                                                                                                                                                                                             |
| `DingTalkChannel`                                              | 门面：`start/stop/send/sendWithReceipt/discoverGroups/discoverPeers/validateTarget/probeAuth/health`                                                                                                                                                                                                                                                         |
| `ChannelSupervisor`                                            | 每个目标一个订阅进程，指数退避重启，服务端拒绝单独计数，`stop()` 不 SIGKILL                                                                                                                                                                                                                                                                                  |
| `DwsTarget` / `TargetCandidate` / `TargetHealth` / `AuthState` | 对外只读状态；`TargetHealth` 带 `state`/`restarts`/`readyAt`/`lastError`（脱敏）                                                                                                                                                                                                                                                                             |

通道不认识领域、不写库、不决定要不要回复；它只把「收到的消息」与「要发的消息」变成 CLI 调用。v0.10.1 起普通回复与任务完成回帖共用的文本发送只走 `buildSendRequest` → `runWithInput`；`buildSendRequest` 把 argv 与正文作为一次返回的两部分，调用方不能把不同请求的 argv 与正文拼接。

### 6.2 brain（WS3）

| 端口/函数                                           | 作用                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ModelPort.complete(req, signal)`                   | 唯一模型出口；实现方负责路由与重试（WS4 用 DSH 会话实现）                                                                                                                                                                                                                                                                                                                                                                    |
| `ResearchPort.search(q, {limit,timeoutMs}, signal)` | 唯一检索出口；返回 `{facts, sources, knowledge?}`（`knowledge` 由组合根注入的 `KnowledgeAwareResearch` 填充）                                                                                                                                                                                                                                                                                                                |
| `CounterStore.hit(key, at, windowMs)`               | 限流计数只读视图                                                                                                                                                                                                                                                                                                                                                                                                             |
| `PromptSource.get(name)`                            | 六份提示模板；`PromptStore` 从 `prompts/*.md` 读取并缓存                                                                                                                                                                                                                                                                                                                                                                     |
| `classify` / `gateReply` / `composeReply`           | 分类、策略闸门、回复生成                                                                                                                                                                                                                                                                                                                                                                                                     |
| `findTargetRow` / `approvalModeFor`                 | 目标行解析（无 `all` 参与时保持 at-me 行 → `group:<cid>` 行 → 创建线程的行；WS22 由 `targetLookupOf` 按消息来源、`addressed` 与发送者标识解析 `all`/显式行/启用的 at-me 覆盖；**WS22-fix1（v0.11.1）：`all` 启用时只有 enabled 显式行覆盖，disabled 显式 group/dm 被忽略并由 `all` 接管，`all` 未启用时旧规则不变**，见 002 §11.2）；回复闸门、任务裁决与 `earlyGateForGroup` 共用，缺行回退 `manual`（WS18/WS22/WS22-fix1） |
| `renderPersona` / `render`                          | 人设块与模板变量替换                                                                                                                                                                                                                                                                                                                                                                                                         |

brain 不开 socket、不 spawn 进程、不 import DSH 包：所有外部能力都在端口后面。

### 6.3 executor（WS4）

| 端口/类型                                                                     | 作用                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TaskExecutor.execute/cancel`                                                 | 执行一个已批准任务；`onStarted`/`onFinished` 对应领域两个命令                                                                                                                                                                                                                                         |
| `SessionHost.ensureSession/deliver/awaitTurnEnd/readFinalText/cancel/dispose` | 所有 DSH 调用的唯一入口，按 `SessionRef` 寻址，无跨任务状态                                                                                                                                                                                                                                           |
| `DshSessionHost`                                                              | 真实实现：`sessionController`、`workspaceRegistry`、`permissionPresets`、`agents`、`session/event`；`ensureWorkspace` 经共享适配层选择记录：多条同目录按 `workspaceTitle ?? sessionTitle` 精确优先否则首个且绝不改名，仅单条且显式 `workspaceTitle` 才 `setTitle`，任务加入会话工作区不会改名（WS25） |
| `ensureWorkspace` / `workspace-registry.ts`（WS25）                           | 纯函数：按旧 `path` 或 0.4 环境主目录解析工作区目录；`workspaceRecordsAt` 优先 `findByMainDirectory` 否则 `resolveByPath`；`selectWorkspaceRecord` 精确标题优先否则首个；被 `session-host.ts` 与 app 的预建/恢复/归档复用                                                                             |
| `DshTaskExecutor`                                                             | worker 会话生命周期、系统提示、超时（单回合 90 秒 / 任务总预算 `timeoutMinutes`）、取消、结果映射；批准未指定目录时使用注入的会话工作区                                                                                                                                                               |
| `SessionModel`（`implements ModelPort`）                                      | 每个线程一个可见 DSH 会话（`whale-reply-*`），带 replier preset 与工具；串行、限轮、限时、限长；工作区由注入的 `workspaceFor` 按会话解析                                                                                                                                                              |
| `conversationWorkspace` / `conversationWorkspaceTitle`（`workspace.ts`）      | 纯函数：`<root>/conversation-<sha256(threadKey) 前 16 位>` 与 `钉钉 · <标题>`；`WORKSPACE_LAYOUT_VERSION` 只参与会话 id                                                                                                                                                                               |
| `WorkspaceService`（`src/app/workspaces.ts`）                                 | 根解析（`tasks.workspaceRoot` → `<stateDir>/workspaces`）、目标投影、启用群/单聊的 best-effort 预建与标题更新（WS25：0 条 create、1 条且不同则 setTitle、多条仅精确标题 unchanged 否则不改名并记 debug）                                                                                              |
| `DshResearch`（`implements ResearchPort`）                                    | `ctx.web.search` 适配，空结果/异常/中止一律降级为空                                                                                                                                                                                                                                                   |
| `seedRoleModel` / `routeSelection`                                            | 把 `settings.models.*` 播种到新会话（`model/selection` + 首次请求注入），不改全局默认                                                                                                                                                                                                                 |

执行器不写领域存储、不发钉钉消息；它把任务结果交给 app，由 app 写 `assignmentEnded` 并把摘要转成 Outbound。

**工作区归属**：一个会话一个目录，名字由 `threadKey` 的 SHA-256 前 16 位决定，回复器与任务共用。纯命名规则在 `src/executor/workspace.ts`（无宿主依赖），根、目标预建和注册表写在 `src/app/workspaces.ts`；`Runtime` 把同一个解析器注入 `SessionModelPool` 与 `DshTaskExecutor`，HTTP 批准/重试的缺省目录也走它，因此三条路径不可能算出不同目录。`at-me` 与 `open:` 目标没有单一会话，只在首条消息时惰性创建。

回复器使用真实 DSH 会话，因此回合结算必须经过 TurnTracker：DSH 先写 inbox 的 `user/message`、再发 `turn/start`；未认领的消息只能由下一个 `turn/start` 认领，不能用上一轮 `turn/end` 结算。T3 真机“7–12 秒完成却超时”的根因就在这里（`05762fa` 修复），与 replier preset 的工具 schema 无关。`LlmModel`（`src/executor/llm-model.ts`）是未接线的直连实验，仅保留作对照。

执行器也**不从 `src/index.ts` 导出**：宿主入口保持零执行器副作用（不会把 `@deepseek-ai/dsh-llm`、`dsh-session` 拉进插件模块图），由 WS5 的组合根显式 import `src/executor/index.ts`。

### 6.4 outbox（跨层）

「发件箱」不是单独一层，而是三段拼起来的：

1. 领域 `Outbound` 表是唯一权威队列，`idempotency_key` 保证一条外部消息只对应一条记录；
2. app 在命令提交后 `Effects.enqueue('send', key, ...)`；
3. `send` handler 调 `DingTalkChannel.send()`（WS2），把结果回写成 `sent` / `unknown` / `failed`。

`unknown` 永不自动重发：投递结果不可证明时，宁可让人对账，也不重复打扰对方。

Outbound 有两条入口，共用同一个发送处理器：

| 入口           | 领域命令                                | 绑定 Decision | 发送结果回写                                                              |
| -------------- | --------------------------------------- | ------------- | ------------------------------------------------------------------------- |
| 回复           | `queueReply(decisionId, …)`             | 是            | `replySent` / `replyUnknown` / `replyFailed`                              |
| 任务结果与通知 | `queueFollowup({threadKey, target, …})` | 否            | `outboundSent` / `outboundUnknown` / `outboundFailed` / `outboundDropped` |

`queueFollowup` 校验线程存在、`target.kind` 与线程 kind 一致、文本非空，并按 `idempotency_key` 去重；`outboundSent/Unknown/Failed/Dropped` 只更新 `pending` 行，重复上报不改变终态。启动恢复与暂停恢复都只做一件事：把 `pending` 行重新 enqueue `send`。

### 6.5 app：HTTP（WS5a）

`createHttpHandler(HttpDeps)` 实现 **27 条**冻结路由（WS23 新增 `GET reviews`、`POST reviews/:id/approve`、`POST reviews/:id/reject`）；`httpDeps(runtime)` 用 getter 惰性取 `settings`/`store`/`engine`/`effects`/`clock`（WS17 起还有 `knowledge`，WS23 起还有 `reviews: ReplyReviewService`），因此路由可以在启动完成前挂载，未就绪时统一返回 503。`Runtime` 打开 `<stateDir>/state.db`、`SettingsService`、`Engine`、`Effects`，并持有 `<stateDir>/.lock`（proper-lockfile，stale 10 s）。通道端口 `ChannelPort` 来自组合根；没有通道时 `targets/discover|validate` 返回 503 `channel_unavailable`。任务动作只 `enqueue('launch', …)`，实际执行由 `launch` handler 负责。知识库路由在网关缺席时返回 `503 knowledge_unavailable`（只有手工构造的测试路由器会走到），`POST knowledge/test` 的未知服务器是 `404 unknown_server`。**审核三条路由只是薄适配器**：`GET reviews` 仅取可选 `cursor`/整数 `limit`（默认 20、1..100）并调 `ReplyReviewService.list`，`ReviewQueryError` 映射 `400 invalid_query`；`POST reviews/:id/approve|reject` 只从路径解码决策 id 并调 `approve`/`reject`，**不读取请求体**；`reviews` 服务缺席映射 `503 reviews_unavailable`，`unknownDecision`→404、`notReviewable`/`reviewContextMissing`→409；HTTP 不写 SQL、不拼目标、不 enqueue。所有管理 JSON 响应带 `cache-control: no-store` 与 `x-content-type-options: nosniff`（既有 `JSON_HEADERS`）。

**挂载契约（WS20）**：`registerHttp(ctx, runtime)` 不再内联路由对象，而是调用导出的 `managementRoute(handler)`：

```ts
// src/app/http.ts
export function managementRoute(handler: WebRoute['handler']): WebRoute {
  return { kind: 'prefix', path: '/whale-chan', auth: 'anonymous', handler }
}
```

这条声明有明确的原因：DSH `0.3.0` 把 `webServer.register` 的 `auth` 默认值改成 `'required'`，不声明就会被宿主的凭据认证挡住（面板与所有 `/whale-chan/api/*` 一起失效）；`0.2.1-rc.5` 则原样保存 route、忽略不认识的 `auth` 键，因此显式声明对它是惰性的。三层准入因此依次是：**宿主 `webserver/authorize` 的 Host/Origin 信任栅栏 → 宿主 policy（`anonymous` 只跳过凭据认证）→ 插件 `createHttpHandler` 内部的 `x-whale-chan-request: 1` 守卫**（守卫在路由匹配与读取请求体之前执行，服务不发 CORS 头、不处理 preflight）。这是把 v0.9.0 已有的威胁模型写成显式契约，**不是新增匿名暴露面**；`tests/host-route.spec.ts` 用记录型 fake `webServer` 钉住 `kind`/`path`/`auth` 与“缺头即 403”，因此这条接缝在没有真实 socket 时也能回归。

视图全部由 `src/app/views.ts` 从领域对象投影到 `src/shared/models.ts`：domain `approved` → 面板 `queued`，审计行来自 `events` 表（引擎事件由 Runtime 的 `emit` 写入）。`targetsView` 额外填充只读的 `workspace` 投影（`ready` 带具体目录，`per-conversation` 的 `path` 为 `null`），字段来自 `WorkspaceService`，不落库、不可写。

### 6.6 组合根（WS5b，`src/app/runtime.ts`）

组合根只做装配与生命周期，不实现业务规则：

1. **存储先行**：`mkdir` → 锁 → `Store.open` → `SettingsService` → `Engine` → `Effects` → 持久计数器（KV）。
2. **提示词预载**：`PromptStore.preload()`；缺失/空白模板记为 health `prompts: error`，且**通道、流水线与 effect 队列都不装配**。模板属于包完整性的一部分，半运行只会让 classify/compose 反复失败；修复需要重新安装完整 bundle。
3. **授权探测**：构造探测用的 `DingTalkChannel`（无 owner），调用 `probeAuth()`。`available && authenticated && tokenValid && userId` 缺一不可；缺失时 health 红、**不启动订阅**。探测返回的可选 `userName`（auth 的 `user_name`）在启动运行通道时作为 `ownerNick` 传入——群事件没有 `staffId`/`atUsers`，正文里的 `@昵称` 是唯一的 addressed 信号；该值只在内存中，不落库、不记日志。
4. **服务装配**：`WorkspaceService`（根 + 目标预建）→ `DshSessionHost` → `SessionModelPool`（每线程一个可见 `whale-reply-*` 会话，工作区为该会话的 `conversation-<digest>`，persona/models 变更时重建）→ `DshResearch` → `DshTaskExecutor`（注入同一工作区解析器）；注册全部 effect handler；`Passes` 注册 `expire`（60 s，启动即跑）与 `probe`（5 min）。`Pipeline` 另外注入 `TaskEffectDeps.workspaceFor`（实现为 `Runtime.taskWorkspace`），供 `decide` 的自动批准在提交前解析会话工作区，保证与 HTTP 批准/重试算出同一目录。WS23 起装配 `ReplyReviewService({ engine, store, effects, ids })` 为 `Runtime.reviews`（与 effects 同一持久队列）；停止/清理时释放该引用。
5. **启动**：`Effects.start({concurrency: 8})` → `Passes.start()` → 有 owner 时 `channel.start(sink)`；`sink` 调 `engine.receive` 并对新 decision enqueue `classify`。
6. **崩溃恢复**：通道启动后 `resumeOutbox()` 把所有 `pending` Outbound 重新 enqueue `send`。
7. **设置热应用**：`persona` 变 → 重建回复器会话；`models` 变 → 更新路由并重建 `SessionModel`；`monitor` 变 → 立即 reconcile（暂停即停通道）；`targets` 变 → 立即 best-effort 预建新启用目标的工作区，再 500 ms 防抖重启订阅；`tasks` 变 → 重新预建（`workspaceRoot` 可能移动了根，旧目录保留）；`dws` 变 → 500 ms 防抖后重启订阅。
8. **停止顺序**（可重复调用）：取消生命周期信号 → `effects.drain()`（不再领取新行，等待运行中的尝试）→ `channel.stop()` → `executor.dispose()` → `model.dispose()` → `passes.stop()` → `sessionHost.dispose()` → 释放锁、关闭数据库。

健康字段（`GET health` 的 `checks`；`dws` 汇总在顶层）：

| check      | 来源                                                      | error 条件                                                                                                                                                     |
| ---------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `state`    | `Runtime.info()`                                          | 无                                                                                                                                                             |
| `stateDir` | 目录可写                                                  | 不可写                                                                                                                                                         |
| `database` | `state.db` 打开、schema 版本                              | 未打开                                                                                                                                                         |
| `lock`     | 状态目录锁                                                | 锁丢失为 degraded                                                                                                                                              |
| `settings` | 加载警告                                                  | 有警告为 degraded                                                                                                                                              |
| `prompts`  | 六份模板预载                                              | 缺失/空白 → error                                                                                                                                              |
| `effects`  | `pending`/`dead` 计数                                     | 有 dead 行 → degraded                                                                                                                                          |
| `channel`  | 通道 health（state/running/targets）、启动错误            | 启动失败或授权无效 → error；禁用/暂停/无 enabled target → `ok`（idle）；应有订阅却 stopped → degraded；目标 `failed` 的具体原因在 `GET channel` 的 `lastError` |
| `auth`     | `probeAuth()` 的 available/authenticated/tokenValid/owner | 未安装、未登录、token 失效、无账号 id → error                                                                                                                  |
| `executor` | 是否装配、运行中的任务数                                  | 未装配 → degraded `unknown`（仅 API-only 模式）                                                                                                                |

`monitor.running` 与 `overview.monitor.running` 取真实通道运行状态，不再写死 `false`。

### 6.7 配置与并发

- `tasks.maxConcurrent` 由 app 层的 `launch` handler 执行：达到上限时抛 `Later`，effect 在 1 秒后重试，不会堆积第二个运行。执行器自身只保证「同一任务不并发」。
- `Effects` 的并发为 8：长时间的 `launch` 不会阻塞 `classify`/`send`。
- 通知（`notify`）v1 只写 `notice` 审计事件，便于 audit/overview 排障；不创建 DSH 收件箱会话。

### 6.8 会话归档与恢复（WS14）

**问题**：DSH 会话一旦被归档，宿主会在 `agent/pre-step` 用归档闸门拒绝投递；工作区记录被人在 DSH 里删掉后，目录可能还在，但新会话没有可归属的记录。两者都会让“这个群还能不能回”取决于人有没有在 DSH 里点过东西。

**两个持久事实**（KV，`src/app/session-recovery.ts`）：

| 键                                        | 值                  | 写入时机                                     |
| ----------------------------------------- | ------------------- | -------------------------------------------- |
| `session.reply-generation:<threadKey>`    | `{ generation: n }` | 当前回复器命中归档集合，或显式 attach 失败时 |
| `session.worker-generation:<baseSession>` | `{ generation: n }` | worker 基 id 命中归档集合时                  |

两者都只增不减。`g0` 的会话 id 与历史公式逐字节相同（`<threadKey>\0<layout>`），`g>0` 追加 `\0g<n>`（纯函数在 `src/executor/reply-session.ts`）。worker 用 `<base>-g<n>`，`g0` 即历史 id。

**每轮预检**（`ConversationSessions.prepareReply`，在 per-thread 互斥里）：

```text
mkdir(path, 0700)
  └─ workspaceRecordsAt(registry, path)
       ├─ 存在（旧宿主 resolveByPath 至多 1 条；0.4 findByMainDirectory 可多条）
       │     → 精确标题优先否则首个，原样复用（多条绝不 setTitle；单条且显式 workspaceTitle 才可改名）
       └─ 缺失 → create(path, title) → 本轮新建
                   └─ attachSession(候选)：成功则附着；显式候选失败 → generation+1
                                          隐式候选失败 → 不推进（ensureSession 会新建）
skipArchived(generation)：命中 archivedSessionIds 就前进，最多 32 步，并持久化
```

`mkdir`/`resolveByPath`/`create` 抛错时**不**让本轮失败：记 warning，沿用当前 generation 返回（归档轮换只需要归档集合，因此仍然生效）。返回 `{sessionId, workspace, generation, rotated, workspaceRecreated, attached}`。

**回复模型**（`src/executor/model.ts`）：每轮先预检；返回 id 与缓存不同 → `host.cancel(旧会话, 'replier session rotated')`、清空缓存、`fresh: true` 新建。投递后回合 `failed` 且 `detail` 含 `blocked`（闸门拒绝）→ 再预检一次，用 `<requestId>:r1` 重试一次；第二次仍 blocked 按普通失败上抛。超时/中止/`deliver` 自身抛错不走这条重试。

**任务执行器**（`src/executor/task.ts`）：先 `prepareSessionId`（→ `ensureWorkerSessionId`）再 `prepareWorkspace`，然后 `ensureWorkspace`（重建 registry 记录），最后 `ensureSession`。顺序保证取消能定位到正确的 `run.sessionId`，且 worker 不会跑在未注册目录。

**归档命令**（`src/app/session-archive.ts`，`POST targets/:id/archive-sessions`）：

1. settings 的 `targets.rows` 用 `find` 取首行；缺失 → `unknown_target` 404；`targetThreadKey` 为空 → `per_conversation_workspace` 400；未装配 registry → `state_unavailable` 503。
2. 候选并集：registry 目标目录记录的显式 `sessionIds` ∪ `sessionPersistence` 中 `header.cwd` 同路径的 id ∪ 当前回复器 id；路径两边 `realpath`（失败退回 `resolve`）后用 `isSameWorkspacePath` 比较，一次 pass 内缓存。**WS25（0.4）**：记录目录经 `workspaceDirectory` 解析（非空 `path` 优先，否则 `defaultEnvironmentId` → `environments.mainDirectory`）；无法解析目录的记录 warn 跳过；header `cwd` 回退先经 `resolveBySession` 属主过滤——属主为其它工作区（主目录不匹配目标）则跳过，无属主/属主匹配/属主目录不可解析/查询抛错则回退纳入（抛错记 warn），无 `resolveBySession` 的旧宿主直接放行。
3. 排序后截断到 500（当前回复器不丢），`truncated`/`candidateCount` 如实返回。
4. 已在归档集合 → `alreadyArchived`；否则 `archiveSession(id, {stopActivity})`，按错误名分到 `refused`（活动会话，activity 归一化）/`missing`（未知会话）/`failed`（其它，内部消息只进日志）。
5. 重新读一次 `archivedSessionIds`；**当前**回复器在其中才 `rotateReplySession`（判据是宿主现状，不是本次是否尝试过）。
6. 审计 `workspace.sessions-archived`（`actor=owner`），记录 threadKey、targetId 与四类计数。

**与其它组件的关系**：

- `Runtime` 装配 `ConversationSessions` 与 `SessionArchiveService`，把 `prepareReply` 注入 `SessionModelPool`、把 `ensureWorkspace`/`prepareSessionId` 注入 `DshTaskExecutor`；`registry`/`sessionPersistence` 缺席时归档路由返回 503，回复与任务退回历史行为（`g0`）。
- 归档命令与回复预检共用同一把 per-thread 锁，所以“归档并轮换”对一条消息是原子的：要么消息先预检（随后被归档并被替换），要么后预检（已看到新一代）。
- `archivedSessionIds`、`archiveSession` 的行为属于宿主（DSH 归档闸门）；本插件只读归档集合、调用归档，不实现归档存储。

**边界**：不删目录、不删文件、不删会话日志、不 unarchive、无回滚；generation 只增，所以在 DSH 手动 unarchive 旧会话不会恢复上下文。候选 >500 时只处理有序前缀，已归档候选仍占名额。审计只记计数，不记 session id 列表。

### 6.9 订阅健康与错误（WS15）

订阅状态不在数据库里，它是一条**只读投影链**：

```text
DwsProcess / ChannelSupervisor       每个目标一个 child，state ∈ starting|ready|stopped|failed|orphaned
        │  TargetHealth{state,restarts,readyAt,lastError}
        ▼
DingTalkChannel.health()             { state, running, targets[] }（聚合状态由目标状态推导）
        │
        ▼
Runtime.status() → RuntimeServiceStatus.channelState / channelTargets / channelError
        │
        ├─▶ GET health 的 channel 检查项（健康徽标、概览）
        └─▶ channelView() → ChannelHealthView → GET channel → 目标页「订阅」列
```

- **`running` 是派生的**：`channelState !== 'stopped'`；`stopped` 是“没有任何订阅”的唯一聚合状态，所以面板不需要第二个布尔。
- **`lastError` 只存最近一次失败/拒绝**，写入前 `redact` + 压成单行 + 截断 240 字符；`GET channel` 原样透出，面板用 `title` 保留全文。它是数据而不是文案，不做翻译。
- **失败语义**：服务端拒绝（stdout 上的 `{"error":{…}}`）先记原因再进入退避；连续 3 次拒绝且没有 `retry_after_seconds` 时**不再重启**，`state` 停在 `failed`，避免用退出噪音覆盖真实原因。启动错误（`ChannelError`）记在 `RuntimeServiceStatus.channelError`，与目标级 `lastError` 分开。
- **`GET channel` 不写库、不改状态**：它不触发重启、不清空 `lastError`，也不读写设置；运行时未就绪返回 `503 state_unavailable`。面板把它当纯增量数据源——该路由失败时表格少一列，编辑/保存/发现/校验/归档完全不受影响。
- **`orphaned` 只是标签**：进程没能在宽限期内退出时保留可见，清理仍靠 `dws event stop`（见 009 §6），`GET channel` 不会代替运维动手。

### 6.10 本地知识库通道（WS17）

`src/knowledge` 是一个**并列适配器层**：它把“问一次本地知识库”做成 `brain` 的一个 `KnowledgePort`，并在组合根里包装成 `ResearchPort`。它不写领域存储、不建 DSH 会话、不发钉钉消息，也没有后台常驻任务。

```text
brain.composeReply
   └─ ResearchPort.search
        └─ KnowledgeAwareResearch（src/knowledge/research.ts）
             ├─ web  → DshResearch（原实现，可选）
             └─ kb   → KnowledgePort.search
                          └─ KnowledgeService（状态缓存 / 面板检索 / dispose）
                               └─ McpKnowledgeReader（选服务器、超时、合并）
                                    └─ McpHttpClient ×N（HTTP JSON-RPC / SSE）
                                         └─ 本地 MCP 服务器（最多 3 台）
```

| 端口/类型                                      | 作用                                                                                                      |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `KnowledgePort.search(query, {limit}, signal)` | brain 面向的检索出口；返回 `{facts, documents, degraded, reason?, servers[]}`                             |
| `KnowledgePort.cacheKey?()`                    | 配置身份；回复缓存用它避免跨服务器复用事实                                                                |
| `KnowledgeGateway.cacheKey()`                  | 必选：委托给 reader 的实时配置身份（含 `authHeader`，不含 key/timeout），供 `brain/research.ts` 缓存失效  |
| `KnowledgeGateway`                             | 运行时/HTTP 面：`view()`、`test(serverId?)`、`searchForPanel()`、`refresh()`、`invalidate()`、`dispose()` |
| `McpHttpClient`                                | 一次请求一个实例；`tools/list` 与 `tools/call`，一次 initialize 回退，响应体上限 512 KiB，不跟随重定向    |
| `KnowledgeService`                             | 每台服务器的最近状态缓存（按 URL/auth/authHeader/tool/参数/timeout 签名失效）、单飞预热、面板探测与检索   |
| `KnowledgeAwareResearch`                       | 把网页与本地合并成一个 `ResearchHit`；`allSettled` + 80% 软预算保证两条来源互不拖垮                       |

**请求路径**：回复需要检索时，`research` effect 调一次 `ResearchPort.search`；适配器并行启动网页检索与知识库检索，知识库内部再对每台启用且已配置的服务器**并发**发一次 `tools/call`（一台一台建客户端，无连接池）。知识库调用被包在一个 **80% 软预算**（`KNOWLEDGE_SOFT_BUDGET_RATIO`，最低 100 ms）里：到期返回 `degraded` 的 `timeout`/`aborted` 结果，网页结果照常合并，因此慢知识库不会丢掉已完成的网页事实。合并规则：

- 事实与文档名分别去重（大小写不敏感）、按服务器顺序拼接；事实限 `KNOWLEDGE_MAX_FACTS`（8）与服务器 `maxFacts`（1–8）的较小值，文档名限 `KNOWLEDGE_MAX_DOCUMENTS`（5）。
- 全部服务器失败 → `degraded=true`，reason 取第一台的失败词（`timeout`/`aborted`/`unconfigured`/`error`）。
- 部分失败且有可用内容 → `degraded=true`、reason `partial`；部分失败且无内容 → `empty`。
- 部分失败但有内容、全部成功但无内容、空查询等其余情况按 `empty` 处理。
- `disabled`（总开关关或没有启用行）与 `unconfigured`（没有填全 URL/tool/queryArgument）在 `KnowledgeAwareResearch` 里被**整体吞掉**：`knowledge` 字段不出现，提示词与 v0.6.0 逐字节一致。

**边界与生命周期**：

- 每台服务器独立的 `timeoutMs`（1–30 s）与事实上限；超时只中止该台，不取消其它服务器，也不取消网页检索。整次知识库调用另有 **80% 软预算**（最低 100 ms），到期只让本地段缺席。
- 客户端不重试工具调用：唯一的第二次请求是 MCP `initialize` 握手回退（仅当服务端回答 `-32002`“会话未初始化”，或 400/404/405 且提示含 initialize/session 时），成功后才重发原请求一次；通用 `-32600`、超时、401/403、3xx、非法响应与工具级错误都不重试。
- 重定向不跟随（`redirect: 'manual'`）：3xx 以 `http_error` 失败，避免把认证头转发到未配置的目标。
- 响应体上限 `DEFAULT_MAX_RESPONSE_BYTES = 512 KiB`；超过即 `too_large`，不截断使用。
- 状态缓存（`GET knowledge`）由 `runtime` 启动后预热一次，并在 `knowledge` block 保存时 `invalidate()` + 重新 `refresh()`；单飞、可中止，失败只记录不抛出。**回复缓存不缓存降级结果**：`research()` 只在 `knowledge.degraded !== true` 时写 LRU，瞬时 KB 超时/中止/部分失败不会把“无知识”钉住整个 TTL；网页-only 与成功空答案仍可缓存。
- `dispose()` 中止全部进行中的检索与预热；之后 `search` 返回 `aborted`，不再发请求。
- `KnowledgePort` 是**未来接入宿主原生 MCP 的扩展点**：如果 DSH 提供宿主级 MCP 客户端，只需再实现一个 `KnowledgePort`（或替换 `KnowledgeService` 的 reader），`brain`、`app` 与面板都不需要改；当前实现只覆盖 HTTP JSON-RPC/SSE，不含 stdio、OAuth 与 resources（见 [015](015-knowledge-mcp.md)）。
- 依赖方向由 `tests/contract.spec.ts` 强制：`src/knowledge` 只能 import `node:*`、`./…`、`../brain/…` 与 `../shared/…`；它不 import 宿主包，也不 import app/channel/executor/client。

### 6.11 任务成果投递（WS19）

任务成果投递把「决定发什么」与「怎么发」分开：worker 只在汇报末尾写清单，执行器只解析，app 的 `deliver` effect 负责校验与编排，channel 负责启动 `dws`。

```text
worker 汇报 ──► src/shared/delivery.ts（parseDeliveryManifest）
                    │  summary（剥离清单） + manifest | error
                    ▼
        ExecutorResult.delivery / deliveryError
                    │  assignmentEnded 成功落库之后
                    ▼
        app/effects-task.ts：enqueue('deliver', taskId, {assignmentId, manifest|error})
                    ▼
        app/effects-delivery.ts（deliver handler）
          ├─ DeliveryStore（app/delivery-store.ts，KV）：item 槽位 + 整次摘要
          ├─ 文件校验：realpath 必须在任务工作区内、普通文件、≤maxFileBytes
          ├─ 收件人解析：显式 id → discover 的唯一精确名字；按解析地址去重
          └─ ChannelRuntime.sendFile → app/dingtalk-channel.ts → channel/file-send.ts → dws
```

| 组件                          | 职责                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/shared/delivery.ts`      | 纯解析：CommonMark 围栏扫描、只剥离 `whale-delivery` 块、形状/上限/路径校验、稳定错误码；执行器与契约测试共用，客户端只消费 `TaskDetail.delivery` 视图 |
| `src/executor/task.ts`        | 在成功汇报上调用解析器，把 `delivery` / `deliveryError` 放进 `ExecutorResult`；不发送、不写库                                                          |
| `src/app/effects-task.ts`     | 任务成功后 enqueue `deliver`；没有清单且没有拒绝原因时**不入队**（零动作）                                                                             |
| `src/app/effects-delivery.ts` | 校验全部文件、解析收件人、逐文件发送、写摘要与审计；通道未就绪抛 `Later(30 s)`；单项失败不抛出                                                         |
| `src/app/delivery-store.ts`   | 唯一读写投递 KV 的类：item 槽位与整次摘要；只存工作区相对文件名                                                                                        |
| `src/app/channel-runtime.ts`  | `ChannelFileSender.sendFile(request)` 的结构化端口；app 不 import channel 内部                                                                         |
| `src/channel/file-send.ts`    | `+messages-send --msg-type file` 参数构造与回执分类；`--file` 只传 basename，`cwd=dirname`，180 s 超时                                                 |

**清单格式**：一个语言标记大小写不敏感为 `whale-delivery` 的 fenced JSON 块，`{"recipients":[…],"files":[…]}`。收件人的 `kind` 是 `user`/`group`，用户可带 `userId`/`openDingTalkId`/`name`，群可带 `conversationId`/`name`；文件是工作区相对路径。空数组、多个清单块、未闭合围栏、非法 JSON、越界路径都会被拒绝并带稳定 `delivery_*` 码；任务仍成功。

**KV 键与幂等**：

| 键                                                                   | 值                                               | 作用                                                                                              |
| -------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `delivery.item:<taskId>:<assignmentId>:<recipientIndex>:<fileIndex>` | `{state, recipient, file, at, receipt?, error?}` | 单个文件投递。上传前写 `sending`；非 `sending` 的既有槽位不再重试，`sending` 汇总为 `unknown`     |
| `delivery.task:<taskId>`                                             | `DeliverySummaryRecord`                          | 整次摘要（`done`/`skipped`/`failed`、counts、items、起止时间）。存在即让重复 `deliver` 成为 no-op |

- 一个文件发送一条消息；幂等键为 `task-deliver:<taskId>:<assignmentId>:<recipientIndex>:<fileIndex>`，崩溃重试不会复用别的槽位。
- `unknown`（超时、无回执、重复幂等键）永不重发；`failed`、`gone` 也不自动重试。摘要状态：任一项 `failed`/`unknown`/`gone` → `failed`；全部 `skipped` → `skipped`；否则 `done`。
- 审计逐项写 `delivery.sent` / `delivery.skipped` / `delivery.unknown` / `delivery.failed`，整次写 `delivery.completed`；只含收件人标签、相对文件名与稳定原因，通道错误在落库前脱掉本机路径。

**文件校验**：先对工作区做 `realpath`，再对每个清单路径 `resolve` + `realpath`，要求真实路径**严格位于**工作区之下（符号链接不能带出）、是普通文件、大小不超过 `delivery.maxFileBytes`；两个名字解析到同一真实文件时只发一次。任何一个文件不通过就整次 `failed`，不做部分发送。

**失败与恢复**：`delivery.enabled=false` → 整次 `skipped(reason=delivery_disabled)`；清单被拒绝 → `skipped(reason=delivery_*)`；分配/工作区缺失 → `failed(workspace_missing)`；通道未就绪 → `Later(30 s)` 保持 `waiting`。启动时 effects 队列回收上个进程遗留的 `running` 行（记一次失败尝试），所以崩溃后投递会再跑一次，而 item/摘要保证不重复发送。投递失败**不改变任务状态**，任务仍是 `succeeded`，完成回帖照常。

**边界**：没有新表、没有 schema 变更、没有新路由；`GET tasks/:id` 的 `delivery` 是既有路由的只读字段（损坏的 KV 行降级为 `null`）。已知窗口：`assignmentEnded` 与 enqueue 之间崩溃会丢掉清单；投递记录无 TTL；名字只做唯一精确匹配；通道缺席时等待没有上限。

## 7. 与其它工作流的边界

| 工作流               | 交界                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WS2 通道/执行器      | 调用 `Engine` 命令与 `openTasks`/`pendingApprovals`；启动派工时用 `assignmentStarted(..., { sessionId })` 绑定会话；注册 Effects handler；不直接写 Store，不 import core 内部文件（只经 `src/core/index.ts`）                                                                                                                                                                                                                                                        |
| WS3 人设与检索       | 由 app 生成 Draft 文本后调用 `engine.draft`；领域不读设置                                                                                                                                                                                                                                                                                                                                                                                                            |
| WS4 执行器           | 只经 `TaskExecutor` 与 app 交互；复用 brain 的端口类型；preset 由 `cordis.patch.yml` 声明                                                                                                                                                                                                                                                                                                                                                                            |
| WS5 设置/HTTP        | 通过 `store-read` 提供只读视图，通过 `Engine` 提供命令；组合根用 `DshSessionHost` 同时构建 worker 执行器与 `SessionModel`（回复器会话）；`launch`/`finish`/`send` 由 app 注册，不改领域状态机                                                                                                                                                                                                                                                                        |
| WS6 面板             | 只经 WS5 的 HTTP 合约读状态与发命令                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| WS14 归档/恢复       | app 层的 `session-recovery.ts` 只读 `workspaceRegistry`（经 `workspace-registry.ts` 的 `workspaceRecordsAt` 分派 `findByMainDirectory`/`resolveByPath`，以及 `create`/`archivedSessionIds`）与 KV；`session-archive.ts` 只读 registry `list`/`archivedSessionIds`/`environments`/`resolveBySession`、`sessionPersistence.list` 并调用 `archiveSession`；executor 只经组合根注入的两个回调参与，不直接写 app 状态（WS25 适配 0.4 环境目录与显式成员）                 |
| WS15 订阅健康        | `channel` 只产出 `TargetHealth`（含脱敏 `lastError`），不认识 HTTP 与设置；`views.ts` 的 `channelView` 只做投影；面板只经 `GET channel` 读，不持有订阅状态、不触发重启                                                                                                                                                                                                                                                                                               |
| WS17 知识库          | `src/knowledge` 只实现 `KnowledgePort` 与 `ResearchPort`；组合根把 `KnowledgeAwareResearch` 注入检索出口，HTTP 只经 `KnowledgeGateway` 调 `view/test/searchForPanel`；`brain` 只认 `ResearchHit.knowledge`，不知道 MCP、URL 或服务器行；面板只经三条路由读写，不直接连接 MCP 服务器                                                                                                                                                                                  |
| WS18 自聊单/审批模式 | `channel` 只在 normalize 时按 `target.kind`/`target.id`/`ownerUserId` 判断是否放行 self，不认识设置；`brain.policy` 只导出纯解析函数；`app.effects-chat` 在捕获时解析模式并把 `approvalMode` 写进 `decide` payload，`app.effects-task` 只调用 `core.Engine` 的既有命令；`core` 只把 `by` 的类型放宽为 `ApprovalActor`；面板只经 `GET targets`/`PUT settings/targets` 读写行字段                                                                                      |
| WS19 任务成果投递    | `shared/delivery.ts` 只做纯解析；`executor` 只把结果放进 `ExecutorResult`，不发送、不写库；`app.effects-delivery` 通过 `ChannelRuntime.sendFile` 结构化端口调通道，不 import `src/channel`；`channel/file-send.ts` 只构造参数与分类回执，不校验业务文件；`views` 只把 KV 摘要投影成 `TaskDetail.delivery`；面板只经 `GET tasks/:id` 读，不直接读写 KV                                                                                                                |
| WS23 审核收件箱      | `ReplyReviewService` 是三条审核路由的唯一 app 编排（`reply-review.ts`）；只读投影在 `review-read.ts`（不写库）；领域仍唯一由 `Engine` 写（`queueReply` 可选人工来源、`rejectDraftReply`）。**v0.12.1**：历史经可选 `ChannelHistoryPort.recentMessages?` 由 Runtime 懒注入，`app` 不直接 import `channel`；`review-read.ts` 的 DB 只读 `decisions`/`messages`/`threads`，历史只读目标会话 DWS、无本地回退；`list` 异步、GET await，POST approve/reject 同步边界不变。 |

## 8. 测试索引

| 文件                                 | 覆盖                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/core-engine.spec.ts`          | 领域命令、事件、会话绑定与标题；`recordReplyAttempt` 只接受 `classified`（29 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `tests/reply-review.spec.ts`         | WS23 审核批准/驳回领域与服务；v0.12.1（36 条）：人工事件仅标识、`thread_key` 写入、自动回复事件集不变、原样正文/目标、命令与 enqueue 同一同步片段、并发恰一胜、重复/已有 Outbound fail-closed、上下文缺失、unknown、驳回无 Outbound/send、异步列表与 history reader 注入/缺 reader 降级、原样列表只读                                                                                                                                                                                                                                                                                                                      |
| `tests/review-read.spec.ts`          | WS23 审核只读投影；v0.12.1（25 条）：游标/分页边界、畸形草稿不占分页窗口；历史改为异步目标会话 reader（注入 fake）——只按目标会话查询、不读本地 `messages`/`outbound` 无本地回退、去重（同 peer 多卡只读一次/不同 peer·cid 隔离）、并发上限/单目标超时/整页 deadline、失败·畸形·迟到 resolve/reject 只降级该目标且保留已完成结果、items 克隆、DM 返回 cid 与存储 cid 不同仍接受但混合 cid fail、同秒按 raw ordinal/不按 id、空文本/媒体跳过、outgoing author=`assistant`                                                                                                                                                    |
| `tests/core-invariants.spec.ts`      | 10 条硬不变量 + 中途失败回滚 + 迟到批准 + 偏移时间与非法时间（16 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `tests/store.spec.ts`                | 打开/迁移/索引/往返/回滚/唯一约束/损坏 JSON/分页/裁剪/KV（13 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `tests/effects.spec.ts`              | 顺序、并发、覆盖、运行中重排、退避、上限、Later、dead、drain、启动时 stale `running` 回收（14 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `tests/passes.spec.ts`               | 间隔、runAtStart、单飞、异常隔离、stop、重复注册（6 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `tests/channel-*.spec.ts`            | dws 参数、解码、发送结果、重启退避、目标发现与授权（WS2）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `tests/channel-send-stdin.spec.ts`   | 文本正文 stdin（WS21，20 条）：精确 argv、原样 stdin、>128 KiB 多行中文、CRLF/LF/emoji/前导 `-`、缺 `runWithInput` 失败关闭、EPIPE/提前退出/超时/无回执→`unknown` 不重发、Windows `.cmd` 真实批处理包装对照与注入防护（详见 [WS21 报告](test-reports/WS21.md)）                                                                                                                                                                                                                                                                                                                                                            |
| `tests/channel-process.spec.ts`      | 一次性命令 `runOnce`/`createRunner` 与 `runWithInput`（WS21 扩充至 30 条）：无 stdin 保持 `ignore`、空字符串 EOF、原文保真、大流背压、超时销毁输入、EPIPE、输出上限与超时/清理语义                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `tests/channel-normalize.spec.ts`    | 自聊单：`dm` 目标 id 等于本人 `userId` 放行，`group`/`at-me`/其它 `dm`/`open:` 仍判 `self`，空 owner id 不放行（28 条）；WS22 增补全量群/单聊矩阵：raw `type` 识别、`context.stream` 回退、冲突 `stream-mismatch`/未知 `unknown-stream`、`@all` 标签不当标题、普通目标回归；审核修复轮新增 ownerUserId staff id + 不同 open id 的 self 边界；**WS22-fix1 修订为：`all-dm` 流上被 id 等值或 ownerNick 严格相等识别为主人的消息作为自聊输入放行（不再 `skip:self`），`all-group` 流主人自己的消息仍 `skip:self`，显式自聊/其它显式目标与 open: 规则不变，识别不出主人（无匹配 ownerNick）时 all-dm 按普通 DM 进入（41 条）** |
| `tests/brain-*.spec.ts`              | 分类、闸门、回复清洗、检索预算、人设与提示（WS3）；WS17 增补知识库合并与 `knowledge.md` 提示段；WS18 增补 `findTargetRow` / `approvalModeFor` 的优先级与默认 `manual`（`brain-policy` 34 条）                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `tests/executor-task.spec.ts`        | 批准门、工作区（批准目录优先、会话工作区缺省/标题保留）、模型路由、四种结局、回调次数、并发、重试、ensureWorkspace 顺序与 worker generation；WS19 增补清单解析/剥离、`delivery`/`deliveryError` 只随成功携带（54 条）                                                                                                                                                                                                                                                                                                                                                                                                      |
| `tests/executor-model.spec.ts`       | 提示组装与截断、串行、模型路由、轮数/空闲重建、超时与异常、dispose、每轮预检与 blocked 单次重试（32 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `tests/workspaces.spec.ts`           | 会话目录命名/哈希/路径安全、标题、根解析、目标 ready/per-conversation、预建幂等/去重/失败隔离（26 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `tests/session-recovery.spec.ts`     | 回复器 g0/g1 公式、generation 持久化、工作区重建/attach/轮换、预检降级、per-thread 锁、worker generation（26 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `tests/session-archive.spec.ts`      | 候选并集与路径身份、五类分区、stopActivity、轮换与幂等、审计、拒绝、500 上限、并发锁（23 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `tests/executor-research.spec.ts`    | 映射、上限、非 http(s) 过滤、空结果、异常与中止降级（10 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `tests/executor-session.spec.ts`     | 回合匹配、订阅/扫描竞态、超时、中止、工作区标题保留/显式改名（23 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `tests/executor-role-model.spec.ts`  | 模型路由映射、空配置不注入、已有选择不覆盖、解析失败回退（12 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `tests/presets.spec.ts`              | 宿主行仍在、两套 preset 的字段与工具集、中性人设前缀、无重复 id（17 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `tests/contract.spec.ts`             | 分层依赖规则（含 `src/knowledge`、app 不 import channel、channel-port 可选用友）、共享合约（含 27 条路由与版本一致，v0.12.1 版本断言 `0.12.1`）、manifest 的 `engines.dsh` 双区间与两条 `dsh.compatibility`、文档数量（15 条）                                                                                                                                                                                                                                                                                                                                                                                             |
| `tests/settings-service.spec.ts`     | 默认值、持久化、revision、冲突、深合并、损坏降级、v1→v2/v2→v3 与 history（17 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `tests/api-routes.spec.ts`           | 27 条路由、分页、错误码、audit、channel 503/400、`GET channel` 200/503、归档 200/400/404/405/403/503、知识库三路由 200/400/404/503/405 与 key 不序列化（WS17）、`GET targets` 输出 `approvalMode`、审核三路由的异步列表/批准/驳回（v0.12.1：GET await 历史读取、历史不可用仍 200、POST 同步边界不变）（47 条）                                                                                                                                                                                                                                                                                                             |
| `tests/host-route.spec.ts`           | 管理路由挂载接缝（WS20）：`registerHttp` 只挂一条 `prefix` 路由，`path` 为 `/whale-chan`、`auth` 为 `'anonymous'`、`handler` 是函数；缺 `x-whale-chan-request` 头返回 403 `forbidden`（2 条）                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `tests/knowledge-mcp-client.spec.ts` | JSON-RPC/SSE 解码、一次 initialize 回退（仅 `-32002`）、通用 `-32600` 不重发、超时/中止/401/3xx/`too_large`/HTTP 错误/非法响应映射、密钥脱敏与响应上限（16 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `tests/knowledge-normalize.spec.ts`  | 三种返回形状（纯文本、JSON、嵌套 `result`）、裸标题字符串、解包深度、事实/文档名清洗、去重与上限（10 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `tests/knowledge-reader.spec.ts`     | URL/auth/`extraArguments` 校验、每台超时与事实预算、并发合并、降级原因、缓存键（含 `authHeader`）（18 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `tests/knowledge-service.spec.ts`    | 状态视图与签名失效、`cacheKey` 委托实时配置、单台/全量探测、面板检索、未知服务器、预热单飞、dispose（18 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `tests/knowledge-research.spec.ts`   | 网页与知识库并行、`allSettled` 隔离、空配置 no-op、`cacheKey` 透出、80% 软预算（11 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `tests/client-knowledge.spec.tsx`    | 知识库页：保存/409/400、3 台上限、密码字段与条件认证、探测与检索、状态与空态（17 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `tests/client-targets.spec.tsx`      | 目标页：订阅列、工作区块、审批模式列与两条按模式警示、缺失字段按 `manual`、保存每行携带字段、归档对话框（30 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `tests/knowledge-live.spec.ts`       | 默认跳过的真机验收（`WHALE_KNOWLEDGE_LIVE=1`）：真实 OntoRAG `tools/list` + `tools/call`、面板视图与 key 不泄漏、错误 key → `unauthorized`（3 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `tests/thread-state.spec.ts`         | 单聊出站目标保留 `open:` 前缀、`threadKeyOf` 去前缀、防环 SQL 三种历史写法（7 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `tests/task-actions.spec.ts`         | 批准/拒绝/取消/重试、会话工作区缺省、launch effect（10 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `tests/pipeline-review.spec.ts`      | WS23 真实 Runtime/HTTP/SQLite/effects 端到端审核；v0.12.1（13 条）：列表与批准/驳回 HTTP 契约、403/404/409（`notReviewable`/`reviewContextMissing`）/405/503、请求体不信任、审计无正文、批准仅入队可恢复、异步列表 await 与历史由 Runtime 懒注入的只读 DWS reader 读取（读取失败仍 200 仅该目标 unavailable、不读本地历史）、GET 等待超时/迟到结果不覆盖                                                                                                                                                                                                                                                                   |
| `tests/channel-chat-history.spec.ts` | WS23-fix1（v0.12.1，新增 16 条）：`dws chat +chat-messages` 只读参数矩阵（群 `--group`、单聊按 peer `--open-dingtalk-id`/`--user`、`--limit min(100,max(50,wanted*10))`、`--order desc --no-reactions --format json` + profile、无写命令）；非法目标参数拒绝；解析 `messages[]` 最新在前、同秒按 raw desc ordinal（不按 id）、slice 最新 wanted、不按正文去重；`createTime`/sender/发送标记/空文本媒体跳过；partial/truncated/failures/非 JSON/非零退出/超时/spawn 错误/跨群 cid/混合 DM cid/坏 id·时间/非 string text 整段 fail→unavailable；DM 实际 cid 与存储不同仍接受、group 必须等于目标 cid；stdout 上限与超时      |
| `tests/review-migration.spec.ts`     | WS23 schema v2→v3：旧数据保留、可空列与两个索引、精准回填/歧义或空证据保持 NULL、task-finish 前缀唯一解析、新库直接 v3、重开幂等不改写、失败事务回滚、迁移后队列/自动回复回归（5 条）                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `tests/client-reviews.spec.tsx`      | WS23 审核页组件（jsdom，25 条，客户端 v0.12.1 未改）：只读卡与历史 unavailable/目标缺失禁用批准、确认弹窗、pending/Esc/遮罩/焦点圈定恢复、单请求防重、live region 常驻与重复播报、精确成功文案、409/404/contextMissing 恢复、超时未确认跨页只读核对且不自动重发、加载更多失败保留旧卡                                                                                                                                                                                                                                                                                                                                      |
| `tests/runtime-lock.spec.ts`         | 打开/持久化/锁冲突/释放/启动失败（6 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `tests/core-outbound.spec.ts`        | `queueFollowup` 幂等/目标匹配/空值；outbound 终态与重复上报（10 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `tests/rate-counters.spec.ts`        | 窗口滚动、裁剪、跨重启、gap、损坏恢复、消息窗口与回环状态（11 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `tests/pipeline-chat.spec.ts`        | 自动回复、闸门降级/拒绝、检索、回声、unknown/failed 发送、一次 compose 重试与 `autoRetry` 开关、知识库与网页并行、分类前回声短路（30 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `tests/delivery-manifest.spec.ts`    | 投递清单：CommonMark 围栏（反引号/波浪号、嵌套、未闭合、兄弟围栏）、剥离只针对清单块、形状/上限/路径校验与 7 个稳定错误码、名单去重（36 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `tests/effects-delivery.spec.ts`     | `deliver` effect：文件校验（越界/缺失/非普通文件/超限/符号链接）、收件人解析与去重、逐项失败、dryRun、disabled、通道未就绪 `Later`、崩溃后 `sending` → `unknown`、摘要幂等与审计（41 条）                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `tests/channel-file-send.spec.ts`    | 文件发送参数（`--msg-type file`、basename、`cwd`、`--yes`、目标/幂等键）、目录/相对路径/`-` 开头文件名的本地拒绝、回执分类与 180 s 超时、dryRun（16 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `tests/runtime-pipeline.spec.ts`     | 启动授权门、暂停/恢复、防抖重启、outbox 恢复、过期/probe pass、停机顺序、ownerNick、会话式重建、知识库网关装配与释放（21 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `tests/health-view.spec.ts`          | channel 健康语义：disabled/paused/无 target 为 ok，有 target 却 stopped 为 degraded（4 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `tests/display-name.spec.ts`         | 显示名 DSH助理与默认人设鲸鱼酱并存：只改展示，不动包名/状态目录/API 前缀/panel 与 preset id（10 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

## 9. v1 限制

- **没有历史补拉（backfill）**：`dws` 事件流只支持按 TTL 的消费窗口，WS2 没有实现「过去消息」补拉；插件只处理启动后收到的消息，不在本期伪造历史。
- **回复失败的唯一终态是 `defer`**：自动重试不改变状态机，只在 `classified` 上累加 `decisions.attempts`（`Engine.recordReplyAttempt`）；`timeout` 与 `echoes_system_prompt` 不重试，第二次可重试失败后同样 `defer`，没有第三条失败路径。
- **模板缺失即插件降级**：`prompts/*.md` 属于包完整性；任一模板缺失/空白时通道、流水线与 effect 队列都不装配，health 显示 `prompts: error`。这是有意的 fail-closed，不尝试通用提示词。
- **审核页只支持原样二元决定（v0.12.0 已提供入口）**：`review` 草稿可在「审核」页原样批准入队或驳回；没有编辑/改写正文、换目标、重新生成、批量处理、驳回理由、撤回或重发入口。历史每线程最多 5 条，仅 `sent` 且 `sent_at` 非空出站与排除 echo 的入站；无归属旧 Outbound 保持 NULL 不入历史；历史不可用或目标缺失时禁用批准（保留驳回）；无实时推送（手动刷新 + `nextCursor` 分页）。批准后不重查设置、不撤销已入队发送；`sent` 才代表通道确认，`unknown` 不重发。以上只由本地测试/组件/jsdom/静态 CSS 验证，没有真实钉钉发送、真实浏览器 E2E 或读屏验证。
- **归档只增不减**：`session.*-generation` 只前进；在 DSH 手动 unarchive 旧会话不会回退 generation，旧回复上下文不会自动恢复。归档并集包含主人手建的会话与别目标显式批准到该目录的任务会话，且不删目录/文件/日志、不提供 unarchive。
- **归档候选有上限**：单次最多枚举 500 个候选（排序后截断、当前回复器不丢）；超过时 `truncated=true`，已归档候选仍占名额，重复调用不会推进尾部。
- **归档审计只有计数**：`workspace.sessions-archived` 记录 threadKey/targetId 与四类计数，不记录 session id 列表；需要逐条核对时看面板结果摘要或 DSH 的归档列表。
- **通知不进 DSH 收件箱**：`notify` 只写 `notice` 审计事件（面板 audit/overview 可见），不创建 DSH 会话，也不注入消息。任务失败/未知投递的本地告警因此只能在审计与健康里看到。
- **单实例**：状态目录锁保证同一 `stateDir` 只有一个进程；锁 stale 10 秒，崩溃后需等待接管，不支持多实例共享。
- **未知投递不重发**：`unknown` 是终态，只有人核对通道后才能另行处理；没有自动重试命令。
- **review 不自动发送**：闸门降级为 `review` 时只 `draft`，不会因静默结束或时间流逝自动外发，也不在生成草稿时入队；必须由人工在审核页批准后才进入既有 outbox（WS23）。正常数据下批准/驳回均需只读确认弹窗，重复/并发/上下文缺失按稳定错误码拒绝。
- **任务并发**：`tasks.maxConcurrent` 在 `launch` handler 中执行（`Later` 1 秒重试）；没有跨进程配额，也没有全局排队面板。
- **知识库只覆盖 MCP over HTTP**：`src/knowledge` 只实现 HTTP(S) JSON-RPC（含 SSE 帧解码），不支持 stdio、OAuth 授权流程、`resources/*` 或持久连接；每次调用新建一个客户端，没有连接池。
- **知识库没有独立审计流**：查询与失败只写 host logger 的一行稳定原因（服务器 id + 失败词），不写消息正文、不写响应体；面板的检索结果也不落库。
- **知识库不做重试与熔断**：除一次 `initialize` 握手回退外不重试，也没有跨请求熔断状态；一台服务器持续失败时，每次检索仍会花它自己的超时时间（上限 30 s）。
- **知识库文档名不是引用**：`documents` 只以标题进入提示词，永远不会变成 URL 或 `参考：` 脚注；本地知识库没有可展示的链接来源。
- **审批模式的审计口径**：自动批准/拒绝写 `approvals.decided_by = 'approval-mode'`，但审计页的 actor 仍映射为 `owner`（`views.ts` 的既有规则），面板审计里与人工操作不可区分。
- **显式自聊单在显式目标中只认裸 `userId`，全量单聊流另按识别结果放行（v0.11.1）**：显式 `dm` 目标只在 id 等于主人 `userId` 时绕过 self 过滤（`open:<openDingtalkId>` 显式形态无法被识别，仍按 self 过滤）；**WS22-fix1 起 `target.kind==='all'` 且 `deliveryKind==='dm'` 时，被 `ownerUserId` 等值或 `ownerNick` 严格相等识别为主人的消息视为自聊输入继续（不判 self），`all-group` 流仍过滤 self**；识别不出主人时 all-dm 按普通 DM 进入（不加额外过滤）。回声在分类前由 `isEcho` 判 `defer(reason=echo)` 丢弃，每个回合因此留下一条决策记录。
- **投递崩溃窗口**：`assignmentEnded` 提交成功与 `deliver` 入队之间进程崩溃，清单会丢失——没有任何东西会重读执行器结果。彻底修复需要把投递意图写进结束事务（outbox 行），WS19 未做。
- **投递等待没有上限**：通道未就绪时 `deliver` 每 30 秒抛 `Later` 保持 `waiting`，队列没有“等待超时”；部署长期不接通道时该行一直可见于 pending 计数，但不会失败。
- **名字只做唯一精确匹配**：收件人只给 `name` 时，只有 `discover` 返回恰好一个大小写不敏感的精确匹配才发送；同名、昵称差异与群名变体都会被记为 `recipient_ambiguous`/`recipient_not_found`。这是防误发的取舍，不是模糊搜索。
- **投递记录无 TTL、无重试入口**：KV 里的 item 与摘要随任务永久保留；面板不提供“重发某个文件”，失败后只能重新发起任务。`unknown`/`failed`/`gone` 都不会自动重试。
- **没有真实 `dws` 文件发送验收**：`--msg-type file` 的命令形状来自 help 与既有发送契约，回执沿用文本发送分类；真实账号的文件上传、大小限制与回执字段均未验证，只有 fake `dws` 夹具与单元/集成测试证据。
- **宿主兼容面只有一条机器判据**：DSH `0.3.0` 起 `DshManifest` 不再读 `dsh.compatibility`，门禁只剩 `engines.dsh`；仓库里的 `dsh.compatibility` 是自有人类可读声明 + `check-pack` 断言。`0.2.2`–`0.2.9` 机械上落在 `^0.2.1-rc.5` 区间内却从未验证，`0.3.x` 也只验证了 `0.3.0-rc.1`。
- **管理路由的 `auth: 'anonymous'` 依赖宿主 policy 语义**：当前宿主仍在 policy 之前跑 Host/Origin 栅栏，`anonymous` 只跳过凭据认证；若未来宿主改了这个语义或去掉栅栏，这条声明的暴露面会随之变化，必须重新评审。
- **文本发送的 stdin 路径只在有限证据上成立（WS21）**：自动化测试与真实 Windows `.cmd` 包装对照只驱动 fake `dws`；真实 `dws` v1.0.71（`.exe`）与 v1.0.72（npm shim）只做了非发送 `--dry-run`（`executed:false`），证明 argv 形状被接受且计划回显正文保真，**不证明真实送达、服务端渲染或真实容量**。v1.0.66 是否支持 `--body-stdin` 未知；256 KiB 仅是 v1.0.71 help 声明；真实 `--profile`+stdin 只在 fake 中覆盖；macOS/Linux 未跑。文件发送路径未改且真实文件发送仍未验证。

### 6.12 全部会话目标（WS22 / v0.11.0）

**共享合约（A 切片）**

- `src/shared/limits.ts`：`TargetKind`/`TARGET_KINDS` 增加 `'all'`；导出 `ALL_TARGET_ID='@all'`、`ALL_CONVERSATION_TITLE='@全部'`。`src/shared/settings.ts`：`TargetRowInput` 让 `replyMode` 可选，`TargetRowSchema` 作为 transform 按 kind 填缺省（仅 `all` → `review`，旧三类 → `auto`），superRefine 要求 `all` 的 id 恰为 `@all`；`TargetsSchema` 的 `rows` 字段 refine 至多一条 `all`。`src/shared/api.ts` 的 `routeTargets` 直接返回 `TARGET_KINDS`，`views.targetsView.supportedKinds` 随之为四值；叶子字段仍 64 / 11 block、路由仍 24、schema v2 不变。
- `src/channel/types.ts`：新增内部 `DeliveryKind`、`SubscriptionStream`（`at-me|group|dm|all-group|all-dm`）、`SubscriptionSpec { key, target, stream, messageKind, eventKey, args }`；`DwsTarget` 字段不变，不把 `stream` 持久化。`src/channel/targets.ts`：`EVENT_KEYS` 仍三键，新增冻结的 `ALL_EVENT_KEYS = { group: 'user_im_message_receive_group_all', dm: 'user_im_message_receive_o2o_all' }`；`subscriptionSpecs(target, settings)` 对普通目标返回 1 条与旧 `consumeSpec` 逐字节相同的物理规格，对 `all` 返回 2 条（key `all:@all#group` / `all:@all#dm`，都不带 `--group/--user/--open-dingtalk-id`，`@all` 不进 argv，`--ttl` 共用 `dws.eventTtlHours`，尾随 `--profile`），并拒绝非 `@all` 的 `all` id；`consumeSpec` 保留单流兼容包装但对 `all` 抛 `ChannelError('invalid-target')`；`dedupeTargets` 对启用的 `all` 去重为单例。
- `src/channel/validate.ts`：按 `subscriptionSpecs` 对每条规格各加 `--dry-run` 执行；普通目标一次、错误文案原样；`all` 两条都执行、全部成功才 `valid:true`，失败文案带 `group_all:` / `o2o_all:` 前缀（仍 truncate 240）。`src/channel/normalize.ts`：`NormalizeContext.stream?: 'group'|'dm'`（**v0.11.1：`selfAccepted = 显式自聊 dm 行 || (all 目标且具体 deliveryKind==='dm')`，all-dm 被识别为主人的发送者不再 `skip:self`，all-group 仍过滤；详见 §6.14**）；`all` 目标读取 raw 顶层 `type`（不等同于 `TYPE_FIELDS` 的 `eventType` 等）映射全量流，缺失时回退 `context.stream`，两者冲突 `malformed/stream-mismatch`、均无 `malformed/unknown-stream`；`deliveryKind` 决定 `conversationType`/`addressed`/`kind`/线程键，`targetId` 仍是 `@all`，`title` 不取 `all` 行 label；普通目标不读 raw `type`，路径不变。
- `src/channel/supervisor.ts`：`#runtimes` 以 `spec.key` 为键，每个物理规格一个 `DwsProcess`、独立 `readyAt`/`subscribeId`/`failures`/`serverFailures`/`retryAfterMs`/timer/pending/malformed/sink promise 链；启动时对每个逻辑目标展开 specs（规格构造失败仍保留原 `failed` runtime、不重启），`#launch` 直接用 `spec.args`，日志带流名；`#handleLine` 只对 `all` 传 `{target, stream: messageKind}`。`stopTarget(idOrKey)` 先精确匹配 runtime key，否则停掉所有 `target.id===id` 的子流（`all` 两个都停），保留健康记录；`stop()` 收敛全部。`health()` 先按 `targetKey(target)` 分组：单子流沿用原 `#healthOf`；多子流聚合为一个 `TargetHealth`（`targetId`/`kind:'all'`/`label?`，state 优先级 orphaned → failed → starting → 全部 ready → stopped，`restarts`/`pending`/`malformed` 求和，不暴露 `subscribeId`，`readyAt` 仅在聚合 ready 时取最晚子流，`lastError` 在 failed/orphaned 时按流前缀拼接去重并限制 480 字符）；`parseReadyLine` 未改，顶层 `#aggregate` 未新增 wire 形状。
- `src/app/dingtalk-channel.ts`：`DingTalkChannelRuntime.discover` 对 `at-me`/`all` 返回 `[]`；`validate` 对 `kind='all'` 把草稿 id 规范为 `@all` 再交给 `validateTarget`（两条 dry-run）。`src/channel/index.ts` 导出新符号。

**策略与 app（B 切片）**

- `src/brain/types.ts`：`BrainMessage`/`GateMessage` 增加可选 `sourceTargetId`、`senderOpenDingTalkId`（只供策略查找，不进提示词/日志）。`src/app/thread-state.ts#toBrainMessage` 映射 `sourceTargetId: message.targetId` 与非空 `sender.openDingTalkId`。`src/brain/policy.ts`：`TargetLookup` 增加 `sourceTargetId`/`addressed`/`sender`，新增 `targetLookupOf`、`findTargetRow`（R1/R2/R3 见 [002](002-authorization.md) §11；**v0.11.1 加 `overridesAll(row) = !allActive || row.enabled===true`：allActive 时 group 只取 enabled 显式群行、dm 绑定/身份只命中 enabled dm 行，最终回落 enabled all 行；allActive=false 时该谓词恒真，旧路径（含 disabled 行治理）完全不变**）、`earlyGateForGroup`、`approvalModeFor`；`gateReply` 改用 `targetLookupOf` 构造查找并保持 002 §2 的决策顺序。
- `src/app/effects-chat.ts`：分类前计算一次 `lookup = targetLookupOf(toBrainMessage(message), {key: thread.key, targetId: thread.targetId})`，`earlyGateForGroup(settings, lookup) === 'not_addressed'` 时在取模型前 `defer('not_addressed')`；任务捕获时的 `approvalModeFor(settings, lookup)` 读同一个对象。只有治理行是启用的 `all` 行时才早停；**v0.11.1：治理行随 `findTargetRow` 的 enabled-only 规则变化——启用的显式群行仍不早停，但 `all` 启用时被禁用的显式群行不再治理（由 enabled `all` 接管，未 @ 时可早停）；`all` 未启用或不存在时旧行为不变（disabled 显式群行仍不早停）**。
- `src/app/workspaces.ts`：`targetThreadKey(all) → undefined`（不预建聚合目录；`targetWorkspace(all)` 仍返回 `mode:'per-conversation'`；归档 `@all` 因无单一目录继续 `per_conversation_workspace`）。`src/executor/workspace.ts#conversationWorkspaceTitle` 对 `@全部` 前缀与 `@我` 一样追加线程摘要后缀（无标题仍用摘要）。`src/core/engine.ts#newThread` 对 `kind='group' && targetId==='@all'` 的无标题回退改为 `@全部`（显式群仍回退 `targetId`，单聊仍回退 `sender.nick`）。`src/app/runtime.ts#taskWorkspace` 在创建线程的行 `kind='all'` 时忽略其 `label`，回退 `thread.title || threadKey`。

**面板/契约（C 切片）**

- `src/client/fields.tsx`：`MENTION_ONLY_HINTS` 增至四 kind；`TARGET_KINDS` 填下拉；`kindPatch` 在切到 `all` 时设 `{kind:'all', id:'@all', mentionOnly:true, replyMode:'review', approvalMode:'manual'}`（保留 `label`/`enabled`），切离 `all` 且 id 仍是 `@all` 时清空 id；新增「添加全部会话」按钮（`hasAll` 时禁用）与 `all` 行只读 ID / hint、`mentionOnly` 对 `group`/`all` 可编辑。`src/client/pages/targets.tsx#rowsFromValue` 白名单加 `all`、规范其 id 为 `@all`、缺失 `replyMode` 对 `all` 默认 `review`（其余 `auto`）；`src/shared/api.ts`/`src/app/http.ts` 错误文案包含 `all`；`locale/{zh,en}.json` 同步新增 `targets.kind.all`、`settings.rows.addAll`、`settings.rows.idHint.all`、`settings.rows.mentionOnly.all` 并更新相关提示。`discover` 入口仍只提供群/单聊/@我（`runtime.discover('all')` 返回 `[]`）。

**测试与验证索引（WS22 增补，最终计数见 [WS22 报告](test-reports/WS22.md)）**

- `tests/settings.spec.ts`：`all` 行缺省 `review`、旧三类缺省 `auto` 不变、显式模式保留、固定 id/空 id/其它 id 拒绝、重复 `all` 拒绝（issue 指向第二条）、`SETTINGS_DEFAULTS` 快照不变。
- `tests/channel-targets.spec.ts`：`ALL_EVENT_KEYS`、普通 spec 回归、`all` 两条精确 argv（含 ttl/profile、无目标参数）、`consumeSpec(all)` 抛错、非 `@all` 拒绝、`streamTag`、`dedupeTargets` 单例、`targetsFromSettings`、`validateTarget` 双 dry-run 与失败流前缀/两项都执行/超时/授权/无效 id。
- `tests/channel-normalize.spec.ts`：全量群/单聊矩阵、`addressed`、**v0.11.1：all-dm 主人自聊输入放行与 all-group 仍过滤 self、ownerNick/id 等值识别、无匹配昵称时按普通 DM 进入、显式目标不变**、raw `type`/context 回退/冲突/未知、普通目标不读 raw `type`、raw 标题与 label 不补标题、广播/媒体/空/撤回/缺 id 跳过顺序（41 条）。
- `tests/channel-supervisor.spec.ts`：两个子进程精确参数与独立 pid、单一聚合 ready 健康（无代表性 `subscribeId`）、两流各自只接受匹配事件（跨流线 malformed）、`stopTarget('@all')` 停两个、按物理 key 只停一个、单流失败独立（另一流保持 ready，聚合 `failed` 带 `o2o_all:` 前缀并按该流计 restarts）、两个 orphaned 的聚合与逐流 `event stop <subscribe-id> --yes` 清理；旧单流用例全部保持通过。
- `tests/channel-facade.spec.ts`：持久化 `all` 行经真实 supervisor+fake dws 启动两流并收两种消息、禁用行不启动、`discover('all') → []`、校验规范化 id 并观察到 2 次 `--dry-run`、拒绝时带 `group_all:` 前缀；旧发现/鉴权/校验回归。
- `tests/brain-policy.spec.ts`：旧优先级不变；`all` 群/单聊全矩阵、R1 禁用 `at-me` 回落、R2 启用 `at-me` 覆盖（群 @ 两来源）、R3 残余限制与 `open:` 精确覆盖；**v0.11.1：`all` 启用时 disabled 群行/绑定 dm 行/身份 dm 行被忽略→`all`（不返回 `target_disabled`）、enabled 显式群/dm（含 `replyMode=auto/off`）仍优先、disabled at-me 不覆盖、`all` 禁用/不存在时旧 disabled 行 `target_disabled` 与 fromAll 旧行为不变、`earlyGateForGroup` 对 enabled all 治理的未 @ 消息（含 disabled group 被忽略后）返回 `not_addressed`**、禁用/缺失 `all` 的 `target_disabled`/`target_missing`、治理行矩阵、`targetLookupOf` 同源与 `approvalModeFor`、旧 `at-me` 路径（57 条）。
- `tests/pipeline-all-conversations.spec.ts`（新增）：真实 Runtime/SQLite/effects 下早停零模型调用且仍落库、**enabled 显式群行仍分类并可捕获任务（两来源）；v0.11.1：disabled 显式群行被忽略后未 @ 消息由 enabled all 早停（0 模型调用）、已 @ 由 all auto 回复；以及真实诊断场景（all 启用 + 旧自聊 dm 行 disabled + 预置旧线程 targetId=旧 dm id + ownerUserId=staff id/事件 open id+ownerNick 匹配）——all-dm 主人消息经真实 normalize 入站持久化、auto 回复发送到 `open:<owner open id>`、回帖回流 `deferred/echo` 模型不调用、review 生成草稿不发送/不入 outbound pending、enabled 显式 dm 行仍优先、all-group 主人消息仍 skip self、无匹配昵称按普通 DM 进入**、`all` 禁用/删除的行为、`all` 群 @ 与单聊的默认 `review` 草稿/显式 `auto` 发送/默认 `manual` 与自动审批裁决、R1/R2 端到端、`open:` 先到匹配与裸 `userId` 残余限制、跨流 `message_id` 去重、两个全量群不同工作区与标题摘要、任务/执行器同一会话目录（24 条）。
- 其它同步：`tests/thread-state.spec.ts`（`toBrainMessage` 政策字段与线程目标投影不变）、`tests/brain-classifier.spec.ts`（新增策略字段不进分类提示词）、`tests/core-engine.spec.ts`（`@全部` 标题回退/真实标题更新/跨来源 `message_id` 去重）、`tests/workspaces.spec.ts`（`all` 惰性/标题摘要/投影/不预建）、`tests/session-archive.spec.ts`（`all` 归档拒绝）、`tests/client-targets.spec.tsx`（添加/切 kind/切换回落/只读与 hint/`mentionOnly` 可编辑范围/单例 button 禁用/校验与保存体/旧值兼容/工作区投影无归档）、`tests/client-i18n.spec.ts`（新增四 kind 锁步）、`tests/api-routes.spec.ts`（`supportedKinds` 四值、`discover`/`validate` 接受 `all`、`targets` 投影默认值，路由/字段/schema 契约未破）；`tests/fixtures/fake-dws.mjs` 只新增测试旋钮 `FAKE_DWS_FAIL_EVENT_KEY`（让指定事件键在 ready 前退出），不改真实调用协议。

### 6.13 WS22 v1 限制（与架构相关）

- **不做开启时间水位**：关闭只停订阅，不删任何数据；重新开启后 TTL 窗口内从未记录过的新消息可能被补收并受当前策略处理，靠 `message_id` 去重。严格“只处理开启之后”需要新持久字段/时间源/回放过滤，属后续独立契约。
- **不做每会话全量策略/逐流开关/名称反查**：目标页仍只有全局行；全量事件不带标题、`conversationType`、staff id，插件不调用联系人/群搜索补齐，也不提供按全量会话逐个管理。
- **健康只暴露聚合逻辑记录**：每流明细只在 supervisor 日志（流名/event key）与 `lastError` 前缀可见；`GET channel` wire 形状不变。
- **裸 `userId` 显式单聊行在 open-id-only 全量单聊先到时无法识别**：安全回落 `all` 行默认策略；需稳定覆盖请写 `open:<openDingTalkId>`。
- **发送者名单只按通道交付的 `senderId` 精确匹配（SF-1）**：事件只有 `sender_open_dingtalk_id` 时 `senderId` 就是该 open id；按通讯录 `userId` 填的条目不命中（`blockedSenders` 不屏蔽、`allowedSenders` 仅含 userId 时 fail-closed）。要配名单需填事件交付的 open id；设置页只是纯字符串手填，无联系人/open-id 映射 UI，真实可用性未验证。本版不改 `gateReply` 匹配，只补文档与现状回归测试。
- **本地自消息过滤依赖 `ownerUserId` 等值或 `ownerNick` 兜底（SF-2；v0.11.1 语义更新）**：v0.11.0 起全量流保留本地 self 判定；**v0.11.1 起 all-dm 识别到主人发送者时视为自聊输入放行（不判 self），all-group 仍过滤 self**。auth 返回 staff id 而事件只有另一 open id 时仅剩昵称严格相等才能识别；识别不出时 all-dm 按普通 DM 进入（不被过滤）、all-group 按普通群消息进入。未活体验证前不能宣称“全量流保证过滤/识别主人自己的消息”，也不能保证经 recognized self-chat 路径在真实账号一定触发（dws skill 文档所称上游 self-loop 过滤本插件未真机验证）。
- **只在 fake `dws`/自动化验证**：两个全量事件键来自本机 `dws 1.0.71` 的 `event list`/`event schema`/单键 `--dry-run` 证据（[009](009-dws-protocol.md) 的 [D] 级，非真机验收）；真实账号订阅、真实收发、停止、TTL 回放、权限和真实发送/任务执行都未活体验证。

### 6.14 WS22-fix1（v0.11.1）：全量单聊自聊输入与 `all` 启用时的 enabled-only 覆盖

> 背景：v0.11.0 运行实例（`main` `6d7c3f8`，all 行启用、旧自聊 `dm` 行 `id=owner-staff-id` 已 disabled）中，全量单聊流已被 dws 收到（`o2o_all received=2 dropped=0`），但消息在归一化被误判 `skip:self` 而未写入 state.db；且即使放行，旧线程 `thread.targetId` 指向已 disabled 的 dm 行会命中 `target_disabled`。详见 [WS22-fix1 测试报告](test-reports/WS22-fix1.md)。

- **`src/channel/normalize.ts`**：`selfAccepted = selfConversation || (isAll && deliveryKind === 'dm')`。`selfConversation` 仍是显式裸 `dm` 行 `target.id===ownerUserId` 的旧例外；`isAll` 且具体流为 `dm` 时，任何被 `selfById || selfByNick` 识别为主人的发送者都被接受为自聊输入（继续走 `addressed=true`、对话 ID/线程键、入站/分类/闸门），不再是 `{skip:'self'}`。`all-group` 流不满足 `deliveryKind==='dm'`，主人自己的消息仍 `skip:self`；显式 `dm`/`group`/`at-me`/`open:` dm 目标行为不变。识别仍完全依赖既有 `ownerUserId` 等值与 `ownerNick` 严格相等的本地判定，没有新字段或身份猜测；无法识别时 all-dm 按普通 DM 进入（不被过滤）。放行后仍需经过 `effects-chat` 分类前的 `isEcho`（对近期同会话 outbound 文本比对）：助手回帖回流会在调用模型前 `defer(reason='echo')`；`compose` 的 echo 检查保留为兜底。
- **`src/brain/policy.ts#findTargetRow`**：引入 `overridesAll(row) = !allActive || row.enabled === true`。`allActive = allRow?.enabled===true`。
  - 群消息：addressed 且 fullContext 的 enabled at-me 覆盖保持；同会话显式 `group` 行查找加 `overridesAll(row)`（`all` 启用时跳过 disabled 群行、取第一条 enabled；`all` 未启用时恒真、旧行为）；随后 `fromAll || allActive` 返回 `allRow`。
  - 单聊全量上下文：creator 绑定 dm 行加 `overridesAll(row)`（`all` 启用时 disabled 绑定行被跳过，不再 `target_disabled`）；身份匹配 dm 行也加 `overridesAll(row)`；随后回落 `allRow`/`undefined`。`all` 未启用时 `overridesAll` 恒真，旧分支、`fromAll` fallback、旧 disabled 行 `target_disabled`、旧三字段 lookup 与 N-3 绑定完全不变。
  - 结果：用户场景（`all` enabled、旧自聊 dm 行 disabled、旧线程 `targetId` 为该 dm id）治理行为 enabled `all` 行（默认 `review`/`manual`；若主人把 all 显式设为 `auto` 则自动回复）；若旧自聊 dm 行保持 enabled（且 `replyMode='auto'`、`approvalMode='auto-approve'`）则仍优先于 `all`，按该行自动回复。`earlyGateForGroup` 判定框架不改，随治理行变化：`all` 启用时 disabled 显式 group 行不再阻止早停（治理行是 enabled `all` 时未 @ 群消息可 `not_addressed`）；`all` 未启用时 disabled group 行仍治理、不早停。
- **契约/迁移**：仅行为修复，无 schema、设置字段、路由、locale、UI 变化（仍 schema v2、64 叶子字段/11 block、24 路由、8 页签）；版本 `0.11.1` 仅 `package.json`、`PLUGIN_VERSION`、`check-pack` 三处；`engines.dsh`/依赖/`cordis.patch.yml` 未改。修复分支基于 `main` `6d7c3f8`（v0.11.0 已合并），新 commit 不 amend 旧提交；未改动用户运行态数据库或设置。
- **验证性质**：自动化与 fake `dws`/真实 `normalizeEvent` 纯函数 + Runtime/SQLite/effects 集成；修复后的真实账号验收（dws 真实事件回流到 state.db、回复送达、echo）由 lead 在后续执行，本报告只写真假/合成与既有 v0.11.0 运行态诊断事实。

### 6.15 消息审核收件箱（WS23 / v0.12.0）

WS23 为 `review` 草稿提供面板审核收件箱。设计正文与取舍见 [WS23 设计](pr/WS23-review-inbox.md)，实测证据见 [WS23 测试报告](test-reports/WS23.md)；以下是最终实现架构与相对设计的落地细节。

**分层与数据流**

- **HTTP（`src/app/http.ts`）**：只做薄适配——`GET reviews` 解析查询后调 `ReplyReviewService.list`；`POST reviews/:id/approve|reject` 只解码路径 id 调 `approve`/`reject`，不读取请求体。`reviews` 缺席返回 `503 reviews_unavailable`；`ReviewQueryError` → `400 invalid_query`；`UserError` 映射 `missing`→404、`refused`→409。三条路由沿用同源守卫（`x-whale-chan-request: 1`）与 `cache-control: no-store`。
- **`ReplyReviewService`（`src/app/reply-review.ts`）**：唯一编排入口，依赖 `{ engine, store, effects, ids }`。`list` 委托 `review-read.ts#readReviewPage`；`approve` 读 `engine.decision(id)`（`StoreCorruptionError` 按不可读草稿映射 `notReviewable`）、检查 `status='drafted'`、`readableDraft(decision.draft)`、`decision.outboundId === null` 且 `outbound.byIdempotencyKey('reply:'+id)` 不存在，再取持久化 `messages.get(decision.messageId)` 与 `threads.get(decision.threadKey)`，要求消息与线程都归属该线程且 `threadTarget(thread, message)` 非空（否则 `reviewContextMissing`）；只以 `draft.text`（原文）与推导出的 target 调 `engine.queueReply(..., { by: 'owner' })`，紧接着同步 `effects.enqueue('send', outbound.id, { outboundId, decisionId, threadKey })`，中间没有 `await`；返回 `{ decisionId, action:'approved', status:'sending', outboundId }`。`reject` 只确认决策存在且 `drafted` 后调 `engine.rejectDraftReply`，返回 `{ action:'rejected', status:'rejected', outboundId:null }`，不要求目标上下文。服务不调用通道、不写 SQL、不重跑模型或闸门。
- **领域（`src/core/model.ts`、`engine.ts`、`errors.ts`、`ports.ts`）**：`DecisionStatus` 增终态 `rejected`；`Outbound.threadKey?: string`；`ManualReviewApproval { by: 'owner' }` 作为 `queueReply(decisionId, options, review?)` 可选第三参。人工来源时：命中既有幂等键须满足 `ownsReviewOutbound`（`outbound.id === decision.outboundId`、`outbound.threadKey === decision.threadKey`、决策已离开 `drafted` 且在 `sending/sent/send_unknown/send_failed`）才复用，否则 `notReviewable`；新建前要求 `drafted` 且 `outboundId === null`；Outbound 写 `threadKey: decision.threadKey`；先发 `reply.queued` 再追加 `reply.approved`（同一命令、同一时钟 `at`，仅 `decisionId`/`outboundId`/`idempotencyKey`）。自动回复不传 `review`，保留原幂等重绑与事件集合。`queueFollowup` 写入传入/线程的 `threadKey`。`rejectDraftReply` 只接受 `drafted`，写 `status:'rejected'`、`updatedAt=now`，只发 `reply.rejected { decisionId }`。新错误 `notReviewable`、`reviewContextMissing` 属 `refused`（409）。
- **审计（`src/app/views.ts`）**：`OWNER_ACTIONS` 增 `reply.approved`、`reply.rejected`，使审核动作显示在审计页；事件 payload 不含正文/昵称/凭证。
- **组合根（`src/app/runtime.ts`）**：打开 store/engine/effects 后构造 `ReplyReviewService({ engine, store, effects, ids: idSource })`；`httpDeps(runtime)` 增加 `reviews` getter；清理时置空引用。

**`review-read.ts` 只读投影与有界查询**

- **分页与可读性**：`readReviewPage` 按 `status='drafted' ORDER BY updated_at DESC, id DESC` 用 `(updated_at, id)` 排他键集分批扫描；每批 `LIMIT max(limit+1, 32)`，只有 `decisionFromRow` 可解码且 `readableDraft` 非空的项才计入 `limit` 并可能推进游标，畸形/不可读草稿被跳过且不消耗分页名额（防止 I1 的丢项问题）；扫描位置随每批最后扫描行推进，循环直到凑够 `limit+1` 个可读项或耗完。`nextCursor` 仅当观察到下一可读项且最后一个返回项的 `updatedAt` 是规范 UTC ISO 时生成；游标为 base64url(JSON `{v:1,s:'updatedAt:desc,id:desc',u,i}`)+`.`+SHA-256 校验（`timingSafeEqual`、拒绝非规范 base64url/字段多余/非法时间/损坏或伪造），`limit` 缺省 20、必须是 1..100 整数，否则 `ReviewQueryError`（HTTP 400 `invalid_query`）。
- **目标与历史批量加载**：每页固定批量查：`messages WHERE id IN (...)` 与 `threads WHERE key IN (...)` 各一次（单行不可解码视为该卡上下文缺失，不拖垮整页）；历史用两条 CTE/窗口 SQL（入站 `messages` 排除存在 `status='deferred' AND reason='echo'` 对应决策的回流；出站仅 `thread_key IN (...) AND status='sent' AND sent_at IS NOT NULL`），每方向先按 `(at/sent_at DESC, id DESC)` 的 `ROW_NUMBER() OVER (PARTITION BY thread_key ...)` 截取每线程 Top5，同时在截断前用 `typeof/长度/julianday` 条件按分区 `SUM(malformed) OVER` 计算整分区畸形计数（保证 Top5 之外的畸形行仍能让该线程降级）。JS 合并每线程 ≤10 行，按时间升序（同时间入站先于出站，再按 id）取 `slice(-5)`；因每方向已保留各自最新 5 条，该结果等价于全局最新 5 条。查询数不随卡片数增长（每页最多 1 个分页扫描循环的若干批 + 2 条上下文 + 2 条历史；批量历史 SQL 抛错时逐线程重试，仅失败/含畸形行的线程标 `unavailable`）。入站作者取 `sender_id`/`sender_nick`；出站作者投影为本地标记 `assistant`（前端本地化为「助手」）；同文不同消息不去重。
- **投影形状**：`ReviewItem { id, draft:{ text, researched, sources }, target: ReviewTarget|null, history:{ status:'ok'|'unavailable', items }, createdAt, updatedAt }`；目标由 `threadTarget(thread, message)` 推导，`conversationType` 由线程 `group`/`dm` 归一为 `group|dm`，`peer` 仅 dm 且 `target.peerUserId` 非空时给出；`title` 取线程持久化标题。历史不可用返回 `{ status:'unavailable', items: [] }`，不伪造空历史。

**Schema v3、回填与回退**

- `SCHEMA_VERSION` 2→3：`schema3` 步骤在迁移事务内 `ALTER TABLE outbound ADD COLUMN thread_key TEXT`（若列已存在则跳过，保证新库走 1→2→3 或已迁移库重开幂等）、`CREATE INDEX IF NOT EXISTS outbound_thread_sent ON outbound(thread_key, status, sent_at)`、并额外建立 `CREATE INDEX IF NOT EXISTS decisions_status_updated ON decisions(status, updated_at, id)`（**相对设计的额外实现索引**，覆盖审核键集分页）。
- **回填只做有证据归属**：先按 `decisions.outbound_id = outbound.id` 聚合，仅当引用该 Outbound 的所有决策 `thread_key` 非空且唯一（`COUNT(DISTINCT thread_key)=1` 且 `MIN(LENGTH(thread_key))>0`）时取该值；再对仍 NULL 且 `idempotency_key LIKE 'task-finish:%'` 的旧行，在 `tasks` 中查找唯一匹配前缀 `task-finish:<taskId>:` 且剩余后缀非空的任务并取非空 `tasks.thread_key`（多任务匹配或空 thread_key 不回填）。其余旧行保持 NULL；不复制/修改旧表数据（除新列回填）。新 `queueReply`/`queueFollowup` 写入新列，不依赖回填。
- **兼容与不可逆**：v3 库保留全部 v2 数据；已是 v3 再次打开不改写；旧程序遇到更高 `user_version` 直接拒绝打开。迁移失败由 `Store` 事务 `ROLLBACK`。升级前必须备份 `state.db`（在线 `.backup` 或停写复制整目录含 WAL）；回退旧版只能停新版、保留 v3 文件、恢复升级前备份后以旧版启动，不提供删列/降 schema。备份恢复与回滚在 [006 部署](006-deployment.md) §9.4/§10.8 与 [WS23 设计](pr/WS23-review-inbox.md) §6 说明。

**前端（`src/client/pages/reviews.tsx` 等）**

- `tabs.ts` 的 `TABS` 插入 `reviews` 于 `threads` 之后（共 9 项，hash `#reviews`）；`app.tsx` 映射 `ReviewsPage`；`controls.tsx#Modal` 增加焦点圈定（Tab/Shift+Tab）、`initialFocusRef` 与 `closeDisabled`；`errors.ts` 映射 `unknownDecision`/`notReviewable`/`reviewContextMissing`/`reviews_unavailable`；`provider.tsx` 注释更新为 9 页签。
- 页面状态：`items/nextCursor/loading/hasLoaded/error/loadingMore/loadMoreError/notice/mutationError/unconfirmed/confirm`；`useMutation` 只提交路径 id；`pushNotice` 递增 `seq` 驱动常驻 live region；单 `inflightRef` + pending 防重；手动刷新优先清 `mutationError`/错误，刷新在非 pending 时可用。首次重载（刷新/成功/错误纠正）先拉 `limit=20` 第一页，再处理 `unconfirmed`：用 `limit=100` 跟随 `nextCursor` 只读遍历全部待审核页，直到找齐或耗尽；三态提示与失败保留禁用见 §3.9/WS23 报告。`loadMore` 失败只设置 `loadMoreError`，保留 `items`，重试只再拉同一 `nextCursor`；重载/切换卸载时中止旧请求（AbortController/seq），防过期响应写状态。`actions` 的 `aria-label` 含目标与决策 id，禁用原因通过 `title` 与 `aria-describedby` 暴露。
- 相对设计的实现偏差/落地细节：① 额外实现索引 `decisions_status_updated`；② 分页扫描按批跳过不可读草稿并只让可读项占页与推进游标（I1 修复）；③ 历史先用 SQL 每方向 Top5 再 JS 合并（质量审核修复，原实现全量载入 JS 无界）；④ 超时未确认项跨页完整核对（首轮只查第一页被质量审核判 Important 后修复），live region 使用常驻视觉隐藏节点支持重复播报；⑤ `readableDraft` 作为列表与批准共用的单一真源，不可读草稿按 `notReviewable` 拒绝且不占分页；⑥ 无实时推送与其他设计外功能。

### 6.16 v0.12.1 勘误：审核历史改读目标会话只读 DWS（WS23-fix1）

> 本节纠正 §6.15 及其顶部注记中关于审核历史读源/降级/异步列表的表述；§6.15 原文与 [WS23 测试报告](test-reports/WS23.md) 作为 v0.12.0 历史记录保留。**当前状态：v0.12.1 已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；未打 tag、未发布 npm/GitHub Release。** 代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`，本次仅文档合并坐标回填提交见 `git log`；合并前独立 verifier 在 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 在主检出 `E:\DSHWork\dsh-Whale-chan-Assistant` 于 `main` `c2ca023` 实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**，Duration **41.97s**；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN。版本 `0.12.1`（`package.json`/`PLUGIN_VERSION`/`check-pack` 三处）；管理 API 仍 27、设置仍 64/11、面板仍 9 页签、schema 仍 v3，`engines.dsh`/`dsh.compatibility`/依赖/`cordis.patch.yml` 未改。后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行）。

- **真实根因**：§6.15 的审核历史由本地 `messages`/`outbound` 按 `decision.threadKey` 投影，内部 `thread_key` 不是目标会话：真实 DM `thread_key` 可跨多个 `conversationId`，本地消息/出站还会落后。lead 只读 state.db + 只读 DWS 核实：`dm:DO2...` 同时关联 `cidRk...` 与 `cidv7...`；`cidRk...` 本地最新到 `05:33Z`，DWS 直读同一 cid 最新到 `09:41Z` 且含本地没有的新消息。因此本地投影不能冒充目标会话历史，旧本地历史已退役、无本地回退。
- **分层/端口**：新 `src/channel/chat-history.ts` 只读调用 `dws chat +chat-messages`（参数数组、无 shell）：群聊 `--group <conversationId>`；单聊按目标 peer 经 `parsePeerAddress` 走 `--open-dingtalk-id <openId>`（`open:<id>`）或 `--user <userId>`，不再把存储 cid/peer 当群查询；另带 `--limit min(100,max(50,wanted*10)) --order desc --no-reactions --format json` 与 profile；无写命令/发送。`ChannelHistoryPort.recentMessages?(target, limit?)` 为可选兼容方法（旧 channel fakes 不实现即全部卡片 `unavailable`）；`DingTalkChannel.recentMessages` 委托、adapter 委托、Runtime 懒注入持有 `ChannelRuntime`，`app` 不直接 import `channel`。`ChatHistoryTarget = { kind:'group', conversationId } | { kind:'dm', peer, conversationId? }`。
- **目标与去重**：History target 由 `ReviewTarget`/发送同源 `threadTarget(thread, message)` 推导；必须持久 message+thread 且 `threadKey` 一致，DM 必须能证明 peer，否则 `unavailable`、不猜、不调用 reader。去重 key `group:<cid>` 或 `dm:<peer>`；同 peer 多卡只读一次，不同 peer/cid 隔离；同目标多卡 items 独立克隆。
- **DWS 契约与解析**：`messages[]` 最新在前；同秒以 DWS raw desc ordinal 为权威（时间升序、同秒旧→新；不按 messageId 排序；`slice(-wanted)` 最新；不按正文去重）；`--order desc` 的 `complete:false/hasMore:true` 正常。partial/truncated/failedCount≠0/failures 非空/非 JSON/非零退出/超时/spawn error/跨群 cid/混合 DM cid/坏 id/坏时间/非 string-non-null text 整段 fail→该目标 `unavailable`；合法无可读正文行（text null/undefined/空/空白，媒体/系统消息）跳过（不再整包失败）。`sender` 支持 string 或身份对象（常见 name/nick/displayName/userName 等及 senderId 别名）；`createTime` 支持本地 wall-clock/带时区严格日历/epoch 秒毫秒/数字字符串；`messageAiSendFlag` 明确真值（真实 `'DWS'`、`true` 等）判助手 outgoing，`false`/`'0'`/`'no'`/空判 incoming；incoming 无 sender 身份 fail-closed，outgoing 允许缺 sender。DM 实际返回 cid 可与本地 all-dm 存储 conversationId 不同，因此 DM 只要求返回行同一非空 cid，group 必须等于目标 cid。author：outgoing→`assistant`/`assistant`（UI 本地化助手），incoming 保留 DWS sender id/name；`at` 为 ISO。stdout 上限 1 MiB、单次超时 4s。
- **读取边界/异步列表**：`review-read.ts` 的 DB 只读 `decisions`/`messages`/`threads`（不再查 messages/outbound 拼历史）；历史按不同目标去重后并发上限 8、单目标超时 4s、整页 deadline 12s（< 客户端 15s）；失败/超时/畸形/缺 reader 只令该目标卡 `unavailable`，其它卡仍工作；已完成结果保留、迟到 resolve/reject 不覆盖。`ReplyReviewService.list` 变 async、HTTP GET await，wire shape/错误码不变（历史不可用仍 200）；POST approve/reject 同步边界不变。UI 既有行为/文案不变：unavailable 与 `target=null` 均禁用批准、保留驳回；**服务端批准仍只依持久 target/context 校验、不因历史不可用拒绝（既有语义）**。历史不落库、不缓存，不产生发送/状态变更/模型调用。
- **Schema v3 兼容**：`outbound.thread_key` 列、`outbound_thread_sent(thread_key,status,sent_at)` 索引与回填仍保留于 schema，但 **v0.12.1 起不再是审核历史读源**；不改 schema、不删列、不降级。升级前备份、旧程序拒绝打开 v3、回退恢复备份等 §6.15/§9.4 规则不变。
- **测试索引/审核**：`tests/channel-chat-history.spec.ts`（新增，16）、`tests/review-read.spec.ts`（25）、`tests/reply-review.spec.ts`（36）、`tests/pipeline-review.spec.ts`（13）、`tests/api-routes.spec.ts`（47）、`tests/contract.spec.ts`（15）相关 6 文件 152 passed；`tests/client-reviews.spec.tsx`（25，客户端未改）通过。全量 `pnpm test` 独立复跑多次：81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests（唯一 skip 既有 `knowledge-live`）；审查时高负载偶发既有 5s timeout / vitest worker 清理提示，重跑全绿（如实记录）。真实 DWS 只读冒烟：群 `cidRWVQA+…` 真实同秒顺序最新 5 条与 raw desc 反转一致；DM 两类（open-id/user）成功，其中实际 cid 与存储 cid 不同仍成功；无真实发送/写入。独立审核：规格首轮 Important 同秒 id 乱序→raw ordinal 修复→PASS；质量 Important DM 误用 `--group` + 合法媒体/系统空文本整包 fail→修复→质量复审无 Critical/Important、Ready to merge Yes；规格再复审 PASS。证据与限制详见 [WS23 历史会话纠正设计](pr/WS23-history-conversation-fix.md) 与 [WS23-fix1 测试报告](test-reports/WS23-fix1.md)。

### 6.17 DSH 0.4 工作区环境适配（WS25 / v0.14.0；已通过 PR #8 合并 `main` `93480b67`）

> 状态：已通过 [PR #8](https://github.com/Yeying-official/dsh-whale-chan/pull/8)（state MERGED，mergedAt `2026-12-30T05:53:01Z`）合并到 `main`，远程 merge commit `93480b67b6d9f47676883c441807e7020dfaede9`（base `main` 之前为 `9273d21`，PR head 为 `a8c14cc`）；文档回填 PR #9（head `44500d7`，state MERGED，mergedAt `2026-12-30T06:11:31Z`，远程 merge commit `7ead6d75fe5f27d5d7928ef6f53501947b72d992`）已合并 `main`；本机主检出已同步 `origin/main` `7ead6d7`。已实现并通过独立规格/质量审核，并完成真实 DSH `0.4.0-rc.2` 装载/启用、只读 HTTP 与浏览器面板验收（真实钉钉/模型/任务执行未验收，实际会话归档操作未执行，仅自动化覆盖）。设计见 [WS25 设计](pr/WS25-dsh-0.4-compat.md)，证据见 [WS25 测试报告](test-reports/WS25.md)。

- **背景与形状差异**：DSH 0.4 Host `Workspace` 移除了 `path`/`status()`，改为 `defaultEnvironmentId` + `workspaceRegistry.environments.mainDirectory(id)`；同一目录可有多个工作区，成员归属由显式 `sessionIds` 记录。旧插件端口把 `path` 设为必填，`runtime.ts` 3 个 TS2345，且 `session-archive.ts` 直接读 `record.path` 会在 0.4 形状下抛 `TypeError`。
- **唯一适配 owner**：新增 `src/executor/workspace-registry.ts`，**无任何 import** 的纯类型/纯函数模块，放在 `executor` 以避免 `executor → app` 反向依赖；app 按既有纯命名模块例外复用（`workspaces.ts`、`session-recovery.ts`、`session-archive.ts`），`session-host.ts` 同层复用。它导出 `WorkspaceDirectoryRecord`（`path?` / `defaultEnvironmentId?`）、`WorkspaceEnvironmentLookup`（`mainDirectory(id)`）、`WorkspaceRecordsQuery`、`workspaceDirectory`（非空 `path` 优先，否则环境主目录；缺失/抛错/空串返回 `undefined`）、`workspaceRecordsAt`（优先 `findByMainDirectory`，否则 `resolveByPath`；两者都无则空数组）与 `selectWorkspaceRecord`（精确标题优先，否则首个）。端口不再要求 `Workspace.path` 必填；`SessionArchiveRegistryPort` 增加可选 `environments` 与可选 `resolveBySession`。
- **预建/恢复/执行器选择**：`WorkspaceService.provision` 走 `workspaceRecordsAt`——0 条 `create`；1 条且标题不同 `setTitle`；多条时仅精确标题视为 unchanged，否则不改名并记 debug。`ConversationSessions.ensureRecord` 多匹配按精确标题优先否则首个、不改名。`ensureWorkspace` 多条按 `workspaceTitle ?? sessionTitle` 精确优先否则首个、绝不改名；仅单条且调用方显式 `workspaceTitle` 时保留旧改名；无匹配时 `create`，仅显式 `workspaceTitle` 可修正返回标题（保留旧宿主/无 lookup fake 行为）；`ensureSession` 把选中记录的 `workspace.id` 交给 `sessionController.create`。
- **归档成员与属主过滤**：`SessionArchiveService.collectCandidates` 遍历 `registry.list()`，用 `workspaceDirectory` 解析目录；无法解析则 warn 跳过该记录，不中断其它来源；目录匹配目标时纳入该工作区全部 `sessionIds`（非数组按空处理）。header `cwd` 回退保留以覆盖工作区记录被删除的孤儿会话；若 `resolveBySession` 可用，属主为其它工作区（其主目录不匹配目标）则跳过；无属主、属主匹配目标、属主目录不可解析或查询抛错时按旧行为纳入（抛错记 warn）；无 `resolveBySession` 的旧宿主直接放行。`WorkspaceActiveSessionError`/`WorkspaceUnknownSessionError` 分类、当前 replier 保留、500 上限与审计不变。
- **LLM 类型增强**：`MessageSourceMap` 的 `declare module` 只声明在 `@deepseek-ai/dsh-llm/types`（`session-host.ts`，同时 `import type {} from '@deepseek-ai/dsh-llm/types'`），不再声明根入口；type-only 声明不进入构建产物。`tests/compat-types.spec.ts` 从 `/types` 读 `MessageSource` 并接受 `{kind:'dsh-whale-chan'}`，由 `pnpm typecheck` 验证。
- **契约与安全**：管理 API 27 条、设置 64 字段 / 11 block、面板 9 页签、`state.db` schema v3 不变；`cordis.patch.yml`、客户端、设置/API/DB/schema 未改。`webServer.register` 在 0.4 仍默认 `required`，插件继续显式 `auth:'anonymous'` + 自有 `x-whale-chan-request: 1` 守卫。归档属主过滤收窄候选集合，不新增匿名面/数据面/权限。
- **自动化证据**：`pnpm typecheck` exit 0；聚焦 7 文件 **155 passed**（`workspace-registry` 12、`compat-types` 1、`executor-session` 28、`contract` 15、`workspaces` 35、`session-recovery` 30、`session-archive` 34）；全量 **83 passed + 1 skipped 文件 / 1491 passed + 3 skipped 用例**（唯一 skip `knowledge-live`）；`pnpm build` exit 0（`lib/index.js` 561.56 kB/gzip 160.61 kB、`lib/index.d.ts` 0.90 kB、`lib/client.js` 378.02 kB/gzip 78.46 kB）；`pnpm pack:check` exit 0（npm 12.2.3，16 artifacts）；`pnpm format:check` exit 0。独立规格审核 PASS；质量审核 Ready to merge Yes。
- **最终 verifier 与真实运行态（2026-12-30）**：最终独立 verifier 于 `a8c14cc` 全门禁通过（`pnpm install --frozen-lockfile` 无改动、typecheck 0、全量 83+1 文件 / 1491+3 用例、聚焦 7 文件 155 passed、build、pack:check 16 artifacts、format:check、docs:settings 64 fields 且 SHA-256 一致、`git status` 干净）。真实 DSH Desktop `0.4.0-rc.2`：主检出（已同步 `origin/main` `7ead6d7`）`pnpm install --frozen-lockfile --store-dir 'E:\.pnpm-store\v11'` 与 `pnpm build` exit 0；`plugin_manager install_bundle` 从主检出安装/启用 `0.14.0`（rows 含 host + replier/worker preset，无 `incompatible-version`；`list_plugins` 三行 enabled true / fiberPhase active）；`/state` 200 返回 `0.14.0`（`startedAt` `2026-12-30T05:57:42.053Z`）、`/health` ok（checks 全 ok，schema v3、channel ready 1 target、effects 0/0）；浏览器面板 9 页签、设置 8 block、人设页两个预设渲染正常，控制台仅 info。
- **未验证/限制**：真实钉钉收发/发送、任务执行与真实模型链路未验收；实际会话归档操作未在本次运行态验收中执行（仅自动化覆盖）；`0.2.1-rc.5`/`0.3.0-rc.1` 真实宿主本轮未重跑；其它 `0.4.x` 未验证；未做干净环境从零删除 `node_modules` 重装（`pnpm install --frozen-lockfile` 为增量、无改动）；worker 恢复后的 Workspace 成员重挂边角未处理；`snapshotEvents()`/`requestHeader()` 在 0.4 已 deprecated 但当前仍工作。DSH 0.4 自身 workspace 存储域升到 v3，首次启动 0.4 前需备份 `<DSH_HOME>/storages/workspace.json` 与 `schedule.json`（若可能回退旧 DSH）；旧 DSH 读不了 v3、含 `environment/change` 的会话日志会被旧版拒绝；插件 `state.db` 不变。

## 相关文档

- [001 领域模型](001-domain.md)
- [003 执行](003-execution.md)
- [006 部署](006-deployment.md)
- [010 设计摘要](010-design.md)
- [011 设置合约](011-settings-contract.md)
- [015 本地知识库 MCP](015-knowledge-mcp.md)
- [WS25 设计](pr/WS25-dsh-0.4-compat.md)
- [WS25 测试报告](test-reports/WS25.md)
- [WS23 设计](pr/WS23-review-inbox.md)
- [WS23 测试报告](test-reports/WS23.md)
- [WS23-fix1 测试报告](test-reports/WS23-fix1.md)
- [WS23 历史会话纠正设计](pr/WS23-history-conversation-fix.md)
- [WS17 PR](pr/WS17-knowledge-mcp.md)
- [WS19 PR](pr/WS19-delivery.md)
- [WS19 测试报告](test-reports/WS19.md)
- [WS20 PR](pr/WS20-dsh-0.3-compat.md)
- [WS20 测试报告](test-reports/WS20.md)
- [WS21 PR](pr/WS21-dws-body-stdin.md)
- [WS21 测试报告](test-reports/WS21.md)
- [WS17 测试报告](test-reports/WS17.md)
