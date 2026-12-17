# WS23 · 消息审核收件箱设计及实施计划

> **当前状态（2026-12-17）：v0.12.1 · WS23 审核历史目标会话纠正已合并 `main`** — 已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；未打 tag、未发布 npm/GitHub Release；本次仅文档合并坐标回填提交见 `git log`。来源分支 `fix/ws23-review-history-conversation`（worktree `dsh-4a7cc911-900c`，基线 `main` `b68627d`），代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`；独立规格/质量复审通过；合并前独立 verifier 在 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 在主检出 `E:\DSHWork\dsh-Whale-chan-Assistant` 于 `main` `c2ca023` 实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**，Duration **41.97s**；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN。管理 API 仍 27、设置仍 64/11、面板仍 9 页签、schema 仍 v3，无 schema/API/设置/客户端变更。**本文 §4.2（及 §6 中 `outbound.thread_key`/`outbound_thread_sent` 作为历史查询目的的说明）是 v0.12.0 的历史设计，已被 v0.12.1 替代**：审核历史不再由本地 `messages`/`outbound` 按 `thread_key` 投影，而只读**目标会话的 DWS 最近 5 条可读文本**（群 `--group <conversationId>`；单聊按目标 peer `--open-dingtalk-id`/`--user`；时间升序、同秒按 raw desc 反转；空文本/媒体/系统跳过；不缓存/不落库/无本地回退）；`outbound.thread_key` 列/索引/回填保留仅 schema 兼容、不再是历史读源。完整纠正记录见 §13.8 与 [WS23 历史会话纠正设计](WS23-history-conversation-fix.md)、[WS23-fix1 测试报告](../test-reports/WS23-fix1.md)。
> 历史状态（v0.12.0，审核历史口径已被 v0.12.1 替代）：**v0.12.0 已通过 [PR #3](https://github.com/Yeying-official/dsh-whale-chan/pull/3) 合并到 `main`，merge commit `c05a880`（parents `1d2702b` + `6d972c1`）；提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`；已构建/验证；未打 tag、未发布 npm/GitHub Release**。合入前实现/独立审核/final-verifier 最终独立验证通过（HEAD `b1cd704`，首次即通过；仅 F1 文档状态由后续仅文档回填关闭）；合并后主检出独立验证通过（§13.7 / [WS23 验收报告](../test-reports/WS23.md) §11）。真实钉钉发送、真实浏览器/DSH 桌面端 E2E、真实读屏验收仍待后续。§1–§12 保留 2026-12-16 设计评审时的原始设计正文（其中 §12“未完成后端/前端/测试/版本”是设计阶段当时状态，不随后事改写）；实施偏差、独立审核发现与修复、实测证据见文末 **§13 实施与审核记录**。
> 目标版本：`0.12.0`。工作树：`dsh-4a7cc911-900c`。
> 关联：[001 领域模型](../001-domain.md)、[002 授权与回复策略](../002-authorization.md)、[005 面板](../005-panel.md)、[007 架构](../007-architecture.md)、[011 设置合约](../011-settings-contract.md)、[013 安全](../013-security.md)、[WS22 全部会话](WS22-all-conversations.md)。
>
> **v0.12.1 勘误提示（2026-12-16）**：本文 §4.2「历史消息的选取规则」和 §6 中把 `outbound.thread_key` / `outbound_thread_sent` 当作审核历史归属/查询依据的设计，**已被 v0.12.1 替代**；当前历史来源、DWS 只读契约、降级与限制以 §13.8 与 [WS23 历史会话纠正设计](WS23-history-conversation-fix.md) 为准。§1–§12 原始设计正文与 §13.1–§13.7 的 v0.12.0 实施/审核/合并记录保留为历史快照，不代表当前版本的审核历史行为。

## 1. 目标与非目标

### 1.1 目标

为所有经 `review` 闸门产生、且仍待人工处理的 `drafted` 决策提供统一的**审核收件箱**。

1. 在面板新增「审核」页签，列出待处理草稿：草稿原文、目标会话，以及该线程最近 5 条双方历史消息。
2. 人工只能二选一：
   - **原样批准发送**：草稿正文与目标均不可改，批准后进入既有发送链路。
   - **驳回不发送**：草稿不进入发送链，不产生任何外发。
3. 批准前绝不外发。生成草稿、查看草稿、批准前加载历史均不排队 `send`；批准与驳回都不重新调用模型、不重新生成或润色草稿。
4. 批准后的唯一发送路径是既有 `Engine.queueReply → Outbound → effects.enqueue('send', ...)`，由既有 Outbound/发送层投递、记录回执并由 `resumeOutbox` 恢复 pending。不得为审核页另造通道调用或第二条发送路径。
5. 批准只表示“人工已授权且已进入发送队列”。最终是否送达仍以既有 Outbound 状态为准；`sent` 才表示通道已确认，`unknown` 不自动重发。
6. 审核决定以人工批准时落库的意图为准：若目标行之后被停用、删除或修改回复/审批模式，**不撤销人工已批准的发送**。

### 1.2 非目标

- 不提供编辑草稿、改写正文、选择其他目标、切换会话/联系人或转发。
- 不提供重新生成、重新分类、重跑模型或“批准时让模型补一句”。
- 不提供批量批准/驳回、驳回理由、批注、自动批准、定时发送或撤回已批准发送。
- 不新增 `approved` 决策状态，不新增 Outbound 状态，不改变自动回复的业务语义。
- 不新增设置字段；不通过审核页修改目标行、回复模式、审批模式或发送者名单。
- 不提供实时推送、全文搜索或按线程/发送者筛选；使用手动刷新与游标加载更多。
- 不保证网络层面的“恰好一次送达”。本设计保证同一决策只生成一个 Outbound、至多一个发送效果；结果不确定时保留 `unknown`，不自动重发。
- 本设计提交不修改代码、测试、locale、`package.json` 或其他产品文件，也不执行 Git 写命令。

## 2. 架构与处理边界

### 2.1 分层职责

| 层                        | 职责                                                                                                                                                                                                        | 明确禁止 / 边界                                                                         |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 管理 HTTP                 | 解析路径参数、查询游标与 `limit`，调用 app 层的 `ReplyReviewService`，将结果或稳定错误映射为 HTTP 响应。审批/驳回只从路径取决策 id。                                                                        | 不拼发送目标、不读取请求体中的正文/目标、不写 SQL、不直接调用通道或 `effects.enqueue`。 |
| app：`ReplyReviewService` | 同步校验决策状态与上下文；读取持久化的决策、原消息和线程；以既有 `threadTarget(thread, message)` 求发送目标；正文只取 `decision.draft.text`；调用领域命令并 enqueue。另负责收件箱分页、目标投影与历史查询。 | 不调用通道、不写 SQL、不重新运行模型、不重新读取目标政策来决定是否撤销批准。            |
| 领域：`Engine`            | 持久化的状态迁移、Outbound 归属、幂等与审计事件：`queueReply`、新增 `rejectDraftReply`。                                                                                                                    | 不感知 HTTP、UI、历史投影；不发送消息。                                                 |
| Outbox / effects / 发送层 | 既有 `send` effect、待发送状态、通道回执、失败处理与 `resumeOutbox`。                                                                                                                                       | 审核功能不新增 effect 类型、不直接调用发送层、不在回执未确认时声称送达。                |
| 客户端                    | 只读展示收件箱，提交决策 id，在确认弹窗中重复展示不可编辑的原文与目标，并处理 pending、错误和刷新。                                                                                                         | 不提交正文/目标作为发送依据；不自动重试 mutation；不从客户端计算结果决定收件人或正文。  |

新功能的管理面只有三个编排入口：列出待审核项、批准、驳回。批准和驳回沿同一条服务校验与领域命令边界完成；页面不直接复用自动回复的触发入口。

### 2.2 批准：从人工确认到既有 Outbound

1. 用户在确认弹窗中确认后，客户端仅以决策 id 调用批准路由。
2. `ReplyReviewService` **同步**校验并读取：
   - 决策存在，且当前状态为 `drafted`；否则按 §5 返回 `404 unknownDecision` 或 `409 notReviewable`。
   - 持久化的原消息、线程以及由 `threadTarget(thread, message)` 推导出的可发送目标。目标缺失或上下文不足以证明目标时，不推进状态，返回 `409 reviewContextMissing`，草稿保留，仍可驳回。
   - 若已有 Outbound 但其状态或归属与当前决策不一致，必须 fail-closed：不绑定旧 Outbox、不把旧 Outbound 当成这次批准的结果，也不新建第二次发送。
   - 手动批准路径的幂等键固定为 `reply:<decisionId>`。
3. 正文只能来自持久化的 `decision.draft.text`。服务把该原文、由持久上下文求得的发送目标、决策 id 与人工审核来源交给 `Engine.queueReply`。不 trim、不改写空白、换行或 emoji；现有发送层的 AI 角标等展示规则不变。
4. `Engine.queueReply` 在**同一领域命令**中：
   - 将决策从 `drafted` 推进到 `sending`；
   - 写入一个 `pending` 的 Outbound，并写入其 `thread_key`（取 `decision.threadKey`）；
   - 因调用方提供了人工审核来源，追加 `reply.approved { decisionId, outboundId, idempotencyKey }`，并保留既有 `reply.queued { decisionId, outboundId, idempotencyKey }`；
   - 默认自动回复调用不提供人工审核来源，因此不追加 `reply.approved`，原有状态/事件/发送行为不变。
