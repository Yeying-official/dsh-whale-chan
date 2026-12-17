# 001 领域模型

> 当前状态：WS1 已实现。领域类型在 `src/core/model.ts`，规则在 `src/core/engine.ts`。本文与实现不一致时，以本文的语义为准并修正实现。WS15 补了 §5：线程键的推导与“权威目标”为什么在策略层而不是 `Thread.targetId` 上解析。WS22（v0.11.0）补了 §7：`all`（全部会话）只是持久化目标行的一种逻辑类型，消息、线程、任务与工作区仍按具体的 `group`/`dm` 会话成立。**WS23（v0.12.0，已通过 PR #3 合并到 `main`，merge commit `c05a880`（parents `1d2702b` + `6d972c1`；提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`）；已构建/验证；未打 tag、未发布 npm/GitHub Release；合并后主检出 `main` `c05a880` 实跑 `pnpm check` exit 0，1424 passed + 3 skipped tests，Duration 47.69s）补了 §8：人工审核允许将 `drafted` 经既有 `queueReply` 推进到 `sending`，或经 `rejectDraftReply` 进入终态 `rejected`；`Outbound` 增加可选 `threadKey` 供审核历史精确归属；`state.db` schema 升至 v3。**
>
> **v0.12.1 合并注记（2026-12-17，WS23 审核历史目标会话纠正）**：已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；未打 tag、未发布 npm/GitHub Release；本次仅文档合并坐标回填提交见 `git log`。本次**不新增领域状态**、不改 `Engine` 规则、schema 仍 v3、管理 API 仍 27 条、设置仍 64 字段/11 block、面板仍 9 页签：审核历史不再是本地 `messages`/`outbound` 的领域投影，而是**外部目标会话的只读 DWS 最近 5 条可读文本历史**（群 `--group <conversationId>`；单聊按目标 peer `--open-dingtalk-id`/`--user`；时间升序、同秒按 raw desc 反转；不缓存/不落库/无本地回退）；本地 `outbound.threadKey`/`outbound.thread_key` 自 v0.12.1 起不再用于历史（列/索引/回填保留仅 schema 兼容）。§8.2 已按当前口径改写并保留 v0.12.0 历史注记。

## 1. 概念

领域只描述「一条消息如何变成一次经过批准的回复或任务」。它不接触 `dws`、子进程、HTTP、DSH 会话或任何 I/O。

| 概念       | 定义                                  | 关键规则                                                                                                                                                                                                                                    | 代码             |
| ---------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| Message    | 通道接受的一条入站消息，带稳定事件 ID | 按 `id` 幂等：同一 id 最多产生一条 Decision；保存发送者、正文、会话与时间，不做内容改写                                                                                                                                                     | `InboundMessage` |
| Thread     | 一个可追踪会话                        | 键由目标与会话推导，由调用方给出；`counts.inbound/replied/tasks` 各只在对应事件上加一次；`lastMessageAt` 只前进不后退；标题来自 `InboundMessage.title`（WS2 提供），缺失时群聊回退 `targetId`、私聊回退 `sender.nick`，后续非空新标题会更新 | `Thread`         |
| Decision   | 对一条消息的判断与其后续动作          | `queued` 是唯一入口；`task_created` 与回复链路互斥；同一消息只有一条；审核驳回落终态 `rejected`（不建 Outbound），人工批准仍走既有 `draft → sending`，不新增 `approved` 状态                                                                | `Decision`       |
| Draft      | 待发送的回复草稿                      | 只由 `draft` 命令写入；`sources` 保留检索引用                                                                                                                                                                                               | `Draft`          |
| Task       | 从消息捕获、需要人批准的可执行单元    | 只能由 `classify(task)` 创建，创建时必须同时有 Approval；终态不可复活                                                                                                                                                                       | `Task`           |
| Approval   | 人对一个任务的明确授权                | 每个任务至多一条；`pending` 才可被批准或拒绝；过期后迟到批准无效                                                                                                                                                                            | `Approval`       |
| Assignment | 已批准任务到执行器的派工              | 每个任务同一时刻最多一个未结束派工；只有匹配的 `assignmentId` 与 `running` 状态能结束任务；`sessionId` 在 `assignmentStarted` 时可选绑定，未绑定为 `null`，结束/取消后保留                                                                  | `Assignment`     |
| Outbound   | 已排队的对外消息                      | `idempotencyKey` 唯一，同一键最多产生一条外部消息；状态由通道回执推进；`threadKey` 可空，仅记录可证明的线程归属（新回复/回帖写入；旧库迁移仅按精确证据回填，否则保持缺省/NULL，不参与跨线程历史）                                           | `Outbound`       |

