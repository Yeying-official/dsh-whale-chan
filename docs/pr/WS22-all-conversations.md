# WS22 · 全部会话监控（目标类型 `all`）设计及实施计划

> 分支：`feat/ws22-all-conversations`；worktree `dsh-b90ea7bd-a7df`；基线 `main` `5ad6e66`（v0.10.1）。
> 状态：**仅设计与实施计划，尚未实现产品代码**。本文件先单独提交（`docs(ws22): ...`）；后续实现与版本提交由实现子任务完成，最终由 lead 审核合并，不直接合入 `main`。
> 关联：[001 领域模型](../001-domain.md)、[002 授权与回复策略](../002-authorization.md)、[005 面板](../005-panel.md)、[007 架构](../007-architecture.md)、[009 DWS 协议](../009-dws-protocol.md)、[011 设置合约](../011-settings-contract.md)、[012 发布](../012-release.md)、[013 安全](../013-security.md)、[WS15 目标订阅](WS15-target-subscriptions.md)、[WS18 自聊单与审批模式](WS18-self-dm-approval-modes.md)、[WS19 任务成果外发](WS19-delivery.md)。

## 1. 目标、非目标与已确认默认

### 1.1 目标

在 DSH助理 · 钉钉助理 v0.10.1 上新增一个可在「目标」页添加、开启、关闭的**全部会话**目标：

1. 开启后，不只监控 `targets.rows` 中逐个配置的群或单聊；当前账号收到新增消息的**任意群聊、任意单聊**都成为可监控会话，并沿用既有入站、去重、分类、回复、任务与工作区流水线。
2. 仍按**会话**建工作区：群聊用 `group:<conversation_id>`，单聊用 `dm:<对端>`；同一会话的回复器、任务、HTTP 批准与任务成果使用同一目录，不同会话路径不同。参考 `at-me` 的“按会话惰性创建”，不另造工作区体系。
3. 关闭或删除全部会话目标后停止这两个订阅；**不删除历史消息、会话、任务、审批、工作区目录或注册表记录**。既有显式群/单聊目标与 `at-me` 的逻辑不变。
4. 仍是**个人授权账号**在做事：保留自消息过滤、广播过滤、发送者名单、限流、防环、AI 角标、审批门、`unknown` 不重发、文件投递边界等既有约束。全量监控扩大的是“哪些会话可以被看到”，不是发送或执行权限。

### 1.2 非目标（第一版不做）

- 不自动发现/关注通讯录中尚未有消息的联系人，不提供“全公司通讯录广播”，不改变群发现、联系人发现、发送目标发现与文件投递的收件人机制。
- 不从事件正文反查真实姓名/群名/部门；不使用内部接口或猜测权限。DWS 全量事件没有标题、`conversationType`、`sender_staff_id`，第一版不调用联系人/群搜索来补齐。
- 不实现每会话单独的全量策略、每会话静音/白名单、按流分别设置回复模式、UI 中按全量会话逐个添加/管理目标行（目标页仍只有全局目标行；会话列表仍来自真实收到的消息）。
- 不实现“开启时间水位/只处理开启之后发送的消息”的新持久化字段或定时清理；见 §8 的取舍。
- 不改 `dws` 调用层的发送、文件发送、发现、鉴权与停止算法；不改 `state.db` schema 版本、管理 API 数量、设置 block 数、打包产物清单；不引入新 npm 依赖。
- 不在此设计提交中改 `src/`、`tests/`、`locale/`、`package.json` 或任何产品文件，也不做真实账号订阅/发送。

### 1.3 用户已确认、不得更改的默认行为

采用“**沿用目标策略，默认群只 @、单聊先草稿**”：

- 全量目标继续使用现有目标行字段 `mentionOnly`、`replyMode`、`approvalMode`、`enabled`，不另造一套开关。
- 群消息默认仍**只有 @ 助理才触发回复**：全量目标新行 `mentionOnly=true`，且全局 `reply.requireMentionInGroups` 继续取“或”关系，只能收紧不能放宽。没有直接点名助理的普通群消息即使被全部群消息流收到，也不应进入模型分类或变成任务。
- 单聊与未配置会话默认进入 **`review` 草稿**；全量目标新行默认 `replyMode='review'`。用户可在目标页把它改成 `auto`/`off`。
- 任务默认**人工批准**：新行 `approvalMode='manual'`；`auto-approve`/`auto-reject` 仍是显式选择，不由升级或添加默认打开。
- 不因新增全量能力而修改现有显式行、`at-me` 行或现有默认设置的语义；全量目标默认**不自动存在**于 `targets.rows`，由用户显式添加或开启。

> **单字段的必然取舍（实现与评审须共同确认）**：一个 `all` 行只有一个 `replyMode`，无法同时表达“群 @ 自动、单聊草稿”两个独立默认值。为遵守“单聊默认 review 且行字段就是实际策略”，**新 `all` 行默认 `replyMode='review'`**：没有显式 `at-me`/群/单聊行覆盖时，群内 @ 与单聊都会生成待人工发送的草稿（群内未 @ 仍在分类前被挡下）；若存在启用的 `at-me` 行，群 @ 按该行策略（默认可能是自动）；若存在显式群/单聊行，按显式行。显式 `all` 行改成 `auto` 后，@ 群消息与匹配到它的单聊都自动回复；第一版不把 `replyMode` 拆成群/单聊两个字段。

## 2. 现状核实：与本需求直接相关的代码事实

以下均来自基线 `5ad6e66` 的源码与测试，不是仅依据需求摘要：

| 现状                              | 位置与影响                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 目标类型只有 `at-me`/`group`/`dm` | `src/shared/limits.ts` 的 `TargetKind`/`TARGET_KINDS`；`src/shared/settings.ts` 的 `TargetRowSchema` 为 strict 行，`replyMode` 缺失时默认 `auto`、`approvalMode` 默认 `manual`、`rows` 默认 `[]`。                                                                                                                                                                                                                                                                                   |
| 前端/路由硬编码三 kind            | `src/client/fields.tsx` 的类型下拉与仅 `group` 可编辑 `mentionOnly`；`src/client/pages/targets.tsx` 的 `rowsFromValue` 只认三种；`src/shared/api.ts` 的 `routeTargets` 返回三种；`src/app/views.ts` 的 `targetsView` 输出 `supportedKinds: TARGET_KINDS`、`isTargetKind` 按 `TARGET_KINDS`；`src/app/dingtalk-channel.ts` 的 `discover` 只把 `at-me` 特判为空，其余走群/单聊搜索。                                                                                                   |
| 一个目标一个订阅、一个 ready      | `src/channel/targets.ts` 的 `EVENT_KEYS` 只有普通 at/group/o2o，`consumeSpec` 对一个 `DwsTarget` 返回一条 `event consume`；`src/channel/supervisor.ts` 按 `targetKey` 每 target 一个 `DwsProcess`；`src/channel/process.ts` 的 `parseReadyLine` 只识别带单个 `subscribe_id` 的单事件 ready 行，多事件 ready 格式未接入。                                                                                                                                                             |
| 归一化按 target.kind 推断         | `src/channel/normalize.ts`：`conversationType` 缺失时 `dm→direct`、其余→group；`kind` 直接取 `target.kind`；`at-me`/`dm` 恒视为 `addressed=true`，群按 `@ownerNick`/`@我` 文本判定；`title` 为 payload 标题否则 `target.label`；自聊放行只对 `kind='dm' && target.id===ownerUserId`。                                                                                                                                                                                                |
| 回复闸门不是按消息自身来源取行    | `src/brain/policy.ts` 的 `findTargetRow` 输入只有 `{messageKind, threadKey, targetId: thread.targetId}`：先 `messageKind==='at-me' → 第一条 at-me 行`；再 `threadKey` 为 `group:<cid> → 匹配的 group 行`；最后按**创建线程的行**回退。`gateReply` 读 `thread.targetId` 而非 `message.targetId`；`approvalModeFor` 共用该函数。`src/app/thread-state.ts` 的 `toBrainMessage` 丢弃 `message.targetId`。                                                                                |
| `kind` 只能是具体消息类型         | `InboundMessage.kind`/`Thread.kind` 为 `'at-me'\|'group'\|'dm'`；`threadTarget` 仅在 `thread.kind==='dm'` 时走单聊发送，否则按群 `conversationId`；`newThread` 在无标题时群回落 `message.targetId`、单聊回落发送者昵称。                                                                                                                                                                                                                                                             |
| 分类先于回复闸门                  | `src/app/effects-chat.ts` 的 `classify` 先调用模型并可直接 `engine.classify(... intent:'task')` 建 Task+Approval；`compose` 才调用 `gateReply`。任务在 `classify` 内按 `approvalModeFor` 决定 `manual`/自动。`replyMode='off'`/`target_disabled` 的既有语义是“回复被挡，但已到达分类的消息仍可产生待批准任务”；不能无意改变显式路径。                                                                                                                                                |
| 工作区按 threadKey 复用           | `src/app/workspaces.ts` 的 `targetThreadKey` 仅 `group→group:<id>`、非 `open:` 的 `dm→dm:<id>`，`at-me` 返回 `undefined`；`WorkspaceService.resolveThreadWorkspace` 与 `ConversationSessions.prepareReply`、`DshTaskExecutor` 经 `taskWorkspace`、session archive 都调用同一路径。`src/executor/workspace.ts` 用 `<root>/conversation-<sha256(threadKey)[:16]>`；`conversationWorkspaceTitle` 只对空标题或 `startsWith('@我')` 追加 8 位摘要。                                       |
| 工作区标题的关键陷阱              | `src/app/runtime.ts` 的 `taskWorkspace` 优先用创建线程的行的 `label` 覆盖 `thread.title`，之后才用 `thread.title`。若 `all` 行有 label（如“全部会话”），所有群任务工作区会同名；同时群全量事件没有会话标题，`normalize` 当前会把 `target.label` 当每条群消息的标题。                                                                                                                                                                                                                 |
| 去重与线程来源                    | `src/core/engine.ts` 的 `receive` 按 `message_id` 查询 `decisions.by_message_id`；重复返回已有 decision 且不写库、不再入队 classify。消息表已经持久化了 `target_id`、`kind`、`thread_key`、`title`（`src/app/store.ts`/`store-read.ts`），但 `newThread` 把创建来源写进 `thread.target_id`，`advanceThread` 不更新 `thread.targetId/kind`。因此 `all` 先到时线程的创建来源是 `all`，后续按创建来源回退就会丢失显式行策略；且不同流重复投递同一 `message_id` 时只有先到的来源被保留。 |
| 设置热应用                        | `src/app/runtime.ts` 的 `onSettingsChange('targets')` 立即 best-effort 预建目标工作区，再 500 ms 防抖重开通道；`targets` 列在通道签名中，开/关行会使 supervisor 停止并重建选中的订阅。历史表与目录都不会被清理。                                                                                                                                                                                                                                                                     |
| 旧配置与 schema                   | `SETTINGS_DEFAULTS.targets.rows=[]`；`TargetRowSchema` strict 且未知 kind 被拒。增加允许值与给 `all` 行条件默认不能改变旧行（缺 `replyMode` 的旧行仍应解析为 `auto`）或默认快照。                                                                                                                                                                                                                                                                                                    |

### 2.1 与需求相关的现实缺口（需在设计中正面处理）