5. 命令返回新建的 Outbound 后，服务调用 `effects.enqueue('send', ...)`。**命令与 enqueue 之间不得 `await`**：两者在同一个同步执行片段内完成，期间不插入另一个批准/驳回请求或定时器让出。随后才向 HTTP 返回 `ReviewAction`。
6. `send` effect 与发送层继续按既有幂等、pending、回执和恢复规则工作。目标行此后的停用、删除或模式修改不回溯已入队的人工批准。

批准路由的成功响应不代表发送层已调用通道，更不代表对方已收到；它只对应“决策已是 `sending`，Outbound 已入队”。

### 2.3 驳回

1. 客户端在确认弹窗中确认后，仅以决策 id 调用驳回路由。
2. 服务校验决策仍为 `drafted`；驳回不要求存在可发送目标，因此目标或部分上下文缺失时仍允许驳回该草稿。
3. 调用 `Engine.rejectDraftReply(decisionId)`，命令只允许 `drafted → rejected`，追加 `reply.rejected { decisionId }`，返回 `ReviewAction`，其中 `action='rejected'`、`status='rejected'`、`outboundId=null`。
4. 驳回不创建 Outbound、不写 `thread_key` 的新值、不调用 `effects.enqueue`、不触发发送层。已 `rejected` 的决策不再出现在待审核列表。

### 2.4 并发、幂等与恢复

- 领域命令同步串行执行。批准与驳回同时到达时恰有一个胜出，另一个看到非 `drafted` 状态并返回 `409 notReviewable`；重复批准不会第二次进入成功分支，也不会再 enqueue 第二个 `send`。
- `reply:<decisionId>` 是每个决策唯一的批准幂等键。对于人工批准，若 idempotency key 已命中 Outbound，但对应决策状态或 Outbound 归属不一致，必须 fail-closed；不能沿用“命中就重绑”来覆盖异常状态。默认自动回复路径保持原有契约。
- 批准命令已提交、但 `enqueue` 前进程崩溃时，持久化事实是 `sending` 加一个 `pending` Outbound、没有待执行 effect。重启后的 `resumeOutbox` 按既有机制为 pending Outbound 补建发送，不重新执行模型、不重新批准，也不产生第二个 Outbound。
- 已经发出但回执不确定时，沿用 Outbound 的 `unknown` 语义：不自动重发。通道已停止时批准仍可留下 `pending` Outbound；通道恢复后由既有恢复机制继续，而非审核页直接调用通道。
- 新路由依赖已装配的 `ReplyReviewService`；未装配时新路由返回 `503`。既有 24 条路由及其行为不因本功能改变。

## 3. 领域状态、事件与 Outbound 归属

### 3.1 决策状态

`DecisionStatus` 增加终态 `rejected`。人工批准继续使用既有 `draft → sending` 迁移，不增加 `approved` 状态。

```text
drafted ──人工批准 / queueReply──> sending ──replySent────> sent
                                         ├──replyUnknown──> send_unknown
                                         └──replyFailed───> send_failed
drafted ──rejectDraftReply───────> rejected
```

`rejected` 只能由 `draft` 经驳回产生；`sending` 及其后的发送回执状态由既有回执命令推进。审核页不提供对 `sending`/终态的取消、重发或再次驳回。

### 3.2 领域操作与事件

| 操作 / 事件                                          | 约束与数据                                                                                                                                                                          |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Engine.queueReply` 的人工审核来源（可选）           | 仅人工批准传入。在既有命令内追加 `reply.approved { decisionId, outboundId, idempotencyKey }`，既有 `reply.queued` 保持不变；两个事件都不含正文。自动回复不传该来源，事件集合不变。  |
| `Engine.rejectDraftReply(decisionId)`                | 仅允许 `drafted → rejected`；写入决策并把 `updatedAt` 推进到当前命令时间；追加 `reply.rejected { decisionId }`，不产生 Outbound。不得把 `rejected` 用于其他状态或让其他命令复活它。 |
| 既有 `reply.sent` / `reply.unknown` / `reply.failed` | 人工批准与自动回复共用，回执仍由既有通道/Outbox 流程驱动；语义不改。                                                                                                                |

事件数据只含决策、Outbound、幂等键等标识，不含草稿正文、历史正文、昵称或凭证。审计与领域事件不因审核新增正文落盘。

### 3.3 Outbound 的线程归属

- Outbound 增加可空列 `thread_key`，用于把一条外发精确归属到一个线程；同时增加 `(thread_key, status, sent_at)` 索引，服务“某线程已发送、按时间取最新”的历史查询。
- 新写入：`queueReply` 把 `decision.threadKey` 写入 Outbound；`queueFollowup` 写入调用方传入的 `threadKey`。NULL 不用于新写入的这两类记录。
- 历史记录只在 §6 能证明归属时回填；无法证明的旧行保持 NULL。不得用正文相似、联系人推测、目标类型或时间接近来补归属。
- Outbound 的状态联合、幂等键、目标字段、正文、回执字段均不改。发送层仍只按既有 Outbound 目标发送。

## 4. 审核视图模型：目标与历史

### 4.1 Wire 类型

```ts
type ReviewItem = {
  id: string
  draft: {
    text: string
    researched: boolean
    sources: string[]
  }
  target: ReviewTarget | null
  history: {
    status: 'ok' | 'unavailable'
    items: ReviewHistoryItem[]
  }
  createdAt: string
  updatedAt: string
}

type ReviewTarget = {
  title: string
  conversationType: 'group' | 'dm'
  threadKey: string
  targetId: string
  conversationId: string
  peer?: string
}

