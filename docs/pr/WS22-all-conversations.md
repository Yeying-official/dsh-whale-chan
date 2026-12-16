# WS22 · 全部会话监控（目标类型 `all`）设计及实施计划

> 分支：`feat/ws22-all-conversations`；worktree `dsh-b90ea7bd-a7df`；基线 `main` `5ad6e66`（v0.10.1）。
> 状态：**已按本设计实现并完成独立审核后的修复（v0.11.0 实现候选，分支 `feat/ws22-all-conversations`；待 lead 复核/合并；未合并 `main`、未打 tag、未发布 npm）**。首轮实现记录与第二轮审核修复（代码小修、SF-1/SF-2 文档与现状测试、N-1/N-2/N-5 口径修正）见 §15；设计正文 §1–§14 保持评审修订时的原文（仅按审核 N-1/N-2 对涉及口径做最小同步修正），并在文末追加 §15。初始设计单独提交为 `ea8e08e`；lead 设计评审已通过，并要求修订两项规则（① 只有 enabled 的 `at-me` 行覆盖全量已定向群消息；② 分类前早停仅在治理行是 enabled 的 `all` 行时发生），本文件已在同一分支以新提交落入修订（不 amend 已发布设计提交）。后续实现与版本提交由实现子任务完成，最终由 lead 审核合并，不直接合入 `main`。
> **v0.11.1 修复勘误（2026-12-16）：** v0.11.0 已合并 `main` `6d7c3f8`（parents `5ad6e66` + `715f006`），运行实例已装载 `0.11.0` 并观测到 `@all` 两全量流 ready、group-all receiving/早停；但真实运行反馈「启用全部会话后主人自聊单聊无回复」暴露两个缺陷（all-dm 自聊消息被 `skip:self` 丢弃；disabled 显式 dm 行压住 `all` 报 `target_disabled`）。修复分支 `fix/ws22-all-self-chat`（worktree `ws22-self-chat-fix`，基线 `main` `6d7c3f8`）实现 v0.11.1 修复并以新提交追加本节：**本文（历史设计）§6.2、§6.3、§12、§13.1 第 6–7 条与 §15 中“disabled 显式行在 all 启用时仍优先（由闸门报 target_disabled）”“全量单聊/全量流不继承自聊放行”等结论是 v0.11.0 及以前的历史口径，已被本修复替代；现行规则以本文件 §16 与 [002 授权](../002-authorization.md) §11 为准。** §1–§15 原文保留（仅加此标注），不重写历史；修复报告见 [WS22-fix1](../test-reports/WS22-fix1.md)。

> 关联：[001 领域模型](../001-domain.md)、[002 授权与回复策略](../002-authorization.md)、[005 面板](../005-panel.md)、[007 架构](../007-architecture.md)、[009 DWS 协议](../009-dws-protocol.md)、[011 设置合约](../011-settings-contract.md)、[012 发布](../012-release.md)、[013 安全](../013-security.md)、[WS15 目标订阅](WS15-target-subscriptions.md)、[WS18 自聊单与审批模式](WS18-self-dm-approval-modes.md)、[WS19 任务成果外发](WS19-delivery.md)。

## 1. 目标、非目标与已确认默认

### 1.1 目标

在 DSH助理 · 钉钉助理 v0.10.1 上新增一个可在「目标」页添加、开启、关闭的**全部会话**目标：

1. 开启后，不只监控 `targets.rows` 中逐个配置的群或单聊；当前账号收到新增消息的**任意群聊、任意单聊**都成为可监控会话，并沿用既有入站、去重、分类、回复、任务与工作区流水线。
2. 仍按**会话**建工作区：群聊用 `group:<conversation_id>`，单聊用 `dm:<对端>`；同一会话的回复器、任务、HTTP 批准与任务成果使用同一目录，不同会话路径不同。参考 `at-me` 的“按会话惰性创建”，不另造工作区体系。
3. 关闭或删除全部会话目标后停止这两个订阅；**不删除历史消息、会话、任务、审批、工作区目录或注册表记录**。既有显式群/单聊目标与 `at-me` 的逻辑不变。
4. 仍是**个人授权账号**在做事：保留自消息过滤、广播过滤、发送者名单、限流、防环、AI 角标、审批门、`unknown` 不重发、文件投递边界等既有约束（**v0.11.1 勘误：全量单聊流识别到主人发送者时继承自聊输入放行；全量群流仍过滤；见 §16**）。全量监控扩大的是“哪些会话可以被看到”，不是发送或执行权限。注意两项命名空间边界（详见 §13.1 第 5–6 条，未活体验证前不视为绝对保证）：发送者名单只按通道交付的 `senderId` 精确匹配；本地自消息过滤依赖 `ownerUserId` 等值或 `ownerNick` 昵称兜底。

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

> **单字段的必然取舍（lead 评审已接受，见 §13.2）**：一个 `all` 行只有一个 `replyMode`，无法同时表达“群 @ 自动、单聊草稿”两个独立默认值。为遵守“单聊默认 review 且行字段就是实际策略”，**新 `all` 行默认 `replyMode='review'`**：没有显式 `at-me`/群/单聊行覆盖时，群内 @ 与单聊都会生成待人工发送的草稿（群内未 @ 仍由分类前早停在治理行为 enabled 的 `all` 行时挡下）；若存在**启用的** `at-me` 行，群 @ 按该行策略（默认可能是自动）；disabled 的 `at-me` 行不覆盖，回落显式群行→`all` 行；若存在显式群/单聊行，按显式行。显式 `all` 行改成 `auto` 后，@ 群消息与匹配到它的单聊都自动回复；第一版不把 `replyMode` 拆成群/单聊两个字段。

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
2. **`all` 单聊显式 `dm` 行身份不总是可证明**：消息 flatten 只有 `sender_open_dingtalk_id`；若历史 `dm` 行用对端 `userId` 存储（区别于 `open:<openDingTalkId>`），新线程由全量单聊流先到时，`thread.targetId` 是 `all`，纯函数策略无法从 `open id` 证明它等于配置里的 `userId`。见 §6.3；lead 评审已接受这是已知限制并决定第一版不引入别名映射（§13.2），不能假装实现已解决它。
3. **`target.label` 语义冲突**：它既是目标行名称，也是现有归一化的会话标题回退与 `taskWorkspace` 首选项；对 `all` 行它描述的是“全部会话模式”，不能拿来给所有会话命名，否则工作区与线程全部同名。需要把“全量模式标签”和“具体会话显示标题”分开。

## 3. 架构方案总览

### 3.1 核心决策

| 编号 | 决定                                                                                                                                                                                                                                                                       | 理由与代价                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1   | 在现有目标行中新增 `TargetKind='all'`，作为 `targets.rows` 中的单例全局行，固定保留 id `ALL_TARGET_ID='@all'`，不新增独立 settings block/开关。                                                                                                                            | 直接复用行级 `enabled`/`replyMode`/`mentionOnly`/`approvalMode`、目标页编辑器、设置热应用与通道 `targetsFromSettings`；默认空行=旧行为不变。对比独立开关：后者必须复制字段、复制 UI 与策略解析、再处理“与显式行谁优先”，且不满足“沿用现有字段”。代价是 `TARGET_KINDS`、行 schema、路由/前端类型联合扩大，需要各注册点同步并有测试钉住。                                                                                                                            |
| D2   | 通道内部把 `all` 逻辑目标展开成**两个独立的物理订阅**：`all-group → user_im_message_receive_group_all`、`all-dm → user_im_message_receive_o2o_all`，每个仍是单 event_key、单 `DwsProcess`、单 `subscribe_id`。                                                             | 不改已经稳定的 `parseReadyLine`/单订阅进程生命周期；一条流失败/重启不影响另一条，诊断和清理都按各自 `subscribe_id`。`subscriptionKey` 区分两个运行单元，对外 health 按逻辑目标聚合为一行。代价是启用 `all` 会多两个子进程、多两次 dry-run；不用“单命令多事件 + 改 ready 解析”的方案，因为那会牵动停止清理、服务端拒绝计数、就绪判定与所有既有订阅测试，收益仅为少一个子进程。                                                                                      |
| D3   | 新增**每消息来源**（`sourceTargetId = message.targetId`）与 `addressed`/发送者标识进入策略查询；`all` 消息归一化为具体的 `message.kind`（群→`group`、单聊→`dm`），`targetId` 保留 `@all`。                                                                                 | 发送、线程、工作区只认 `group`/`dm`；策略必须知道这条消息是 `all` 送的还是显式订阅送的，否则 `all` 先到会污染既有显式行，或 `all` 的 @ 消息拿不到 `at-me` 行。消息表已有 `target_id`/`kind`，无需迁移。                                                                                                                                                                                                                                                            |
| D4   | `all` 默认 `replyMode='review'`（仅当缺失字段且 kind 为 `all` 时的条件默认），`mentionOnly=true`、`approvalMode='manual'`、`enabled=true`；默认不加行。                                                                                                                    | 满足已确认默认；旧行缺 `replyMode` 仍 `auto`，旧默认快照不变。单一 `replyMode` 对两个流都生效的后果见 §1.3 与 §6。                                                                                                                                                                                                                                                                                                                                                 |
| D5   | 分类前低成本“@ 准入”闸门只对 **`findTargetRow` 解析出的治理行是已启用 `all` 行**的消息生效：`message.kind==='group'`、未定向、治理行 `enabled=true` 且需要 @ → 调用模型前 `defer(reason='not_addressed')`；其它硬规则与任务捕获时序不变。                                  | 否则“全部群消息”会让未被显式目标覆盖的群聊每条都花分类调用甚至生成任务，违背“默认群只 @”且成本不可接受。以**治理行**而不是 `message.targetId` 来源判断，才能让同一条消息无论 all-group 还是显式群先到都确定性：有显式群行则照旧分类/可捕获任务（含 `@` 被 `mentionOnly` 挡下时的旧语义），只有真正由 enabled all 行治理的未配置群未 @ 消息才早停；all disabled/不存在、显式行 disabled/off/blocked 等仍走既有分类后语义。单聊默认要草稿，必须进模型。代价见 §6.4。 |
| D6   | 工作区不新写逻辑：`targetThreadKey({kind:'all'}) = undefined` → 按 threadKey 惰性创建；群全量线程的通用显示标题用 `@全部`，`conversationWorkspaceTitle` 对 `@我`/`@全部` 这类通用标题都追加 digest；全量来源的 `taskWorkspace` 忽略 `all` 行的 label，改用线程自己的标题。 | 复用 `conversationWorkspace`、`ConversationSessions`、`taskWorkspace`、HTTP 批准、归档拒绝规则；不移动目录、不改 hash、不新增注册表。                                                                                                                                                                                                                                                                                                                              |
| D7   | 第一版不做开启时间水位；关闭即停订阅不删历史；重新开启可能收到 TTL 窗口内未记录过的消息，已记录的 `message_id` 由 `Engine.receive` 去重。                                                                                                                                  | 不增加设置字段/KV 状态/迁移，行为与现有断线重连一致；保守地不把“重新开启”伪装成“只看未来消息”。限界与风险写进文档和 CHANGELOG。                                                                                                                                                                                                                                                                                                                                    |

### 3.2 模块边界与 owner