1. **协议只做到 catalog/schema/dry-run 证据**：本机 `dws 1.0.71` 的 `user_im_message_receive_group_all` 与 `user_im_message_receive_o2o_all` 均为 `rule_type=all`、无必填参数、可单独带 `--dry-run`，两个 event_key 写同一条命令也通过。两者的 flatten schema 字段相同（`type`、`conversation_id`、`sender_open_dingtalk_id`、`sender`、`content`、`message_id`、`event_id`、`event_time`、`timestamp`、`subscribe_id`、`quoted_message`、`forward_messages`），`type` 固定为当前 event_key；**没有** `sender_staff_id`、`conversationType`、群名/会话标题。没有在真实账号上验证订阅就绪、真实新消息的字段值/顺序/重复投递/权限或 `--ttl` 回放。实现必须按防御性解析，并将活体验证保留为明确的未完成项。
2. **`all` 单聊显式 `dm` 行身份不总是可证明**：消息 flatten 只有 `sender_open_dingtalk_id`；若历史 `dm` 行用对端 `userId` 存储（区别于 `open:<openDingTalkId>`），新线程由全量单聊流先到时，`thread.targetId` 是 `all`，纯函数策略无法从 `open id` 证明它等于配置里的 `userId`。见 §6.3，这是一个必须向 lead 明示的残余限制，不能假装任何实现都在没有映射的情况下解决了它。
3. **`target.label` 语义冲突**：它既是目标行名称，也是现有归一化的会话标题回退与 `taskWorkspace` 首选项；对 `all` 行它描述的是“全部会话模式”，不能拿来给所有会话命名，否则工作区与线程全部同名。需要把“全量模式标签”和“具体会话显示标题”分开。

## 3. 架构方案总览

### 3.1 核心决策

| 编号 | 决定                                                                                                                                                                                                                                                                       | 理由与代价                                                                                                                                                                                                                                                                                                                                                                    |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1   | 在现有目标行中新增 `TargetKind='all'`，作为 `targets.rows` 中的单例全局行，固定保留 id `ALL_TARGET_ID='@all'`，不新增独立 settings block/开关。                                                                                                                            | 直接复用行级 `enabled`/`replyMode`/`mentionOnly`/`approvalMode`、目标页编辑器、设置热应用与通道 `targetsFromSettings`；默认空行=旧行为不变。对比独立开关：后者必须复制字段、复制 UI 与策略解析、再处理“与显式行谁优先”，且不满足“沿用现有字段”。代价是 `TARGET_KINDS`、行 schema、路由/前端类型联合扩大，需要各注册点同步并有测试钉住。                                       |
| D2   | 通道内部把 `all` 逻辑目标展开成**两个独立的物理订阅**：`all-group → user_im_message_receive_group_all`、`all-dm → user_im_message_receive_o2o_all`，每个仍是单 event_key、单 `DwsProcess`、单 `subscribe_id`。                                                             | 不改已经稳定的 `parseReadyLine`/单订阅进程生命周期；一条流失败/重启不影响另一条，诊断和清理都按各自 `subscribe_id`。`subscriptionKey` 区分两个运行单元，对外 health 按逻辑目标聚合为一行。代价是启用 `all` 会多两个子进程、多两次 dry-run；不用“单命令多事件 + 改 ready 解析”的方案，因为那会牵动停止清理、服务端拒绝计数、就绪判定与所有既有订阅测试，收益仅为少一个子进程。 |
| D3   | 新增**每消息来源**（`sourceTargetId = message.targetId`）与 `addressed`/发送者标识进入策略查询；`all` 消息归一化为具体的 `message.kind`（群→`group`、单聊→`dm`），`targetId` 保留 `@all`。                                                                                 | 发送、线程、工作区只认 `group`/`dm`；策略必须知道这条消息是 `all` 送的还是显式订阅送的，否则 `all` 先到会污染既有显式行，或 `all` 的 @ 消息拿不到 `at-me` 行。消息表已有 `target_id`/`kind`，无需迁移。                                                                                                                                                                       |
| D4   | `all` 默认 `replyMode='review'`（仅当缺失字段且 kind 为 `all` 时的条件默认），`mentionOnly=true`、`approvalMode='manual'`、`enabled=true`；默认不加行。                                                                                                                    | 满足已确认默认；旧行缺 `replyMode` 仍 `auto`，旧默认快照不变。单一 `replyMode` 对两个流都生效的后果见 §1.3 与 §6。                                                                                                                                                                                                                                                            |
| D5   | 只在**全量来源的群消息**上增加分类前的低成本“@ 准入”闸门：未定向且当前需要 @ → 在调用模型前 `defer(reason='not_addressed')`；其它硬规则与任务捕获时序不变。                                                                                                                | 否则“全部群消息”会让未 @ 的群聊每条都花分类调用甚至生成任务，违背“默认群只 @”且成本不可接受。只挡未定向群消息，能保持显式路径、`off` 仍可捕获待批准任务等既有语义；单聊默认要草稿，必须进模型。代价/残余成本见 §6.4。                                                                                                                                                         |
| D6   | 工作区不新写逻辑：`targetThreadKey({kind:'all'}) = undefined` → 按 threadKey 惰性创建；群全量线程的通用显示标题用 `@全部`，`conversationWorkspaceTitle` 对 `@我`/`@全部` 这类通用标题都追加 digest；全量来源的 `taskWorkspace` 忽略 `all` 行的 label，改用线程自己的标题。 | 复用 `conversationWorkspace`、`ConversationSessions`、`taskWorkspace`、HTTP 批准、归档拒绝规则；不移动目录、不改 hash、不新增注册表。                                                                                                                                                                                                                                         |
| D7   | 第一版不做开启时间水位；关闭即停订阅不删历史；重新开启可能收到 TTL 窗口内未记录过的消息，已记录的 `message_id` 由 `Engine.receive` 去重。                                                                                                                                  | 不增加设置字段/KV 状态/迁移，行为与现有断线重连一致；保守地不把“重新开启”伪装成“只看未来消息”。限界与风险写进文档和 CHANGELOG。                                                                                                                                                                                                                                               |

### 3.2 模块边界与 owner

| 模块                                                             | 唯一职责（WS22 扩展）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/shared/limits.ts`                                           | `TargetKind`/`TARGET_KINDS` 扩为四种；导出 `ALL_TARGET_ID='@all'` 与通用会话标题常量（建议 `ALL_CONVERSATION_TITLE='@全部'`），浏览器/宿主/频道共用，避免多处魔法串。                                                                                                                                                                                                                                                                                                                                                                |
| `src/shared/settings.ts`                                         | 行 schema 接受 `all`，校验固定 id 与 `all` 单例；**仅对缺省 `replyMode` 的 `all` 行**默认 `review`，其它旧行默认不变。`TargetsSchema` 拒绝多条 `all`。                                                                                                                                                                                                                                                                                                                                                                               |
| `src/channel/targets.ts` / `types.ts`                            | 逻辑 `DwsTarget`（含 `all`）不变形；新增单订阅规格/流类型：`subscriptionSpecs(target, settings)` 返回 1 条（普通）或 2 条（`all`），`subscriptionSpecs` 是 supervisor 与 validate 的共同来源。`dedupeTargets` 对 `at-me` 与 `all` 都只保留第一条启用行。                                                                                                                                                                                                                                                                             |
| `src/channel/normalize.ts`                                       | 依据 raw `type`/所属流把全量事件归一化为具体 `kind`（`group`/`dm`）；全量群/单聊分别决定 `conversationType`、`addressed`、自聊例外；`targetId='@all'`；全量不使用 `target.label` 当会话标题。普通事件路径逐字段保持。                                                                                                                                                                                                                                                                                                                |
| `src/channel/supervisor.ts`                                      | 按 `subscriptionSpecs` 启动子进程；每个物理订阅一个 runtime/进程/链/后退避计数；`health()` 按逻辑目标聚合两个子流；`stopTarget` 停一个逻辑目标的全部子流；故障关闭逻辑保持（每个子流独立重试/停止）。                                                                                                                                                                                                                                                                                                                                |
| `src/channel/validate.ts`                                        | 对 `all` 顺序对两条规格分别 `--dry-run`（或并行但各自独立结果），两条均通过才 `valid:true`；单流错误保持原有文案，`all` 报出是哪条失败。                                                                                                                                                                                                                                                                                                                                                                                             |
| `src/brain/policy.ts` / `types.ts`                               | 扩展 `TargetLookup`（来源 targetId、`addressed`、发送者标识）与 `findTargetRow` 的全量优先级；`gateReply`/`approvalModeFor` 仍共用同一个解析入口；新增分类前纯准入辅助（只回答全量群未定向是否应早停）。                                                                                                                                                                                                                                                                                                                             |
| `src/app/thread-state.ts` / `effects-chat.ts`                    | `toBrainMessage` 透传每条消息的来源；捕获任务解析审批模式时传同样的每消息字段；`classify` 在模型调用前仅对全量来源的群消息调用早停辅助。`threadTarget` 等发送逻辑不改。                                                                                                                                                                                                                                                                                                                                                              |
| `src/app/workspaces.ts` / `runtime.ts` / `executor/workspace.ts` | `targetThreadKey` 把 `all` 视作全局（undefined）；标题摘要规则扩展；`taskWorkspace` 对 `all` 来源不再使用行的 label。`resolveThreadWorkspace`、`ConversationSessions`、任务执行器、HTTP 批准路径本身不改。                                                                                                                                                                                                                                                                                                                           |
| 前端/API/locale                                                  | 类型联合、目标页添加/编辑/校验/健康投影、i18n 同步；`views.ts`/`shared/api.ts` 的 kind 列表；不改路由数量。                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **无需改的模块**                                                 | `src/core/engine.ts` 的状态机/去重/线程键（除 `newThread` 通用群标题回退的一处小改动）、`src/app/pipeline.ts` 的 receive/enqueue 结构、`src/core/model.ts` 的 `InboundMessage.kind`、`threadTarget`、`Outbox`/发送/重试、`src/channel/sender.ts`、`file-send.ts`、`process.ts`（`parseReadyLine`/DwsProcess 不变）、`discover.ts`、`SessionArchiveService`（通过 `targetThreadKey` 自动拒绝 `all` 的整目标归档）、`ConversationSessions`、`DshTaskExecutor`、知识库/人设/投递、数据库 schema、迁移函数、`cordis.patch.yml`、包依赖。 |

## 4. 目标模型、设置与界面契约

### 4.1 逻辑模型

```ts
// src/shared/limits.ts（草案）
export type TargetKind = 'at-me' | 'group' | 'dm' | 'all'
export const TARGET_KINDS = ['at-me', 'group', 'dm', 'all'] as const satisfies readonly TargetKind[]
export const ALL_TARGET_ID = '@all' as const
export const ALL_CONVERSATION_TITLE = '@全部' as const
```

- `all` 是**逻辑目标**，id 固定为 `@all`（保留值，UI 不可编辑；不是 `dws` 的目标参数，`event consume` 不传 `--group/--user/--open-dingtalk-id`）。固定 id 使 `message.targetId` 可作为稳定的来源标记，也让策略与 health 的 id 匹配不需要随机值。
- `all` 不带 `replyMode` 字段时解析为 `review`；其它 kind 缺省仍为 `auto`。`mentionOnly`/`approvalMode`/`enabled`/`label` 继续用现有默认。现有行如果显式带 `replyMode` 一律原样保留；`all` 行显式 `auto/off` 也原样接受。
- `TargetsSchema` 的 `rows` 字段额外校验最多一条 `kind==='all'`（refine 挂在数组字段上，**不要**把 `TargetsSchema` 本身包成 effect，保留它的对象 shape 供 contract 测试读取）；`TargetRowSchema` 校验 `kind==='all'` 时 `id==='@all'`（空 id/别的 id 给明确 issue）。`rows` 默认仍 `[]`；已有 `TargetRowSchema.parse` 返回值形状不变（新行多一个允许的 kind）。
- **迁移**：不需要数据库迁移、不需要重写旧行；schema v2 不变。旧版本（≤0.10.1）遇到含 `kind='all'` 的 `targets` 行会把它当未知枚举，整个 targets 块回退默认（`rows=[]`）并记 warning；因此回退前应先停用/移除 `all` 行，回退期间不要重新保存目标块，旧库行不会删除，重新升级可恢复（与 WS18 行字段的回退注意同型）。新增行对旧配置完全惰性，默认解析结果不变。

建议的 schema 契约（实现可用等价的 Zod 写法，但语义必须一致）：

```ts
// 草案：先 strict object，再按 kind 填默认并校验；不要给所有 kind 直接改成 review。
const TargetRowInput = z
  .object({
    kind: z.enum(TARGET_KINDS),
    id: z.string().trim().min(1),
    label: z.string().trim().default(''),
    mentionOnly: z.boolean().default(true),
    replyMode: z.enum(REPLY_MODES).optional(),
    approvalMode: z.enum(APPROVAL_MODES).default('manual'),
    enabled: z.boolean().default(true),
  })
  .strict()
  .superRefine((row, ctx) => {
    if (row.kind === 'all' && row.id !== ALL_TARGET_ID)
      ctx.addIssue({ code: 'custom', path: ['id'], message: 'all target id must be @all' })
  })