type ReviewHistoryItem = {
  id: string
  direction: 'incoming' | 'outgoing'
  authorId: string
  authorName: string
  text: string
  at: string
}
```

- `ReviewItem.id` 是决策 id。`draft` 原样投影持久化草稿的 `text`、`researched`、`sources`；不重新生成，不对正文做规范化或截短显示数据。
- `createdAt`、`updatedAt` 取决策持久化时间。列表排序依据是 `updatedAt`，不是最近一条消息时间。
- `ReviewTarget` 只从持久化原消息与线程投影，不重新运行回复闸门或读取当前目标行。标题优先取已持久化的会话标题，不回显凭证；类型为群聊或单聊；`threadKey`、`targetId`、`conversationId` 为持久化上下文；单聊且可确定对端时才提供 `peer`。无法构造完整可发送目标时 `target` 为 `null`，不得填猜测值。
- `history.status='unavailable'` 时 `items` 为空，表示历史读取失败或不可证明，不表示该会话没有消息。

### 4.2 历史消息的选取规则（v0.12.0 历史设计；已被 v0.12.1 替代，见 §13.8）

> **版本注记**：本小节为 v0.12.0 当时的本地 `thread_key` 历史投影设计，v0.12.1 起已退役；当前请读 §13.8 与 [WS23 历史会话纠正设计](WS23-history-conversation-fix.md)。

审核历史是对同一线程的只读摘要，不是新的消息账本；只组合既有持久化数据，不写回消息、不改变 Outbound 状态。

| 方向            | 数据来源                          | 纳入条件                                                                                                                                                                                                                                                      |
| --------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 入站 `incoming` | `messages` 中该线程的原始消息投影 | `authorId`、`authorName` 取持久化发送者信息，正文取原文，`at` 取 `messages.at`。排除对应决策 `reason='echo'` 的入站回流，避免它和真正的出站记录重复出现。相同正文的不同入站消息是不同事实，不按文本去重。                                                     |
| 出站 `outgoing` | `outbound` 中精确属于该线程的记录 | 必须同时满足 `thread_key = 该线程`、`status = 'sent'`、`sent_at IS NOT NULL`；`at` 取 `sent_at`，正文取 Outbound 持久化文本，作者取该出站记录的发送者投影。`pending`、`unknown`、`failed`、`dropped` 均不算作已发送历史，包括有尝试记录但没有确认送达的情况。 |

- 仅纳入按 `thread_key` 精确归属的消息；不从相似联系人、标题或正文推断跨线程消息。不同线程即使文本完全相同也互不混入。
- 对每个线程先按时间取**最新 5 条**合并后的双方历史，再把这 5 条按时间**升序**返回（从较早到较晚），供界面从左到右/从上到下阅读。取数与排序不得把“全局最新 5 条”误当成“每线程最新 5 条”。
- 入站回流通过 `reason='echo'` 排除；其他同文本消息不去重。出站只认 `sent`，所以刚批准、仍在 `pending` 或已 `unknown` 的外发不会出现在历史里伪装成已发送。
- 空线程历史返回 `{ status: 'ok', items: [] }`；查询失败或无法建立一致归属时只把该卡的 `history` 降级为 `{ status: 'unavailable', items: [] }`。

### 4.3 收件箱投影与降级

- 列表只包含 `status='drafted'` 的决策。已批准进入 `sending`、已回执、`rejected`、`deferred` 等不在列表中。
- 草稿文字可读就必须可查看。目标/上下文缺失时仍返回该条、保留草稿原文，供用户理解与驳回；不能因无法批准就把卡片删掉或把整页变成 500。
- 历史不可用只降级该卡历史区，不妨碍查看草稿/目标、执行驳回或让整页继续工作；该卡的批准禁用，历史恢复后才能重新评估。目标/上下文缺失时同样禁用批准、保留驳回；直接调用批准 API 也必须由服务再次校验并拒绝，不能只靠 UI 禁用。
- 分页查询不得逐项查询历史或逐项取目标，造成 N+1。实现使用一次分页查询选出的决策集合，配合 CTE/窗口函数一次取回整页所需历史并截到每线程最新 5 条，再批量取目标上下文（避免逐项查询）。投影在内存中按线程分组、升序输出，不改变任何持久化数据。

## 5. 管理 API 契约

基地址沿用现有管理 API 前缀。新增 3 条路由，管理 API 总数由 **24 → 27**；设置字段仍 **64 字段 / 11 block**，不新增设置项。

| 方法与路径                              | 用途                             | 请求                                                                                           |
| --------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------- |
| `GET reviews?cursor=<opaque>&limit=<n>` | 读取待审核页                     | `limit` 默认 20，整数范围 1..100；`cursor` 为不透明键集游标。坏游标或非法 `limit` 返回 `400`。 |
| `POST reviews/:id/approve`              | 原样批准决策 `id` 并进入发送队列 | 无请求体业务字段；决策 id 只来自路径。                                                         |
| `POST reviews/:id/reject`               | 驳回决策 `id`，不发送            | 无请求体业务字段；决策 id 只来自路径。                                                         |

### 5.1 列表

- 只返回 `drafted`。排序固定为 `updatedAt DESC, id DESC`；游标绑定此排序，承载上一页末项的位置，下一页严格从其后继续，不能因页内插入/删除重复或漏项到已见位置。
- 响应：

  ```ts
  type ReviewPage = {
    items: ReviewItem[]
    nextCursor: string | null
  }
  ```

  `nextCursor` 在还有下一页时为不透明字符串，末页为 `null`。客户端不解析、不自行拼造游标。`limit` 为 0、负数、超过 100、非整数或无法解析，以及伪造/损坏/不适用于当前排序的游标，都返回 `400`，不得静默改回默认值。

- 查询失败不得用空页伪装成功；历史局部的降级见 §4。

### 5.2 动作响应

```ts
type ReviewAction = {
  decisionId: string
  action: 'approved' | 'rejected'
  status: 'sending' | 'rejected'
  outboundId: string | null
}
```

- 批准成功：`action='approved'`、`status='sending'`、`outboundId` 为本次入队的 Outbound id。`approved` 仅表示已入队，不表示送达；送达结果只能从既有 Outbound 状态观察。
- 驳回成功：`action='rejected'`、`status='rejected'`、`outboundId=null`。
- 请求体中的 `text`、`target`、`conversationId`、`peerUserId`、`threadKey`、`status`、`outboundId` 或其他任何业务字段均不参与结果；即使客户端发送了它们，服务也只读路径 id 与持久化数据。不得把请求体当作覆盖或二次发送的入口。

### 5.3 状态码与稳定错误

| HTTP                       | 条件                                                                                                                                                                          | 结果 / 客户端应理解                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `200`                      | 列表成功、批准成功或驳回成功                                                                                                                                                  | 分别返回 `ReviewPage` 或 `ReviewAction`。                                                               |
| `400`                      | 列表 `limit` 越界/非法，或 `cursor` 无法解码/校验失败                                                                                                                         | 拒绝请求，不返回猜测页。                                                                                |
| `403`                      | 既有管理面准入失败（如缺少同源请求守卫头）                                                                                                                                    | 沿用既有鉴权结果，不泄露审核正文。                                                                      |
| `404 unknownDecision`      | 动作路径的决策 id 不存在                                                                                                                                                      | 客户端说明该项已不存在/已被处理并重载列表。                                                             |
| `405`                      | 对新路由使用非约定 HTTP 方法                                                                                                                                                  | 方法不允许，不产生状态变化。                                                                            |
| `409 notReviewable`        | 决策非 `drafted`（包括已 `sending`、`sent`、`send_unknown`、`send_failed`、`rejected` 等）；重复/并发失败方；或人工批准遇到已有 Outbound 但状态/归属不一致的 fail-closed 情况 | 不产生第二份 Outbound/发送或错误绑定；客户端说明该项已处理或当前不可审核并重载。                        |
| `409 reviewContextMissing` | 草稿可读，但批准所需的持久上下文或可发送目标无法证明/已缺失                                                                                                                   | 批准不推进决策、不创建 Outbound；草稿保留供驳回。客户端禁用批准并显示上下文缺失，不可把它显示成已发送。 |
| `503`                      | 新路由所需 `ReplyReviewService` 尚未装配                                                                                                                                      | 新功能暂不可用；旧路由行为不变。                                                                        |

上表稳定错误码是客户端分支依据，不靠匹配人类文案。未列出的传输失败、超时或未知 5xx 不得推断批准/驳回成功。

### 5.4 安全与隐私边界

- 新路由沿用既有管理面的同源准入与请求守卫；不因为“只是展示草稿”放宽为无守卫接口，也不添加跨源访问。
- GET 会返回待发送草稿原文与历史消息，属于本机管理面的敏感内容；不复制到 URL、日志、审计摘要或新事件字段。POST 的成功审计只有动作与标识，不含正文。
- 请求体不是数据来源。即便存在恶意 JSON、超长文本或伪造目标，只要决策状态/目标上下文不合法，结果只由服务校验决定。
- 审核页不直接写库；人工批准的领域事实由 `Engine` 落库，HTTP 和客户端均不能越过状态机。

## 6. Schema v3、迁移与回退（历史设计；其中审核历史读源已被 v0.12.1 替代）

> **v0.12.1 注记**：schema v3 的列/索引/回填与迁移规则仍保留（旧程序不能打开 v3、升级前备份、回退恢复备份）；但 `outbound.thread_key`/`outbound_thread_sent` 自 v0.12.1 起不再是审核历史读源，仅保留 schema 兼容。审核历史来源见 §13.8 与 [WS23 历史会话纠正设计](WS23-history-conversation-fix.md)。

### 6.1 变更

- `state.db` schema 版本由 **v2 → v3**，只做单向增量迁移：
  1. 给 `outbound` 增加可空列 `thread_key`；
  2. 建立 `(thread_key, status, sent_at)` 索引；
  3. 按下列可证明关系回填旧 Outbound 的 `thread_key`。
- 不修改或删除旧消息、决策、草稿、Outbound 状态/正文/回执、任务或其他表数据；不更改任何已有发送语义。新库直接以 v3 建立最终形状；已有 v2 库升级到 v3，并保留全部 v2 数据。
- 迁移成功提交后才视为 v3；已是 v3 的库重新打开不重复建列、不重复回填、不改写任何时间或状态。

### 6.2 历史回填只做有证据的归属

| 来源                         | 可证明的归属规则                                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 历史人工/自动回复的 Outbound | 只按 `decisions.outbound_id` 指向该 Outbound 的精确关联，回填对应 `decisions.thread_key`。                                                                                            |
| 历史任务成果回帖的 Outbound  | 只按既有幂等键前缀 `task-finish:<taskId>:` 识别任务回帖，再以该 `taskId` 对应 `tasks.thread_key` 回填。前缀匹配须能唯一解析任务；不是任意以 `task-finish:` 开头的字符串都当作可证明。 |

同一旧行若两类规则都不能证明归属，`thread_key` 保持 **NULL**，不猜、不使用正文相似度、不按时间或联系人补。NULL 是旧数据的合法未知归属，不参与 §4 的精确历史查询。新写入的两类 Outbound 按 §3.3 直接写入归属，不依赖回填。

### 6.3 兼容与不可逆边界

- **前向兼容 v2 数据**：新版本能够打开已有 v2 库并完成迁移；升级不要求用户导出/重写设置，旧自动回复在新 schema 下仍只产生一次发送。
- **旧程序不能打开 v3**：v3 不是可由旧程序降级读取的格式。升级前必须停止写入并按既有备份方式保存可一致恢复的 `state.db` 备份；这是回退的前提。
- **只前进不倒退**：不接受旧程序直接指向 v3 库，也不提供原地降 schema 的工具。需要回退时，停止新版本，保留当前 v3 文件用于排查，再恢复升级前备份并以旧版本启动。仅替换程序文件不能撤销 schema 或回填。
- 升级说明与发布文案必须明确写出 **schema v3、升级前备份 `state.db`、回退只能恢复备份**；不得把“删除新增列后继续用旧库”描述成受支持的回退方式。

## 7. 前端：审核页签与交互

### 7.1 入口与数据状态

- 新增「审核」页签（第 9 个页签），在 panel 的 tabs、app 路由/视图、locale 中接线；URL hash 为 `#reviews`，沿用现有页签持久化与刷新语义。中英文页签名同步。
- 进入页签读取 `GET reviews`，默认 20 条；滚动/分页由“加载更多”请求下一页并追加，使用响应 `nextCursor`，末页无更多时不显示可点按钮。刷新是第一页的重新拉取。
- 不提供 WebSocket、SSE 或后台自动轮询；批准/驳回成功、刷新、加载更多和错误恢复时重新拉取。切换页签卸载旧数据，不保留可操作的过期卡片状态。
- 首次加载显示骨架/加载态；无待审项显示本地化空态；列表请求失败显示错误与重试；加载更多失败保留已加载卡片，仅就下一页提供重试，不把已有数据清空。