| 模块                                                             | 唯一职责（WS22 扩展）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/shared/limits.ts`                                           | `TargetKind`/`TARGET_KINDS` 扩为四种；导出 `ALL_TARGET_ID='@all'` 与通用会话标题常量（建议 `ALL_CONVERSATION_TITLE='@全部'`），浏览器/宿主/频道共用，避免多处魔法串。                                                                                                                                                                                                                                                                                                                                                                |
| `src/shared/settings.ts`                                         | 行 schema 接受 `all`，校验固定 id 与 `all` 单例；**仅对缺省 `replyMode` 的 `all` 行**默认 `review`，其它旧行默认不变。`TargetsSchema` 拒绝多条 `all`。                                                                                                                                                                                                                                                                                                                                                                               |
| `src/channel/targets.ts` / `types.ts`                            | 逻辑 `DwsTarget`（含 `all`）不变形；新增单订阅规格/流类型：`subscriptionSpecs(target, settings)` 返回 1 条（普通）或 2 条（`all`），`subscriptionSpecs` 是 supervisor 与 validate 的共同来源。`dedupeTargets` 对 `at-me` 与 `all` 都只保留第一条启用行。                                                                                                                                                                                                                                                                             |
| `src/channel/normalize.ts`                                       | 依据 raw `type`/所属流把全量事件归一化为具体 `kind`（`group`/`dm`）；全量群/单聊分别决定 `conversationType`、`addressed`、自聊例外；`targetId='@all'`；全量不使用 `target.label` 当会话标题。普通事件路径逐字段保持。                                                                                                                                                                                                                                                                                                                |
| `src/channel/supervisor.ts`                                      | 按 `subscriptionSpecs` 启动子进程；每个物理订阅一个 runtime/进程/链/后退避计数；`health()` 按逻辑目标聚合两个子流；`stopTarget` 停一个逻辑目标的全部子流；故障关闭逻辑保持（每个子流独立重试/停止）。                                                                                                                                                                                                                                                                                                                                |
| `src/channel/validate.ts`                                        | 对 `all` 顺序对两条规格分别 `--dry-run`（或并行但各自独立结果），两条均通过才 `valid:true`；单流错误保持原有文案，`all` 报出是哪条失败。                                                                                                                                                                                                                                                                                                                                                                                             |
| `src/brain/policy.ts` / `types.ts`                               | 扩展 `TargetLookup`（来源 targetId、`addressed`、发送者标识）与 `findTargetRow` 的全量优先级（`at-me` 覆盖只选 enabled 行）；导出纯 `targetLookupOf(message, thread)` 供三处共用；`gateReply`/`approvalModeFor` 仍共用同一个解析入口；新增 `earlyGateForGroup(settings, lookup)`，仅当解析到的治理行是 enabled 的 `all` 行、群未 @ 且需要 @ 时返回 `'not_addressed'`。                                                                                                                                                               |
| `src/app/thread-state.ts` / `effects-chat.ts`                    | `toBrainMessage` 透传每条消息的来源；捕获任务解析审批模式与分类前早停都用同一 `toBrainMessage` + `targetLookupOf` 构造；`classify` 在模型调用前调用早停辅助，**不再按 `message.targetId==='@all'` 来源判断**。`threadTarget` 等发送逻辑不改。                                                                                                                                                                                                                                                                                        |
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

- `NormalizeContext` 增加可选 `stream?: 'group' | 'dm'`（仅 supervisor 对 `all` 目标传入）。`normalizeEvent` 读取 raw 的 `type` 字段（这是 flatten schema 的固定字段，不能与现有 `TYPE_FIELDS` 里的 `eventType`/`msgtype` 混淆）：若等于 `ALL_EVENT_KEYS.group` → 全量群流；等于 `ALL_EVENT_KEYS.dm` → 全量单聊流；否则对 `target.kind==='all'` 回退 `context.stream`。raw `type` 与 supervisor 的 `context.stream` 都有且不一致 → `skip:'malformed', detail:'stream-mismatch'`；两者都没有 → `skip:'malformed', detail:'unknown-stream'`。raw `type` 目前只读取顶层（按 flatten 契约）；wrapped 载荷下 raw 顶层缺失时回退 `context.stream` 是合法路径、不做跨流校验；只有两者都不可识别或两者都有且不一致才 malformed。非 `all` 目标不解读 raw `type`，完全沿用原逻辑。
- 对 `all` 目标先算 `deliveryKind = groupStream ? 'group' : 'dm'`，后续所有依赖 kind 的归一化分支都用它而不是 `target.kind`：
  - `conversationType = declaredType ?? (deliveryKind === 'dm' ? 'direct' : 'group')`（若未来 payload 带 `conversationType`，仍先采用声明值，保持与现有普通事件一致）；
  - `conversationId = conversationField ?? (conversationType === 'direct' ? senderUserId : undefined)`；群缺 `conversation_id` 仍 malformed；
  - `addressed`：`at-me` 与 `dm`（包括全量单聊）恒 true；群（包括全量群）只看正文 `@<ownerNick>`/`@我` 文本，`ownerNick` 缺失恒 false；
  - `selfConversation` 仍仅 `target.kind==='dm' && target.id===ownerUserId`：**全量单聊流不继承自聊放行**；`all` 行即使启用了自聊所在单聊，归一化仍对它应用本地 `self` 规则（若需要自聊请用显式自聊 `dm` 行）；但能否识别主人自己的消息依赖 `ownerUserId` 与事件发送者标识等值或 `ownerNick` 昵称严格相等的兜底（见 §13.1 第 6 条），真实账号未活体验证前不保证必然命中。
  - 输出 `kind: deliveryKind`、`targetId: target.id`（`@all`）、`threadKey: conversationType==='direct' ? 'dm:'+senderUserId : 'group:'+conversationId`（**按最终 `conversationType` 推导，与原规则一致**；声明了 `conversationType` 时以声明值为准，不被 `deliveryKind` 覆盖），`sender` 保持原字段（`userId` 优先 staff id，否则 open id；`openDingTalkId` 若存在）；`title` 只在 raw 有标题时输出，**`all` 不拿 `target.label` 补标题**。普通目标的 `title = rawTitle ?? target.label` 不变。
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

/** BrainMessage / GateMessage 共同满足的结构子集；两者都新增可选 sourceTargetId、senderOpenDingTalkId。 */
export interface TargetLookupMessage {
  readonly kind: BrainMessageKind
  /** 来自 InboundMessage.targetId（GateMessage 由 toBrainMessage 同源透传）。 */
  readonly sourceTargetId?: string
  readonly addressed: boolean
  readonly senderId: string
  readonly senderOpenDingTalkId?: string
}

export interface BrainMessage {
  // ...现有字段...
  /** 来自 InboundMessage.targetId；供 gateReply 与 app 的 targetLookupOf 使用。 */
  readonly sourceTargetId?: string
  /** 发送者 open id（若有），供显式 open: 单聊行匹配；不进入提示词。 */
  readonly senderOpenDingTalkId?: string
}

export interface GateMessage {
  // ...现有字段...
  readonly sourceTargetId?: string
  readonly senderOpenDingTalkId?: string
}

// src/brain/policy.ts（纯函数；brain 不 import app，app 只向 brain 传结构值）
/** 三处（gateReply / approvalModeFor 调用点 / 早停）唯一的来源构造逻辑。 */
export function targetLookupOf(
  message: TargetLookupMessage,
  thread: Pick<GateThread, 'key' | 'targetId'>,
): TargetLookup {
  // 返回 { messageKind: message.kind, threadKey: thread.key, targetId: thread.targetId,
  //        sourceTargetId: message.sourceTargetId ?? thread.targetId, addressed: message.addressed,
  //        sender: { userId: message.senderId, ...(senderOpenDingTalkId ? { openDingTalkId } : {}) } }
}

/** 分类前只回答“这条群消息是否应由 enabled all 行以未 @ 为由早停”。 */
export function earlyGateForGroup(settings: Settings, lookup: TargetLookup): 'not_addressed' | undefined
```

- `toBrainMessage(message)` 映射 `sourceTargetId: message.targetId` 与可选 `senderOpenDingTalkId: message.sender.openDingTalkId`；classifier/reply 的提示词构造只读既有字段（`senderName/text/conversationType/addressed`），新增字段不得进入提示词或日志。
- **三处共用同一来源构造**：`gateReply(input)` 内部直接 `findTargetRow(settings, targetLookupOf(input.message, input.thread))`；app 的 `ChatEffects.classify` 已有 `message` 与 `thread`，统一用 `const brainMessage = toBrainMessage(message)` 后以 `targetLookupOf(brainMessage, { key: thread.key, targetId: thread.targetId })` 得到 `lookup`，分别传给 `earlyGateForGroup` 与 `approvalModeFor(settings, lookup)`（`compose` 的 `gateReply` 由自身 input 构造，字段同源）。`approvalModeFor(settings, lookup)` 保持接收 `TargetLookup` 的纯签名；app 只调 brain 的 `targetLookupOf`，不把 app 依赖带进 brain。`sourceTargetId` 省略时 `targetLookupOf` 回退为 `thread.targetId`，因此旧 `findTargetRow` 三字段调用与现有 brain 测试夹具语义不变。
- `findTargetRow` 的旧调用（只传三字段）语义保持，作为兼容契约；新路径全部经 `targetLookupOf`，不得各自拼出不同的 `addressed`/来源/发送者字段。

### 6.2 解析顺序（`findTargetRow` 新算法，规范级）

> **⚠ v0.11.1 已替代（见 §16）：** 本节以下关于“all 启用时 disabled 显式行仍被选中并报 target_disabled / 显式行始终优先”的规则是 v0.11.0 的历史规范。现行：`allActive===true` 时只有 enabled 显式 at-me/group/dm 行覆盖，disabled 显式行被忽略并由 enabled `all` 接管；`allActive===false`（all 禁用/不存在）时本节的旧规则完整保留。全量单聊的 `findTargetRow` 仍按本节 3a/3b/3c，但仅 enabled 的 dm 行可命中（disabled 绑定/身份行被跳过→all）。

记 `rows=settings.targets.rows`、`allRow = rows.find(r => r.kind === 'all')`、`allActive = allRow?.enabled === true`、`sourceTargetId = lookup.sourceTargetId ?? lookup.targetId`、`fromAll = sourceTargetId === ALL_TARGET_ID && lookup.messageKind !== 'at-me'`。`messageKind` 只可能是 `at-me/group/dm`。以下顺序一旦命中即返回。**除第 2 步明确要求 enabled 的 `at-me` 覆盖行外**，其它被选中的行不因 disabled 跳过（disabled 行返回后由闸门判 `target_disabled`，与现有行为一致）。