export const TargetRowSchema = TargetRowInput.transform((row) => ({
  ...row,
  replyMode: row.replyMode ?? (row.kind === 'all' ? 'review' : 'auto'),
}))
// TargetsSchema 内：rows: z.array(TargetRowSchema).default([]).superRefine(至多一条 kind === 'all')
// 不要把 TargetsSchema 本身变成 ZodEffects：SettingsSchema 的 shapeOf 契约直接读取它的对象 shape。
```

> 注意：现有 `contract.spec.ts` 通过 `shapeOf(SettingsSchema)` 递归读对象形状；`TargetRowSchema` 变成带 transform 的 effect 不影响叶路径遍历（`targets.rows` 仍是数组叶子），`TargetsSchema` 必须仍是对象（把单例 refine 放在 `rows` 字段上而不是包住整个 `TargetsSchema`），实现须实跑该测试。`TargetRowSchema` 如被变换成非对象类型，任何 `.extend/.partial/.shape` 用法都要改为解析/组合输入 schema。

### 4.2 与“独立 settings 开关”方案的对比

| 维度       | `TargetKind='all'` 单例行（采用）                                 | 独立 `settings.allConversations.*` 开关（不采用）                                  |
| ---------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 字段       | 复用 `targets.rows[]` 全部字段；只增加一个 kind 允许值            | 需要复制 `enabled/replyMode/mentionOnly/approvalMode` 并另设归属，或让它们与行重复 |
| 目标界面   | 同一表格的添加/开关/策略列，工作区投影自动显示“按会话创建”        | 需要另一套表单/状态与解释“行策略还是全量开关生效”                                  |
| 策略优先级 | 在现有“按目标行解析”概念内扩展 `all` 作为最后回退                 | 解析函数要跨两处配置源并定义额外回退，风险更高                                     |
| 兼容       | 默认 rows 不含 `all`，旧行 schema 语义不变；旧宿主忽略/回退需写清 | 多一个未知 block/字段，旧宿主可能整块拒收                                          |

独立开关只有在“以后要求全量无目标行独立全局生效、不可被行概念描述”时才值得另立 owner；当前需求恰好要求沿用目标字段，所以不采用。

### 4.3 前端行为（目标页）

- `TARGET_KINDS` 驱动的类型下拉新增「全部会话 / All conversations」；发现目标类型仍只有群聊、单聊、@我（发现不是 `all` 的来源；`POST targets/discover {kind:'all'}` 在后端可返回空候选，与 `at-me` 一致，前端不提供该入口，避免误以为搜索能加全部会话）。
- 目标页新增明确的「添加全部会话 / Add all conversations」动作（在目标行编辑器操作区，和既有「添加目标行」并列）：仅当草稿中还没有 `kind='all'` 时可用；点击追加一行：

  ```ts
  { kind: 'all', id: ALL_TARGET_ID, label: '', mentionOnly: true, replyMode: 'review', approvalMode: 'manual', enabled: true }
  ```

  新增行与手动改 kind 的规则一致：**把任意行的类型改成 `all` 时自动把 id 设为 `@all` 并回落安全默认**（`mentionOnly=true`、`replyMode='review'`、`approvalMode='manual'`），清空原资源 id 避免拿旧群/联系人 id 当保留标记；从 `all` 改回其它 kind 时若 id 仍是 `@all` 则清空，等待用户填合法 id。label 对 `all` 只是目标行备注/设置展示，不用于会话标题；可留空。

- `all` 行的 ID 输入框只读/禁用并显示提示（固定标记、不参与订阅参数）；`mentionOnly` 开关对 `group` 与 `all` 可用（因为它只控制全量群流；单聊恒已定向），对 `at-me`/`dm` 仍禁用并说明原因；新增 `settings.rows.mentionOnly.all` 文案。`replyMode`/`approvalMode`/`enabled` 下拉与开关完全复用。
- `rowsFromValue` 白名单加 `'all'`；`toRows` 原样投影；保存每行仍显式带所有字段。`GET targets` 的 `supportedKinds`、`routeTargets`、`isTargetKind` 包含 `all`，但发现的 `EnumField` 选项保持 `['group','dm','at-me']`。`targets/validate` 可校验草稿中的 `all` 行；`all` 的 id 固定 `@all`（由前端规范化产生，后端 validate 只接受该保留形态，不把空 id 当 `all` 的合法草稿）。
- 工作区只读区块对 `all` 行显示「按会话创建」（`mode:'per-conversation'`，`path:null`）；没有「归档会话」按钮，若直接调用归档路由返回 `400 per_conversation_workspace`（复用现有错误码与文案，文案可补“全量目标”语义但错误码不变）。
- 新增/修改 locale：`targets.kind.all`、`settings.rows.addAll`、`settings.rows.idHint.all`、`settings.rows.mentionOnly.all`，以及必要的 `targets.subtitle`/`targets.workspace.hint`/`targets.empty` 提及“全部会话”；`zh.json` 与 `en.json` 必须同 key 同增。

## 5. 通道：双流拆分、归一化与健康聚合

### 5.1 物理订阅规格（草案）

```ts
// src/channel/targets.ts / types.ts（名称可微调，语义固定）
export type DeliveryKind = 'at-me' | 'group' | 'dm' // 永远不再是 'all'
export type SubscriptionStream = DeliveryKind | 'all-group' | 'all-dm'

export interface SubscriptionSpec {
  readonly key: string // 逻辑目标 Key + 流后缀；例如 'all:@all#group' / 'all:@all#dm'
  readonly target: DwsTarget // 逻辑目标（all 时 id='@all'）
  readonly stream: SubscriptionStream
  readonly messageKind: DeliveryKind // 该进程每条事件归一化后的具体 kind：all-group→group，all-dm→dm
  readonly eventKey: string
  readonly args: readonly string[]
}

export const ALL_EVENT_KEYS = {
  group: 'user_im_message_receive_group_all',
  dm: 'user_im_message_receive_o2o_all',
} as const

export function subscriptionSpecs(target: DwsTarget, settings: Settings): SubscriptionSpec[]
```

- 非 `all` 目标：`subscriptionSpecs` 返回一条，`stream`/`messageKind` 等于 `target.kind`，`key=targetKey(target)`（`group:cid`、`dm:userId`/`dm:open:...`、`at-me:<id>`），`args` 与现有 `consumeSpec` 逐字节相同（`--flatten -f ndjson --ttl <h>h`，按 kind 加 `--group`/`--user`/`--open-dingtalk-id`，再 `withProfile`）。`consumeSpec(target, settings)` 保留为单流兼容包装，内部委托 `subscriptionSpecs`；对 `all` 调用 `consumeSpec` 必须抛出 `ChannelError`（防调用方误只消费一条），supervisor/validate 一律走 `subscriptionSpecs`。
- `all` 目标：返回两条，各自己的 `args`：
  - `all-group`：`event consume user_im_message_receive_group_all --flatten -f ndjson --ttl <h>h [--profile p]`
  - `all-dm`：`event consume user_im_message_receive_o2o_all --flatten -f ndjson --ttl <h>h [--profile p]`
    两者都不带 `--group/--user/--open-dingtalk-id`；`target.id` 只用于 `targetKey` 与消息 `targetId`，不进入 argv。两者的 `--ttl` 仍来自同一个 `dws.eventTtlHours`，默认 24。
- `EVENT_KEYS` 保持普通三键；`ALL_EVENT_KEYS` 单独冻结，注释引用 `docs/009` 的协议证据等级（[D]/未活体验证）。改键属于协议变更，不属于设置变更。
- `DwsTarget` 仍只有 `kind/id/label?/mentionOnly/enabled`，不把 `stream` 塞进持久化目标或设置行；流属于单次订阅进程的内部规格。`TargetCandidate` 仍不产生 `all`。

### 5.2 Supervisor：物理运行时、逻辑健康

- 把现有 `TargetRuntime` 的 `target/key` 扩展为保存所属 `SubscriptionSpec`（或增加 `stream/messageKind/subscriptionKey` 字段）。`#runtimes` 的 map key 是 `spec.key`，因此 `all` 的两个子流有独立 runtime：各自 `DwsProcess`、`readyAt`、`subscribeId`、`failures`、`serverFailures/retryAfterMs`、`timer`、`pending`、`malformed`、sink promise 链。它们在同一个 `#running/#stopping` 生命周期下启动/停止。
- `start(targets, sink)` 入口仍接受逻辑 `DwsTarget[]` 并先 `dedupeTargets`；内部对每个目标调用 `subscriptionSpecs` 创建全部运行时（一个 `all` 两个进程）。`owner-unknown` 的 fail-closed 与 monitor disabled/paused 的既有前置判断不变。
- `#launch` 用 `spec.args` 而不是自己 `consumeSpec(runtime.target)`；日志把具体流名带上（如 `all-group`/`all-dm` 或 event key），不打印正文。`#handleReady` 只信该进程的单个 ready 行（`parseReadyLine` 不改）；`#handleServerError`/`#fail` 只作用于该子流，连续服务端拒绝三次的停止规则对每个子流独立生效，不会被另一子流 ready 重置或掩盖。
- `#handleLine` 调用 `normalizeEvent` 时传 `{ target: spec.target, ...(spec.target.kind==='all' ? { stream: spec.messageKind } : {}) }`；`#dispatch` 仍按物理 runtime 的 promise chain 串行化（每个子流内保持到达顺序；跨两个流的先后由各自到达顺序决定，不承诺全局排序）。同一逻辑目标一个子流失败/重启不能阻塞另一子流；`all` 会同时收到群与单聊两流，记录层按 `message_id` 去重。
- `stopTarget(idOrKey)`：先按 runtime key 精确匹配，否则停止**所有** `runtime.target.id===id` 的运行时（对 `all` 必须两个都停），保留健康记录；`stop()` 遍历全部运行时并清空；`whenReady` 仍要求所有运行时 ready。
- **对外 `health()` 不新增一条 wire 形状**：先按 `targetKey(spec.target)` 分组再把每个逻辑目标聚合为一个 `TargetHealth`（`targetId`、`kind`、`label?`）。这样目标页用现有 `health.get(row.id)` 只渲染一个徽标。
  - `state` 聚合优先级：任一子流 `orphaned` → `orphaned`；否则任一 `failed` → `failed`；否则任一 `starting` → `starting`；否则全部 `ready` → `ready`；否则 `stopped`。顶层 `ChannelHealth.state` 仍按现有逻辑从目标级状态汇总（全部 ready 才 ready，有失败/残留则 degraded）。
  - `restarts`/`pending`/`malformed` 为各子流求和；`subscribeId` 仅在单子流目标暴露（`all` 不暴露一个代表性 id，避免误导清理）；`readyAt` 仅在聚合状态为 `ready` 时取子流中最晚的 ready 时间；`lastError` 在单子流时原样保持现有文案，在 `all` 失败/残留时把失败子流的错误以稳定前缀（如 `group_all: ...`、`o2o_all: ...`）拼接（去重、已有长度上限）；正常/启动中的全部错误清空规则随 ready 事件逐子流维护。面板仍按原文显示 `lastError`（不翻译）。
  - 可选观测增强（`subscriptions[]` 每子流明细）**不放进第一版 wire 契约**；排障依靠 supervisor 日志中的流名/event_key 与 `GET channel` 的聚合错误前缀。若 lead 要求 UI 分开展示两流，再单列契约变更。