### 7.2 审核卡片与只读投影

- 每张卡按决策 id 标识，只读展示：
  - **草稿原文**：完整只读文本，不用输入框/可编辑区域；保留已有空白、换行与 emoji，不截成列表摘要。
  - **目标会话**：标题、群聊/单聊类型、`threadKey`、`targetId`、`conversationId`，有对端时显示对端信息；缺失时显示本地化“目标/上下文缺失”，不拼造目标。
  - **最近 5 条历史**：按返回顺序升序展示；每条标明入站/出站、发送者名称/标识、原文与时间。`history.status='unavailable'` 时显示本地化的历史不可用提示，不把空列表说成“没有历史”。
- 草稿、目标、历史均为只读。审核页没有选择目标、修改正文、编辑草稿或重新生成的控件。
- 历史不可用只降级该卡历史区，页面与驳回仍工作，但批准按钮禁用并明确原因；目标/上下文缺失时卡片仍保留草稿与驳回入口，批准禁用并说明原因。历史区为空但 `status='ok'` 是正常无历史，不等于不可用。
- 首次加载、骨架、空态、错误重试、刷新或加载更多进行中，以及历史不可用、上下文缺失时，批准按钮禁用；不得在列表状态不确定时对旧投影提交批准。驳回仅在正常可读且无相同项 mutation pending 时可用。

### 7.3 确认、等待与错误恢复

- 批准和驳回都必须经过确认弹窗。弹窗再次只读展示**同一份原文和同一目标**，明确写出“发送此原文到该目标”或“不发送此草稿”；弹窗内没有可编辑正文或可改目标的字段。
- 用户确认后，一次操作只发一个 mutation。等待期间该卡与弹窗的批准、驳回、取消操作禁用，保持唯一 in-flight；不自动重试、不在超时后自动重发。
- 弹窗需要焦点圈定并在关闭后恢复触发按钮；`Esc` 可关闭未提交的弹窗，但 pending 时 `Esc` 不得关闭。待完成结果由请求返回与随后重载处理，不能靠关掉弹窗让用户以为已取消。
- 成功反馈通过 `aria-live` 状态区播报，中文准确文案为：
  - 批准成功：**“已批准并进入发送队列”**；
  - 驳回成功：**“已驳回且不会发送”**。

  不把批准成功说成“已发送/已送达/对方已收到”；真实送达不在该动作响应中，历史也只显示 `sent`。

- 成功后关闭弹窗、更新状态区并重载列表，使已不再 `drafted` 的卡片消失。失败时保留卡片的可恢复信息，不把失败显示成成功。
- `409 notReviewable` 或 `404 unknownDecision`：说明该项已被其他请求处理或已不存在，立即重载列表纠正视图；不自动再次提交。`409 reviewContextMissing`：明确说明当前无法批准，保持草稿和驳回路径可用，不当作已处理或已发送；不得再次启用批准直到重载后服务端投影允许。
- `503`、其它服务端失败：显示本地化的暂不可用/失败状态，可刷新后按当前真实状态重试；不得自动重试 mutation。
- 网络失败或超时：**先重载并确认服务端当前状态，再决定是否允许操作**。若重载后该项已不在待审核列表，说明先前请求可能已成功或已被处理，不能再次提交；若仍在 `drafted` 且请求已结束、上下文允许，才恢复操作入口。整个过程不自动重放批准/驳回。

### 7.4 可达性、响应式与国际化

- 移动端/窄栏卡片纵向堆叠，长草稿与历史正文自然换行；不把审核页做成宽表，不依赖横向滚屏才能读到原文或点按钮。长内容不能遮挡操作区或撑破页签容器。
- 弹窗使用既有可访问对话框语义：可读标题、模态声明、Tab 焦点圈定在弹窗内部，关闭后焦点回到原触发按钮；键盘 Tab 可达确认/取消，Enter/Space 可激活按钮。禁用状态在可访问树中真实体现，不能只靠颜色。
- 审核卡片/按钮的可访问名称包含必要的草稿/目标上下文，批准与驳回不会因同名按钮让读屏无法区分；错误与成功提示以适当的 status/alert 语义通知。
- 全部新增文案进入 `locale/zh.json` 与 `locale/en.json`，两边 key 集合同步、值非空；`src/client/**` 不新增中文硬编码，英文词典不混入中文。稳定错误码映射到本地化文案，不把服务端堆栈或原始异常直接展示给用户。
- 新增交互沿用既有主题 token、焦点可见样式、reduced-motion 与触控目标尺寸，不引入新的图标/组件依赖。

## 8. 版本与契约口径

| 项目       | WS23 口径                                                                                                         |
| ---------- | ----------------------------------------------------------------------------------------------------------------- |
| 发布版本   | 新功能升 **`0.12.0`**；同步 `package.json`、`PLUGIN_VERSION` 与 `scripts/check-pack.mjs` 的版本断言。             |
| 管理 API   | **24 → 27**：新增列表、批准、驳回三条；旧路由路径、方法和行为不变。                                               |
| 设置合约   | 仍 **64 字段 / 11 block**；默认值与既有字段语义不变，`docs/011-settings-contract.md` 重生成不应出现设置字段变化。 |
| 面板       | 新增审核页签后共 **9 个页签**，对应 `#reviews`。                                                                  |
| 数据库     | `state.db` schema **v3**；`outbound.thread_key` 可空，新增 `(thread_key, status, sent_at)` 索引；v2→v3 单向迁移。 |
| 兼容性     | 自动回复路径默认不改；新版本可迁移 v2；旧程序不能打开 v3；回退需升级前备份。                                      |
| 依赖与权限 | 不新增 npm 依赖、通道命令、通道权限、发送者权限或管理面越权入口。                                                 |

契约测试应在最终实现同步断言版本、路由数、设置字段/块数、页签数、schema 版本与新导出类型；不得通过删除旧用例或放宽旧行为断言来让新测试通过。

## 9. 实施切片与任务

本设计只定义边界。实现按**后端 → 前端 → 文档/版本**三个切片分别提交；每片有独立测试和 PR 审核，审核通过后再合入 `main`。各片不得互相夹带未审核的代码或文档，不由实现子任务自行合并。下列是建议任务边界，具体测试文件可沿用实现时的仓库结构。

### 9.1 切片 A：后端（领域、存储、服务、路由）

1. **共享契约与错误语义**：定义审核 wire 类型、服务错误与 HTTP 映射；保持旧路由/设置类型不变。
2. **领域与 Outbound**：给决策状态增加 `rejected`；实现 `rejectDraftReply`；为 `queueReply` 加可选人工审核来源与 `reply.approved`；保留既有 `reply.queued`；补 Outbound 线程归属写入；确认批准幂等冲突 fail-closed。
3. **存储迁移**：实现 schema v3、索引与精确回填；覆盖新库、v2 数据保留、重复打开幂等；保留旧自动回复恰一发送。
4. **`ReplyReviewService` 与只读投影**：分页/游标、仅 `drafted`、批量目标与历史、回声排除、`unavailable` 局部降级、批准上下文校验与同步命令+enqueue。
5. **HTTP 与组合根**：注册三条新路由；只解析并传递路径/查询；未装配返回 503；保持同源守卫、403/405 等行为。
6. **后端证据**：领域/存储/服务/路由测试通过；记录 schema、路由计数、无正文审计与 pending 恢复的实际结果。

完成标志：在不启动面板的情况下，列表、批准、驳回的全部业务约束与安全约束可由 API/服务测试证明；没有对自动回复默认路径的行为回归。

### 9.2 切片 B：前端（页签、卡片、确认与恢复）

1. **客户端数据与类型**：只读调用三条 API，发送决策 id；实现键集游标加载更多与第一页刷新，不做自动 mutation 重试。
2. **页签接线**：tabs/app 增加审核页签与 `#reviews`，同步中英文 locale 和可访问标签。
3. **只读卡片**：原文、目标、历史升序展示；加载/骨架/空/错误重试/加载更多；局部历史不可用与目标缺失的禁用/保留规则。
4. **确认与状态机**：批准/驳回确认弹窗只读重复原文与目标；单 in-flight 禁两按钮；成功 aria-live 精确文案并重载；409/404、reviewContextMissing、503、网络失败/超时重载确认。
5. **无障碍/响应式/i18n**：焦点圈定与恢复、pending Esc 禁止关闭、Tab/Enter/Space、移动端堆叠与长文换行、无中文硬编码。
6. **前端证据**：组件交互、可访问性、i18n 与 shell 9 页签测试通过；记录真实可观察的确认、等待、错误、重载行为。

完成标志：用户可安全完成“看原文与上下文 → 确认原样批准/驳回 → 看到准确待发送或不发送反馈”；不存在可编辑正文/改目标或自动重复提交的路径。

### 9.3 切片 C：文档、版本与最终验收

1. 同步受影响的领域/策略/面板/架构/安全/设置说明与 README、CHANGELOG；写清 v3 单向迁移、升级前备份与回退边界。
2. 在三处版本位置升到 `0.12.0`，更新契约计数与需要同步的检查；重新生成设置文档并确认设置无字段变化。
3. 汇总后端、前端与跨层回归的实际测试结果，补充本文件“最终状态/证据”章节；只写实际执行并观察到的结果，保留未验证项。
4. 提交文档/版本切片供独立审核；三个切片完成后做集成验收。未取得证据前，本文件状态保持“设计已评审，待实现”。