`Decision.confidence` 与 `Task.reason` 是 WS1 为可解释性补充的字段：前者记录分类置信度，后者记录人工取消的原因；它们不引入新的状态。`InboundMessage.title` 是通道提供的会话标题，只影响 Thread 展示，不参与任何判断。

## 2. 状态机

### 2.1 Decision

```text
queued ──classify(chat|question)──> classified ──draft──> drafted ──queueReply──> sending
                                                                                   ├─ replySent ────> sent
                                                                                   ├─ replyUnknown ─> send_unknown
                                                                                   └─ replyFailed ──> send_failed
drafted ──rejectDraftReply（仅人工审核驳回）──> rejected
queued ──classify(ignore)──> ignored
queued|classified ──defer──> deferred
queued ──classify(task)──> task_created
```

- **compose 重试不迁移状态**：回复生成失败且允许重试时（`reply.autoRetry` 开启、失败词可重试、`attempts < 1`），`classified` 上只累加 `attempts` 后重跑 compose（`Engine.recordReplyAttempt`），不发生状态迁移；第二次仍失败才 `defer`，`defer` 是唯一失败终态。
- `sending → *` 只由通道回执推进；`sent` 之后不再改变。
- `send_unknown` 是终态：不自动重发，需主人核对通道；后续只能由显式的 retry 命令（WS4/WS5 实现）重新发起。
- `deferred` 与终态都不能再被分类或排队。
- `rejected` 是 WS23 新增的终态：只能由 `drafted` 经 `Engine.rejectDraftReply(decisionId)` 产生（追加 `reply.rejected { decisionId }`，写入决策并把 `updatedAt` 推进到命令时间）；不创建 Outbound、不触发发送，其他命令也不能复活它。人工批准复用 `queueReply` 的 `drafted → sending`，不新增 `approved` 状态。
- `task_created` 只表示任务已捕获，回复要等任务执行结束后由新的 Decision 产生（WS2 起）。

### 2.2 Task

```text
awaiting-approval ──approve──> approved ──assignmentStarted──> running ──assignmentEnded(succeeded)──> succeeded
                                                                        └─ assignmentEnded(failed|timeout) ─> failed
awaiting-approval ──reject──> rejected
awaiting-approval|approved|running ──cancel──> cancelled
awaiting-approval ──expire──> expired
```

- `captured` 是保留的入口状态，WS1 不产生；所有新任务直接进入 `awaiting-approval`。
- `approved` 表示人已批准且存在待启动的 Assignment；没有 Approval 的任务不能进入 `approved`，没有 `approved` 的任务不能进入 `running`。
- `running` 只能由匹配的 Assignment 结束；任务被取消或过期后，迟到的执行器回调一律拒绝。
- 终态：`succeeded`、`failed`、`rejected`、`cancelled`、`expired`。

## 3. 不变量

每条不变量都有同名测试（`tests/core-invariants.spec.ts` 中的编号即下表编号）。