- 现有单流测试（at-me/group 的启动 args、ready、失败、停止、清理、健康）作为回归基线必须原样通过；新增 `all` 测试针对两个子进程的数量/参数/聚合/独立故障。

### 5.3 归一化：用事件类型识别流，保持消息 `kind` 具体

- `NormalizeContext` 增加可选 `stream?: 'group' | 'dm'`（仅 supervisor 对 `all` 目标传入）。`normalizeEvent` 读取 raw 的 `type` 字段（这是 flatten schema 的固定字段，不能与现有 `TYPE_FIELDS` 里的 `eventType`/`msgtype` 混淆）：若等于 `ALL_EVENT_KEYS.group` → 全量群流；等于 `ALL_EVENT_KEYS.dm` → 全量单聊流；否则对 `target.kind==='all'` 回退 `context.stream`。raw `type` 与 supervisor 的 `context.stream` 都有且不一致 → `skip:'malformed', detail:'stream-mismatch'`；两者都没有 → `skip:'malformed', detail:'unknown-stream'`。非 `all` 目标不解读 raw `type`，完全沿用原逻辑。
- 对 `all` 目标先算 `deliveryKind = groupStream ? 'group' : 'dm'`，后续所有依赖 kind 的归一化分支都用它而不是 `target.kind`：
  - `conversationType = declaredType ?? (deliveryKind === 'dm' ? 'direct' : 'group')`（若未来 payload 带 `conversationType`，仍先采用声明值，保持与现有普通事件一致）；
  - `conversationId = conversationField ?? (conversationType === 'direct' ? senderUserId : undefined)`；群缺 `conversation_id` 仍 malformed；
  - `addressed`：`at-me` 与 `dm`（包括全量单聊）恒 true；群（包括全量群）只看正文 `@<ownerNick>`/`@我` 文本，`ownerNick` 缺失恒 false；
  - `selfConversation` 仍仅 `target.kind==='dm' && target.id===ownerUserId`：**全量单聊流不继承自聊放行**；`all` 行即使启用了自聊所在单聊，主人自己的消息仍按 `self` 过滤（若需要自聊请用显式自聊 `dm` 行）。
  - 输出 `kind: deliveryKind`、`targetId: target.id`（`@all`）、`threadKey: deliveryKind==='dm' ? 'dm:'+senderUserId : 'group:'+conversationId`（与原规则一致），`sender` 保持原字段（`userId` 优先 staff id，否则 open id；`openDingTalkId` 若存在）；`title` 只在 raw 有标题时输出，**`all` 不拿 `target.label` 补标题**。普通目标的 `title = rawTitle ?? target.label` 不变。
- 全量流的实际 payload 目前只证明 schema 字段集合相同；其它类型（撤回/系统/媒体等）继续走现有跳过顺序；没有 `conversationType`/staff id/title 不判 malformed，由流种类补足。`sender_open_dingtalk_id` 可能成为 `sender.userId` 的兜底（原行为），`sender.openDingTalkId` 仍保留供 DM 显式行匹配。
- `message.kind`/`thread.kind` **绝不为 `'all'`**；`threadTarget`、发送、文件投递、计数、`threadKeyOf` 都不需要新分支。全量群消息发送仍用 `thread.kind==='group'` → `--chat-id <conversationId>`；全量单聊 `thread.kind==='dm'` → `peerUserId = open:<openId>`（仅 open id 时）走 `--open-dingtalk-id`，与既有单聊修复一致。

### 5.4 校验与发现

- `validateTarget`：调用 `subscriptionSpecs(target, settings)`；对每条 spec 构造 `[...spec.args, '--dry-run']` 调用一次。普通目标仍只有一次（错误文案不动）。`all` 两条都执行，全部 exit 0 且非认证失败才 `valid:true`；任一失败返回 `{valid:false,error}`，错误包含失败子流标识（例如 `group_all: ...`）与原有脱敏/截断规则。这样 UI「校验目标」对 `all` 真正证明两个 event_key/参数形状都被本机 CLI 接受，而不是只校验一条。
- `DingTalkChannelRuntime.validate` 对 `kind==='all'` 只接受/规范化 id 为 `ALL_TARGET_ID`（不把任意 id 带进 `all` 订阅/消息来源）；`DwsTarget` 构造仍传 `mentionOnly:true, enabled:true`（策略不在 validate）。`discover` 的 `all` 返回空数组（同 `at-me`），`TargetCandidate` 不产生 `all`；`isTargetKind`/`routeTargets`/`supportedKinds` 扩为四值后保持各处一致。

## 6. 策略：每消息来源、优先级与竞态

### 6.1 每消息来源进入查询

每消息已有且持久化的 `InboundMessage.targetId` 表示“哪条订阅/哪一行送来这条消息”（普通显式 `dm` 是配置行 id，普通群是群 target id，`at-me` 是 at-me 行 id，`all` 两种流都是 `@all`）。`Thread.targetId` 仍是“创建线程的行”，只作为**回退/绑定线索**。当前链路在 `toBrainMessage` 丢掉了 `message.targetId`，且 `gateReply` 只读 `thread.targetId`，必须补齐：

```ts
// src/brain/types.ts（草案）
export interface TargetLookup {
  /** 这条消息的归一化具体 kind（绝不传 'all'）。 */
  readonly messageKind: BrainMessageKind
  readonly threadKey: string
  /** 创建线程的目标行 id（thread.targetId）；旧调用方唯一必填的回退字段。 */
  readonly targetId: string
  /** 交付这条消息的目标行 id（message.targetId）；省略时等价于 targetId，保持旧测试调用兼容。 */
  readonly sourceTargetId?: string
  /** 是否直接点名助理（全量群的 @ 消息需要）。 */
  readonly addressed?: boolean
  /** 用于把显式 dm 行与这条消息的会话/发送者对上的标识。 */
  readonly sender?: { readonly userId: string; readonly openDingTalkId?: string }
}

export interface BrainMessage {
  // ...现有字段...
  /** 来自 InboundMessage.targetId；供 gateReply 构造 TargetLookup。 */
  readonly sourceTargetId?: string
  /** 发送者 open id（若有），供显式 open: 单聊行匹配；不进入提示词。 */
  readonly senderOpenDingTalkId?: string
}

export interface GateMessage {
  // ...现有字段...
  readonly sourceTargetId?: string
  readonly senderOpenDingTalkId?: string
}
```

- `toBrainMessage(message)` 映射 `sourceTargetId: message.targetId` 与可选 `senderOpenDingTalkId: message.sender.openDingTalkId`；classifier/reply 的提示词构造只读既有字段（`senderName/text/conversationType/addressed`），新增字段不得进入提示词或日志。
- `gateReply` 从 `message.sourceTargetId`、`message.addressed`、`message.senderId`/`senderOpenDingTalkId` 构造查询，`thread.targetId` 作为回退/creator；`approvalModeFor` 在捕获任务时用同一规则传值（建议抽出 app 层/纯函数的同一构造器，避免两处漏字段）。`findTargetRow` 的旧调用（只传三字段）语义保持，作为兼容契约。

### 6.2 解析顺序（`findTargetRow` 新算法，规范级）

记 `rows=settings.targets.rows`、`allRow = rows.find(r => r.kind === 'all')`、`allActive = allRow?.enabled === true`、`sourceTargetId = lookup.sourceTargetId ?? lookup.targetId`、`fromAll = sourceTargetId === ALL_TARGET_ID && lookup.messageKind !== 'at-me'`。`messageKind` 只可能是 `at-me/group/dm`。以下顺序一旦命中即返回，不因行 disabled 跳过（disabled 行返回后由闸门判 `target_disabled`，与现有行为一致）。

1. **`messageKind === 'at-me'`**：完全保持现有逻辑——先取第一条 `kind==='at-me'` 行；没有则继续按旧顺序找 `threadKey` 对应群行、再回退 `rows.find(r => r.id === lookup.targetId)`。不进入全量新分支，不改变既有 at-me 事件行为。
2. **群消息（`messageKind === 'group'`）**：
   - 设 `fullContext = allActive || fromAll`。
   - 若 `lookup.addressed === true && fullContext`：若存在第一条 `kind==='at-me'` 行，返回它（与 at-me 事件同一行；disabled 的 at-me 行也照选，随后闸门判 `target_disabled`）。
   - 否则/没有 at-me 行时：若存在 `kind==='group' && id===cid` 的行，返回它（显式群行优先）。
   - 若 `fromAll` 或 `allActive`：返回 `allRow`（可能是 disabled；若行已删除则 `undefined` → 上层 `target_missing`）。
   - 都不满足（未开启全量的显式来源旧路径）：回退 `rows.find(r => r.id === lookup.targetId)`（创建线程的行），与旧逻辑完全一致。
   - 解释：全量开启时，一条已定向的群消息无论先由 `all-group`、`at-me` 还是显式 `group` 进程送到，都统一取 at-me 行（解决三流竞态）；未定向消息取显式群行，否则 all 行。未开启/不存在 all 行时，显式群来源保持旧的“群行→创建行”顺序；`at-me` 来源先在步骤 1 取 at-me 行，完全不变。
3. **非群（`dm`）消息**：
   - 若 `allActive || fromAll || lookup.targetId === ALL_TARGET_ID`（线程由全量创建或全量正在生效）：
     a. 若 `lookup.targetId` 指向一条 `kind==='dm'` 的行（线程由显式单聊行创建，且不是 `@all`）：返回该行——保留显式先到/既有线程的绑定。
     b. 否则在 `rows` 中按设置顺序找第一条 `kind==='dm'` 且身份匹配的显式行：把行 id 去掉可选的 `open:` 前缀后，等于以下任一非空标识——`threadKey` 去掉 `dm:` 前缀的 peer、`lookup.sender.userId`、`lookup.sender.openDingTalkId`。例如 `open:abc` 与 `dm:abc`/发送者 open id `abc` 匹配；`user-123` 与 `dm:user-123`/发送者 userId `user-123` 匹配。只做精确相等，不模糊搜索、不越过 `open:`/userId 的证明去猜。
     c. 仍没有且 `allActive || fromAll`：返回 `allRow`（全量兜底）。
     d. 否则（仅 `targetId==='@all'` 但全量行已不存在且无显式匹配）：返回 `undefined` → `target_missing`。
   - 否则（全量未启用且线程不是全量创建）：保持旧逻辑 `rows.find(r => r.id === lookup.targetId)`。
   - 不看 `mentionOnly` 来“决定是否匹配显式 dm 行”；单聊恒已定向，`mentionOnly` 只影响群。
4. 旧调用方没传 `sourceTargetId` 时 `fromAll=false`；未开启全量时步骤 2/3 完全走旧顺序；只有开启/存在全量上下文时才启用新的全量规则。`approvalModeFor` 与 `gateReply` 完全共用此解析，所以任务裁决不会和回复闸门选不同行；捕获时解析并固化进 `decide` payload 的既有约束不变。

优先级速查（**全量生效时**）：