## 10. 测试矩阵与验收

以下为**实现必须覆盖**的验收矩阵。当前仅为计划，未执行、未得出通过结论；实现报告须以真实运行结果填写。

| 范畴            | 必须证明的行为                                                                                                                                                                                                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 草稿不发送      | 经 `review` 闸门生成的 `drafted` 草稿可被列出，但 `outbound` 无对应记录、发送 spy/通道 fake 为 0 次 `send`；仅查看列表、刷新、读取历史也不改变任何状态或入队。                                                                                                                         |
| 批准原文与目标  | 批准后 Outbound 正文与 `decision.draft.text` 一致，包含前导/尾随空白、换行、连续空格与 emoji 也不被 trim/改写；目标来自持久化 `threadTarget(thread, message)`，不是请求体或 UI 提交值；只产生一个 Outbound、一个 `send` effect。                                                       |
| 批准状态与事件  | 人工批准仅走 `drafted → sending`，响应 `approved/sending` 且有 `outboundId`；同一命令带 `reply.approved` 与既有 `reply.queued`，数据仅含标识；`reply.approved` 不声称送达。自动回复不新增人工批准事件。                                                                                |
| 驳回            | 驳回仅 `drafted → rejected`，发 `reply.rejected {decisionId}`，Outbound/发送 effect 为 0；终态不再列出；对已 `rejected` 或任何非 `drafted` 状态再驳回为 409。                                                                                                                          |
| 发送恢复        | 通道停止时批准只得到 `sending` + `pending` Outbound、外部未发送；恢复通道后 `resumeOutbox` 只发送一次。批准并持久化后在 enqueue/发送前崩溃并重开同一 SQLite 库，恢复仍只发送一次；已 `sent` 后重开不重复发送。`unknown` 不自动重发。                                                   |
| 历史规则        | 只纳入入站消息与 `thread_key` 精确匹配且 `status='sent' AND sent_at IS NOT NULL` 的出站；`pending`/`unknown`/`failed`/`dropped` 与 `sent_at` 为空的记录不展示为历史。入站时间取 `messages.at`，出站取 `sent_at`。                                                                      |
| 历史数量与顺序  | 多于 5 条时取该线程最新 5 条，再按时间升序返回；不返回全局最新 5 条，不颠倒为降序。可构造同文不同消息验证不按正文去重。                                                                                                                                                                |
| 回声与隔离      | `reason='echo'` 的入站回流被排除，真实发出的一条只在出站方向显示一次；同文独立真实消息不丢。两个线程含相同文本、相似联系人名称或交叉时间时历史互不混入；无法证明 `thread_key` 的历史 NULL 行不进入任何线程历史。                                                                       |
| 历史/上下文降级 | 历史查询失败只让该卡 `history.unavailable/[]`，整页仍 200 且其他卡正常，该卡禁用批准但可驳回；目标/上下文缺失时草稿可读并可驳回，批准 API 为 409 `reviewContextMissing`、Outbound 与发送为 0；UI 禁用批准。                                                                            |
| 列表契约        | 默认限制 20、边界 1/100 可用，0/负数/101/非整数/坏游标/坏 limit 为 400；仅 `drafted`，按 `updatedAt DESC,id DESC` 键集分页；同时间用 id 稳定破平；翻页无重复/漏项到已见位置；末页 `nextCursor=null`。批准/驳回后的项离开列表。                                                         |
| 状态码与幂等    | 未知 id 为 404 `unknownDecision`；非 `drafted`（含 `sending`/`sent`/`send_unknown`/`send_failed`/`rejected`）、重复批准/驳回、并发失败方为 409 `notReviewable`。已有 Outbound 但决策状态/归属不一致时 fail-closed，不绑定旧 Outbox、不新增发送。                                       |
| 并发竞争        | 同一决策同时发出批准与驳回时在领域命令串行化下恰一胜，恰有一个终态结果；批准胜时只一个 Outbound/一个 send，驳回胜时零 Outbound/零 send，失败方 409。两个并发批准不能各入队一次。                                                                                                       |
| 请求体不信任    | 向批准/驳回发送恶意或自拟的 `text`、`target`、`threadKey`、`status`、`outboundId` 等字段，数据库仍取 `decision.draft.text` 与持久上下文，请求体字段不生效；列表仅返回约定字段，不返回额外敏感数据。                                                                                    |
| 管理面边界      | 新路由缺同源守卫头为 403，错误方法为 405，非法列表参数为 400，服务未装配为 503；旧路由不回归。错误与日志不回显凭证或发送堆栈。                                                                                                                                                         |
| 审计不含正文    | `reply.approved`、`reply.rejected` 及既有 `reply.queued` 事件不含正文、历史正文或昵称；新管理面审计摘要/日志无草稿正文，正文只存在于必需的决策/Outbound 持久数据与 GET 响应/界面展示。                                                                                                 |
| 自动回复无回归  | 无人工来源的自动回复仍从既有 `queueReply` 路径只建一个 Outbound、只 `send` 一次，不出现 `reply.approved`/`reply.rejected`；回执/重试语义不变。                                                                                                                                         |
| v2→v3 迁移      | 从真实 v2 测试库升级：全部表行/正文/状态/回执与既有数据保留；新列存在且旧行初始可空，索引存在；只按 `decisions.outbound_id` 回填回复、按 `task-finish:<taskId>:` 加任务 `thread_key` 回填任务回帖；无证据/冲突不清的行保持 NULL。新 `queueReply`/`queueFollowup` 正确写 `thread_key`。 |
| 新库与重开      | 全新库直接为 v3；已迁移库再次打开不重复迁移/回填、不改变记录；旧版本程序对 v3 库拒绝打开而非冒险读写。备份恢复路径有文档并在迁移验证中演练可恢复性（仅测试副本）。                                                                                                                     |
| 面板结构与 i18n | shell 为 9 页签，新页签 hash `#reviews` 可深链/刷新进入；中英 key 集合一致且值非空，client 无新增中文硬编码；卡片无编辑控件、无宽表，移动视口可读、长文换行。                                                                                                                          |
| UI 正常流       | 首次加载/骨架、空态、错误重试、加载更多与刷新可用；只读显示草稿原文与目标、最近 5 条升序历史；历史 unavailable 有明确降级提示且不伪造“无历史”，同时禁用批准、保留驳回。                                                                                                                |
| UI 确认与等待   | 批准、驳回都弹确认且重复显示同份原文/目标且不可改；确认只发一个请求，pending 两按钮禁用、无自动重试；成功 aria-live 分别准确播报“已批准并进入发送队列”“已驳回且不会发送”，随后重载，不宣称送达。                                                                                       |
| UI 失败恢复     | 409 `notReviewable`/404 显示已处理并重载；`reviewContextMissing` 禁用批准、保留驳回；503/其它失败可恢复；超时/网络失败不立即允许重试，先重载确认服务端已处理状态后再决定。                                                                                                             |
| UI 无障碍       | 弹窗焦点进入后圈定且关闭恢复；pending 时 Esc 不能关；Tab 可达、Enter/Space 可操作；正确 status/alert/aria-live 与禁用状态，不只依赖颜色。                                                                                                                                              |
| 版本/契约收口   | `package.json`、`PLUGIN_VERSION`、`check-pack` 为 `0.12.0`；API 27、设置 64/11、面板 9、schema v3；类型检查、构建、格式、pack/契约与完整回归按实际门禁执行并记录真实结果。                                                                                                             |

验收遵循“行为证据优先”：单元测试只能证明其覆盖的层级，跨层验收须同时证明 API/持久化/发送 fake 的实际行为与 UI 可观察状态。所有发送验证使用受控 fake 通道/发送器；不得把合成测试写成真实钉钉已送达。若某项环境未运行或证据不足，在最终文档中列为未验证，不预填数字或结论。

## 11. 风险、取舍与已知限制

| 风险 / 取舍              | 接受的行为                                                                                           | 边界与说明                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 批准 ≠ 送达              | 批准后只保证已入队，后续由既有 Outbound 状态与 `resumeOutbox` 驱动；界面成功文案只到“进入发送队列”。 | `pending` 依赖既有通道恢复；`sent` 才确认送达；`unknown` 不重发，需人工核对通道。不新增实时送达推送。 |
| 人工决定不可撤回         | 人工批准的原文/目标一旦落成 Outbound，之后停用目标行、删除行或改回复/审批模式都不撤销。              | 这是保留人工授权意图的明确取舍；本页不提供取消/撤回已批准发送。用户在确认弹窗应看到原文和目标。       |
| 历史有界且旧数据可能不全 | 每线程最多 5 条；历史不可用只降级该卡并禁用批准；无法证明归属的旧 Outbound 保持 NULL。               | 不猜旧数据、不按正文回填；迁移不会让所有历史瞬间可追溯，但不会伪造上下文或破坏现有发送。              |
| 迁移不可逆               | v2→v3 后旧程序不能打开；回退依赖升级前 `state.db` 备份恢复。                                         | 升级前一致备份是操作前提；不能用删列/忽略版本的方式原地回退。                                         |
| 无实时推送               | 无 SSE/WebSocket、无后台自动轮询；用户通过进入/刷新/加载更多/动作后重载查看。                        | 并发另一窗口已处理时，本窗口可能先显示旧卡片，提交由服务端 404/409 纠正并重载。                       |
| 功能有意收窄             | 不提供编辑、换目标、批量、重跑模型、驳回理由或撤销。                                                 | 让审核只能对既有草稿作原样二元决定，降低误改正文/误送错人的风险；如需这些能力应另立设计与权限边界。   |
| 单进程同步片段依赖       | 并发恰一胜依赖领域命令串行化及命令到 `enqueue` 之间不让出事件循环。                                  | 实现不得在这两步中间插入 `await` 或异步查库；集成测试必须包含并发批准/驳回与批准后崩溃恢复。          |
| 目标与上下文缺失         | 宁可禁用批准并保留草稿供驳回，也不以猜测目标尝试发送。                                               | 批准 API 同样拒绝；目标行后续正常停用不等同于已入队批准的撤销。                                       |