| #   | 不变量                                                                                                                      | 测试                                                                                                                   |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1   | `receive` 按消息 id 幂等：重复调用返回同一 Decision、`duplicate: true`，Thread 计数不重复累加                               | `1. deduplicates an inbound message by id and counts it once`                                                          |
| 2   | 只有 `awaiting-approval` 且 Approval 为 `pending` 的任务可批准；重复批准或拒绝后批准抛 `UserError`，不产生第二个 Assignment | `2. approves only an awaiting task and never creates a second assignment`                                              |
| 3   | 未批准任务不能 `assignmentStarted`（没有 approved 状态就没有执行）                                                          | `3. refuses to start an assignment for a task that is not approved`                                                    |
| 4   | `assignmentEnded` 的 assignmentId 或任务状态不匹配时抛错且不改状态                                                          | `4. refuses an assignment report that does not match the running task`                                                 |
| 5   | 同一 `idempotencyKey` 的 `queueReply` 只产生一条 Outbound                                                                   | `5. queues one outbound message per idempotency key`                                                                   |
| 6   | `classify(task)` 缺 `approvalTtlMs` 或任务标题时抛错，事务回滚，无 Task/Approval 残留                                       | `6. rolls back a task classification that lacks an approval TTL`、`refuses a task classification without task detail…` |
| 6b  | 命令在写入中途失败时整条回滚（由注入的存储故障验证，而不是只靠前置校验）                                                    | `6b. rolls back the writes of a command that fails in the middle`                                                      |
| 7   | `expireTasks` 只过期 `expiresAt <= now` 的 pending Approval；返回 taskId 列表；重复调用幂等                                 | `7. expires only overdue pending approvals and stays idempotent`                                                       |
| 8   | `cancelTask` 在 running 时同时结束 Assignment；之后 `assignmentEnded` 不能把任务改回成功                                    | `8. cancels a running task and refuses to revive it through its assignment`                                            |
| 9   | Thread 计数只在 `receive`（inbound）、`replySent`（replied）、任务创建（tasks）各加一次                                     | `9. increments every thread counter exactly once per domain event`                                                     |
| 10  | 每个命令的 `updatedAt` 由注入 clock 决定；`decidedAt`/`startedAt`/`endedAt` 也来自 clock 或被显式传入                       | `10. stamps every command with the injected clock`                                                                     |

补充规则（各有测试）：

- 迟到批准（`at >= expiresAt`）被拒绝为 `approvalExpired`，任务保持 `awaiting-approval`，等过期扫描处理。
- 所有时间比较按 `Date.parse` 的数值进行，接受带时区偏移的 ISO 时间；非法时间抛 `invalidTime`。`expiresAt` 仍以 `toISOString()` 存储。
- `assignmentStarted(taskId, assignmentId, { sessionId? })` 在启动时绑定执行器会话；空字符串按未绑定处理，结束后仍可查询。
- `receive` 的 Thread `lastMessageAt` 取消息时间与既有值的较大者；标题只在非空且不同时更新。
- 领域事件在事务提交后同步投递；监听器抛错不会回滚已提交命令。

## 4. 幂等与显式 ID

- **消息**：`decisions.message_id` 唯一，`receive` 先按消息 id 查 Decision，再写入。
- **回复**：`outbound.idempotency_key` 唯一；`queueReply` 命中既有键时复用该 Outbound，不新建、不重复计数。
- **人工审核批准（WS23）**：每个审核批准的幂等键固定为 `reply:<decisionId>`；只有人工批准传入可选审核来源 `{ by: 'owner' }`。命中既有 Outbound 时仅当决策已离开 `drafted` 且 `decision.outboundId` / `outbound.threadKey` 归属一致才复用；否则 fail-closed（`notReviewable`），不重绑旧行、不新建第二条。默认自动回复不传该来源，保持原有幂等/事件行为。`effects.enqueue('send', ...)` 与命令在 app 服务的同一同步片段内完成，没有 `await` 插槽。
- **批准**：`approvals.task_id` 唯一，一个任务至多一条授权记录。
- **ID 来源**：`Ids.next(prefix)` 由调用方注入；测试用确定性序列，生产用随机 ID。聚合之间不共享计数器。
- **时间**：`Clock.now()` 由调用方注入；领域层不读系统时间，测试可断言每个 `updatedAt`。