| 消息                                 | 规则                                                                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 全量群流 · 已 @                      | 启用的/存在的 `at-me` 行（存在即按它，包括 disabled 语义）→ 同会话显式 `group` 行 → `all` 行                                                     |
| 全量群流 · 未 @                      | 同会话显式 `group` 行 → `all` 行（默认 `mentionOnly`/全局要求 @ 使其不进入回复；`all` 行关闭仅 @ 且全局也关闭时可处理）                          |
| 全量单聊流                           | 绑定到线程的显式 `dm` 行 / 身份匹配的显式 `dm` 行 → `all` 行                                                                                     |
| 显式 `group`/`dm` 来源（全量生效时） | 同上对应的群/单聊规则；群 @ 在 `all` 开启时统一取 `at-me` 行，保证与全量流先到同策；未 @ 仍取显式群行/回退 `all`。全量未开启时逐字节保持旧逻辑。 |
| 显式 `at-me` 来源                    | 旧逻辑：`at-me` 行优先，再群行/创建行；不受影响。                                                                                                |

> **对现有逻辑唯一有意的“全量开启时”变化**：同时存在启用的 `at-me` 行与显式群行时，以前显式群订阅先送到的一条 @ 消息可能按群行处理；现在只要 `all` 行启用，任何来源的已定向群消息都统一按 `at-me` 行。这是“全量群 @ 与 at-me 一致”的必然要求，也是消除竞态所需；未启用 `all` 时既有测试与行为不变。若实现发现此变化不可接受，则只能放弃全量 @ 与 at-me 统一的竞态保证，需 lead 明示重新取舍。

### 6.3 竞态分析（同一 `message_id` 被多订阅同时投递）

- 去重规则保持 `Engine.receive`：第一条写入的消息/决定获胜，重复来源只返回已有 decision、不再分类、不再建 Task。不会双回复/双任务；问题只可能是“先到来源决定策略”。策略查询现在依赖每条消息自身来源 + `addressed`，而非只依赖 `thread.targetId`。
- **群普通消息**：`all-group` 先到（`kind=group, source=@all, addressed=false`）与显式群先到（`kind=group, source=group 行 id, addressed=false`）都解析到同一显式群行（存在且启用时）；无显式群行时 all 先到→all 行，显式流不可能无行存在。统一。
- **群 @ 消息**：`all-group` 先到（`addressed=true`）、`at-me` 先到（`kind=at-me`）、显式群先到（`kind=group, addressed=true`，且全量启用）都取第一条 `at-me` 行（存在时）；没有 `at-me` 行时三者都取显式群行→all 行（`at-me` 来源无行时是行被删除的过渡态，不属于正常并行订阅）。即使后续 `thread.targetId` 保持先到的行，解析不依赖它做这些分支。统一。
- **单聊**：若显式 `dm` 行是 `open:<id>` 形态，或在消息里能拿到对端 userId 且行 id 是 userId，或线程先由显式单聊创建，则全量先到/显式先到都返回该显式行；否则返回 `all` 行。**唯一残余不一致**：显式 `dm` 行用裸 `userId` 存储，而 flatten 事件只有 `sender_open_dingtalk_id`、无 staff id，且新线程的第一条消息先由全量单聊流送达（`thread.targetId=@all`、无历史绑定）。此时策略层没有把 open id 映射到 userId 的纯函数证据：显式行先到会因 creator 绑定拿显式策略；all 先到只能按未配置会话→all 行（review，安全默认）。不能用“只要有任何 dm 行就套用”来消除，因为那会把无关联系人的策略套到一个未被证明身份的会话上；要彻底消除需持久化对话↔行别名（例如在独立映射表中积累显式流观察到的 open↔userId，或改变发现时行身份），超出第一版不迁移的范围。第一版明确建议依赖显式单聊覆盖的主人使用 `open:<openDingTalkId>` 行；这是**需 lead 确认接受并写入已知限制**的点，不谎称已证明解决。
- **旧消息/旧线程**：旧表消息都有 `targetId`/`kind`，不含 `@all` 来源；未启用全量时走旧分支，行为不变。旧线程已存在的 `thread.targetId` 不再决定全量普通消息；仅 DM 仍把它当 creator 绑定的首选线索。旧通知/任务/审批/出站记录无需重写。全量行删除后的过渡态：已持久化的全量来源消息仍带 `@all`，会按显式覆盖→all 行缺失→`target_missing`（或 disabled→`target_disabled`）处理，不会误命中其他行。
- **线程标题**：`advanceThread` 只在来消息带非空 `title` 时更新；全量事件不补 synthetic title，所以全量流后到不会把显式目标命名的旧线程改成 `@全部`。同一会话的所有来源共享同一 `threadKey` 与工作区路径，不因先到来源不同而分裂目录。

### 6.4 分类前低成本闸门与任务/审批

- 现有 `classify` 先于 `gateReply`，且任务在分类时捕获；若全量群流照此处理，几乎所有未 @ 的群消息都会触发一次分类模型调用，甚至进入任务捕获/审批队列，直接违背“默认群只 @”并让成本随群活跃度爆炸。第一版**增加最小、只针对全量来源群消息的早停**：在 `classify` 已经完成 echo/监控开关等既有检查之后、调用 `model.forThread` 与 `classifyMessage` 之前，若 `message.kind==='group'`、来源是全量（`message.targetId===ALL_TARGET_ID`）且 `!message.addressed`：
  - 用 `findTargetRow`（传同样的每消息来源/`addressed`）解析目标行；若得到目标且 `target.mentionOnly || settings.reply.requireMentionInGroups` 为真，则直接 `engine.defer(decisionId, 'not_addressed')`，不调用分类模型、不创建任务/审批、不入队 research/compose；消息与线程已经由 `receive` 记录，决策保留为 `deferred` 证据（reason 复用既有稳定码 `not_addressed`，面板/审计文案无需新 reason）。
  - 目标行不存在时不提前跳过（按既有流程到 compose 得 `target_missing`）；不把 `replyMode='off'`、`target_disabled`、`sender_blocked` 等其它硬规则提前到分类前，避免改变既有“已进入分类的消息即使最终不回复也可形成待批准任务”的语义，也不让全量来源与显式来源在任务捕获上出现两套规则。显式群/单聊/`at-me` 来源完全不调用这个早停，逐字节保持原路径。
  - 纯逻辑放 `policy.ts`（例如 `shouldDeferAllGroupBeforeClassify(settings, lookup): boolean` 或返回 `'not_addressed'|undefined`），app 只负责在正确的模型调用前调用它；不把预算/数据库/设置读取散落到 effect 条件里。若后续希望 `replyMode='off'` 也不调模型，那是另一个会改变任务捕获语义的决策，不在本次默认行为内。
- 分类后任务路径：`engine.classify(...intent:'task')` 才创建 `awaiting-approval` Task+Approval；随后 `approvalModeFor` 用**同一**每消息解析（含来源、`addressed`、发送者）选行，选到 `all` 默认 `manual`、`at-me`/显式行各自现策略。全量单聊未命中显式行时按 all 行 `approvalMode`（默认 `manual`），所以每条单聊垃圾/闲聊虽会耗一次分类调用并可能生成待批准任务，但不会自动执行；主人可对 all 行显式设置 `auto-reject` 控制堆积（面板警示沿用）。全量群只有通过 @ 准入的消息才可能捕获任务。`auto-approve` 仍是显式选择，存在模型误判即自动执行的风险，不应成为默认；文档/CHANGELOG 的安全段需说明全量模式的暴露面与成本。

## 7. 工作区与展示标题

### 7.1 路径：完全复用现有 threadKey 派生

- `WorkspaceService.targetThreadKey({kind:'all', id:'@all'}) === undefined`：全量目标没有单一目录，`targetWorkspace` 返回 `{path:null, title: perConversationWorkspaceTitle(label), mode:'per-conversation'}`；`provisionTargets` 跳过它（`skipped`），不会在启用时预建一个聚合根目录。
- 全量消息的 `threadKey` 由归一化按具体会话计算：群 `group:<conversationId>`、单聊 `dm:<senderUserId>`（只有 open id 时裸 open id；与既有单聊规则一致）。`conversationWorkspace(root, threadKey)` 的前 16 位 SHA-256 目录名对全量/显式同一会话完全相同，因此所有入口天然汇合：
  - 回复器 `SessionModelPool` → `ConversationSessions.prepareReply` → `WorkspaceService.resolveThreadWorkspace(threadKey, thread.title)` → `/root/conversation-<digest>`；首条消息惰性创建并注册。
  - 任务执行器 `DshTaskExecutor` 的 `workspaceFor` → `Runtime.taskWorkspace(task)` → 同一个 `resolveThreadWorkspace(task.threadKey, …)`；HTTP 批准/重试的默认目录与自动批准 `TaskEffectDeps.workspaceFor` 走同一对象（已核实 runtime 注入）。同一 `threadKey` 的回复器会话、任何任务、批准后派工与投递都指向同目录。
  - `SessionArchiveService` 通过 `targetThreadKey(row)` 拒绝没有单一工作区的目标：`all` 返回 `400 per_conversation_workspace`；不需要给 aggregate 增加归档语义。全量创建的会话仍可在 DSH 或按会话/显式目标归档的既有方式处理（不新增接口）。
- **不需要也不应新增**任何按 all 的目标目录、路径别名、session-id 规则、布局版本或迁移；不改 `ConversationSessions`、执行器/`SessionArchiveService`。`WORKSPACE_LAYOUT_VERSION` 仍 `v2`，旧目录不移动。

### 7.2 标题：不把 `all` 行名称或“全部会话”贴给每个群

问题：全量群 flatten 没有群名；现有 `normalize` 回退 `target.label`、`Runtime.taskWorkspace` 又优先拿创建线程行的 `label` 覆盖线程标题，导致开启全量后所有群线程/工作区都叫“全部会话”或行备注，列表中不可区分。第一版采用与 `@我` 同型的通用标题 + digest 规则，且让全量来源保留具体会话信息：

1. `normalize` 对 `all` 不把 `target.label` 当标题：有 raw 标题才输出 `message.title`，否则不输出 `title`。
2. `core/engine.newThread` 的既有回退只对“群且 `message.targetId===ALL_TARGET_ID`”的小分支改为 `ALL_CONVERSATION_TITLE`（`@全部`）；显式群仍回退 `message.targetId`（既有行为），单聊仍回退 `sender.nick`（全量单聊因此以对方昵称显示）。
3. `executor/workspace.conversationWorkspaceTitle(title, threadKey)` 的通用前缀从仅 `@我` 扩为 `@我` 或 `@全部`：返回 `钉钉 · @全部 · <threadHash 前 8 位>`（空标题仍只打 digest；命名群 `AI 工程师群` 仍 `钉钉 · AI 工程师群` 不加后缀）。这不改变路径，仅让未命名全量群或通用占位标题在工作区列表里可区分。`all` 线程后续若经显式群流收到带真实标题/显式 label 的消息，`advanceThread` 可把标题更新为真实名称（既有更新规则），路径不变；全量来源自身从不写入 synthetic `title` 到消息，因此不会反向覆盖已有具体标题。
4. `Runtime.taskWorkspace(task)`：解析行 label 时，如果 `row.kind==='all'` 就把 `label` 视为空（仅行备注，不当会话名），改用 `thread.title.trim()`（通用 `@全部` / 单聊对方昵称 / 后续真实标题），仍为空才用 `task.threadKey` 兜底；其它 kind 保持原优先级不变。回复器用 `thread.title`，任务也用它，因此全量线程的回复器与任务工作区标题一致；会话列表 `thread.title` 对全量群显示 `@全部`（不再用行 label），单聊显示昵称。若未来需要把真实群名解析并持久化，是独立的标题补全工作流，不放进第一版。

验收测试必须覆盖：`targetThreadKey(all)` 为 undefined；两个不同全量群（无 raw 标题）路径不同且标题分别含不同 digest、不是行 label；同一群全量先到/显式行后到路径相同、任务标题不被行 label 覆盖；不同单聊对端路径不同；`targetWorkspace(all)` 为 per-conversation；`archiveTarget` 对 all 拒绝。

## 8. 开关语义、生命周期与 TTL