1. **`messageKind === 'at-me'`**：完全保持现有逻辑——先取第一条 `kind==='at-me'` 行；没有则继续按旧顺序找 `threadKey` 对应群行、再回退 `rows.find(r => r.id === lookup.targetId)`。不进入全量新分支，不改变既有 at-me 事件行为。
2. **群消息（`messageKind === 'group'`）**：
   - 设 `fullContext = allActive || fromAll`。
   - 若 `lookup.addressed === true && fullContext`：取 `rows` 中第一条 **`kind==='at-me' && enabled===true`** 的行（`rows.find(r => r.kind === 'at-me' && r.enabled)`）；存在则返回它。**disabled 的 `at-me` 行不选、不返回 `target_disabled`**，继续下面的回落。
   - 没有 eligible 的 at-me 覆盖行（含 at-me 行 disabled 或不存在）时：若存在 `kind==='group' && id===cid` 的行，返回它（显式群行优先）。
   - 若 `fromAll` 或 `allActive`：返回 `allRow`（disabled 时返回后由闸门判 `target_disabled`；若行已删除则 `undefined` → 上层 `target_missing`）。
   - 都不满足（未开启全量的显式来源旧路径）：回退 `rows.find(r => r.id === lookup.targetId)`（创建线程的行），与旧逻辑完全一致。
   - 解释：`fullContext` 内，一条已定向群消息只有在存在 **enabled 的 at-me 行**时才统一取它（解决 `all-group`/`at-me`/显式 `group` 三流竞态）；at-me 行 disabled 时假定其订阅本就不存在，显式群订阅收到的 @ 消息仍按“显式群行→all 行”处理，全量开启不会把这个既有配置变成 `target_disabled`。未定向消息取显式群行，否则 all 行。未开启/不存在 all 行时，显式群来源保持旧的“群行→创建行”顺序；普通 `messageKind==='at-me'` 来源仍走步骤 1 的旧逻辑（找第一条 at-me 行、不加 enabled 过滤），完全不变。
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

| 消息                                         | 规则                                                                                                                                                                |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 全量群流 · 已 @                              | 第一条 **enabled** 的 `at-me` 行（`rows.find(r => r.kind==='at-me' && r.enabled)`）→ 同会话显式 `group` 行 → `all` 行；disabled 的 `at-me` 行不参与覆盖             |
| 全量群流 · 未 @                              | 同会话显式 `group` 行 → `all` 行（默认 `mentionOnly`/全局要求 @ 使其不进入回复；`all` 行关闭仅 @ 且全局也关闭时可处理）                                             |
| 全量单聊流                                   | 绑定到线程的显式 `dm` 行 / 身份匹配的显式 `dm` 行 → `all` 行                                                                                                        |
| 显式 `group`/`dm` 来源（全量生效时）         | 同上对应的群/单聊规则；群 @ 在 `all` 开启且存在 enabled `at-me` 行时统一取该行，否则显式群行→`all` 行；未 @ 仍取显式群行/回退 `all`。全量未开启时逐字节保持旧逻辑。 |
| 普通 `at-me` 消息（`messageKind==='at-me'`） | 旧逻辑不改：先取第一条 `at-me` 行（不加 enabled 过滤；正常运行时 disabled 行不会启动订阅），再群行/创建行。                                                         |

> **对现有逻辑唯一有意的“全量开启时”变化（lead 已确认）**：同时存在 **enabled** 的 `at-me` 行、显式群行并启用 `all` 时，以前显式群订阅先送到的一条 @ 消息可能按群行处理；现在任何来源的已定向群消息都统一按该 enabled 的 at-me 行。这是消除三流竞态所需的统一。**如果 at-me 行 disabled，则不覆盖**：显式群行/all 行生效，不产生 `target_disabled`，保持既有无 at-me 订阅时群 @ 走群行的行为。未启用 `all` 时既有测试与行为不变。

### 6.3 竞态分析（同一 `message_id` 被多订阅同时投递）

> **⚠ v0.11.1 部分替代（见 §16.2/§16.3）：** 本节说“显式群行（存在且启用时）”等仍成立；但“disabled 显式群/dm 行仍作为治理行/显式行优先（由闸门报 target_disabled）”“all-dm 不继承自聊输入放行”的历史结论已被 v0.11.1 替代：`all` 启用时 disabled 显式行不再治理，由 enabled `all` 接管（早停也可适用于未 @ 群消息）；all-dm 中识别为主人的消息作为自聊输入进入流水线。all 未启用时旧结论保留。

- 去重规则保持 `Engine.receive`：第一条写入的消息/决定获胜，重复来源只返回已有 decision、不再分类、不再建 Task。不会双回复/双任务；问题只可能是“先到来源决定策略”。策略查询现在依赖每条消息自身来源 + `addressed`，而非只依赖 `thread.targetId`。
- **群普通消息**：`all-group` 先到（`kind=group, source=@all, addressed=false`）与显式群先到（`kind=group, source=group 行 id, addressed=false`）都解析到同一显式群行（存在且启用时）；无显式群行时 all 先到→all 行，显式流不可能无行存在。统一。
- **群 @ 消息**：当存在 enabled 的 `at-me` 行时，`all-group` 先到（`kind=group, addressed=true`，全量启用）、正常并行的 `at-me` 先到（`kind=at-me`，该 enabled 行启动订阅）、显式群先到（`kind=group, addressed=true`，全量启用）都取第一条 `kind==='at-me' && enabled` 的行，统一。若 `at-me` 行 disabled 或不存在，正常运行时没有 at-me 订阅；`all-group` 与显式群先到的 @ 消息都取显式群行→all 行（若 all 行存在/启用），不取 disabled 的 at-me 行、不得因此产生 `target_disabled`。已排队的旧 `kind=at-me` 事件仍按旧步骤 1 处理（第一条 at-me 行、不加 enabled 过滤，可能是 disabled 的 `target_disabled`），这是兼容旧路径，不属于全量开启引入的三流统一分支。即使后续 `thread.targetId` 保持先到的行，解析不依赖它做这些分支。
- **单聊**：若显式 `dm` 行是 `open:<id>` 形态，或在消息里能拿到对端 userId 且行 id 是 userId，或线程先由显式单聊创建，则全量先到/显式先到都返回该显式行；否则返回 `all` 行。**唯一残余不一致（lead 已接受为已知限制）**：显式 `dm` 行用裸 `userId` 存储，而 flatten 事件只有 `sender_open_dingtalk_id`、无 staff id，且新线程的第一条消息先由全量单聊流送达（`thread.targetId=@all`、无历史绑定）。此时策略层没有把 open id 映射到 userId 的纯函数证据：显式行先到会因 creator 绑定拿显式策略；all 先到只能按未配置会话→all 行（review，安全默认）。不能用“只要有任何 dm 行就套用”来消除，因为那会把无关联系人的策略套到一个未被证明身份的会话上；第一版不引入持久别名映射、不改行身份或发现存储。第一版明确建议依赖显式单聊覆盖的主人使用 `open:<openDingTalkId>` 行，不谎称已证明解决。
- **旧消息/旧线程**：旧表消息都有 `targetId`/`kind`，不含 `@all` 来源；未启用全量时走旧分支，行为不变。旧线程已存在的 `thread.targetId` 不再决定全量普通消息；仅 DM 仍把它当 creator 绑定的首选线索。旧通知/任务/审批/出站记录无需重写。全量行删除后的过渡态：已持久化的全量来源消息仍带 `@all`，会按显式 enabled 覆盖行→同会话显式群/匹配的显式单聊行→all 行缺失→`target_missing`（如显式群行或 all 行 disabled，则由被选中的 disabled 行得到 `target_disabled`）处理，不会因 disabled at-me 行误得 `target_disabled`。
- **线程标题**：`advanceThread` 只在来消息带非空 `title` 时更新；全量事件不补 synthetic title，所以全量流后到不会把显式目标命名的旧线程改成 `@全部`。同一会话的所有来源共享同一 `threadKey` 与工作区路径，不因先到来源不同而分裂目录。

### 6.4 分类前低成本闸门与任务/审批

- 现有 `classify` 先于 `gateReply`，且任务在分类时捕获；若全量群流照此处理，所有未被显式目标覆盖的未 @ 群消息都会触发一次分类模型调用，甚至进入任务捕获/审批队列，直接违背“默认群只 @”并让成本随群活跃度爆炸。第一版增加一个最小早停，但判定基准是 **`findTargetRow` 解析到的治理行**，不是消息先到来源，也不是 `message.targetId==='@all'`：在 `classify` 已完成 echo/监控开关等既有检查之后、调用 `model.forThread` 与 `classifyMessage` 之前，用与 `gateReply`/`approvalModeFor` 完全相同的 `targetLookupOf(toBrainMessage(message), {key: thread.key, targetId: thread.targetId})` 得到 `lookup`，调用 `earlyGateForGroup(settings, lookup)`；**仅当返回 `'not_addressed'`** 时执行 `engine.defer(decisionId, 'not_addressed')` 并直接返回。命中时消息/线程/decision 已由 `receive` 落库，但不调用分类模型、不创建任务/审批、不入队 research/compose；reason 复用既有稳定码，面板/审计文案无需新 reason。

  `policy.ts` 的纯辅助规范（实现名称可微调，条件与输入必须等价）：

  ```ts
  // 在 src/brain/policy.ts 导出；入参 lookup 只能由 targetLookupOf 构造，与 gateReply/approvalModeFor 同源。
  export function earlyGateForGroup(settings: Settings, lookup: TargetLookup): 'not_addressed' | undefined {
    if (lookup.messageKind !== 'group' || lookup.addressed !== false) return undefined
    const governed = findTargetRow(settings, lookup)
    if (governed === undefined || governed.kind !== 'all' || !governed.enabled) return undefined
    return governed.mentionOnly || settings.reply.requireMentionInGroups ? 'not_addressed' : undefined
  }
  ```

  - **必须按治理行判断的原因**：同一未 @ 群消息的 `message_id` 可能先由 `all-group` 或显式 `group` 进程送达，先到来源决定持久化的 `message.targetId`。若按“来源是全量”早停，当显式群行存在且被启用时，all 先到会不分类/不捕获任务，而显式群先到照旧分类并可捕获任务，制造新竞态并改变显式目标的既有任务捕获行为。按 `findTargetRow` 的治理行判断后：`message.kind==='group' && !addressed` 且治理行是显式 `group` 行（无论来源是 all 还是显式）→ `governed.kind==='group'`，不早停，照旧进模型/分类/任务捕获；即使显式群行 `mentionOnly=false` 且全局 `requireMentionInGroups=false` 也不早停（随后 compose 闸门允许处理）。只有治理行确实是 **enabled 的 `all` 行**、群消息未 @、且 `resolved.mentionOnly || settings.reply.requireMentionInGroups` 为真时才早停。该判定对同一入站消息的最终治理行是确定性的，与先到来源无关。
  - all 行 disabled 或不存在时，治理行不满足 `kind==='all' && enabled` → 不早停，照旧进入分类，随后 compose 按既有语义得到 `target_disabled` 或 `target_missing`（已进入分类的消息仍可形成待批准任务的既有语义保留）。显式 `group`/`at-me` 行（包括 disabled 的显式群行）治理时不早停；普通 `message.kind==='at-me'` 与单聊消息不满足 `messageKind==='group'`，也不早停，逐字节保持原有分类路径。**不得额外加 `replyMode`/`approvalMode`/发送者名单等判定**：这里只回答群未定向 @ 准入，条件严格为 `messageKind==='group' && addressed===false && governed.kind==='all' && governed.enabled===true && (governed.mentionOnly || settings.reply.requireMentionInGroups)`；因此 enabled all 行即使 `replyMode='off'`，其未 @ 且需要 @ 的群消息仍先以 `not_addressed` 早停。对被保留进分类的消息（如 @ 群消息最终遇 `replyMode='off'`、治理行为显式 disabled 行→`target_disabled`、`sender_blocked`、all 行 enabled 但未要求 @ 且 `replyMode='off'` 等），`gateReply` 仍在分类后按既有顺序处理，这些路径仍可能产生待批准任务，只是默认 manual 不自动执行。
  - 目标由纯辅助自己调用 `findTargetRow(settings, lookup)`；app 不复制一份优先级判断、不按 `message.targetId===ALL_TARGET_ID` 特判来源、不把数据库/预算/设置读取逻辑写进 effect。若后续希望 `replyMode='off'` 也不调模型，那是另一个会改变任务捕获语义的决策，不在本次默认行为内。