## 5. 线程键与“权威目标”（WS15）

线程键由通道按会话推导，领域只接收它、不重新计算：

| 来源           | `threadKey`                  | 说明                                                                                               |
| -------------- | ---------------------------- | -------------------------------------------------------------------------------------------------- |
| 群（含 at-me） | `group:<openConversationId>` | at-me 事件本身也发生在某个群里，因此与群目标**共用同一个线程键**                                   |
| 单聊           | `dm:<对端 id>`               | 对端 id 是 `userId`，只拿到 open id 时是裸 open id（`open:` 只是发送侧前缀，`threadKeyOf` 会去掉） |

`Thread.targetId` 只记录“创建这条线程的那个目标”，**不是**“这条消息该用哪一行策略”。原因很直接：同一个群可以同时被 `at-me` 与群目标订阅，两条事件流都会落成同一个 `group:<cid>`，谁先到谁就写了 `Thread.targetId`；拿它当权威目标，普通消息可能套用 at-me 行的 `mentionOnly`/回复模式，@ 消息又可能套用群行的策略（WS15 修掉的 D6）。

因此策略层按**来源 → 会话 → 回退**解析权威目标（`policy.findTarget`，详见 [002 授权与回复策略](002-authorization.md) §6.1）：at-me 消息取全局 at-me 行；否则按线程里的会话 id 找 `group:<cid>` 行；都没有才回退到 `Thread.targetId` 指向的行；仍然没有就是 `target_missing`。领域层不参与这个解析——它不读设置，`Thread` 也不存“当前生效的策略行”。

## 6. 领域事件

| 事件                                            | 数据                                                                                                 |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `message.received`                              | `messageId`、`threadKey`                                                                             |
| `decision.queued`                               | `decisionId`、`threadKey`                                                                            |
| `decision.classified`                           | `decisionId`、`intent`                                                                               |
| `reply.drafted`                                 | `decisionId`                                                                                         |
| `reply.queued`                                  | `decisionId`、`outboundId`、`idempotencyKey`                                                         |
| `reply.approved`（WS23）                        | `decisionId`、`outboundId`、`idempotencyKey`；仅人工审核批准追加（在 `reply.queued` 之后），不含正文 |
| `reply.rejected`（WS23）                        | `decisionId`；仅审核驳回追加，不含正文                                                               |
| `reply.sent` / `reply.unknown` / `reply.failed` | `decisionId`、`outboundId`（失败事件另带 `error`）                                                   |
| `task.created`                                  | `taskId`、`decisionId`、`threadKey`                                                                  |
| `task.approved`                                 | `taskId`、`approvalId`、`assignmentId`                                                               |
| `task.rejected` / `task.expired`                | `taskId`、`approvalId`                                                                               |
| `task.cancelled`                                | `taskId`、`reason`                                                                                   |
| `assignment.started`                            | `taskId`、`assignmentId`                                                                             |
| `assignment.ended`                              | `taskId`、`assignmentId`、`outcome`                                                                  |

事件数据只放 ID 与必要状态，不放消息正文、昵称或凭证。审计落盘由 app 层决定（`Store.appendEvent`），领域层不写事件表。

## 7. 全部会话目标（WS22 / v0.11.0）