- **添加/开启**：在目标页草稿加行并保存 `PUT settings/targets` → 设置 revision/历史正常写入 → `Runtime.onSettingsChange('targets')` 重新预建显式目标（all 被跳过）并 500 ms 防抖重开通道 → supervisor 按新设置启动两个全量订阅（以及其它启用目标）；`health` 在目标页以 all 行 id 聚合显示。未添加/关闭时 `targetsFromSettings` 根本不产生 all 订阅，旧行为完全不变。
- **关闭/删除**：`enabled=false` 或删除行后同样触发 reconcile，新 supervisor 不包含该逻辑目标；旧 supervisor `stop()` 关闭 stdin/按既有宽限等待、必要时 `SIGTERM` 与 best-effort `event stop <subscribe_id>`，不强行 `SIGKILL`。**只停订阅，不删**任何数据库行、KV、会话文件、工作区目录、DSH 注册表、历史任务/草稿/待批准审批；已排队 effect 仍按各自目标策略继续（行 disabled 时后续 compose/approval 解析可得到 `target_disabled`，已批准任务/工作区不回收）。目标页不显示运行中徽标，工作区区块仍按会话惰性说明（如果 `targetsApi` 保留行）。重新开启走正常启动重新订阅。
- **TTL / 重连 / 重复投递**：`--ttl` 沿用 `dws.eventTtlHours`（默认 24，范围 1–720）；dws 在断线重连后只补收该有界窗口，具体是否重放及边界未活体验证。`Engine.receive` 的 `message_id` 去重防止已记录消息重复生成 decision；同一 message 重复到达不重复消费/建任务。**第一版不记录开启时间水位、不按 `receivedAt > enabledAt` 过滤**：关闭期间到重新开启前、仍在 TTL 窗口内且插件从未记录过的新消息，重新开启后可能被补收并处理（受当前策略约束，例如未 @ 群消息不入模型、单聊仍 review 草稿、任务默认人工批准）。这是保守可解释的既有订阅语义；风险与操作建议写进文档：“首次/重新开启前先确认 `dryRun`、回复模式、审批模式与测试目标，避免把补收误当当前新消息”。后续若要严格只处理开启之后，需新增持久水位设置/KV 并定义时间源与回放过滤，另立契约，不塞进本版。
- **重启/崩溃**：持久化 `messages`/`decisions`/`tasks` 继续由 `Engine.receive` 去重；`queued` 分类恢复逻辑与既有 outbox resume 不变。supervisor 的进程内 `health` 状态启动后从 starting 重新开始，符合既有实现，不持久化。

## 9. 逐文件改动清单（供实现分工，当前均未改）

### 9.1 后端/共享契约（切片 A）

| 文件                                                                    | 改动与目的                                                                                                                        | 主要验证                                                                                                                                    |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/limits.ts`                                                  | `TargetKind`/`TARGET_KINDS` 加 `all`；导出 `ALL_TARGET_ID`、`ALL_CONVERSATION_TITLE`。                                            | `tests/settings.spec.ts`、`tests/channel-targets.spec.ts`、`tests/client-i18n.spec.ts`、`tests/contract.spec.ts`                            |
| `src/shared/settings.ts`                                                | `TargetRowSchema` 分 kind 默认 `replyMode`、校验 all 固定 id；`TargetsSchema` 至多一条 all；旧行默认不变。                        | `tests/settings.spec.ts`：旧行缺 `replyMode`→auto、all 缺省→review、显式 auto 保留、错误 id/重复 all 拒绝、snapshot 不变                    |
| `src/channel/types.ts`                                                  | 新 `SubscriptionSpec`/`SubscriptionStream`（内部类型）；`NormalizeContext.stream?: 'group'\|'dm'`；`DwsTarget` 字段不变。         | typecheck                                                                                                                                   |
| `src/channel/targets.ts`                                                | `ALL_EVENT_KEYS`、`subscriptionSpecs`、`consumeSpec` 单流兼容包装、`dedupeTargets` 对 all 单例、键名/日志约定。                   | `tests/channel-targets.spec.ts`：两 spec 精确 args/ttl/profile、无目标参数、dedupe、普通 args 回归                                          |
| `src/channel/validate.ts`                                               | 遍历 `subscriptionSpecs` 各 dry-run，两条全过才 valid；错误标识子流；普通错误不变。                                               | `tests/channel-targets.spec.ts` / `channel-discover-auth.spec.ts` / `channel-ttl.spec.ts`                                                   |
| `src/channel/normalize.ts`                                              | raw `type`/context.stream 识别全量流、冲突/未知 malformed；全量 kind/conversationType/addressed/自聊例外/标题规则；普通路径回归。 | `tests/channel-normalize.spec.ts` 新增全量群/单聊矩阵；普通既有用例全过                                                                     |
| `src/channel/supervisor.ts`                                             | 按 spec 展开 runtime；进程 key/参数/日志带流；独立故障与重启；`stopTarget` 全停；逻辑健康聚合。                                   | `tests/channel-supervisor.spec.ts`/`channel-facade.spec.ts`：两子进程、ready/失败/停止/清理/health；旧单流回归；`parseReadyLine` 原测试不变 |
| `src/app/dingtalk-channel.ts`、`src/app/channel-runtime.ts`（类型若需） | `discover` 对 all 返回空；`validate` 对 all 只接受 `@all` 并走双 dry-run；不新增 channel 启动方法。                               | `tests/channel-facade.spec.ts`、`tests/api-routes.spec.ts`                                                                                  |

### 9.2 策略与 app/工作区（切片 B）

| 文件                                                 | 改动与目的                                                                                                                                        | 主要验证                                                                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/brain/types.ts`、`src/brain/policy.ts`          | `TargetLookup` 扩展字段；全量优先级；`gateReply` 传每消息字段；`approvalModeFor` 同源；分类前全量群 @ 准入纯辅助；旧调用兼容。                    | 扩充 `tests/brain-policy.spec.ts`，新增全量优先级/竞态/默认模式/审批解析用例；旧用例不改期望                                                                |
| `src/app/thread-state.ts`                            | `toBrainMessage` 透传 `sourceTargetId`/`senderOpenDingTalkId`；不泄漏进提示词；`threadTarget` 等原样。                                            | `tests/thread-state.spec.ts`、`tests/brain-*.spec.ts`                                                                                                       |
| `src/app/effects-chat.ts`                            | `classify` 模型前全量群未定向早停（仅用纯辅助）；`compose`/任务捕获传每消息来源与发送者给 `findTargetRow`/`approvalModeFor`；其余 effect 流不变。 | `tests/pipeline-chat.spec.ts`、`tests/pipeline-task.spec.ts`：模型未调用、无任务/审批、消息/线程仍记录；@ 正常；单聊 review 草稿；显式路径分类/任务语义不变 |
| `src/app/workspaces.ts`、`src/executor/workspace.ts` | `targetThreadKey` 将 all 视作全局；`conversationWorkspaceTitle` 对 `@全部` 加 digest；不改 hash/根/预建行为。                                     | `tests/workspaces.spec.ts`、`tests/session-archive.spec.ts`、`tests/session-recovery.spec.ts`、`tests/rate-counters.spec.ts`                                |
| `src/core/engine.ts`                                 | 仅 `newThread` 群无标题回退：`targetId===ALL_TARGET_ID` 时用 `@全部`；`advanceThread`/去重/状态机不变。                                           | `tests/core-engine.spec.ts`、`tests/core-invariants.spec.ts`、`tests/pipeline-chat.spec.ts`                                                                 |
| `src/app/runtime.ts`                                 | `taskWorkspace` 对 `kind==='all'` 的行 label 不作为标题；其它行优先级/解析器不变。                                                                | `tests/pipeline-task.spec.ts` 的同一会话工作区断言、`tests/workspaces.spec.ts`；可加 runtime 定向用例                                                       |

### 9.3 前端/API/locale（切片 C）

| 文件                                                       | 改动与目的                                                                                                                                                                                                                       | 主要验证                                                                                                        |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `src/client/fields.tsx`                                    | `TargetRowValue` 已用 `TargetKind` 自动扩展；kind 下拉用 `TARGET_KINDS`；添加全部会话按钮与单例 guard；切 kind 的 id/安全默认规则；all 行 id 只读与 hint；`mentionOnly` 对 group/all 可用并新提示；`MENTION_ONLY_HINTS` 加 all。 | `tests/client-targets.spec.tsx` 新增添加/切 kind/只读/默认策略/保存体；旧用例                                   |
| `src/client/pages/targets.tsx`                             | `rowsFromValue` 接受 all；发现选项仍 group/dm/at-me 且不添加 all 候选（除非专门手动按钮）；说明文案；校验/工作区/健康沿用投影。                                                                                                  | 同上；`tests/client-i18n.spec.ts` 更新 kind 列表含 all                                                          |
| `src/shared/api.ts`、`src/app/views.ts`、`src/app/http.ts` | 路由 kind 列表/错误文案扩为四值，`routeTargets` 尽量直接引用共享 `TARGET_KINDS` 避免再漂移；API 路由数不变；`targetsView.supportedKinds` 四值。                                                                                  | `tests/api-routes.spec.ts` 更新 `supportedKinds`、valid/invalid kind 文案；`tests/contract.spec.ts` 路由数仍 24 |
| `locale/zh.json`、`locale/en.json`                         | 同 key 增 `targets.kind.all`、`settings.rows.addAll`、`settings.rows.idHint.all`、`settings.rows.mentionOnly.all` 及必要说明；不改已有 key 语义；中英锁步。                                                                      | `tests/client-i18n.spec.ts`、`tests/contract.spec.ts`、`tests/display-name.spec.ts`                             |

### 9.4 测试与文档/版本（切片 D，可与实现并行起草但最后统一验证）