- 分类后任务路径：`engine.classify(...intent:'task')` 才创建 `awaiting-approval` Task+Approval；随后 `approvalModeFor` 用**同一** `lookup`（同源构造的每消息来源、`addressed`、发送者）选行，选到 `all` 默认 `manual`、`at-me`/显式行各自现策略。全量单聊未命中显式行时按 all 行 `approvalMode`（默认 `manual`），所以每条单聊垃圾/闲聊虽会耗一次分类调用并可能生成待批准任务，但不会自动执行；主人可对 all 行显式设置 `auto-reject` 控制堆积（面板警示沿用）。全量群只有未被该早停留下的消息（如 @ 消息、由显式行治理的消息、或未要求 @ 的消息）才可能进入模型并捕获任务。`auto-approve` 仍是显式选择，存在模型误判即自动执行的风险，不应成为默认；文档/CHANGELOG 的安全段需说明全量模式的暴露面与成本。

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

| 文件                                                 | 改动与目的                                                                                                                                                                                                                                     | 主要验证                                                                                                                                                                                                 |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/brain/types.ts`、`src/brain/policy.ts`          | `TargetLookup` 扩展字段；全量优先级（群 @ 只选 enabled `at-me` 覆盖行，disabled 回落显式群行→all 行）；`targetLookupOf` 三处共用；`earlyGateForGroup` 按治理行判断（仅 enabled all 行）；旧调用兼容。                                          | 扩充 `tests/brain-policy.spec.ts`，新增全量优先级/disabled at-me 回落/竞态/默认模式/早停 helper 用例；旧用例不改期望                                                                                     |
| `src/app/thread-state.ts`                            | `toBrainMessage` 透传 `sourceTargetId`/`senderOpenDingTalkId`；不泄漏进提示词；`threadTarget` 等原样。                                                                                                                                         | `tests/thread-state.spec.ts`、`tests/brain-*.spec.ts`                                                                                                                                                    |
| `src/app/effects-chat.ts`                            | `classify` 复用同一 `toBrainMessage`+`targetLookupOf`；仅当 `earlyGateForGroup` 返回 `not_addressed` 时模型前 defer（不按 `message.targetId==='@all'` 来源判断）；`compose`/任务捕获用同源 `gateReply`/`approvalModeFor`；其余 effect 流不变。 | `tests/pipeline-chat.spec.ts`、`tests/pipeline-task.spec.ts`：治理行 enabled all 未定向群才零调用、无任务/审批、消息/线程/decision 仍记录；显式群行/disabled all/@/单聊均不早停；旧路径分类/任务语义不变 |
| `src/app/workspaces.ts`、`src/executor/workspace.ts` | `targetThreadKey` 将 all 视作全局；`conversationWorkspaceTitle` 对 `@全部` 加 digest；不改 hash/根/预建行为。                                                                                                                                  | `tests/workspaces.spec.ts`、`tests/session-archive.spec.ts`、`tests/session-recovery.spec.ts`、`tests/rate-counters.spec.ts`                                                                             |
| `src/core/engine.ts`                                 | 仅 `newThread` 群无标题回退：`targetId===ALL_TARGET_ID` 时用 `@全部`；`advanceThread`/去重/状态机不变。                                                                                                                                        | `tests/core-engine.spec.ts`、`tests/core-invariants.spec.ts`、`tests/pipeline-chat.spec.ts`                                                                                                              |
| `src/app/runtime.ts`                                 | `taskWorkspace` 对 `kind==='all'` 的行 label 不作为标题；其它行优先级/解析器不变。                                                                                                                                                             | `tests/pipeline-task.spec.ts` 的同一会话工作区断言、`tests/workspaces.spec.ts`；可加 runtime 定向用例                                                                                                    |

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
| `docs/001-domain.md`、`docs/002-authorization.md`                                                                                                                                                                                                         | 目标/会话模型允许 all 逻辑目标但消息/线程仍具体类型；授权判定表新增每消息来源解析、仅 enabled at-me 行覆盖全量群 @（disabled 回落显式群行→all 行）、仅治理行为 enabled all 行时分类前 `not_addressed` 早停、任务捕获/审批同源、默认 review 的含义与代价、自聊例外不扩到 all。                                          |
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
- **步骤/验收**：B1 `TargetLookup`/来源字段透传、`targetLookupOf` 同源构造、旧 `findTargetRow` 兼容；B2 gate/approval 同源、默认 review/mentionOnly/off/auto 矩阵、竞态用例（群三流、open:/userId 可匹配 dm、显式先到 creator、残余限制按 all 兜底并文档记录不写伪解决），**专项验证 all 启用+显式 group 行+at-me 行 disabled 时显式群/all 群 @ 均解析到显式 group 行且非 `target_disabled`，at-me enabled 时才取 at-me 行；普通 `messageKind==='at-me'` 旧路径不变**；B3 分类前早停仅在治理行为 enabled all 行且 `message.kind==='group' && !addressed && (mentionOnly || requireMentionInGroups)` 时发生（模型 spy 零调用、消息/线程/decision 仍落库、无任务/审批），并覆盖 §11.2 的 (a)–(d)：显式 group 行治理（all-group 先到或显式先到）不早停、仍可捕获任务；all disabled/不存在不早停、保持分类后 `target_disabled`/`target_missing` 语义；群 @ 不早停；单聊/`at-me` 照旧；B4 workspace targetThreadKey all undefined、标题 digest、taskWorkspace 忽略 all label、归档拒绝；B5 全量先到/显式后到同 threadKey 同路径、同一会话回复器/任务/HTTP 批准目录用例（复用现有 runtime/pipeline harness）。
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
4. 策略优先级满足 §6.2 表，旧三 kind 且未开启 all 的所有既有 `brain-policy` / `pipeline` 用例原样通过；开启 all 时群普通消息取显式群行否则 all，群 @ 取第一条 **enabled** 的 `at-me` 行（存在时）否则显式群行否则 all，disabled 的 `at-me` 行不覆盖、不导致 `target_disabled`，全量单聊取匹配/绑定的显式 dm 行否则 all；完整构造的普通 `messageKind==='at-me'` 消息仍走旧逻辑（第一条 at-me 行，不加 enabled 过滤）；`gateReply` 与 `approvalModeFor` 选行一致；显式 dm 的残余竞态按 all 行兜底并有文档与限制声明，不声称已无证明解决。
5. 默认新 all 行 `replyMode='review'`、`mentionOnly=true`、`approvalMode='manual'`、`enabled=true`（缺省字段的 schema 与 UI 都成立）；显式 `auto/off/auto-approve/auto-reject` 可改并按行生效；分类前早停严格按**治理行**：仅当 `earlyGateForGroup` 在同一每消息 lookup 上得到 `message.kind==='group'`、`!addressed`、`findTargetRow` 治理行为 enabled 的 `all` 行且 `(mentionOnly || settings.reply.requireMentionInGroups)` 时返回 `'not_addressed'`，此时不花模型调用、不建任务/审批；治理行为显式 group/at-me 行（含 disabled 的显式群行）、all disabled/不存在、群 @ 消息、单聊消息均不早停，保持既有分类/任务捕获/disabled/off 语义。单聊默认 review 草稿；已进入分类的任务默认停在待人工批准，只有行显式自动模式才自动裁决（沿用既有 decide 路径/幂等/审计）。
6. 同一会话任意来源的消息/回复器/任务/HTTP 批准/投递解析到同一 `threadKey` 路径；不同 threadKey 路径不同；全量群无标题时线程通用标题为 `@全部`、工作区标题带 digest、`taskWorkspace` 不使用 all 行 label，不发生全部同名；所有旧 hash 路径不变。
7. 去重：同一 `message_id` 经 all 与显式/at-me 重复到达只处理一次，不双写任务/回复；群流竞态下策略一致；显式旧消息/旧线程兼容；TTL 重连/重开只靠 `message_id` 去重、无新水位机制的语义写明。
8. 契约：`state.db` schema 仍 2 且无新表/迁移；settings 仍 64 字段 / 11 block（`rows` 仍是数组叶子）；管理 API 仍 24 条，只有 `supportedKinds`/接受 kind 的枚举与文案变化；面板仍 8 页签；`npm pack` 仍 16 artifacts；中英 locale key 集合完全一致且非空；`docs/011` 重新生成零 diff；无新增依赖；`cordis.patch.yml` 未改。
9. 全量门禁实际通过并如实记录结果；文档明确 **dws catalog/schema/dry-run 只是协议形状证据，真实账号的 all 订阅/消息/停止/TTL 未活体验证**，以及成本/审批/隐私/TTL 补收/单聊残余竞态限制。

### 11.2 测试矩阵（实现须覆盖，非仅列文件名）

| 层级             | 必须钉住的行为                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 契约/设置        | `TARGET_KINDS` 四值；旧行缺 `replyMode`→auto；all 行缺 `replyMode`→review、显式 `auto` 保留；all 缺省 `mentionOnly=true/approvalMode=manual/enabled=true`；all 固定 id `@all`（错/空拒绝）；两条 all 拒绝；旧 `SETTINGS_DEFAULTS` 快照与 `SettingsSchema.parse({})` 不变；`docs:settings` 字段数不变；contract 路由/版本/分层不变量。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 通道订阅         | 普通 3 kind 的 `consumeSpec`/`subscriptionSpecs` 的 args/ttl/profile 完全回归；all 两 spec event key 正确、无目标 flag、有 `--flatten -f ndjson --ttl <h>h` 与 profile；`dedupeTargets` 只留第一条启用 all，disabled 不出现；`validateTarget` 两条均 dry-run、逐一失败报错、普通仍一次；facade `start` 实际 spawn 两子进程（fake 记录 argv/ready/subscribe id）、health 聚合 ready/failed/orphaned 状态与 restarts/pending/error 前缀、单流失败不重启另一流、`stopTarget('@all')` 两进程都收尾、`stop()` 全收敛。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 归一化           | 全量群：kind group、conversationType group（即使 target.kind all）、threadKey group:cid、targetId @all、addressed ownerNick/@我 true / 其它 false、无 ownerNick false、广播默认 skip、self 过滤；全量单聊：kind dm、direct、dm:<userId或open>、addressed true、非 self 的对方消息不因 all 被当自聊、owner 发送仍 self 过滤；raw `type` 区分两流、缺 type 用 stream fallback、冲突/未知 malformed、普通目标忽略 type 回归；title 不用 all label、raw title 仍在时采用；普通 group/dm/at-me/自聊/广播/媒体/空正文/时间/mentions 回归。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 策略             | 旧 `findTargetRow`/`gateReply`/`approvalModeFor` 用例不改期望；all-group ordinary → 显式 group 行否则 all；全量群 @ → 第一条 enabled at-me 行（存在）否则显式 group 行否则 all；**at-me 行 disabled 时不参与覆盖，all 启用+显式 group 行的显式群/all 群 @ 都解析到显式 group 行（不是 disabled at-me 行、非 target_disabled），at-me enabled 时才取 at-me 行**；all-dm → open:/userId 匹配显式行、creator 绑定显式行否则 all；显式群先到 @ + all 启用 + at-me enabled → at-me 行（新竞态用例）；all 关闭时显式旧优先级回归；普通 `messageKind==='at-me'` 旧路径保持（不加 enabled 过滤）；显式 `all` replyMode auto/review/off、mentionOnly 与全局或关系、approvalMode 三值影响；`gateReply` 与 `approvalModeFor` 同源且均经 `targetLookupOf`。                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 流水线/任务/早停 | **按治理行判定**：仅 enabled all 行治理的未 @ 群消息（且 `mentionOnly` 或 `requireMentionInGroups`）早停——消息/线程/decision 落库且 `deferred/not_addressed`，模型调用 0，无 Task/Approval。**all 启用+显式 group 行**：未 @ 群消息即使经 `all-group` 先到（`message.targetId='@all'`）仍调用模型并分类、可捕获任务（all 先到与显式群先到一致）；`group.mentionOnly=false`且全局`requireMentionInGroups=false`更不早停、随后 compose 允许。**all 启用+无显式群行**：由 enabled all 行治理的未 @ 群消息零模型调用 defer not_addressed，仍记录 message/thread/decision，无 Task/Approval。**all disabled/不存在**：不早停，仍进模型/分类；compose 后续按既有语义得`target_disabled`/`target_missing`（任务捕获语义保留）。**群 @**（addressed=true）：不早停，模型调用 1；显式群未 @ 由 disabled 显式群行治理也不早停。**全量单聊**：不早停；默认 review 草稿（`draft`存在且不入 Outbound auto send），显式行 auto 时按 auto。分类任务：默认 awaiting-approval 且 Approval`pending/decidedBy=null`，all 行显式 auto-approve/auto-reject 走既有 `decide` 路径；显式群/单聊/at-me 旧路径分类行为不变；同 message_id 两来源重复只一次 classify/receive 无新 decision。 |
| 工作区/标题      | `targetThreadKey(all)=undefined`；`targetWorkspace(all)` per-conversation/path null；`provisionTargets` 不建 all 根；`archiveTarget('@all')` 抛 per_conversation_workspace；两不同全量群无标题路径不同+标题各含不同 digest（不是行 label）；同一群 all/显式路径相同；单聊对端不同路径不同；`taskWorkspace` 对 all 线程取 thread.title/@全部/digest，不被 all 行 label 覆盖；回复器/任务/HTTP 批准解析同目录（可基于现有 runtime/pipeline 测试）。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 组件/路由/i18n   | 目标页显示「全部会话」下拉/按钮，单例 guard；点击添加后保存体字段完整默认正确；把普通行切 all 自动 id/defaults，切回清 id；all 行 id 不可编辑且有提示；mentionOnly 对 all 可切换、at-me/dm 仍禁用；rowsFromValue 接受 all；supportedKinds 四值；`discover {kind:'all'}` 走空候选且不崩溃；validate 提交含 all 行；中英 key 完全同步、i18n kind 测试含 all；旧目标测试继续通过。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

**评审修订专项用例（实现至少各有一条对应断言；优先用纯函数表驱动 + 一条 pipeline 集成验证模型 spy/落库/任务）**：

- **R1（at-me 行 disabled 的全量群 @ 回落）**：设置 `rows = [enabled all 行, enabled 显式 group 行(cid-1), disabled at-me 行]`，全量启用且 @ 已定向。对 `kind:'group', sourceTargetId:'@all', threadKey:'group:cid-1', addressed:true` 与 `kind:'group', sourceTargetId:'cid-1' 或群行 id, threadKey:'group:cid-1', addressed:true` 两种来源，`findTargetRow` 都返回显式 group 行（不是 disabled 的 at-me 行）；`gateReply`/`approvalModeFor` 的结果来自该 group 行（例如 group replyMode/review 或 auto、approvalMode 非默认值可区分），**不是 `target_disabled`**。没有显式 group 行时回落到 enabled all 行。
- **R2（at-me 行 enabled 才覆盖）**：同 R1 但 `at-me` 行 `enabled=true`；`all-group` 先到与显式群先到的群 @ 消息都解析到该 at-me 行（其 replyMode/approvalMode 生效）。另钉住普通 `messageKind==='at-me'` 旧路径：旧逻辑仍取第一条 at-me 行，不应用“跳过 disabled 的覆盖”过滤（若首条 disabled，旧路径仍 `target_disabled`）。
- **E(a) 显式群行治理不早停**：all 启用 + 显式 group 行，未 @ 群消息（`message.kind='group', addressed=false, targetId='@all'` 的 all-group 先到，及对应显式群来源）经 `earlyGateForGroup` 均为 `undefined`，`classify` 仍调用模型一次并可生成待批准任务；当 `group.mentionOnly=false` 且全局 `requireMentionInGroups=false` 时不早停且后续 gate 允许；显式群行 disabled 时也不早停，后续保持既有 `target_disabled` 语义。
- **E(b) enabled all 行治理才早停**：all 启用 + 无显式 group 行，未 @ 群消息由 `findTargetRow` 解析到 enabled all 行；当 all 行 `mentionOnly=true` 或全局 `requireMentionInGroups=true`（或二者任一）时 `earlyGateForGroup` 返回 `'not_addressed'`，`classify` 模型 spy 调用 0 次、无 Task/Approval、无 research/compose，decision 为 `deferred/not_addressed`，但 `messages`/`threads`/decision 仍存在；all 行 `mentionOnly=false` 且全局也为 false 时不早停。
- **E(c) all disabled/不存在不早停**：all 行 `enabled=false`（或移除）时，未 @ 群消息（all 来源）`earlyGateForGroup` 返回 `undefined`，模型仍被调用一次；分类后 compose 按既有顺序得 `target_disabled`（或 all 行不存在且无其它行时的 `target_missing`）；已产生的任务/待批准语义不被早停改变。
- **E(d) 群 @ 不早停**：`addressed=true` 的群消息（无论治理行是 enabled all 行、显式 group 行或 enabled at-me 行）都返回 `undefined`，仍进入模型；单聊（`messageKind='dm'`）与普通 `messageKind='at-me'` 同样不早停。另验证 `targetLookupOf` 构造的 `lookup` 被 `gateReply`、`approvalModeFor`、`earlyGateForGroup` 共用，同一输入得到同一治理行。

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
- **发布说明必写**：`CHANGELOG.md` 新版本 Added（目标类型全部会话、双订阅、目标页开关/默认策略、按会话工作区/标题）、Changed（策略每消息来源、全量生效且存在 enabled at-me 行时群 @ 统一取它、disabled at-me 不覆盖、分类前仅在治理行为 enabled all 行时早停未 @ 群消息）、Security/Privacy（更多消息与潜在任务/草稿、默认人工批准、review 不是免审、不要把 all+auto-approve 用在非专用工作区）、Migration/回退、Known limitations（真实 dws 全量流未活体、单聊 userId 行竞态、TTL 补收、成本、不解析群名、all 不继承自聊例外、UI 不展示每子流健康）。README/`docs/002/007/009/011/013` 等与 §9.4 同步；`docs/011` 由 `pnpm docs:settings` 重新生成，不手改字段表。
- **发布状态**：本设计不创建 tag、不合并、不发布 npm、不创建 GitHub Release；后续测试报告（若创建）只记真实结果。lead 审核合并后再按其流程更新 main 坐标/标签。

## 13. 风险、未知项与 lead 评审决议

### 13.1 未验证/未知（不得在实现报告中夸大）

> **⚠ v0.11.1 修订第 6–7 条（见 §16.3）：** 第 6 条“全量流不继承自聊放行/匹配昵称时 `skip:self`”已被替代——v0.11.1 起 all-dm 中被识别为主人的消息作为自聊输入放行（不 `skip:self`），all-group 仍 `skip:self`；识别不出主人时 all-dm 不过滤而按普通 DM 进入。SF-2 身份命名空间前提仍保留、修复后的真实账号验收仍待做。第 7 条清单④“测试单聊/群均确认被本地判 self 不进入处理”改为：单聊确认被识别为自聊输入并入库/按策略回复或草稿及回声 `deferred/echo`；群确认主人自己的消息仍 `skip:self`（见 §16.3）。

1. `dws 1.0.71` 仅有 catalog/schema/两个单键 `--dry-run` 与同命令双键 `--dry-run` 的证据；**没有真实账号订阅就绪/真实消息收发/两个独立 consume 进程并发/`event stop`/TTL 回放/权限与频率限制的活体验证**。真实 payload 可能含 schema 之外的字段形态（例如某些 stream `type` 非预期、发送者字段缺失、重复投递/乱序）；实现采用防御性归一化并在 `docs/009` 标 [P]/未验证，测试仅能证明 fake 逻辑。
2. 全量单聊真实 `sender_open_dingtalk_id` 与显式行 userId 的映射仍未知；除 `open:` 行/事件带 staff id/既有线程绑定外不保证覆盖。
3. 全量群/单聊权限是否需要额外管理员授权、是否默认包含服务通知/机器人消息、是否会因为“当前用户收到的所有消息”包含大量非人工事件，都需活体验证后再决定是否加更强的通道过滤；第一版仅依赖既有 unsupported/self/broadcast 规则，不臆造服务端保证。
4. TTL 精确重放行为、断线重连去重边界、真实长时运行的消息量/数据库增长与模型成本未验证；建议在授权测试环境先以小范围观察，文档提醒先确认 `dryRun`/回复与审批模式再开启 all。
5. **发送者名单的命名空间边界（SF-1，已补文档/测试，不改闸门语义）**：`reply.blockedSenders` / `allowedSenders` 只按通道交付的 `senderId` 去首尾空白全等匹配；事件只有 `sender_open_dingtalk_id` 时 `senderId` 就是该 open id（全量群/单聊 flat 事件即如此，既有 flatten 群/单聊流无 staff id 时亦然）。因此按通讯录 `userId` 填写的条目**不会命中** open-id-only 的全量发送者：`blockedSenders` 不会屏蔽它（不判 `sender_blocked`），`allowedSenders` 仅含通讯录 userId 时则 fail-closed（`sender_not_allowed`，不放行）；只有条目也写成事件交付的 open id 才命中。设置页名单是静态字符串列表（「添加一条」手工输入原始条目），面板没有联系人选择器、也不把 userId 解析成 open id 或从事件自动生成条目；要为全量流配名单需填入通道交付的 open id，但真实事件中其稳定/可用性未活体验证。本 PR 不改 `gateReply` 的匹配，只如实写入 README/002/013/CHANGELOG/本文件/测试报告，并用策略矩阵 + Runtime 流水线回归测试固定上述四条（`brain-policy`、`pipeline-all-conversations`）。启用前勿只依赖 `blockedSenders` 屏蔽某个通讯录用户。
6. **本地自消息过滤依赖 `ownerUserId` 等值或 `ownerNick` 昵称兜底（SF-2，未活体验证，不得写成保证）**：`selfById` 比较 `ownerUserId` 与事件 `senderId`/`sender_open_dingtalk_id`；`selfByNick` 比较 `ownerNick` 去空白后与事件 `sender` 昵称严格相等；显式自聊 `dm` 例外只对 `target.kind==='dm' && target.id===ownerUserId` 生效，**全量流不继承**。`ownerUserId` 来自 `probeAuth()` 的 `user_id`/`staff_id`/open id 等别名首个可用值，而全量事件只有 `sender_open_dingtalk_id` 与 `sender` 昵称：若真实 auth 返回 staff id 而事件是另一个 open id，`selfById` 不命中，仅剩昵称严格相等的兜底，昵称缺失/不同/改名就不过滤。合成测试（`channel-normalize`）固定两种现状：`ownerUserId='u-owner-staff'` + 事件 `sender_open_dingtalk_id='od-owner-open'` 且无 `ownerNick` 时消息进入归一化结果；同一场景带匹配 `ownerNick` 时 `skip:'self'`；等值 id 仍按 `selfById` 过滤。dws skill 文档称当前用户自发消息会做 self-loop 过滤，但本插件未真机验证该上游保证，仍保留本地 self 过滤作为第二道。**在未用真实账号验证前，不得写“全量流保证过滤主人自己的消息”。**
7. **启用前活体验证清单（追加；SF-1/SF-2）**：① 真实全量群/单聊事件发送者身份字段——`sender_open_dingtalk_id` 是否总有、是否也带 staff id 或其它别名、`sender` 昵称、归一化后的 `senderId`/`senderOpenDingTalkId` 实际值；② `dws auth status --format json`（或当前版等价命令）返回的 `userId`/`staff_id`/`user_name` 等别名与值/类型，是否区分 owner 的通讯录 userId 与 open id、与事件字段如何对应；③ 名单配置可用形态——分别用通讯录 userId 与事件交付的 open id 填 `blockedSenders`/`allowedSenders`，观察真实事件 `sender_blocked`/`sender_not_allowed`/放行结果，以及设置页纯字符串保存后真实链路是否生效；④ 主人自己的账号在测试群 @ 与测试单聊各发一条，实测本地判为 self（id 等值或昵称兜底命中）而非进入分类/回复/任务，并记录昵称缺失或改名时的行为；⑤ 若依赖上游 dws 的 self-loop 过滤作额外保证，也需独立验证。以上任何一项未取得真机结果前，只按“合成测试 + fake dws 证明本地逻辑”陈述。

### 13.2 lead 评审结论与已决取舍（原待确认点已关闭，后续实现不得读旧结论）

**评审结论：整体方案通过。** 评审另要求两项必须修订，已落入本文件 §3.1、§6.1–§6.4、§9.2、§10、§11：① `at-me` 只有 `enabled` 时才作为全量已定向群消息的覆盖行，disabled 回落“显式 group 行→all 行”；② 分类前早停只按同一每消息来源 lookup 解析出的治理行判断，仅治理行为 enabled `all` 行时早停。下列 A/C/D/E 由 lead 确认接受；B 以修订后的规则为准。

1. **A（已接受）默认 `all` 行 `replyMode='review'` 的单字段含义**：一个行只有一个 `replyMode`；默认 review 也覆盖无 enabled `at-me` 行、无显式群行时被 enabled `all` 行治理的群 @ 消息（生成草稿而非自动回复）。不新增每流策略字段；显式 `at-me`/group/dm 行与 `all` 行的显式 `auto/off` 仍按各自行生效。
2. **B（已按评审修订）全量开启时群 @ 的覆盖与竞态**：只有存在第一条 **enabled** 的 `at-me` 行（`rows.find(r => r.kind==='at-me' && r.enabled)`）时，`all-group`/显式群来源的已定向群消息才统一取该 `at-me` 行，保证与 at-me 先到同策；若 `at-me` 行 disabled 或不存在，则回落显式群行→`all` 行，**不选 disabled 的 at-me 行、不产生 `target_disabled`**。完整构造的普通 `messageKind==='at-me'` 事件仍按旧逻辑（第一条 at-me 行、不加 enabled 过滤），不纳入新覆盖规则。这是全量启用后唯一有意的策略变化，已接受。
3. **C（已接受为已知限制）单聊显式 `dm` 行裸 `userId` + openid-only 新会话 all-dm 先到**：策略按未配置会话→`all` 行兜底（默认 review）；建议显式覆盖使用 `open:<openDingTalkId>` 行（能在事件里精确匹配）。第一版不引入持久别名映射、不改行身份/发现存储，不偷偷猜身份。
4. **D（已接受，并按评审修订判定基准）分类前早停**：只对 `message.kind==='group'`、`!addressed`、由 `findTargetRow` 解析到的治理行为 **enabled 的 `all` 行**、且 `(mentionOnly || settings.reply.requireMentionInGroups)` 为真的消息，在模型调用前 `defer(reason='not_addressed')`。若治理行是显式 `group`/`at-me` 行（含 disabled 显式群行），或 `all` 行 disabled/不存在，则不早停（保持既有分类/任务捕获/disabled/off 语义）；普通 at-me/单聊也不早停。不得按 `message.targetId==='@all'` 来源判断，也不额外检查 `replyMode`/`approvalMode`/发送者名单：早停条件仅为前述四项。`replyMode='off'`、`target_disabled`、`sender_blocked` 等其它硬规则仍在分类后由 `gateReply` 处理（因此对被保留进分类的路径，包括群 @、显式行治理、all 行 disabled 或 enabled all 但未要求 @ 且 off 的消息，仍可能花分类调用并产生待批准任务；默认 manual 不自动执行），成本不可能全消。
5. **E（已接受）第一版不做开启时间水位**：关闭只停订阅不删历史；重新开启可能处理 TTL 内从未记录过的旧消息，靠 `message_id` 去重，不新增 KV/设置字段。此限制写入 README/CHANGELOG/发布说明/已知限制；要求严格“仅开启之后”属于后续独立契约。

## 14. 本次设计与 Git 交付

- 初始设计提交 `ea8e08e`（`docs(ws22): design all-conversations monitoring`，仅新增本文件）；lead 设计评审后在同一分支 `feat/ws22-all-conversations`（基于 `main` `5ad6e66`，worktree `dsh-b90ea7bd-a7df`）以**新提交**修订本文件，不 amend 已发布的设计提交，仍只改本文件、不修改产品代码/主工作区、不合并 `main`。两项必须修订与 A/C/D/E 决议均以修订后的正文与 §13.2 为准。
- 后续实现子任务按任务 A/B/C/D 分工为独立 commit（建议 `feat(ws22): ...` 或 `fix`/`chore` 依实际改动），每个切片提交自己的测试并更新本文件/报告中的实际验收数字；最后由 lead 审核、全量门禁复跑、合并与版本/标签决定。若实现发现本设计与源码/协议证据不符，应先回传证据与修订建议，不静默偏离。

## 15. 实现状态与验收记录（2026-12-16 追加，不改写以上设计正文）

> 本节由实现子任务在真实运行后追加，只记录实际结果。状态：**实现、测试、文档、版本号（0.11.0）已提交到 `feat/ws22-all-conversations`；未合并 `main`、未创建/推送 tag、未发布 npm；待 lead 独立测试/审核/合并与 tag/发布决定。** 当前 `main` 已合并并打 annotated tag 的版本仍是 v0.10.1。

### 15.1 提交与文件范围

- 实现切片（本分支，基于 `88b9162`）：`5f74781` `feat(ws22): add all target row and dual-stream channel supervision`（任务 A：`src/shared/{limits,settings}.ts`、`src/channel/*`、`src/app/dingtalk-channel.ts` 及对应测试与 `tests/fixtures/fake-dws.mjs` 的测试旋钮）；`a75b839` `feat(ws22): resolve policy per message source and gate full-context group mentions`（任务 B：`src/brain/{types,policy}.ts`、`src/app/{thread-state,effects-chat,workspaces,runtime}.ts`、`src/core/engine.ts`、`src/executor/workspace.ts` 及对应测试与新增 `tests/pipeline-all-conversations.spec.ts`）；`7090fb3` `feat(ws22): add all-conversations target editor and route copy`（任务 C：`src/client/fields.tsx`、`src/client/pages/targets.tsx`、`src/shared/api.ts`、`src/app/http.ts`、`locale/{zh,en}.json` 及对应 client/api 测试）。
- 文档与版本收口提交在其后：`docs(ws22)`（README、CHANGELOG、docs/001/002/005/007/009/011/013/006/012/PROGRESS/compatibility、本文件 §15、WS22 测试报告、生成器脚本与生成结果）+ `chore(release): v0.11.0`（`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处版本号；`engines.dsh`/`dsh.compatibility`/依赖/`cordis.patch.yml` 未改）。具体哈希以 `git log` 为准。
- 与 §9 文件清单的对应关系、实际实现细节：见 [007 架构](007-architecture.md) §6.12（逐文件说明）。与 §9 的差异仅为实现粒度（例如 `src/app/workspaces.ts` 仅改 `targetThreadKey` 注释与判断；`views.ts` 无需改代码，`supportedKinds` 直接取 `TARGET_KINDS`），无静默偏离设计的行为。

### 15.2 实际执行的验证（均在上述 worktree，Windows，Node v24.15.0，pnpm 11.4.0；全部为自动化测试与 fake `dws`）（首轮实现记录；审核修复后的最终数字见 §15.4）

| 命令                                                                                                              | 实际结果                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`（改动前基线）                                                                                         | `74 passed \| 1 skipped (75)` 文件；`1219 passed \| 3 skipped (1222)` 用例；Duration `36.30s`。分支/工作树干净、HEAD `88b9162` 已确认。                                           |
| `pnpm typecheck`                                                                                                  | `$ tsc --noEmit` 退出 0、无错误（最终文档收口前复跑）。                                                                                                                           |
| 设计 §11.3 聚焦 16 个 spec（含新增 `pipeline-all-conversations.spec.ts`、`brain-classifier`、`core-engine` 增补） | `16 passed (16)` 文件，**415 passed**。                                                                                                                                           |
| `pnpm test`（首轮全量）                                                                                           | **75 passed + 1 skipped（76 files）/ 1311 passed + 3 skipped（1314）**（v0.10.1 基线新增 92 条；唯一 skipped 文件是仓库既有默认条件跳过的 `tests/knowledge-live.spec.ts` 3 条）。 |
| `pnpm build`                                                                                                      | 退出 0：CJS `lib/client.js` 332.94 kB（gzip 69.85 kB）；ESM `lib/index.js` 509.59 kB（gzip 144.53 kB）、`lib/index.d.ts` 0.90 kB；`Build complete`。                              |
| `pnpm pack:check`                                                                                                 | `pack check passed: 16 artifacts, icon 711 bytes`。                                                                                                                               |
| `pnpm format:check`                                                                                               | `All matched files use Prettier code style!`                                                                                                                                      |
| `pnpm docs:settings && git diff --exit-code docs/011-settings-contract.md`                                        | `wrote docs/011-settings-contract.md with 64 fields`；`git diff --exit-code` 退出 0（生成结果已提交、零差异）。                                                                   |

- 逐 spec 实际通过数（最终，15 个核心文件的 JSON reporter 统计 + 全量套件）：`settings` 36、`channel-targets` 28、`channel-normalize` 39、`channel-supervisor` 17、`channel-facade` 11、`brain-policy` 51、`thread-state` 9、`brain-classifier` 20、`core-engine` 33、`workspaces` 31、`session-archive` 23、`pipeline-all-conversations` 18（新增）、`client-targets` 35、`client-i18n` 8、`api-routes` 47；`pipeline-chat`/`pipeline-task`/`contract` 等其余既有 spec 在全量套件中全部通过。逐条覆盖矩阵与说明见 [WS22 测试报告](test-reports/WS22.md) §3。
- 旧用例仅按设计明确更新了 `tests/api-routes.spec.ts` 中 `supportedKinds` 的期望（三值 → 四值）；其余旧断言未删除、未放宽、未改期望（旧默认快照、普通流 argv、旧优先级、`channel-supervisor` 旧单流 12 条、`channel-normalize` 旧用例、`brain-policy` 旧 34 条、`client-targets` 旧 30 条等均保持通过）。`tests/fixtures/fake-dws.mjs` 只新增测试旋钮 `FAKE_DWS_FAIL_EVENT_KEY`（默认不设置时行为不变），不改变真实协议实现。

### 15.3 未验证 / 已知限制（必须与实现状态一起阅读；详见 [WS22 报告](test-reports/WS22.md) §5 与 [002 授权](002-authorization.md) §11）

1. **没有真实钉钉账号活体验证**：两条全量事件键的真实订阅注册、两路并发订阅的权限/限流、真实群/单聊消息收发、真实字段形状（尤其全量单聊是否总只带 `sender_open_dingtalk_id`）、停止、`--ttl` 断线回放、真实热路径排序/重复投递、真实发送与任务执行都未做。协议事实只到设计阶段本机 `dws 1.0.71` 的 `event list --category im`（存在、enabled、`rule_type=all`、无 required params）、`event schema --flatten`（两键字段集相同；顶层 `type` 区分流；含 `conversation_id`、`sender_open_dingtalk_id`、`sender`、`content`、`message_id` 等，无 `sender_staff_id`/`conversationType`/标题）与各自单键 `--dry-run`（[D] 级）；本实现任务未重新运行真实 dws，测试只证明 fake `dws` 与本地逻辑。
2. **没有 DSH 桌面端装载/重载验活**：本分支只构建了 `lib/`（`pnpm build`/`pack:check` 通过），未安装进任何桌面 profile，也未在真实宿主界面人工点击新目标行/保存/校验；UI 行为由 jsdom + Testing Library + fake fetch 组件测试证明。
3. **已接受的取舍与残余限制（非静默偏离）**：① 不做开启时间水位（重开后 TTL 内从未记录过的新消息可能被补收并受当前策略约束，`message_id` 去重）；② 显式裸 `userId` dm 行在 open-id-only 全量单聊首条先到时无法证明身份，按 `all` 行兜底（稳定覆盖用 `open:<openDingTalkId>`，不做别名映射）；③ 单字段 `replyMode` 默认 `review`——无启用 at-me/显式覆盖时群 @ 与单聊都先落草稿；④ `earlyGateForGroup` 只在治理行是启用 `all` 行时省模型调用，显式群行（含禁用/`off`）、`all` 行禁用或 `mentionOnly=false` 且全局关时仍可能进入分类并产生待批准任务（默认 `manual` 不自动执行，成本不会全消）；⑤ 对外健康只有每条逻辑目标一条聚合记录、无逐流 `health.subscriptions[]` wire 字段；⑥ `review` 草稿仍无面板发送入口（既有 v1 限制）。
4. **回退风险**：`state.db` schema 仍 v2 无迁移，但旧版（≤0.10.1）strict schema 不识别 `kind='all'`；带 `all` 行回退会被旧版读为默认 `rows=[]` 并记 warning（不重新保存时库中原始行保留、重新升级 0.11.0 可恢复）。建议先停用/移除 `all` 行再回退；详见 [006 部署](006-deployment.md) §10.7 与 [012 发布](012-release.md) §0。
5. **合并、独立复跑、tag 与发布不在本实现子任务内**：由 lead 审核后决定；本分支未合 `main`、未打 tag、未发 npm。

### 15.4 独立审核修复记录（2026-12-16 第二轮，新提交、不 amend）

- **审核状态**：lead 已收到独立审核报告（ws22-reviewer，无 blocker；独立复跑全部门禁通过：75 passed + 1 skipped files / 1311 passed + 3 skipped、typecheck/build/format/pack/docs 全过）。lead 评审确定修复方案后，由实现子任务在同一分支 `feat/ws22-all-conversations`（HEAD `23a5cb4`，worktree 干净）新增修复提交 `fix(ws22): address independent review findings`（**新 commit，不 amend 既有提交；不合 `main`、不写主工作区、不创建/推送 tag、不发布 npm**；哈希见 `git log`）。
- **代码小修（2 处行为修正）**：
  - **N-3（全量 DM creator 绑定被同名非 dm 行遮蔽）**：`src/brain/policy.ts` 的全量上下文 DM 分支 step a 改为 `rows.find((row) => row.id === lookup.targetId && row.kind === 'dm')`；只在全量上下文的 DM 绑定分支生效，`legacyTargetRow`/非全量 DM 路径不动。回归（`tests/brain-policy.spec.ts`）：rows 中先有同 id 的非 dm 行（at-me 行）后有同 id 的 dm 行，全量上下文绑定该 dm 行并按它的 `auto`/`auto-reject` 回复与审批；无全量上下文时旧路径仍由 `rows.find(id===targetId)` 先命中非 dm 行（不变）；禁用的 all 行不进入全量上下文分支。
  - **N-4（UI 单例 guard 不完整）**：`src/client/fields.tsx` 的 kind `<option value="all">` 在 `hasAll && row.kind !== 'all'` 时为 `disabled`——已有 all 行时其它行不能从下拉选择 `all`，现有 all 行自身的 all 选项仍可用以便切走；切走后其它行 all 选项与「添加全部会话」按钮恢复可用，删除 all 行后可再次添加/选择。`Settings` 页共用 `RowsField` 同样生效。回归（`tests/client-targets.spec.tsx`）覆盖禁用/自身可切走/切走后解锁/重新选择只产生一条 all/删除后按钮恢复/再次添加保存体仅一条 all（kinds `['group','all']`）。
- **文档口径修正（不改行为）**：N-1——设计 §5.3 与 [009](../009-dws-protocol.md) §4.5 的 `threadKey` 改为与实现一致：**按最终 `conversationType` 推导**（`direct`→`dm:<sender>`，否则 `group:<conversationId>`；声明值优先、不被 `deliveryKind` 直接覆盖），`kind` 仍为具体 `deliveryKind`。N-2——[013](../013-security.md) §16 改为与实现一致：raw 顶层 `type` 缺失但 `context.stream` 存在是合法回退；仅两者都不可识别或两者都有且不一致才 malformed；raw `type` 目前只读顶层（按 flatten 契约），wrapped 载荷用 `context.stream` 兜底但不做跨流校验。N-5——README 改为“发现 API `POST targets/discover` 传 `kind:'all'` 返回空候选；面板的发现入口仍只有群聊/单聊/@我”。同时按 SF-1/SF-2 在 README、[002](../002-authorization.md) §6/§11.5/§11.6、[013](../013-security.md) §2/§16、[009](../009-dws-protocol.md) §4.6/§9 第 20 条、CHANGELOG 安全段/已知限制、本文件 §13.1 第 5–7 条及 [WS22 报告](../test-reports/WS22.md) 补全发送者名单命名空间边界、本地自消息过滤的 ownerUserId 等值/ownerNick 兜底前提与启用前活体验证清单；不再使用“全量流保证过滤自己消息”或“发送者名单按 userId 精确匹配（全量保留）”这类省略命名空间的绝对措辞。
- **SF-1/SF-2 测试（只记录现状，不改 `gateReply` 匹配或 self 判定实现）**：`tests/brain-policy.spec.ts` 新增 `SF-1` 策略矩阵（open-id-only `senderId='od-open-1'` 的 all 单聊与群 @ 消息：`blockedSenders` 仅含 staff userId → 不命中、仍 `allowed` auto；`allowedSenders` 仅含 staff userId → `sender_not_allowed`；名单条目改为交付的 open id（带首尾空白）→ 分别 `sender_blocked`/`allowed`）；`tests/pipeline-all-conversations.spec.ts` 新增 SF-1 端到端回归（真实 Runtime/SQLite/effects + 假通道：staff userId 的 blocked 不屏蔽全量群 @ → 自动发送 1 条；staff userId 的 allowed 对全量单聊 fail-closed → 分类 1 次、无发送、决策 `deferred:sender_not_allowed`；open id 的 allowed 放行发送；open id 的 blocked → 决策 `deferred:sender_blocked`、无发送）；`tests/channel-normalize.spec.ts` 新增 SF-2 两个用例（staff `ownerUserId` + 不同 open id + 无 `ownerNick` → 单聊/群消息不被过滤、进入结果；同场景带匹配 `ownerNick` → `skip:'self', detail:'sender-is-owner'`，昵称不同不过滤，等值 id 仍按 `selfById` 过滤）。均未修改 `gateReply` 匹配实现或 `normalizeEvent` self 逻辑。
- **第二轮实际门禁（最终，Windows / Node v24.15.0 / pnpm 11.4.0；仅自动化与 fake dws）**：`pnpm test` **75 passed + 1 skipped（76 files）/ 1317 passed + 3 skipped（1320）**（首轮 1311，新增 6 条：brain-policy +2、channel-normalize +2、pipeline-all-conversations +1、client-targets +1；较 v0.10.1 基线共新增 98 条）；聚焦 16 spec **421 passed（16 files）**；`pnpm typecheck` 通过；`pnpm build` 成功；`pnpm pack:check` `16 artifacts, icon 711 bytes`；`pnpm format:check` 全绿；`pnpm docs:settings` 生成 64 字段后 `git diff --exit-code docs/011-settings-contract.md` 退出 0、工作树干净。逐条输出见 [WS22 报告](../test-reports/WS22.md) §4/§6。§15.2 的 1311/415/92 为首轮实现时记录；最终以 §15.4 与报告为准。
- **仍未验证**：真实钉钉账号的两条全量流订阅/并发权限/收发/停止/TTL 回放/真实发送与任务执行；真实全量事件发送者身份字段与 auth status 的 owner userId/open id 关系（SF-2）；真实账号上名单用 open id 的可用形态（SF-1）；DSH 桌面端装载/重载与人工 UI 点验。本轮 N-3/N-4 仅为单元/组件测试与假通道回归；SF-1/SF-2 仅为合成事件测试与文档口径修正，不构成活体验证。

## 16. v0.11.1 修复勘误（2026-12-16 追加；替代上述历史结论）

> 性质：运行缺陷修复 + 勘误，不改写 §1–§15 的历史设计正文与 v0.11.0 验收记录。分支 `fix/ws22-all-self-chat`（worktree `ws22-self-chat-fix`，基线已合并 `main` `6d7c3f8`）；修复提交 `99711b4`，文档/版本提交见 `git log`。版本 `0.11.1`。本修复未合并 `main`、未写主工作区、未打 tag/推远端/发布 npm、未改用户运行态 state.db/设置。根因/修复/测试的完整记录见 [WS22-fix1 测试报告](../test-reports/WS22-fix1.md)。

### 16.1 被替代的历史结论（逐项）

| 位置                                                                                                                                                             | v0.11.0 及以前（历史，已被替代）                                                                                                              | v0.11.1 现行规则                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §6.2 开头“除 at-me 覆盖外其它被选中行不因 disabled 跳过”、群消息第 2 条“显式群行优先（不管 enabled，禁用由闸门报 `target_disabled`）”、单聊 3a/3b 不看 enabled   | `all` 启用时 disabled 显式 group/dm 行仍覆盖 `all`；用户停用旧目标行后旧会话被判 `target_disabled` 无回复/不处理                              | `allActive = allRow?.enabled===true`；**`allActive===true` 时只有 enabled 的显式 at-me/group/dm 行覆盖**。群：addressed 且 enabled at-me→at-me；否则同会话第一条 enabled 显式 group 行；否则 enabled `all`。单聊：绑定/身份匹配只取 enabled 的 dm 行（绑定的 disabled 行被跳过），否则 enabled `all`。disabled 显式行被 `findTargetRow` 忽略（不返回、不报 `target_disabled`）。**`allActive===false`（all 禁用/不存在）时旧规则逐项保留**（disabled 显式行仍被返回并报 `target_disabled`、fromAll fallback、旧三字段 lookup、enabled at-me 覆盖不变）。enabled 显式行（含 `replyMode='off'`）仍优先治理；普通 `at-me` 事件旧逻辑不变 |
| §6.2/§6.3/§9.2 早停“显式群行（含 disabled）不早停”                                                                                                               | `all` 启用时 disabled 显式群行仍治理 → 未 @ 群消息不早停，进入分类                                                                            | `earlyGateForGroup` 判定框架（治理行为 enabled `all` + 未 @ 群 + `(mentionOnly                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |     | global)`）未变，但治理行随 `findTargetRow` 变化：**`all`启用时 disabled 显式群行被忽略→治理行为 enabled`all`→未 @ 群消息可早停 `deferred/not_addressed`（消息/线程/决策仍落库、零分类模型调用）**；enabled 显式群行（含 `off`）、enabled at-me 覆盖、已 @、单聊、all 禁用/删除仍不早停；all 未启用时旧行为（disabled 群行仍不早停）保留 |
| §9.2 normalize“selfConversation 仍仅 target.kind==='dm' && target.id===ownerUserId：全量单聊流不继承自聊放行”、§12/§13.1 第 6 条、§15 及 README/002/009/013 旧句 | all-dm 流中主人自己的消息（id 等值或昵称兜底命中）被 `skip:'self'` 丢弃；v0.11.0 运行态 `o2o_all received=2 dropped=0` 但 state.db 无 DM 记录 | `selfAccepted = selfConversation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |     | (isAll && deliveryKind === 'dm')`。**全量单聊流（`all`目标且具体`deliveryKind==='dm'`，`o2o_all`）中被 `selfById                                                                                                                                                                                                                        |     | selfByNick`识别为主人的发送者不再`skip:'self'`，作为自聊输入继续**（`kind:'dm'`、`targetId:'@all'`、`conversationType:'direct'`、`threadKey:'dm:<senderUserId>'`、`addressed:true`；入站/去重/分类/回复/任务/审批；按 enabled `all` 或 enabled 显式行策略回复/草稿/审批）。**全量群流（`all-group`）主人自己的消息仍 `skip:'self'`**；显式目标与显式自聊 `dm` 行旧放行路径、`open:`dm 行仍过滤等不变。助手回帖回流（也是主人发送者）被接受为入站后，由分类前`isEcho`（同一 `threadKey`最近 outbound 正文比对）判`deferred / echo`、模型不调用、不重复发送；`compose`echo 检查仍为兜底。放行只绕过 self 丢弃，不绕过发送者名单（按交付`senderId`，通常为 open id）、广播、限流、防环、AI 角标、审批 |
| §13.1 第 6 条 SF-2“全量流不继承/昵称命中则 skip”“未匹配时按普通 DM 进入”等                                                                                       | 把“全量流过滤主人消息”当作旧规则；SF-2 边界说明需随新语义改写                                                                                 | **SF-2 身份命名空间边界保留**：识别仍是 `ownerUserId` 等值或 `ownerNick` 与事件 `sender` 严格相等；auth 返回 staff id 而事件只带另一 open id 时 id 不命中，只剩昵称兜底。**识别不出主人时（昵称缺失/不同/改名等）all-dm 不判 self，而是按普通 DM 进入**（发送者 open id、`addressed:true`；可能按 `all.replyMode='auto'` 自动回复或生成草稿）；all-group 识别不出时按普通群消息进入（按正文 @ownerNick/`@我` 判 addressed）。所以不能说“全量流保证过滤主人自己的消息”或“all-dm 一定被视为自聊”；识别出主人时 all-dm 为自聊输入、all-group 为 `skip:'self'`                                                                            |
| §12 发布说明/§15 状态中“v0.11.0 实现候选待合并”                                                                                                                  | 分支候选未合并未装载                                                                                                                          | v0.11.0 已合并 `main` `6d7c3f8`（未观察到 annotated tag，未发布 npm），运行实例报告 `0.11.0`；v0.11.1 修复候选在本分支，未合并/未打 tag/未发布，修复后真机验收由 lead 之后执行                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

### 16.2 修复实现要点

- `src/channel/normalize.ts`：计算 `selfConversation`（显式裸 dm 自聊行）与 `selfById`/`selfByNick` 后，改判定为 `selfAccepted = selfConversation || (isAll && deliveryKind === 'dm')`；`!selfAccepted && (selfById || selfByNick)` 才 `skip:'self'`。未新增字段、未改变识别信号，未放宽 all-group 或普通显式目标。
- `src/brain/policy.ts#findTargetRow`：增加 `overridesAll(row) = !allActive || row.enabled === true`；群消息显式 group 行查找、单聊全量上下文 creator 绑定 dm 行与身份匹配 dm 行均加 `overridesAll(row)`；enabled at-me 覆盖保持 `row.enabled===true`（原有）。其余 fallback（`fromAll || allActive` 返回 `allRow`、`fromAll` 旧分支、`undefined` target_missing）不变。`approvalModeFor`/`gateReply`/`earlyGateForGroup` 全部经同一 `findTargetRow`，因此自动跟随治理行（disabled 旧 dm 线程 → enabled `all` 的 `replyMode`/`approvalMode`；disabled 群行 → enabled `all` 并可早停）。
- **诊断场景结果**：`all` enabled（`mentionOnly:true, replyMode:'review', approvalMode:'manual'`）+ 旧测试主人 dm 行 disabled + 既有线程 `dm:owner-open-id` `targetId=owner-staff-id`：归一化接受主人 all-dm 消息（id/昵称识别，不 `skip:self`），消息落库、线程推进、决策生成（`review`→`drafted` 不发/不入 outbound pending；`all.replyMode='auto'`→分类并发送 `{kind:'dm', conversationId:'owner-open-id', peerUserId:'open:owner-open-id'}`），助手回复回流同会话同文本→`deferred/echo` 模型不再调用/无新发送。若显式测试主人 dm 行仍 enabled（`auto` + `auto-approve`），它优先于 `all` 并自动回复/审批。旧行保持 disabled 时由 enabled `all` 接管（不再 `target_disabled`）。
- **影响面**：仅 `src/channel/normalize.ts`、`src/brain/policy.ts` 两个生产文件；无 schema/设置字段/UI/locale/路由/依赖改动；`engines.dsh`/`dsh.compatibility` 未改；版本 patch `0.11.1`（`package.json`/`PLUGIN_VERSION`/`check-pack`）。`gateReply` 的发送者名单匹配、`normalizeEvent` 的 self 识别信号、`earlyGateForGroup` 判定框架均未改。未新增 review 草稿发送 UI/API。

### 16.3 测试与验证记录（实际结果，详见 [WS22-fix1 报告](../test-reports/WS22-fix1.md)）

- 修订旧断言（按 v0.11.1 新决议，5 条旧测试；每条均记录理由）：`brain-policy` 的“all 启用 + disabled 显式群行仍优先→target_disabled”（改为 enabled `all` 接管/可早停）、`earlyGateForGroup` E(a)“disabled 显式群行不早停”（改为被忽略→all→`not_addressed`）；`pipeline-all-conversations` 的 E(a) disabled group 集成（改为 0 分类调用 `deferred/not_addressed`）；`channel-normalize` 两条 SF-2/全量流旧断言（all-dm 主人消息由 `skip:self` 改为自聊输入放行；匹配昵称时 all-dm 接受、all-group 仍 `skip:self`、等值 id 同样）。`all` 禁用/不存在旧路径、enabled 显式行优先、显式自聊旧路径等均保留并通过。
- 新增回归：`brain-policy` +4（disabled bound dm 线程→all、disabled 身份 dm 跳过/首个 enabled 命中、enabled 显式 dm（含 `auto`/`off`）仍优先、all 禁用/不存在旧 disabled 行仍 `target_disabled` 与旧群路径）；`pipeline-all-conversations` +5（enabled `all` + disabled 旧 dm + 预置旧线程：auto 入库/决策/回复 `open:<owner open id>` + 同文本回帖 `deferred/echo` 零额外模型调用；review 入库/草稿不发送；enabled 显式 dm 优先自动回复；all-group 主人消息仍 `skip:self`；disabled 显式群行忽略后 addressed auto 回复）；`channel-normalize` 41 条内扩充 all-dm/all-group、等值 id、无匹配昵称普通 DM、显式目标不变等断言。
- 结果：原 16-spec 聚焦组 **430 passed**（v0.11.0 421+9；另扩展 17 spec 含 brain-classifier/core-engine 447 passed）；全量 `pnpm test` **75 passed + 1 skipped（76 files）/ 1326 passed + 3 skipped（1329）**（v0.11.0 基线 75/1317/3，净增 9）；`pnpm typecheck`、`pnpm build`、`pnpm format:check`、`pnpm pack:check`（16 artifacts / icon 711 bytes，版本断言 0.11.1）、`pnpm docs:settings`（64 fields 且 `docs/011` 零差异）详见报告。
- **未验证（修复后真机验收由 lead 之后做）**：v0.11.1 的 all-dm 自聊真实事件入库、真实回复送达、真实回声 `deferred/echo`、all-group 真实主人消息过滤、真实任务/审批、停止/TTL 回放/并发权限/限流等尚未真机验证；v0.11.1 未在运行中的 DSH 重载。v0.11.0 运行态只证明装载/两流 ready/group-all receiving 与早停以及旧缺陷事实。SF-2 身份命名空间边界/识别不出主人时 all-dm 按普通 DM 进入、SF-1 名单只按交付 `senderId`（all-dm 放行不绕过名单）仍为已记录限制。