- **`all` 是逻辑目标，不是第四种消息/线程类型。** `targets.rows[]` 可以有一条 `kind: 'all'` 的行：`id` 固定为保留标记 `@all`、至多一条、缺省 `replyMode='review'`（旧三类行缺省仍是 `auto`）、其余默认 `mentionOnly=true` / `approvalMode='manual'` / `enabled=true`。它不在 `Thread.kind`、`InboundMessage.kind`、`BrainMessage.kind` 里出现；领域模型的 `kind` 仍是 `group` 或 `dm`，`at-me` 事件的 `kind` 仍是 `at-me`。
- **消息来源由 `targetId` 记录。** 全量群流带来的消息是 `kind='group'`，线程键 `group:<conversation_id>`；全量单聊流带来的是 `kind='dm'`，线程键 `dm:<senderUserId>`（对端标识只来自 payload 的 `sender_open_dingtalk_id` 等字段，没有 staff id 时它就是对端 id）。两者的 `targetId` 都是 `@all`，这是它们“来自全部会话行”的标记，不影响 `threadKey` 的推导；`normalizeEvent` 不会把 `all` 行的 `label` 当作会话标题。**v0.11.1（WS22-fix1）起：全量单聊流（`all-dm`）中被本地判定识别为主人的消息继承自聊输入放行**（继续归一化为 `kind='dm'`、`threadKey='dm:<senderUserId>'`、`targetId='@all'` 进入流水线；助手回帖回流由 `isEcho` 判 `deferred/echo`），**全量群流（`all-group`）中主人自己的消息仍按 `self` 过滤**；显式自聊 `dm` 行旧放行规则不变。识别不出主人时 all-dm 按普通 DM 进入（不判 self），详见 [002](002-authorization.md) §11.6 与 [WS22-fix1](test-reports/WS22-fix1.md)。
- **线程创建与标题。** `Engine.receive` 首次见到一个线程时用 `newThread` 建行：有 `message.title` 就用它；否则单聊用 `sender.nick`；群聊若 `targetId === '@all'` 用通用占位 `@全部`（常量 `ALL_CONVERSATION_TITLE`），显式群仍回退 `targetId`。因此两个不同的无标题全量群都叫 `@全部`，彼此只靠 `threadKey` 区分；后续只有带真实标题的消息会更新标题。`all` 行的 `label` 只是目标页备注，不是任何会话的名字。
- **策略读取的是消息来源，不是创建线程的行。** 一个会话可能先后由全量流、`at-me`、显式群/单聊流写入；`findTargetRow` 依据 `message.kind`、`sourceTargetId`、`threadKey`、`addressed` 与发送者标识选行，规则见 [002 授权与回复策略](002-authorization.md) §11。回复闸门、任务 `approvalMode` 与分类前早停都从 `targetLookupOf` 这同一个纯函数取输入，域模型本身不做策略判定。
- **工作区仍按会话。** 插件不会为 `all` 行建一个聚合目录，也不预先创建任何全量会话目录：`targetThreadKey(all)=undefined`，`provisionTargets` 跳过它，首条消息到达后由具体的 `threadKey` 惰性创建 `conversation-<digest>`。回复器、任务、HTTP 批准与任务成果投递继续复用既有 `threadKey → workspace` 解析，所以同一会话从不同流到达共享一个目录，不同会话路径不同。无标题全量群的 DSH 工作区标题是 `钉钉 · @全部 · <sha256(threadKey) 前 8 位>`（`conversationWorkspaceTitle` 只对 `@我` 与 `@全部` 前缀加摘要，路径本身不受标题影响）；任务工作区解析遇到 `kind='all'` 的创建行时忽略其 `label`，回退到线程自身标题。`archiveTarget('@all')` 因没有单一目录返回 `per_conversation_workspace`，不删除任何东西。
- **不改变领域状态机（WS22 当时口径）。** 新能力只扩大“哪些会话的消息可以进入 `Engine.receive`”；`message_id` 去重、Decision/Task/Approval/Assignment/Outbound 的状态与事件、schema v2 的表结构全部不变。也没有新增全量会话专用表或持久水位：停止/重新开启只影响订阅进程，历史消息、会话、任务、审批、工作区与注册表都保留。**WS23（v0.12.0）随后新增 `rejected` 终态、`Outbound.threadKey` 与 schema v3，见 §8。**

## 8. 消息审核（WS23 / v0.12.0）

### 8.1 状态、事件与唯一真源