## 12. 当前交付状态

- 已完成：经 lead 评审接受的设计口径整理为本文件。
- 未完成：后端实现、前端实现、迁移、测试执行、版本修改及其它文档同步。
- 本文不记录任何“已通过/已发送/已合并”结论；这些只能由后续实现切片、独立测试与 PR 审核的真实证据补充。

## 13. 实施与审核记录（2026-12-16）

> 本节为实施/审核完成后追加，不回写 §1–§12 的原始设计正文与验收口径。

### 13.1 状态与提交坐标

- **分支**：`feat/ws23-review-inbox`，工作树 `E:\DSHWork\dsh-Whale-chan-Assistant\.agents\worktrees\dsh-4a7cc911-900c`；基线 `main` = `1d2702b`（v0.11.1 合并提交，annotated tag `v0.11.1`）。
- **提交链与当前坐标**：`d470747 docs(ws23): outline review inbox design`（设计正文 407 行）→ `cab2d86 feat(ws23): add reply review backend` → `4286157 feat(ws23): add message review inbox page` → `b1cd704 docs(ws23): document review inbox and bump v0.12.0`（文档/版本，v0.12.0）→ `6d972c1 docs(ws23): record final verification and commit coordinates`（final-verifier 最终证据与坐标记录）→ `c05a880 chore(merge): ws23 message review inbox`（PR #3 合并提交，parents `1d2702b` + `6d972c1`）。全部 56 个文件 / 5 个原提交 + merge commit 已在 `main`，本地 `main` 已 fast-forward 同步至 `c05a880`。当前仅文档坐标回填分支 `docs/ws23-merge-coordinates`（基于 `c05a880`，不执行 Git 写命令）；后续仅文档坐标回填提交见 `git log`。
- **状态**：**v0.12.0 已通过 [PR #3](https://github.com/Yeying-official/dsh-whale-chan/pull/3)（lead 审核记录为 COMMENTED review，结论审核通过可合并；PR state MERGED，mergedAt `2026-12-16T09:19:07Z`）合并到 `main`，merge commit `c05a880`；已构建/验证；未打 tag、未发布 npm/GitHub Release**。合入前实现/独立审核/final-verifier 最终独立验证通过（HEAD `b1cd704`，首次即通过，验证时工作树干净）；合并后主检出（`main` `c05a880`）独立验证通过：lead 实跑 `pnpm check` exit 0、Duration 47.69s、1424 passed + 3 skipped tests、构建大小同前、stderr 仅 tsdown ESM 建议 WARN 与 vitest forks worker 清理告警（`passes.spec.ts`/`reply-review.spec.ts`，均 passed、整体 exit 0）、`git status` 干净（详见 §13.7 与 [WS23 验收报告](../test-reports/WS23.md) §11）。未修改用户运行态 `state.db`/设置；独立 verifier 结论：产品代码/测试/门禁/核心需求覆盖通过，仅 F1 文档状态已由仅文档回填关闭；真实钉钉发送、真实浏览器/DSH 桌面端 E2E 与真实读屏软件仍未验证。

### 13.2 实际文件变化

- **设计**（`d470747`）：仅 `docs/pr/WS23-review-inbox.md`（407 行新增）。
- **后端**（`cab2d86`，23 files changed, 4126 insertions(+), 10 deletions(-)）：
  - 新增 `src/app/reply-review.ts`（`ReplyReviewService`，125 行）、`src/app/review-read.ts`（只读投影/分页/历史，519 行）。
  - 装配/HTTP/数据：`src/app/http.ts`（3 条路由薄适配，68 行）、`src/app/runtime.ts`、`src/app/store.ts`、`src/app/store-read.ts`、`src/app/views.ts`（owner 动作白名单）、`src/app/migration.ts`（v2→v3，68 行）。
  - 领域/共享：`src/core/model.ts`、`src/core/engine.ts`（`queueReply` 人工来源与 `threadKey`、`rejectDraftReply`、`queueFollowup` 归属）、`src/core/errors.ts`、`src/core/ports.ts`（`reply.approved`/`reply.rejected`）、`src/shared/api.ts`（路由 27）、`src/shared/models.ts`（审核 wire 类型）。
  - 测试：新增 `tests/reply-review.spec.ts`（35 tests）、`tests/review-read.spec.ts`（19）、`tests/pipeline-review.spec.ts`（11）、`tests/review-migration.spec.ts`（5）；更新 `tests/api-routes.spec.ts`、`tests/contract.spec.ts`（27 条路由）、`tests/core-invariants.spec.ts`、`tests/settings-service.spec.ts`、`tests/store.spec.ts`。
- **前端**（`4286157`，13 files changed, 2472 insertions(+), 23 deletions(-)）：
  - 新增 `src/client/pages/reviews.tsx`（712 行）、`tests/client-reviews.spec.tsx`（25 tests）；`src/client/client.css`（审核样式与 live region 视觉隐藏）、`src/client/tabs.ts`（9 页签）、`src/client/app.tsx`、`src/client/provider.tsx`。
  - 通用控件/错误：`src/client/controls.tsx`（`Modal` Tab 焦点圈定、`initialFocusRef`、`closeDisabled`、`Button ref`）、`src/client/errors.ts`（`unknownDecision`/`notReviewable`/`reviewContextMissing`/`reviews_unavailable`）。
  - `locale/zh.json`、`locale/en.json` 各 **+69** 个 `tabs.reviews`/`reviews.*` key（各 778 顶层 key，含 `meta`）；`tests/client-harness.tsx`、`tests/client-i18n.spec.ts`、`tests/client-shell.spec.tsx` 随之更新。
- **版本/文档切片**（提交 `b1cd704 docs(ws23): document review inbox and bump v0.12.0`，v0.12.0）：`package.json`、`src/shared/limits.ts`、`scripts/check-pack.mjs` 三处版本 `0.11.1 → 0.12.0`；`scripts/generate-settings-docs.mjs` 当前状态/API 清单/错误码/测试指引更新并重新生成 `docs/011-settings-contract.md`（字段表 64 字段/11 block 未手改）；同步 `CHANGELOG.md`、`README.md`、`docs/001-domain.md`、`002-authorization.md`、`005-panel.md`、`006-deployment.md`、`007-architecture.md`、`010-design.md`、`012-release.md`、`013-security.md`、`PROGRESS.md`、`compatibility.md`、本文件与新增 `docs/test-reports/WS23.md`。`engines.dsh`、`dsh.compatibility`、依赖、`cordis.patch.yml` 与测试源码的断言逻辑未改。

### 13.3 实现偏差与落地细节（相对原设计）

1. **额外实现索引**：除设计要求的 `outbound_thread_sent(thread_key,status,sent_at)` 外，schema v3 额外建立 `decisions_status_updated(status,updated_at,id)`，支撑审核列表按 `status='drafted' ORDER BY updated_at DESC, id DESC` 的键集分页（质量审查要求把全量 JS 载入改为有界 SQL 后补的索引）。
2. **分页扫描与可读性单一真源**：列表按批（`LIMIT max(limit+1, 32)`）扫描 `drafted` 行，只让 `readableDraft`（`text:string`、`researched:boolean`、`sources:string[]`）通过的项占分页名额；畸形/不可读草稿被跳过且不消耗窗口。`nextCursor` 对应**最后一个返回的可读项**，仅当确实观察到下一可读项且其 `updatedAt` 为规范 UTC ISO 时才发出；批准复用同一个 `readableDraft` 并在改状态前按 `notReviewable` 拒绝（首轮 I1 修复口径）。
3. **历史 SQL Top5**：实际实现不是把整线程历史载入 JS 再切 5 条，而是每方向一条 CTE/`ROW_NUMBER() OVER (PARTITION BY thread_key ORDER BY at DESC, id DESC)` 取 Top5，并在截断前以窗口 `SUM(...) OVER (PARTITION BY thread_key)` 预先计算畸形标记；JS 合并每线程至多 10 行、按时间升序（同时间入站先于出站）取最新 5 条。批量历史查询失败时逐线程降级，仅受影响卡 `history.status='unavailable'`。
4. **跨页未确认核对**：超时/网络失败（status 0）先重载第一页，再以只读 `GET reviews`（`limit=100`）跟随 `nextCursor` 扫描完整待审核列表核对未确认 id；核对前/失败保持禁用，任何情况不自动重发 POST。409/404/`reviewContextMissing` 先 pending 再 reload 成功 resolved；503 保留弹窗可人工重试，刷新清旧错。
5. **常驻 live region**：状态区始终挂载，空时用 `.wc-review-live:empty` 的 clip/absolute 视觉隐藏（非 `display:none`）；`seq` 作为子节点 key，重复同文案也更新并播报；成功提示后焦点移到状态区。
6. **Modal 通用增强**：`controls.tsx#Modal` 增加 Tab/Shift+Tab 焦点圈定、`initialFocusRef`（审核确认弹窗初始聚焦「取消」）、`closeDisabled`（pending 时 Esc/遮罩/关闭按钮无效）与关闭后焦点恢复；其它页面默认参数保持原行为。
7. **错误码补充**：`GET reviews` 的非法 `limit`/损坏、篡改或版本不符游标为 `400 invalid_query`（`ReviewQueryError`）；批准/驳回路径 id 经 `decodeParam` 解码，非法编码为 400 `invalid_path`。

### 13.4 独立审查发现与修复

| 审核         | 轮次/结论                                                                              | 发现                                                                                                                     | 修复与复核                                                                                                                                                                                 |
| ------------ | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 后端规格审查 | 首轮 I1 → 复审 **PASS**                                                                | 畸形/不可读草稿占分页窗口导致丢项；`approve` 校验与列表可读性不一致                                                      | `readableDraft` 单一真源；批扫描只计可读项；游标对应最后返回项；`approve` 统一稳定 `409 notReviewable`（上下文不足仍 `reviewContextMissing`）。复审 PASS                                   |
| 后端质量审查 | 首轮 Important → 复审 **Ready Yes**                                                    | 历史全量载入 JS 无界                                                                                                     | SQL CTE/`ROW_NUMBER` 每线程每方向 Top5 + 截断前畸形标记 + 索引/常量/同步护栏；`tests/review-read.spec.ts` 增窗口/超 Top5 畸形行/无 N+1 证据。复审 Ready Yes                                |
| 前端规格审查 | **PASS**                                                                               | 无阻断                                                                                                                   | —                                                                                                                                                                                          |
| 前端质量审查 | 首轮 Important + 未提前宣称刷新 → 第二轮 **无 Critical/Important，Ready to merge Yes** | 超时只核对第一页可能误清未确认项；空 live region 用 `display:none` 导致后续播报不可靠；刷新/核对状态提示被提前写成已完成 | 跨页完整核对（`limit=100` 跟随 `nextCursor`）、live region 改为常驻视觉隐藏、按核对找到/耗尽/失败与刷新 pending/success 分阶段文案和状态；`tests/client-reviews.spec.tsx` 覆盖。第二轮通过 |

### 13.5 真实自动化与构建结果（本轮实际运行）

所有命令在 `E:\DSHWork\dsh-Whale-chan-Assistant\.agents\worktrees\dsh-4a7cc911-900c`、Node `v24.15.0`、pnpm `11.4.0` 下运行；原始终端输出与完整逐层说明见 [WS23 测试报告](../test-reports/WS23.md)。

- `pnpm docs:settings`：exit 0，两次运行均 `wrote docs/011-settings-contract.md with 64 fields`，产物 SHA-256 `685bbe474b56e924ce05059333e6578d228913f18a9a3f44a94dc6627318af89`（28,290 bytes，两次一致）。
- `pnpm typecheck`：exit 0（`tsc --noEmit`，0 错误）。
- `pnpm test`：exit 0，**80 passed | 1 skipped 文件（81）**，**1424 passed | 3 skipped（1427）**，Duration `52.27s`；唯一 skip 为既有 `tests/knowledge-live.spec.ts`（3 tests）。新增 spec：`reply-review` 35、`review-read` 19、`pipeline-review` 11、`review-migration` 5、`client-reviews` 25。此次独立运行出现一次 `[vitest-pool]: Timeout terminating forks worker ... tests/review-read.spec.ts` 退出清理告警，但该文件 19/19 通过、整体 exit 0；`pnpm check` 内跑未出现该告警。
- `pnpm check`（typecheck + test + build）：exit 0，**80 passed | 1 skipped 文件（81）**、**1424 passed | 3 skipped（1427）**，Duration `33.44s`；`lib/client.js` 377.46 kB（gzip 78.36 kB，与前端审查时一致），`lib/index.js` 537.30 kB（gzip 152.29 kB），`lib/index.d.ts` 0.90 kB（gzip 0.43 kB）。
- `pnpm build`：exit 0，`lib/client.js` 377.46 kB / gzip 78.36 kB；`lib/index.js` 537.30 kB / gzip 152.29 kB；`lib/index.d.ts` 0.90 kB / gzip 0.43 kB。
- `pnpm pack:check`：exit 0，`pack check passed: 16 artifacts, icon 711 bytes`（版本断言 `0.12.0`）。
- `pnpm format:check`：修改文档经 Prettier 格式化后 exit 0（`prettier --check .`：`All matched files use Prettier code style!`）。
- 收尾最终复跑 `pnpm check` exit 0（80 passed + 1 skipped 文件 / 1424 passed + 3 skipped tests，Duration `32.00s`）；首次 `pnpm check` exit 0（Duration `33.44s`）。**一次性抖动如实记录**：收尾前一次中段 `pnpm check` exit 1，失败为既有 WS22 `tests/channel-supervisor.spec.ts` 的 `spawns two single-key processes and reports one aggregated ready entry`（期望 ready trace 2 行实际 1 行；1 failed / 1423 passed / 3 skipped；Duration `44.28s`）；未改任何测试/产品代码，立即原样重跑恢复 exit 0 且产物哈希不变，详见 [WS23 测试报告](../test-reports/WS23.md) §7.4。收尾 `pnpm docs:settings` 仍输出 `wrote docs/011-settings-contract.md with 64 fields`（哈希不变），`pnpm pack:check` 再跑 exit 0（16 artifacts, icon 711 bytes）。
- **final-verifier 最终独立验证（2026-12-16，HEAD `b1cd704`，Windows Node `v24.15.0`、pnpm `11.4.0`，首次即通过）**：`pnpm check` exit 0——typecheck 0 错误；Vitest **80 passed + 1 skipped 文件（81）/ 1424 passed + 3 skipped tests（1427）**，Duration `38.28s`；构建 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 537.30 kB（gzip 152.29 kB）、`lib/index.d.ts` 0.90 kB（gzip 0.43 kB）。`pnpm format:check` exit 0（`All matched files use Prettier code style!`）；`pnpm pack:check` exit 0（`16 artifacts, icon 711 bytes`，version `0.12.0`）；`pnpm docs:settings` exit 0（`64 fields`）后 `git diff --exit-code docs/011-settings-contract.md` exit 0（28,290 bytes，SHA-256 `685bbe474b56e924ce05059333e6578d228913f18a9a3f44a94dc6627318af89`）；完成后 `git status` 干净。本次 `pnpm check` 出现 `[vitest-pool] Timeout terminating forks worker for tests/state.spec.ts` 清理告警：`tests/state.spec.ts` **16/16 passed**、整体 exit 0，是运行器清理告警而非断言失败；最终 verifier 未遇到断言失败。此前的 `review-read` worker 告警与 `channel-supervisor` 一次性抖动记录保留在 [WS23 测试报告](../test-reports/WS23.md) §4.1/§7.4，最终独立证据见其 §10。

### 13.6 未验证项与已知限制

- 没有真实钉钉账号发送/订阅/回执验收（审核批准只验证到入队与 fake/本地 effects；真实 `dws` 人工批准后的 `sent`/`unknown`/恢复沿用历史未活验状态）；没有真实浏览器或真机面板 E2E；没有真实读屏软件验证（仅 jsdom 组件测试、DOM 查询与静态 CSS）。
- 旧无 `thread_key` 归属的 Outbound 保持 NULL、不进入审核历史；历史只取同 `thread_key` 入站（排除 `deferred/echo`）与 `status='sent'` 且 `sent_at` 非空的出站；每线程最多 5 条；历史不可用或目标缺失时禁用批准、保留驳回；无实时推送（手动刷新+分页）；无编辑正文、换目标、批量、撤回、重发；批准后不撤销已入队发送。
- schema v3 单向迁移不可逆：升级前必须备份 `state.db`，旧程序不能打开 v3，回退必须恢复升级前备份；迁移失败事务回滚。
- 极少数损坏行接口映射不一致为既有非阻断 Minor（如不可解码 `draft` 的 `reject` 可能 500，正常数据不可达）；畸形/不可读草稿不影响审核列表分页与批准。
- 下一步：真实钉钉发送、真实浏览器/DSH 桌面端 E2E、真实读屏验收仍待后续；可在发布流程中按需打 tag/发布（本任务未执行）。本次合并坐标回填为仅文档变更，后续仅文档坐标回填提交见 `git log`。

### 13.7 合并与合并后主检出验证（PR #3 / `main` `c05a880`）

- **PR 与合并**：PR [#3](https://github.com/Yeying-official/dsh-whale-chan/pull/3)；lead 审核记录为 **COMMENTED review**，结论审核通过可合并；PR state **MERGED**，mergedAt `2026-12-16T09:19:07Z`。merge commit `c05a8806ad68e8f82400d5e48f4748f2a093e990`（`chore(merge): ws23 message review inbox`，parents `1d2702b` + `6d972c1`）；本地 `main` 已同步（fast-forward）至 `c05a880`。全部 56 个文件 / 5 个原提交 + merge commit 已在 `main`；实现提交仍为 `d470747`/`cab2d86`/`4286157`/`b1cd704`/`6d972c1`。
- **合并后主检出独立验证（lead，2026-12-16，`main` `c05a880`，`E:\DSHWork\dsh-Whale-chan-Assistant`）**：`pnpm check` exit 0（typecheck 0 错误；Vitest 80 passed + 1 skipped 文件（81）/ 1424 passed + 3 skipped tests（1427）；Duration 47.69s；build 成功 `lib/client.js` 377.46 kB / gzip 78.36 kB、`lib/index.js` 537.30 kB / gzip 152.29 kB、`lib/index.d.ts` 0.90 kB / gzip 0.43 kB）；stderr 仅 tsdown ESM 建议 WARN 与 vitest forks worker 退出清理告警（`passes.spec.ts`、`reply-review.spec.ts`，均 passed、整体 exit 0）；`git status` 干净。
- **仍未验证/后续**：未打 tag、未发布 npm/GitHub Release；没有真实钉钉账号发送/订阅/回执验收、真实浏览器或真机面板 E2E、真实读屏软件验收（仅自动化/fake 证据）。后续：真实钉钉发送、真实浏览器/DSH 桌面端 E2E、真实读屏验收；可在发布流程中按需打 tag/发布（本任务未执行）。本次仅文档坐标回填分支 `docs/ws23-merge-coordinates`（基于 `c05a880`，未执行 Git 写命令）；后续仅文档坐标回填提交见 `git log`。

### 13.8 v0.12.1 勘误：审核历史改读目标会话只读 DWS（WS23-fix1，2026-12-16）

- **状态与坐标**：**v0.12.1 已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；未打 tag、未发布 npm/GitHub Release**。来源分支 `fix/ws23-review-history-conversation`（worktree `dsh-4a7cc911-900c`），基线 `main` `b68627d`（v0.12.0 历史合并 `c05a880`），代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`；版本 `0.12.1`（`package.json`/`PLUGIN_VERSION`/`check-pack` 三处）；管理 API 仍 **27 条**、面板仍 **9 页签**、设置仍 **64 字段 / 11 block**、schema 仍 **v3**，`engines.dsh`/`dsh.compatibility`/依赖/`cordis.patch.yml` 未改。独立规格/质量复审通过；本次仅文档合并坐标回填提交见 `git log`；未改用户运行态 `state.db`/设置。
- **用户纠正与真实证据**：「审核」页历史应该是目标会话的最近 5 条历史对话。旧实现（本文 §4.2/§6）按 `decision.threadKey` 从本地 `messages`/`outbound` 拼，内部 `thread_key` 不等于目标会话：真实 `dm:DO2...` 曾同时关联 `cidRk...` 与 `cidv7...`；`cidRk...` 本地最新消息只到 `05:33Z`，DWS 直接读同一 `cid` 最新到 `09:41Z`、包含本地没有的消息（lead 只读 state.db + 只读 DWS 核实）。本地消息/出站会落后，因此不能再用本地库冒充目标会话历史。
- **对 §4.2 的替代（当前历史契约）**：新增 `src/channel/chat-history.ts` 只读调用 `dws chat +chat-messages`。群聊 `--group <conversationId>`；单聊按目标 peer 经 `parsePeerAddress` 走 `--open-dingtalk-id <openId>`（`open:<id>`）或 `--user <userId>`，不再把存储 cid/peer 当群查询；另带 `--limit min(100,max(50,wanted*10)) --order desc --no-reactions --format json` 与 profile；参数数组、无 shell、无写命令/发送。`messages[]` 最新在前；同秒顺序以 DWS raw desc ordinal 为权威（时间升序、同秒旧→新；不按 messageId 排序；切片最新 wanted；不按正文去重）；`--order desc` 的 `complete:false/hasMore:true` 正常。合法无可读正文行（text null/undefined/空/空白，媒体/系统消息）跳过；partial/truncated/failedCount≠0/failures 非空/非 JSON/非零退出/超时/spawn error/跨群 cid/混合 DM cid/坏 id/坏时间/非 string-non-null text 整段失败→该目标 `unavailable`。incoming 无 sender 身份 fail-closed，outgoing 允许缺 sender；`messageAiSendFlag` 明确真值（真实 `'DWS'`、`true` 等）判助手 outgoing，`false`/`'0'`/`'no'`/空判 incoming；outgoing author 投影 `assistant`/`assistant`（UI 本地化显示助手），incoming 保留 DWS sender id/name，`at` 为 ISO。DM 实际返回 cid 可与本地 all-dm 存储 conversationId 不同，因此 DM 只要求返回行同一非空 cid、group 必须等于目标 cid。历史不读本地 `messages`/`outbound`、无本地回退、不缓存、不落库。
- **目标/读取边界（替代 §4.2 的本地投影选择）**：历史目标由 `ReviewTarget`/发送同源 `threadTarget(thread, message)` 推导；必须持久 message+thread 且 `threadKey` 一致、DM 能证明 peer，否则该卡 `unavailable`、不猜、不调用 reader。去重 key `group:<cid>` 或 `dm:<peer>`；同 peer 多卡只读一次、不同 peer/cid 隔离；同目标多卡 items 独立克隆。`ChannelHistoryPort.recentMessages?(target, limit?)` 为可选兼容（旧 channel fakes 缺方法即 unavailable）；`DingTalkChannel`/adapter 委托，Runtime 懒注入（app 不直接 import channel）。`review-read.ts` 的 DB 只读 `decisions`/`messages`/`threads`（不再查询 messages/outbound 拼历史）；每页不同目标并发上限 8、单目标超时 4s、整页 deadline 12s（< 客户端 15s）；失败/超时/畸形只降级该目标卡、其它卡仍工作、已完成结果保留、迟到 resolve/reject 不覆盖。stdout 上限 1 MiB。`ReplyReviewService.list` 变 async、HTTP GET await（wire shape/错误码不变、历史不可用仍 200）；POST approve/reject 同步边界不变；UI 行为/文案不变（unavailable 与 `target=null` 禁用批准、保留驳回）。**服务端批准 API 仍仅依持久 target/context 校验、不因历史不可用拒绝（既有语义），UI 保留禁用批准提示**。历史读取不触发发送/状态变更/模型调用。
- **对 §6 的兼容替代**：schema v3 不改；`outbound.thread_key` 可空列、`outbound_thread_sent(thread_key,status,sent_at)` 索引与回填仍保留于数据库 schema，但 **v0.12.1 起不再是审核历史读源**（旧本地 thread 历史投影退役）。升级前备份、旧程序拒绝打开 v3、回退恢复备份等 v0.12.0 既有迁移规则不变。
- **测试与审核**：聚焦 `channel-chat-history` 16、`review-read` 25、`reply-review` 36、`pipeline-review` 13、`api-routes` 47、`contract` 15 → 相关 6 文件 **152 passed**；`client-reviews` 25 通过（客户端未改）。修复分支全量 `pnpm test` 独立复跑多次 **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**（唯一 skip 既有 `knowledge-live`）；审查时高负载偶发既有 5s timeout / vitest worker 清理提示，重跑全绿（如实记录）。真实 DWS **只读**冒烟：群 `cidRWVQA+…` 返回真实同秒顺序最新 5 条与 raw desc 反转一致；DM 两类（open-id/user 参数路径）成功，其中实际返回 cid 与本地存储 cid 不同仍成功；无真实发送/写入。独立审核：规格首轮 Important（同秒按 messageId 排序乱序）→ raw desc ordinal 修复 → PASS；质量 Important（DM 参数误用 `--group`、合法媒体/系统空文本整包 fail）→ 修复 → 质量复审无 Critical/Important、Ready to merge Yes；规格再复审 PASS。文档/版本提交 `70e3ff0` 后实跑 `docs:settings`/`format:check`/`pack:check`/`typecheck` 与全量 `test` 见 [WS23-fix1 测试报告](../test-reports/WS23-fix1.md) §5.2；**合并前独立 verifier 于 HEAD `70e3ff0` 全门禁通过（check exit 0、1450+3、format/pack/docs:settings 零差异）；合并后 lead 于 `main` `c2ca023` 主检出实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest 81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests，Duration 41.97s；build 成功 `lib/client.js` 377.46 kB/gzip 78.36 kB、`lib/index.js` 550.53 kB/gzip 155.85 kB、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN**。
- **未验证/限制**：未做真实浏览器/DSH 桌面端面板 E2E、真实钉钉发送/回执 E2E、真实读屏验证；未改用户运行时 `state.db`；已合并 `main` `c2ca023`，未打 tag、未发布。后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行），本次仅文档合并坐标回填提交见 `git log`。历史每次仅一页 DWS `desc` 窗口（50–100 行；wanted=5 时 50），可读不足 wanted 返回已有、未做第二页续读；历史不缓存、不落库，每次加载实时读 DWS，失败仅该目标卡降级。高负载下偶发既有 5s timeout / vitest worker 清理提示已如实记录、重跑通过。完整证据/设计见 [WS23-fix1 测试报告](../test-reports/WS23-fix1.md) 与 [WS23 历史会话纠正设计](WS23-history-conversation-fix.md)。