| 文件                                                                                                                                                                                                                                                      | 改动与目的                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/api-routes.spec.ts`、`tests/client-harness.tsx`、`tests/channel-*.spec.ts`、`tests/fixtures/*`（必要时只扩 fake 用法，不改生产接口）                                                                                                               | `supportedKinds` 四值、路由/健康/规范化/supervisor/策略/流水线断言；保留旧用例作为回归。                                                                                                                                                                                                                               |
| `tests/client-targets.spec.tsx`、`tests/client-i18n.spec.ts`、`tests/workspaces.spec.ts`、`tests/thread-state.spec.ts`、`tests/pipeline-chat.spec.ts`、`tests/pipeline-task.spec.ts`、`tests/core-engine.spec.ts`、新增/扩展 `tests/brain-policy.spec.ts` | 覆盖 §11 测试矩阵；不改测试来掩盖旧行为回归。                                                                                                                                                                                                                                                                          |
| `README.md`                                                                                                                                                                                                                                               | 功能表/当前版本（实现版本提交时 `0.11.0`）、架构说明、首次配置与目标页使用（如何添加/关闭全部会话、默认群只 @/单聊 review/人工批准、建议使用 `open:` 单聊行覆盖）、排障与安全隐私（全量会记录更多消息并可能产生草稿/待批准任务、TTL 补收）、验证与状态/文档索引。                                                      |
| `docs/001-domain.md`、`docs/002-authorization.md`                                                                                                                                                                                                         | 目标/会话模型允许 all 逻辑目标但消息/线程仍具体类型；授权判定表新增全量来源、单聊/群优先级、`not_addressed` 分类前早停、任务捕获/审批同源、默认 review 的含义与代价、自聊例外不扩到 all。                                                                                                                              |
| `docs/005-panel.md`                                                                                                                                                                                                                                       | 目标页添加全部会话、行控件、按会话工作区、只读/禁用规则、默认策略与新文案、健康列聚合说明。                                                                                                                                                                                                                            |
| `docs/007-architecture.md`                                                                                                                                                                                                                                | 通道逻辑目标/物理订阅拆分、supervisor 聚合健康、归一化流、策略每消息来源、工作区复用与标题规则、新版状态与测试索引。                                                                                                                                                                                                   |
| `docs/009-dws-protocol.md`                                                                                                                                                                                                                                | 新增两个 all event_key 及各自 flatten schema（`type`、无 staff id/conversationType/title、rule_type=all）、两条独立命令/就绪/停止/TTL/失败语义、`subscriptionSpecs`；证据等级：catalog/schema/dry-run 已由任务方本机 dws 1.0.71 验证，但**真实订阅/消息/字段值/权限/回放未验证**；更新未验证清单。不要写成已真机验证。 |
| `docs/011-settings-contract.md`、`scripts/generate-settings-docs.mjs`                                                                                                                                                                                     | 更新生成器的状态说明/结构补充：`kind` 加 `all`、`@all` 单例固定 id、默认 `review`（仅 all 缺省）与 `mentionOnly` 对 all 群流生效；执行 `pnpm docs:settings` 重新生成，提交生成结果；叶子字段仍 **64 / 11**、API 仍 **24**。                                                                                            |
| `docs/006-deployment.md`、`docs/012-release.md`、`docs/013-security.md`、`docs/PROGRESS.md`、`docs/compatibility.md`（按仓库发布惯例）、`CHANGELOG.md`                                                                                                    | 版本/回退注意（≤0.10.1 不认识 all 行会回退 targets 默认，回退前停用行、勿重存）、全量暴露面/成本/审批风险、TTL 补收建议、验证记录（只记录实际跑过的）、WS22 设计/实施/验收索引；CHANGELOG 写 Added/Changed/Migration/Known limitations，明确未活体验证。                                                               |
| `package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs`、`tests/contract.spec.ts`（版本断言/若需）                                                                                                                           | 实现收口时建议升 **`0.11.0`**（v0.10.1 修 bug → 新功能按仓库 semver minor；`private:true`、不改变 `engines`/`dsh.compatibility`/依赖/`files`）。`npm pack` 仍 16 artifacts（docs 不打包）。                                                                                                                            |

> 具体测试文件是否拆新 spec 可由实现者决定；上表给出最小归属。不要修改 `docs/test-reports/` 历史报告去重写旧结论；若本轮做测试/真机记录，应新增对应 WS22 报告并把“未活体验证”如实写入。

## 10. 分步实施任务（后端 → 前端 → 测试 → 文档/版本）

TDD Route：`off`（本任务未要求 strict/auto TDD；按现有仓库风格先实现再以单元/组件/契约回归验证，不强制 RED/GREEN 流程）。职责默认内联或由 lead 分配子智能体；每个切片独立 commit，改完经 lead 审核再合。不要在一个提交里混入未审文档/版本与不相关重构。

### 任务 A：共享契约 + 通道双流（后端基础）

- **范围**：`src/shared/limits.ts`、`src/shared/settings.ts`；`src/channel/{types,targets,validate,normalize,supervisor,index}.ts`、`src/app/dingtalk-channel.ts`（及若需要的 `channel-runtime.ts` 类型）；新增/更新对应 channel/settings 测试（或按 commit 拆分测试）。
- **步骤/验收**：先完成 A1 共享枚举/行 schema 及 tests（旧 defaults 快照零 diff 或仅预期测试）；A2 `subscriptionSpecs`/validate（普通 args 完全回归、all 两键两条 dry-run、两个独立进程 spawn/ready/stop/health 聚合、dedupe）；A3 normalize 全量群/单聊矩阵与普通回归；A4 facade discover/validate 与非 all 路径回归。
- **最小命令**：`pnpm exec vitest run tests/settings.spec.ts tests/channel-targets.spec.ts tests/channel-normalize.spec.ts tests/channel-supervisor.spec.ts tests/channel-facade.spec.ts tests/channel-discover-auth.spec.ts tests/channel-ttl.spec.ts tests/channel-process.spec.ts`、`pnpm typecheck`。
- **完成证据**：保存两条独立订阅就绪/聚合失败场景的 fake 证据；`parseReadyLine` 原测试未改；无 DB/模型/发送改动。

### 任务 B：每消息策略、分类前 @ 准入与工作区标题（后端行为）

- **范围**：`src/brain/types.ts`、`src/brain/policy.ts`、`src/app/thread-state.ts`、`src/app/effects-chat.ts`、`src/app/workspaces.ts`、`src/app/runtime.ts`、`src/core/engine.ts`（仅通用群标题回退）、`src/executor/workspace.ts`；对应 tests（可新增 policy/all-conversation 集成 spec）。
- **步骤/验收**：B1 lookup/来源字段透传与优先级 + 旧 `findTargetRow` 兼容测试；B2 gate/approval 同源、默认 review/mentionOnly/off/auto 矩阵、竞态用例（群三流、open:/userId 可匹配 dm、显式先到 creator、残余限制文档记录但不要写伪解决）；B3 classify 前仅全量群未定向早停（模型 spy 零调用、消息/decision 仍落库、无任务/审批；单聊与显式路径照常）；B4 workspace targetThreadKey all undefined、标题 digest、taskWorkspace 忽略 all label、归档拒绝；B5 全量先到/显式后到同 threadKey 同路径、同一会话回复器/任务/HTTP 批准目录用例（复用现有 runtime/pipeline harness）。
- **最小命令**：`pnpm exec vitest run tests/brain-policy.spec.ts tests/thread-state.spec.ts tests/pipeline-chat.spec.ts tests/pipeline-task.spec.ts tests/workspaces.spec.ts tests/core-engine.spec.ts tests/session-archive.spec.ts tests/session-recovery.spec.ts`、`pnpm typecheck`。
- **完成证据**：策略解析/早停/工作区目录与标题的测试输出；未改 `threadTarget`/Outbox/执行器/会话恢复逻辑。

### 任务 C：目标页/前端与 API 路由（前端）

- **范围**：`src/client/fields.tsx`、`src/client/pages/targets.tsx`、`src/shared/models.ts`（若注释/类型需要）、`src/shared/api.ts`、`src/app/views.ts`、`src/app/http.ts`（kind 校验/文案）、`locale/{zh,en}.json`；`tests/client-targets.spec.tsx`、`tests/client-i18n.spec.ts`、`tests/client-harness.tsx`、`tests/api-routes.spec.ts`。
- **步骤/验收**：C1 locale 同增与 `targets.kind.all`；C2 添加全部会话按钮单例、kind 切换规范 id 与默认 `review/manual/mentionOnly=true`、ID 只读、`mentionOnly` 可编辑；`rowsFromValue`/保存体；C3 校验请求包含 all 行、健康/工作区/归档按钮行为；C4 `supportedKinds`/routeTargets/http discover/validate 四 kind 更新与旧路由测试更新。
- **最小命令**：`pnpm exec vitest run tests/client-targets.spec.tsx tests/client-i18n.spec.ts tests/api-routes.spec.ts tests/contract.spec.ts tests/settings.spec.ts`、`pnpm typecheck`。
- **完成证据**：组件测试中真实交互保存体含 `{kind:'all',id:'@all',replyMode:'review',mentionOnly:true,approvalMode:'manual',enabled:true}`；路由仍 24、字段仍 64/11。

### 任务 D：全量回归、文档/版本与交付（文档）

- **范围**：上表文档、CHANGELOG、README、`docs/007/009/011/…`、生成器；版本三处 `0.11.0`（`package.json`、`PLUGIN_VERSION`、`check-pack` 断言；如 contract 依赖自动同步）；`pnpm docs:settings` 生成并提交；如有需要更新测试快照但需说明原因（默认快照应不变）。
- **步骤**：D1 跑聚焦 + 全量门禁；D2 更新文档与 CHANGELOG，写清默认策略、唯一有意变化、残余单聊竞态、未活体验证；D3 版本/生成器/重生成；D4 最后在干净工作树复跑 §11 命令并记录真实结果/差异；D5 完成实现报告，lead 独立 review/合并 main（不自行合并）。
- **版本/发布口径**：建议 `0.11.0` 新功能 minor；`private:true`，不发布 npm、不自行打远程 tag；tag/合并坐标由 lead 完成后再回填。schema 仍 2、无迁移，设置 64/11、API 24、面板仍 8 页签、pack 16 artifacts；`engines.dsh`/`dsh.compatibility`/依赖不变（除非实现中发现 DSH 新要求，另行说明，不夹带）。

## 11. 验收标准、测试矩阵与验证命令

### 11.1 验收标准（实现完成的 Definition of Done）

1. 目标页可添加并保存 `all` 行，可开启/关闭/删除（保存生效）；已有显式行/`at-me` 行的既有行为不因升级自动改变；未添加 all 行时不启动任何全量订阅、默认设置/旧快照不变。
2. `all` 行启用时，`subscriptionSpecs` 产生两条各自单 event_key 的 `dws event consume`，supervisor 为它们维护独立进程与单订阅 ready/停止/清理，`GET channel`/目标页聚合显示一个逻辑目标；关闭后不再有这两个订阅，历史数据/工作区/任务仍在。
3. 全量群事件归一化为 `kind='group'`、`conversationType='group'`、`threadKey='group:<cid>'`、`targetId='@all'`，全量单聊为 `kind='dm'`、`conversationType='direct'`、`threadKey='dm:<peer>'`、`targetId='@all'`；`threadTarget`/发送/工作区不需要 `all` 分支；自消息/广播/媒体/空正文/撤回等跳过规则不退化，自聊例外不扩到 all。
4. 策略优先级满足 §6.2 表，旧三 kind 且未开启 all 的所有既有 `brain-policy` / `pipeline` 用例原样通过；开启 all 时全量群普通消息取显式群行否则 all，全量群 @ 取 at-me 行（存在时）否则显式群行否则 all，全量单聊取匹配/绑定的显式 dm 行否则 all；`gateReply` 与 `approvalModeFor` 选行一致；显式 dm 的残余竞态有文档与测试/限制声明，不声称已无证明解决。
5. 默认新 all 行 `replyMode='review'`、`mentionOnly=true`、`approvalMode='manual'`、`enabled=true`（缺省字段的 schema 与 UI 都成立）；显式 `auto/off/auto-approve/auto-reject` 可改并按行生效；群普通未定向消息在分类前以 `not_addressed` defer，不花模型调用、不建任务/审批；单聊默认 review 草稿；已进入分类的任务默认停在待人工批准，只有行显式自动模式才自动裁决（沿用既有 decide 路径/幂等/审计）。
6. 同一会话任意来源的消息/回复器/任务/HTTP 批准/投递解析到同一 `threadKey` 路径；不同 threadKey 路径不同；全量群无标题时线程通用标题为 `@全部`、工作区标题带 digest、`taskWorkspace` 不使用 all 行 label，不发生全部同名；所有旧 hash 路径不变。
7. 去重：同一 `message_id` 经 all 与显式/at-me 重复到达只处理一次，不双写任务/回复；群流竞态下策略一致；显式旧消息/旧线程兼容；TTL 重连/重开只靠 `message_id` 去重、无新水位机制的语义写明。
8. 契约：`state.db` schema 仍 2 且无新表/迁移；settings 仍 64 字段 / 11 block（`rows` 仍是数组叶子）；管理 API 仍 24 条，只有 `supportedKinds`/接受 kind 的枚举与文案变化；面板仍 8 页签；`npm pack` 仍 16 artifacts；中英 locale key 集合完全一致且非空；`docs/011` 重新生成零 diff；无新增依赖；`cordis.patch.yml` 未改。
9. 全量门禁实际通过并如实记录结果；文档明确 **dws catalog/schema/dry-run 只是协议形状证据，真实账号的 all 订阅/消息/停止/TTL 未活体验证**，以及成本/审批/隐私/TTL 补收/单聊残余竞态限制。

### 11.2 测试矩阵（实现须覆盖，非仅列文件名）

| 层级             | 必须钉住的行为                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 契约/设置        | `TARGET_KINDS` 四值；旧行缺 `replyMode`→auto；all 行缺 `replyMode`→review、显式 `auto` 保留；all 缺省 `mentionOnly=true/approvalMode=manual/enabled=true`；all 固定 id `@all`（错/空拒绝）；两条 all 拒绝；旧 `SETTINGS_DEFAULTS` 快照与 `SettingsSchema.parse({})` 不变；`docs:settings` 字段数不变；contract 路由/版本/分层不变量。                                                                                                                                                                                                |
| 通道订阅         | 普通 3 kind 的 `consumeSpec`/`subscriptionSpecs` 的 args/ttl/profile 完全回归；all 两 spec event key 正确、无目标 flag、有 `--flatten -f ndjson --ttl <h>h` 与 profile；`dedupeTargets` 只留第一条启用 all，disabled 不出现；`validateTarget` 两条均 dry-run、逐一失败报错、普通仍一次；facade `start` 实际 spawn 两子进程（fake 记录 argv/ready/subscribe id）、health 聚合 ready/failed/orphaned 状态与 restarts/pending/error 前缀、单流失败不重启另一流、`stopTarget('@all')` 两进程都收尾、`stop()` 全收敛。                    |
| 归一化           | 全量群：kind group、conversationType group（即使 target.kind all）、threadKey group:cid、targetId @all、addressed ownerNick/@我 true / 其它 false、无 ownerNick false、广播默认 skip、self 过滤；全量单聊：kind dm、direct、dm:<userId或open>、addressed true、非 self 的对方消息不因 all 被当自聊、owner 发送仍 self 过滤；raw `type` 区分两流、缺 type 用 stream fallback、冲突/未知 malformed、普通目标忽略 type 回归；title 不用 all label、raw title 仍在时采用；普通 group/dm/at-me/自聊/广播/媒体/空正文/时间/mentions 回归。 |
| 策略             | 旧 `findTargetRow`/`gateReply`/`approvalModeFor` 用例不改期望；all-group ordinary → 显式 group 行否则 all；全量群 @ → at-me 行（含 disabled 返回后 target_disabled）否则 group 行否则 all；all-dm → open:/userId 匹配显式行、creator 绑定显式行否则 all；显式群先到 @ + all 启用 → at-me 行（新竞态用例）；all 关闭时显式旧优先级回归；显式 `all` replyMode auto/review/off、mentionOnly 与全局或关系、approvalMode 三值影响；`gateReply` 与 `approvalModeFor` 同源。                                                                |
| 流水线/任务/早停 | 全量群未 @：消息/线程/decision 落库且 `deferred/not_addressed`，模型调用 0，无 Task/Approval；全量群 @：模型调用 1，按 at-me/显式/all 行策略；全量单聊：默认 review 草稿（`draft` 存在且不入 Outbound auto send），显式行 auto 时按 auto；分类任务：默认 awaiting-approval 且 Approval `pending/decidedBy=null`，all 行显式 auto-approve/auto-reject 走既有 `decide` 路径；显式群/单聊/at-me 未 @ 等旧路径分类行为不变；同 message_id 两来源重复只一次 classify/receive 无新 decision。                                              |
| 工作区/标题      | `targetThreadKey(all)=undefined`；`targetWorkspace(all)` per-conversation/path null；`provisionTargets` 不建 all 根；`archiveTarget('@all')` 抛 per_conversation_workspace；两不同全量群无标题路径不同+标题各含不同 digest（不是行 label）；同一群 all/显式路径相同；单聊对端不同路径不同；`taskWorkspace` 对 all 线程取 thread.title/@全部/digest，不被 all 行 label 覆盖；回复器/任务/HTTP 批准解析同目录（可基于现有 runtime/pipeline 测试）。                                                                                    |
| 组件/路由/i18n   | 目标页显示「全部会话」下拉/按钮，单例 guard；点击添加后保存体字段完整默认正确；把普通行切 all 自动 id/defaults，切回清 id；all 行 id 不可编辑且有提示；mentionOnly 对 all 可切换、at-me/dm 仍禁用；rowsFromValue 接受 all；supportedKinds 四值；`discover {kind:'all'}` 走空候选且不崩溃；validate 提交含 all 行；中英 key 完全同步、i18n kind 测试含 all；旧目标测试继续通过。                                                                                                                                                      |

### 11.3 验证命令（在当前 worktree 执行，按门禁顺序）

```bash
git status --short --branch
pnpm install --frozen-lockfile
pnpm typecheck
pnpm exec vitest run tests/settings.spec.ts tests/channel-targets.spec.ts tests/channel-normalize.spec.ts tests/channel-supervisor.spec.ts tests/channel-facade.spec.ts tests/brain-policy.spec.ts tests/thread-state.spec.ts tests/pipeline-chat.spec.ts tests/pipeline-task.spec.ts tests/workspaces.spec.ts tests/session-archive.spec.ts tests/client-targets.spec.tsx tests/client-i18n.spec.ts tests/api-routes.spec.ts tests/contract.spec.ts
pnpm test
pnpm build
pnpm format:check
pnpm pack:check
pnpm docs:settings
git diff --exit-code docs/011-settings-contract.md
git status --short --branch
```

说明：本设计任务只写了本文件，**尚未执行上述实现门禁**；当前唯一已做的是基线核对与分支/文档提交。`pnpm format:check` 在嵌套 worktree 的主检出历史上可能扫描到被忽略的副本造成环境性失败（见 WS21 报告）；实现分支自己的干净 worktree 应记录实际结果，不得把环境失败写成通过。回填最终测试数/耗时/产物大小以实际运行输出为准，不在设计中预填假数字。

## 12. 版本、发布与文档同步建议

- **版本号**：从 `0.10.1` 建议下一功能版 **`0.11.0`**（minor，新能力和新 kind/UI；不改已有默认设置与旧路径行为）。实现收口的版本提交同步 `package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 断言与必要 contract 期望；`engines.dsh` 保持 `^0.2.1-rc.5 || ^0.3.0-rc.1`、`dsh.compatibility` 与依赖不动。版本提交与实现提交分开更清晰；文档/版本可以一个 `chore(release): ...` 或按仓库惯例的 `docs(ws22)`/`chore(release)` 组合，具体由 lead 统一。
- **迁移/回退注意**：数据库 schema 仍 2，无表/列/索引/设置字段数/路由/面板页签变化；设置 targets.rows 可新增 `all` 行是数据变化非 schema 迁移。升级只需新构建并重载插件；**回退到 ≤0.10.1 前必须移除或停用 `all` 行**（旧 strict schema 不识别 `kind='all'` 会让整个 targets 块回读默认 `rows=[]` 并 warning；未重新保存旧库数据不丢，重新升级可恢复；回退期间不要保存目标块）。工作区/旧线程数据兼容（无新布局）。
- **发布说明必写**：`CHANGELOG.md` 新版本 Added（目标类型全部会话、双订阅、目标页开关/默认策略、按会话工作区/标题）、Changed（策略每消息来源、全量生效时群 @ 统一取 at-me 行、分类前全量群未定向早停）、Security/Privacy（更多消息与潜在任务/草稿、默认人工批准、review 不是免审、不要把 all+auto-approve 用在非专用工作区）、Migration/回退、Known limitations（真实 dws 全量流未活体、单聊 userId 行竞态、TTL 补收、成本、不解析群名、all 不继承自聊例外、UI 不展示每子流健康）。README/`docs/002/007/009/011/013` 等与 §9.4 同步；`docs/011` 由 `pnpm docs:settings` 重新生成，不手改字段表。
- **发布状态**：本设计不创建 tag、不合并、不发布 npm、不创建 GitHub Release；后续测试报告（若创建）只记真实结果。lead 审核合并后再按其流程更新 main 坐标/标签。

## 13. 风险、未知项与待 lead 确认

### 13.1 未验证/未知（不得在实现报告中夸大）

1. `dws 1.0.71` 仅有 catalog/schema/两个单键 `--dry-run` 与同命令双键 `--dry-run` 的证据；**没有真实账号订阅就绪/真实消息收发/两个独立 consume 进程并发/`event stop`/TTL 回放/权限与频率限制的活体验证**。真实 payload 可能含 schema 之外的字段形态（例如某些 stream `type` 非预期、发送者字段缺失、重复投递/乱序）；实现采用防御性归一化并在 `docs/009` 标 [P]/未验证，测试仅能证明 fake 逻辑。
2. 全量单聊真实 `sender_open_dingtalk_id` 与显式行 userId 的映射仍未知；除 `open:` 行/事件带 staff id/既有线程绑定外不保证覆盖。
3. 全量群/单聊权限是否需要额外管理员授权、是否默认包含服务通知/机器人消息、是否会因为“当前用户收到的所有消息”包含大量非人工事件，都需活体验证后再决定是否加更强的通道过滤；第一版仅依赖既有 unsupported/self/broadcast 规则，不臆造服务端保证。
4. TTL 精确重放行为、断线重连去重边界、真实长时运行的消息量/数据库增长与模型成本未验证；建议在授权测试环境先以小范围观察，文档提醒先确认 `dryRun`/回复与审批模式再开启 all。

### 13.2 需要 lead 确认/接受的取舍点

1. **默认 `all` 行 `replyMode='review'` 的单字段含义**：它使未配置的群 @（无 at-me/显式群行时）也进入 review 草稿，而不是 auto；这是同时满足“单聊先草稿、行字段就是实际策略、不新增每流字段”的实现。`at-me`/显式行的 auto 不受影响。若产品意图是“无 at-me 行时群 @ 也必须 auto、仅单聊 review”，需要在行内新增每流策略字段（超出用户已确认的“沿用现有字段”），请 lead 明确，不默默加字段。
2. **全量开启时显式群 @ 消息统一取 at-me 行**（无论哪个流先到）：这是解决全量+at-me+显式群三流竞态所必需，也是“全量群 @ 与 at-me 一致”的自然结果；会在启用 all 后改变“显式群先到”的旧竞态结果。未启用 all 时旧行为/测试不动。请 lead 确认接受这一有意变化。
3. **单聊显式 `dm` 行裸 `userId` + openid-only 新会话 all 先到的残余竞态**：建议接受为已知限制并在 UI/文档建议用 `open:<id>` 做显式覆盖；若要求强一致，需要新增持久别名映射/更改行身份/发现存储，属于扩大范围，请 lead 决定是否另立任务，不在本版偷偷用不安全匹配。
4. **分类前只早停全量群未定向消息**：不提前挡 `replyMode=off`/disabled/blocked senders 等（保持既有任务捕获语义），因此全量群（@ 通过后）、全量单聊、`off` 行仍可能产生分类成本与待批准任务，只是默认 manual 不自动执行。若产品希望更激进地省模型调用，需要接受改变现有任务捕获语义，请 lead 明确后再做。
5. **`all` 行不存在/关闭时不做开启时间水位**：重新开启可能处理 TTL 内从未记录的旧消息；建议第一版明确接受并文档化，不做额外 KV/设置字段。若要求“只响应开启后的消息”，另立契约并确认时间来源/时钟偏差/过滤时点。

## 14. 本次设计与 Git 交付

- 本设计在独立分支 `feat/ws22-all-conversations`（基于 `main` `5ad6e66`，worktree `dsh-b90ea7bd-a7df`）提交，只新增本文件，提交信息 `docs(ws22): design all-conversations monitoring`；不修改主工作区、不合并 `main`。
- 后续实现子任务按任务 A/B/C/D 分工为独立 commit（建议 `feat(ws22): ...` 或 `fix`/`chore` 依实际改动），每个切片提交自己的测试并更新本文件/报告中的实际验收数字；最后由 lead 审核、全量门禁复跑、合并与版本/标签决定。若实现发现本设计与源码/协议证据不符，应先回传证据与修订建议，不静默偏离。