- **审核对象**：只有 `Decision.status === 'drafted'` 且草稿对象可读（`text` 为字符串、`researched` 为布尔、`sources` 为字符串数组；由 `review-read.ts#readableDraft` 单一真源判定）的回复决策进入审核收件箱。列表按 `updatedAt DESC, id DESC` 键集分页，只返回 `drafted` 且可读草稿；畸形/不可读草稿行不占分页名额。
- **人工批准**：`app` 层 `ReplyReviewService.approve(decisionId)` 是唯一编排入口；它同步校验决策仍为 `drafted`、草稿可读、原消息与线程存在且 `message.threadKey === thread.key === decision.threadKey`，用既有 `threadTarget(thread, message)` 推导目标，否则在改状态前抛 `reviewContextMissing`。正文只取库内 `decision.draft.text`（不 trim、不改写），目标只取持久化消息/线程，**不信任请求体**、不重跑模型/分类/闸门、不读后续设置来决定是否撤销。随后调用 `Engine.queueReply(decisionId, { outboundId, idempotencyKey: 'reply:' + decisionId, text, target }, { by: 'owner' })`：同一命令内写决策 `draft → sending` 与唯一 `pending` Outbound（`threadKey = decision.threadKey`），追加 `reply.approved` 并保留 `reply.queued`；命令提交后服务立即在同一同步片段内 `effects.enqueue('send', outboundId, …)`，期间无 `await`。成功响应 `{ decisionId, action: 'approved', status: 'sending', outboundId }` 仅承诺已入队，**不表示送达**。
- **人工驳回**：`ReplyReviewService.reject(decisionId)` → `Engine.rejectDraftReply(decisionId)`；只允许 `drafted → rejected`，追加 `reply.rejected { decisionId }`，不创建 Outbound、不写 `threadKey` 新值、不入队 `send`。驳回不要求可发送目标，因此上下文/目标缺失时仍可驳回。
- **送达真源仍是 Outbound**：`sent` 只在发送层确认回执后由 `replySent` 推进；`replyUnknown` → `send_unknown` 是终态、不自动重发；`replyFailed` → `send_failed`。既有 `effects` 的 `send` handler 与 `resumeOutbox` 是命令后恢复未执行发送的唯一路径（命令提交后、enqueue 前崩溃时由 `pending` Outbox 恢复补建发送，不再次批准、不产生第二个 Outbound）。
- **并发与冲突**：领域命令同步串行执行，并发批准/驳回恰一胜出，失败方看到非 `drafted` 得 `notReviewable`；重复批准不产生第二个 Outbound/`send`。批准遇到已有 Outbound（`decision.outboundId !== null` 或 `byIdempotencyKey('reply:'+id)` 已存在）而状态/归属不一致时必须 fail-closed（`notReviewable`），不复用、不误绑、不发送；未知决策 `unknownDecision`。
- **审计与隐私**：`reply.approved`、`reply.rejected` 与既有 `reply.queued` 事件只含决策/Outbound/幂等键等标识，不含草稿或历史正文；审核页的列表是只读投影，历史来自目标会话的只读 DWS 查询（v0.12.1 起；外部历史不落库、不缓存、不写回消息、不改变 Outbound 状态，也不产生发送或模型调用）。

### 8.2 审核历史来源与 Outbound 线程归属（v0.12.1 纠正）

> **版本注记（v0.12.1，2026-12-16）**：v0.12.0 的审核历史按本地 `thread_key` 从 `messages`（排除 echo）与 `status='sent'` 的 `outbound` 投影（每线程每方向 SQL Top5 再合并）——那是当时版本的历史实现，现已在 v0.12.1 退役；当前审核历史来源以本节为准：外部目标会话的只读 DWS 消息，不读本地 `messages`/`outbound`。`outbound.threadKey` 列/索引/回填保留仅为 schema 兼容，不是历史读源。

- `Outbound.threadKey?: string` 对应 `outbound.thread_key` 可空列（schema v3）。新写入：`queueReply` 写 `decision.threadKey`，`queueFollowup` 写调用方传入的 `threadKey`；旧 v2 库升级时只按 `decisions.outbound_id` 精确关联（引用决策的 `thread_key` 非空且唯一）或唯一 `task-finish:<taskId>:` 前缀对应的 `tasks.thread_key` 回填；无法证明归属的旧行保持 NULL，不按正文相似/联系人/时间猜测。v0.12.1 不改变 schema/回填；`outbound.thread_key`、`outbound_thread_sent` 索引与回填保留仅为兼容，**自 v0.12.1 起不再是审核历史读源**。
- **历史来源（v0.12.1 纠正）**：审核历史是**外部目标会话**的只读摘要，不是本地领域账本的一部分；无需新增领域状态/表/事件。目标由持久化原消息与线程按发送同源 `threadTarget(thread, message)` 推导（message+thread 存在且 `threadKey` 一致；DM 须能证明 peer）；服务端只读调用 `dws chat +chat-messages`，群聊 `--group <conversationId>`，单聊按目标 peer 经 `parsePeerAddress` 走 `--open-dingtalk-id <openId>`（`open:<id>`）或 `--user <userId>`，再带 `--limit min(100,max(50,wanted*10)) --order desc --no-reactions --format json` 与 profile，无写命令/发送。每卡返回该目标最近 5 条可读文本消息（时间升序；同秒以 DWS raw desc ordinal 为权威，旧→新，不按 messageId；切片最新 wanted；不按正文去重；合法空文本/媒体/系统消息跳过）；outgoing 投影 `authorId='assistant'`/`authorName='assistant'`，incoming 保留 DWS sender id/name，`at` 为 ISO。历史不落库、不缓存、不改变状态、不产生发送或模型调用；不再按 `thread_key` 读本地 `messages`/`outbound`，无本地回退。
- **读取边界与并发**：`review-read.ts` 的 DB 只读 `decisions`/`messages`/`threads`（分页仍为键集扫描；批量目标上下文查询数量不随卡片数增长）；历史读取按不同目标去重（key `group:<cid>` 或 `dm:<peer>`；同 peer 多卡只读一次、不同 peer/cid 隔离），每页并发上限 8、单目标超时 4s、整页 deadline 12s（< 客户端 15s）。失败/超时/畸形/缺失 reader 只令该目标卡 `history = { status:'unavailable', items:[] }`，其它卡仍工作；已完成结果保留、迟到 resolve/reject 不覆盖；同目标多卡 items 独立克隆。`ReplyReviewService.list` 变 async、HTTP GET await（wire shape/错误码不变，仍 200 即使历史不可用）；POST approve/reject 保持同步边界。
- **降级**：目标或上下文不能证明时 `target = null`、该卡不调用历史 reader 且 `unavailable`，草稿仍可读并可驳回，批准被 UI 禁用且 API 返回 `409 reviewContextMissing`。历史不可用或畸形/超时只降级该卡并禁用批准、驳回仍可；空历史（`status:'ok', items:[]`）不等于不可用。**服务端批准 API 仍仅校验持久 target/context、不因历史不可用拒绝（既有语义），但 UI 仍以历史 unavailable 禁用批准并提示。** 历史读取只读、不入队、不改变状态。
- **schema v3**：`SCHEMA_VERSION = 3`，只增量迁移 `outbound`：加可空列 `thread_key`、索引 `outbound_thread_sent(thread_key, status, sent_at)`，并额外建立实现索引 `decisions_status_updated(status, updated_at, id)` 支撑审核页键集查询；v0.12.1 起 schema 不变，`outbound.thread_key`/`outbound_thread_sent` 仅保留兼容、不再是审核历史读源；旧 v2 数据与其他表不变，已是 v3 重开不改写。旧程序不能打开 v3，迁移不可逆，回退必须恢复升级前备份的 `state.db`（见 [006 部署](006-deployment.md) §9.4/§10.8、[013 安全](013-security.md) §17）。

## 相关文档

- [003 执行](003-execution.md)
- [007 架构](007-architecture.md)
- [010 设计摘要](010-design.md)
