# 002 授权与回复策略

> 当前状态：WS3 已实现回复策略（`src/brain/policy.ts`、`rate-limit.ts`、`loop-guard.ts`）；WS15 让目标行的 `mentionOnly` 真正参与判定，并按消息来源解析目标行（见 §6.1）；WS18 新增目标级审批模式（§7.1）与自聊单通道例外（§5.1）；WS22（v0.11.0）新增 `all` 全部会话目标（§11）；WS22-fix1（v0.11.1，已合并 `main` `1d2702b`）修订 §11：全量单聊流在识别到主人发送者时继承自聊输入放行（全量群流不继承）；且 `all` 启用时只有 `enabled` 的显式目标行能覆盖 `all`，被禁用的显式 group/dm 行被忽略、由 `all` 接管；`all` 未启用时旧规则不变。**WS23（v0.12.0，已通过 PR #3 合并到 `main`，merge commit `c05a880`（parents `1d2702b` + `6d972c1`；提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`）；已构建/验证；未打 tag、未发布 npm/GitHub Release；合并后主检出 `main` `c05a880` 实跑 `pnpm check` exit 0，1424 passed + 3 skipped tests，Duration 47.69s）新增 §12：`review` 草稿可由人工在面板「审核」页原样批准进入既有发送队列或驳回不发送；批准不重跑模型/闸门/设置、不撤销已入队发送。**（详见 §11.2、§11.3、§11.6、§12）。
>
> **v0.12.1 合并注记（2026-12-17，WS23 审核历史目标会话纠正）**：已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；未打 tag、未发布 npm/GitHub Release；本次仅文档合并坐标回填提交见 `git log`。本次不改回复策略/审批模式/授权模型，仅将审核历史读源改为目标会话的只读 DWS 最近消息（不再读本地 `messages`/`outbound` 拼历史，无本地回退；外部历史不缓存、不落库）；§12 已补正：历史不可用只降级该卡并由 UI 既有门禁禁用批准、保留驳回，服务端批准仍只依持久 target/context 校验、不因历史不可用拒绝；无自动发送、无重跑模型不变量不变。
> 本文说明“一条消息什么时候可以被回复、以什么方式回复”，以及为什么它**不授予**任何
> 任务执行权。任务批准见 [003 执行](003-execution.md)，发送与 AI 角标见
> [010 设计摘要](010-design.md) §2。

授权分两件事，必须分开看：

1. **回复授权**：这条消息能不能回、能不能自动发。本文第 1–6 节。
2. **任务授权**：AI 能不能替主人干活。**永远不能**，只能捕获任务并等待面板批准。第 7 节。

## 1. 三种回复模式

`gateReply` 只产出三种结果之一（`src/brain/types.ts`）：

| 模式     | 含义                                                                | 谁执行发送                                                                                                     |
| -------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `auto`   | 自动回复，直接进入 Outbox                                           | 发送层（固定追加 AI 角标）                                                                                     |
| `review` | 只生成 `drafted` 草稿，不自动发送；等主人在「审核」页原样批准或驳回 | 主人批准后 `ReplyReviewService → Engine.queueReply → Outbound → 发送层`（既有唯一链路），批准≠送达；驳回不发送 |
| `off`    | 不生成草稿，不发送；消息仍被记录                                    | 无人                                                                                                           |

## 2. 判定顺序（先硬后软，后者不能放宽前者）

| 序号 | 条件                                                                        | 结果     | reason               |
| ---- | --------------------------------------------------------------------------- | -------- | -------------------- |
| 1    | `monitor.enabled = false`                                                   | `off`    | `monitor_disabled`   |
| 2    | `monitor.paused = true`                                                     | `off`    | `monitor_paused`     |
| 3    | 目标不在 `targets.rows` 中                                                  | `off`    | `target_missing`     |
| 4    | 目标 `enabled = false`                                                      | `off`    | `target_disabled`    |
| 5    | 目标 `replyMode = 'off'`                                                    | `off`    | `target_off`         |
| 6    | 通道交付的 `senderId` 在 `reply.blockedSenders`（去空白全等；见 §6、§11.5） | `off`    | `sender_blocked`     |
| 7    | `allowedSenders` 非空且通道交付的 `senderId` 不在其中（见 §6、§11.5）       | `off`    | `sender_not_allowed` |
| 8    | 群聊、且（目标 `mentionOnly` **或** `requireMentionInGroups`）、且未 @ 助理 | `off`    | `not_addressed`      |
| 9    | `ignoreBroadcast` 且消息是广播                                              | `off`    | `broadcast`          |
| 10   | 连续 AI 回复达到 3 条                                                       | `off`    | `loop_guard`         |
| 11   | 静默时段且 `replyDuringQuiet = false`                                       | `review` | `quiet_hours`        |
| 12   | `reply.autoReply = false`                                                   | `review` | `auto_reply_off`     |
| 13   | 本会话最近 1 小时回复数 ≥ `maxPerConversationPerHour`                       | `review` | `rate_limited`       |
| 14   | 距上一条回复 < `minGapSeconds`                                              | `review` | `min_gap`            |
| 15   | 目标 `replyMode = 'review'`                                                 | `review` | `target_review`      |
| 16   | 其余                                                                        | `auto`   | `allowed`            |

顺序的理由：前 10 条是“根本不值得起草”的硬边界（起草也是浪费，还会在面板里制造噪声）；
第 11–15 条只是“现在不适合自动发”，草稿仍然有价值；第 15 条是目标的局部收紧，
它可以把 `auto` 降成 `review`，但不可能把前面任何一条 `off` 变回可发。

`reason` 是**稳定 code**，不是文案：UI 从 locale 里按 code 取句子，改文案不影响逻辑。

## 3. 静默时段

- 时间窗来自 `monitor.quietHours`（`HH:mm`，默认 22:00–08:00、启用、不回复）。
- 时间按**宿主本地时区**解释：`gateReply` 读取注入 `Date` 的 `getHours()`，所以跨午夜窗口
  命中的是这台机器上的 22 点、23 点、0–7 点，而不是消息发送方所在地的时区。
- **支持跨午夜**：`start > end` 时，命中 `hour >= start || hour < end`；`22:00–08:00`
  覆盖 22、23、0–7 点。`start == end` 视为“没有窗口”（不用关开关也能停用）。
- 边界是**左闭右开**：22:00 命中、08:00 不命中。
- `replyDuringQuiet = true` 时静默段不生效（仍然会走后面的限速与防环）。
- `quietHours.enabled = false` 时整条规则跳过。
- 静默期的结果是 `review` 而不是 `off`：夜里不该“主动回”，但一条草稿留在面板「审核」页里，
  主人可以在方便时**原样批准进入发送队列**或**驳回不发送**，比让消息自生自灭更符合“少打扰但别误事”。
- **静默期草稿不会在静默结束后自动发送**：`review` 只是决策结果，不进入发送队列；v0.12.0 起
  草稿只能由本人在「审核」页原样批准或驳回（确认弹窗内不可改正文/目标），这条消息的决策不会因为时间跨过 08:00 而重算，也不会未经人工确认自动外发。

## 4. 限速

| 设置                              | 语义                                                 |
| --------------------------------- | ---------------------------------------------------- |
| `reply.maxPerConversationPerHour` | 同一会话最近 1 小时已发出的回复数，达上限转 `review` |
| `reply.minGapSeconds`             | 同一会话与上一条回复的最小间隔，不足转 `review`      |

计数由 `SlidingWindowCounter` 维护（`src/brain/rate-limit.ts`）：

- 窗口是 `(at - windowMs, at]`：正好一小时前的记录已经出窗。
- 每个 key 一条升序时间戳数组，读写时按窗口裁剪；按 key 独立，会话之间互不影响。
- 时间由调用方注入，`gateReply` 本身只接收已算好的 `{ hour, gapMs }`；`Infinity` 表示
  “还没发过”。
- 计数器在内存里，重启会清零：宁可忘记一次限速，也不要把错误的计数持久化成“永远不能说话”。
- 达到上限是 `review` 而不是 `off`：无限流阈值由人复核，草稿不丢。

## 5. 防回环

个人授权意味着助理用自己的账号发言，于是**自己发出的消息可能被下一次轮询当成新消息收回来**。
三层防护（`src/brain/loop-guard.ts`）：

| 函数             | 判据                                                                                                                        | 结果                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `isSelf`         | 发送者 userId 等于主人，或昵称等于主人昵称之一                                                                              | 丢弃                 |
| `isEcho`         | 与本会话最近若干条出站文本比较（去空白、NFKC、小写）；整段相等、去掉引用标记后相等、某一整行相等，或长文本（≥8 字符）被包含 | 丢弃                 |
| `consecutiveCap` | 同一会话连续 AI 回复 ≥ 3 条没有等来真人                                                                                     | `off` / `loop_guard` |

为什么需要第三层：前两层是“文本相同”，第三层兜住“被改了一个字”或“对方只是没回”的情况。
上限是硬编码常量 `LOOP_CONSECUTIVE_CAP = 3`，不放进设置：主人不需要考虑这个数字。

### 5.1 自聊单目标（WS18）

主人可以用自己的账号给自己发消息来使用助理，因此通道对显式自聊目标放开了 self 过滤；**WS22-fix1（v0.11.1）起全量单聊流（`all-dm`）在识别到主人发送者时继承这一自聊输入放行**（全量群流不继承；详见 §11.6）。

- **显式目标的放行条件**：目标 `kind = 'dm'`、目标 id 去首尾空白后等于 `ownerUserId`、且 `ownerUserId` 非空。只有三个条件同时成立，主人在自己账号下发的事件才不判 `self`（`src/channel/normalize.ts`）。空 owner id **绝不**放行。普通显式目标的这一规则在 v0.11.1 未变。
- **全量单聊流的自聊输入（v0.11.1 新增）**：`target.kind==='all'` 且具体 `deliveryKind==='dm'`（`o2o_all`）时，被本地 self 判定识别为主人的发送者也放行继续（不判 `self`），按 `all` 行或启用显式行的策略入站/分类/回复/任务/审批；助手回复回流仍由 `isEcho` 判 `deferred / echo`。识别仍是 `ownerUserId` 等值或 `ownerNick` 与事件昵称严格相等，命名空间边界与真实账号验证要求见 §11.6。
- **仍然过滤**：显式目标中的 `group`、`at-me`、id 是别人 `userId` 的单聊、以及 `open:<openDingtalkId>` 形态的自聊目标；**全量群流（`all-group`）中主人自己的消息仍按 `self` 过滤**。显式 `open:` 形态仍过滤是因为通道只拿得到主人的裸 `userId`，拿不到主人的 open id；全量单聊流只能依赖事件字段与 owner 昵称的既有判定，识别不出主人时会按普通 DM 进入而不是被过滤（见 §11.6）。
- **回声**：放行之后，助手自己的回复也会作为入站事件回来。`classify` 在花模型调用之前先用 `isEcho` 比对最近出站文本，命中就 `defer(decisionId, 'echo')`（`src/app/effects-chat.ts`）。效果是每个回合留下一条回声决策、**零分类调用**，也不会被误判成任务；`compose` 保留原来的回声检查作为其它线程的兜底。
- **边界**：这是通道层的收窄例外，不放宽发送者名单、广播过滤、群 @ 规则、防环上限或任务批准；自聊单里捕获的任务仍按该行的 `approvalMode` 裁决（默认人工）。

## 6. 目标白名单与发送者名单

- `targets.rows` 是白名单：不在其中的会话一律 `target_missing`，宁可漏答也不误答
  （`010` §2.2/§9：只允许测试群与显式配置的目标）。
- `reply.blockedSenders` 优先于允许名单。
- `reply.allowedSenders` 非空时，只有名单内的人能触发回复；空表示“不限”。
- **两张名单只比较通道交付的 `senderId`**：匹配方式是去掉首尾空白后的**全等**，大小写敏感。
  昵称不参与授权——任何人都能把昵称改成名单里某个人的名字，所以按昵称匹配等于允许冒充。
  普通事件带发送者 staff id 时 `senderId` 是它；但**事件只有 `sender_open_dingtalk_id` 时（全量群/单聊 flat 事件，以及既有 flatten 群/单聊流无 staff id 的情形），`senderId` 就是该 open id**。
  - 因而按通讯录 `userId` 填写的条目不会命中 open-id-only 的发送者：`blockedSenders` 不会屏蔽这类发送者（不判 `sender_blocked`），`allowedSenders` 仅含通讯录 userId 时则 fail-closed（判 `sender_not_allowed`，不放行）。这不是本 PR 新引入的匹配规则，但 WS22 把所有会话纳入 open-id-only 全量流后影响面更大，必须让配置者知道（§11.5）。
  - 要为全量流配置名单，需要填写通道交付的 open id（`sender_open_dingtalk_id`）；面板的名单只是纯字符串列表（「添加一条」手工输入，不做选人/通讯录解析，也不把 userId 转成 open id，目前没有 open-id 发现或映射工具）。真实全量事件 senderId 字段形状、`auth status` 是否区分 owner userId 与 open id、以及手工填 open id 在真实账号的可用性均须活体验证（§11.5）。
  - 名单里误存的昵称不会匹配任何人（既不会放行，也不会拦截）。
- 群聊默认必须 @（`requireMentionInGroups`）；`at-me` 目标由通道保证 `addressed`。
- **目标行「仅 @」（`mentionOnly`）从 WS15 起真正生效**，与全局 `reply.requireMentionInGroups` 是**或**关系：`target.mentionOnly || settings.reply.requireMentionInGroups` 任一为真，群消息就必须 `addressed`，否则第 8 条判 `not_addressed`。两个开关都只能收紧、不能放宽对方——关掉全局开关不会让某个 `mentionOnly=true` 的群开始回全部消息。
- `at-me` 与 `dm` 恒视为已定向，`mentionOnly` 对它们无效：`at-me` 订阅本身就只投 @ 消息，单聊没有“群里@”的概念。面板对 `at-me`/`dm` 行禁用该开关并给出提示，避免留下“开关存在但不生效”的误解；WS22 起 `all` 行的 `mentionOnly` 同样可编辑，它只约束全量群聊流（单聊在任何目标下都没有“群里@”的概念，恒视为已定向）。
- 广播（公告、群发）默认忽略；`ignoreBroadcast = false` 时才处理。

### 6.1 目标行的解析顺序（WS15）

判定表里的“目标”不是 `thread.targetId`，而是 `policy.findTargetRow` 按**消息来源**选出来的那一行（`src/brain/policy.ts`）；WS18 起同一个函数也供任务裁决解析 `approvalModeFor` 使用，两条路径不会选出不同的行：

1. 消息来自 at-me 订阅（事件键 `user_im_message_receive_at`）→ `targets.rows` 中第一条 `kind = 'at-me'` 的行；
2. 否则若线程键是 `group:<cid>` → `kind = 'group'` 且 `id` 等于该会话 id 的行；
3. 都不命中 → 回退到 `id === thread.targetId` 的行（创建这条线程的目标）；
4. 仍没有 → `target_missing`（`off`）。

为什么需要这个顺序：同一个群可以被 `at-me` 与 `group` 同时订阅，两条事件流最终都落成同一个 `group:<cid>` 线程。只按 `thread.targetId` 取行，结果取决于“哪条流最后写了线程”，于是普通群消息可能拿到 at-me 行的策略（例如 `mentionOnly` 与回复模式），@ 消息反过来又可能拿到群行的策略——这正是 WS15 修掉的 D6。按来源分派后，**普通消息按 `group` 行、@ 消息按 `at-me` 行**，两条流各自稳定。

代价是 `at-me` 行必须存在且 `enabled`：删掉它，@ 消息会落到第 2 步的群行（或第 3 步的回退行），策略随之改变——这是可解释的行为，不是隐式兜底。

> **WS22 扩展**：以上三步仍是“没有 `all` 目标参与（或普通 `at-me` 事件）”时的完整旧规则，旧用例保持不变；`all` 行存在时群 @ 与单聊的解析按 §11 的优先级执行，`findTargetRow`、`approvalModeFor`、`earlyGateForGroup` 共用同一实现。

## 7. 任务为什么默认走批准（以及目标级审批模式）

**回复策略只决定回复，不授予任务执行权。** 具体地：

- 分类器给出 `intent = 'task'` 只是“捕获候选”，`Engine.classify` 之后任务进入
  `awaiting-approval`，并生成一条 `pending` 的 Approval；没有批准就没有 approved/running。
- `gateReply` 的返回值只影响“是否回复、回复是否自动发”。它本身没有批准能力，也没有任何
  代码路径能跳过 Approval；默认路径下面板批准是唯一入口（`010` §7）。
- 即使 `reply.autoReply = true` 且目标是 `auto`，也只会自动发送**文本**；任务执行仍需
  主人在面板点批准（或该行显式选择了自动模式，见 §7.1）。自动回复的文案也由模板限制为“已记下、等主人确认”，不能声称已开始或已完成。
- 拒绝、取消、过期都是终态：批准超时后迟到的批准无效，这一点由 `src/core` 的状态机保证，
  与回复策略无关。

### 7.1 目标级审批模式（WS18）

`targets.rows[].approvalMode` 决定“这个目标捕获的任务怎么裁决”，默认 `manual`：

| 模式           | 捕获后行为                                                                                                          | 记录                                              | 适用场景                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------- |
| `manual`       | 停在 `awaiting-approval`，等人处理                                                                                  | 不写 `decidedBy`，面板批准时写 `owner`            | **默认**；需要看清每个任务再决定       |
| `auto-approve` | 立即 `approveTask({ by: 'approval-mode' })`，再 enqueue 与 HTTP 批准完全相同的 `launch`（同一派工、同一会话工作区） | `decidedBy = 'approval-mode'`，批准备注为自动批准 | 低风险、专用工作区、任务形态稳定的目标 |
| `auto-reject`  | 立即 `rejectTask({ by: 'approval-mode' })`，不派工、不建会话                                                        | `decidedBy = 'approval-mode'`                     | 只聊天、不接活的目标，避免待批准堆积   |

- **不是绕过批准门**：自动模式并不跳过批准记录——捕获时仍写入 `pending` Approval，`decide` 随后以独立命令调用与面板完全相同的 `approveTask` / `rejectTask`；派工、`tasks.permissionPreset`、`tasks.timeoutMinutes`、`tasks.maxConcurrent` 与工作区规则全部不变，执行侧没有第二条入口。
- **解析时点**：模式在**捕获时**解析（`approvalModeFor`，优先级与 §6.1 的目标行解析相同），并写进 `decide` effect 的 payload。之后改设置不回溯、崩溃重试也不会改变决定；已经 `awaiting-approval` 的旧任务不会被自动处理。
- **幂等与守卫**：`decide` 只处理仍为 `awaiting-approval` 的任务；人已经批准/拒绝/取消的任务被静默跳过，不产生第二条通知。过期等 `UserError` 变成一条 `task_decision_refused` 通知（`reason` 是稳定错误码，如 `approvalExpired`），**不重试**。
- **审计口径**：自动决定写入 `approvals.decided_by = 'approval-mode'`；审计页的 actor 仍显示 `owner`（既有映射未改），要区分自动与人工请看数据库字段。
- **风险与建议**：`auto-approve` 等于主人提前给出的批准，模型把消息误判成任务时会直接执行——只在低风险目标、窄权限与可回滚的工作区上使用；不确定时保持 `manual`。`auto-reject` 是失败关闭，代价是可能把真正该做的任务直接拒掉。

自动模式只影响任务裁决，不改变回复闸门：`gateReply` 与 `replyMode` 仍按 §2 的表执行，`targets.rows[].approvalMode` 不出现在第 1–16 条判定里。

出现的后果：`review` 模式下生成的回复草稿不会自动发送，需由人在「审核」页原样批准或驳回（§12）；`off` 模式下消息只被记录（不生成草稿），任务捕获/审批仍按 §7/§7.1 的独立审批门处理。

## 8. 与设置的映射

| 设置                                                   | 影响的规则                                   |
| ------------------------------------------------------ | -------------------------------------------- |
| `monitor.enabled` / `monitor.paused`                   | 第 1、2 条                                   |
| `monitor.quietHours` / `replyDuringQuiet`              | 第 11 条                                     |
| `targets.rows[].enabled` / `replyMode` / `mentionOnly` | 第 3–5、8、15 条                             |
| `targets.rows[].approvalMode`                          | 不参与回复判定；决定任务捕获后的裁决（§7.1） |
| `reply.blockedSenders` / `allowedSenders`              | 第 6、7 条                                   |
| `reply.requireMentionInGroups`                         | 第 8 条（与目标 `mentionOnly` 取或）         |
| `reply.ignoreBroadcast`                                | 第 9 条                                      |
| `reply.autoReply`                                      | 第 12 条                                     |
| `reply.maxPerConversationPerHour` / `minGapSeconds`    | 第 13、14 条                                 |

数值边界来自 `src/shared/limits.ts`，字段表与默认值见 [011 设置合约](011-settings-contract.md)。

## 9. 可解释与审计

- 每条消息的 Decision 记录 `intent`、`confidence`、`reason` 与状态；回复策略的 `reason`
  是枚举 code，因此面板可以显示“为什么没回/为什么进复核”而不必读日志。
- 触发限速、防环、静默的记录不会写入消息正文（`010` §8 日志脱敏）。
- 回复被拒（`timeout`/`empty`/`sanitized_empty`/`echoes_system_prompt`/`model_error`）与分类失败
  （`invalid`/`timeout`/`low_confidence`）都走 defer，不会因为模型抖动而发错东西。其中
  `empty`/`sanitized_empty`/`model_error` 在 `reply.autoRetry` 开启时会先自动重试一次
  （只累加 `decisions.attempts`，不覆盖分类 `reason`、不发领域事件），第二次仍失败才 defer；
  `timeout` 与 `echoes_system_prompt` 不重试。

## 10. 不在本文范围内的授权

- **通道侧过滤**（机器人、系统通知、非人类账号）由 `src/channel` 负责；`isSelf` 只是
  第二道保险。WS18 起“目标 id 等于主人 `userId` 的显式 `dm` 行”是显式目标中 self 过滤的例外（§5.1）；WS22-fix1（v0.11.1）起全量单聊流 `all-dm` 在识别到主人发送者时也继承自聊输入放行（§11.6），全量群流仍过滤。
- **AI 角标**由发送层固定追加，模型输出无法移除或伪造。
- **任务权限预设、工作区、并发上限**属于执行授权，见 [003 执行](003-execution.md)。
- **凭证、密钥、日志脱敏**见 [013 安全](013-security.md)。

## 11. 全部会话目标（WS22 / v0.11.0）

`targets.rows[]` 新增 `kind: 'all'` 的逻辑目标（`id` 固定 `@all`、至多一条、缺省 `replyMode='review'`、`mentionOnly=true`、`approvalMode='manual'`、`enabled=true`；旧三类行缺省 `replyMode` 仍为 `auto`）。它在通道里展开为全量群聊与全量单聊两条独立订阅；消息到达策略层时仍被归一化为具体的 `group`/`dm`，`targetId='@all'` 只是来源标记，同时线程仍保留创建者的 `targetId`。因此**不能再只看 `thread.targetId`**：同一个群可能先后被全量流、显式群行与 `at-me` 流写入。

> **版本注记（v0.11.1 / WS22-fix1）**：本节的 §11.2 优先级、§11.3 表格/早停与 §11.6 自聊边界以修复后的规则为准；v0.11.0 的旧规则（disabled 显式行在 `all` 启用时仍压住 `all`、全量单聊不继承自聊放行）只适用于历史版本，已由本修复替代，见 [WS22 设计](pr/WS22-all-conversations.md) §16 与 [WS22-fix1 报告](test-reports/WS22-fix1.md)。

### 11.1 每个消息一份查找输入

`targetLookupOf(message, thread)`（`src/brain/policy.ts`）是策略层唯一的输入构造：

- `messageKind = message.kind`（`BrainMessageKind`，只可能是 `at-me`/`group`/`dm`，永不为 `all`）；
- `threadKey = thread.key`；`targetId = thread.targetId`（创建者行/旧调用方唯一选择器）；
- `sourceTargetId = message.sourceTargetId ?? thread.targetId`（`toBrainMessage` 把 `InboundMessage.targetId` 映射到这里：显式流是各自的行 id，全量流是 `@all`）；
- `addressed = message.addressed`；`sender = { userId: message.senderId, openDingTalkId?: message.senderOpenDingTalkId }`（后者仅在非空时存在，供显式 `dm` 行匹配）；
- 这两个新增字段**只**被 `targetLookupOf` 读取，不进入任何提示词、模板变量、审计或日志。旧调用方不传 `sourceTargetId` 时退回 `thread.targetId`，在没有任何 `all` 行参与时与原行为逐项等价。

`gateReply`、`approvalModeFor`、`earlyGateForGroup` 全部经 `findTargetRow(settings, lookup)` 选行；`effects-chat` 在分类前算出同一个 `lookup`，早停与任务捕获的 `approvalMode` 都读它，回复闸门在 compose 里用同样的消息与线程重建同一结果。

### 11.2 `findTargetRow` 的完整优先级

> **v0.11.1（WS22-fix1）核心修订**：设 `allActive = allRow?.enabled === true`。**当 `allActive === true` 时，只有 `enabled === true` 的显式目标行（`at-me` / `group` / `dm`）能覆盖 `all`；被禁用的显式行被 `findTargetRow` 忽略（不返回它、闸门也不报 `target_disabled`），由启用的 `all` 行接管。** 当 `allActive === false`（`all` 不存在或被禁用）时，完全保留 v0.11.0 及以前的旧逻辑（包括持久化的 `@all` 来源 `fromAll` 的 fallback、禁用显式行仍治理并报 `target_disabled`、旧三字段 lookup）。这样在启用「全部会话」后停用旧目标行，旧会话（线程 `targetId` 仍指向旧行）也会由 `all` 覆盖而不回复；如果希望显式 `auto` 等策略继续生效，则保持该显式行 `enabled=true`。

**普通 `at-me` 事件（`messageKind==='at-me'`）保持旧规则**：第一条 `kind='at-me'` 的行（不按 `enabled` 过滤，因此禁用行会让闸门判 `target_disabled`）→ 否则 `group:<cid>` 的显式群行 → 否则 `id === targetId` 的创建行。`all` 不改变它。

设 `allRow = rows.find(kind==='all')`、`allActive = allRow?.enabled===true`、`fromAll = sourceTargetId === '@all'`。

**群消息（`messageKind==='group'`）**，按顺序：

1. 若 `addressed === true` 且（`allActive || fromAll`）：第一条 **`kind='at-me'` 且 `enabled===true`** 的行覆盖，返回它。该覆盖对所有群 @ 来源（`@all`、显式群行、at-me 行）一致；**disabled 的 `at-me` 行不参与覆盖、也不会在此产生 `target_disabled`**（R1；在 `allActive===true` 时禁用 at-me 行会被完全忽略，而不是返回它）。
2. 否则若线程键是 `group:<cid>` 且存在 `kind='group'`、`id===cid` 的显式群行：
   - `allActive===true` 时只考虑 **`enabled===true`** 的行（跳过禁用的；同会话有多条时取 settings 顺序里第一条 enabled 的群行）；没有 enabled 显式群行就进入第 3 步，**不会**因 disabled 群行返回 `target_disabled`。
   - `allActive===false`（旧路径）时返回该显式群行，**不管其 `enabled`**；禁用时由闸门报 `target_disabled`。
3. 否则若 `fromAll || allActive`，返回 `allRow`（`allActive===true` 时它一定是 enabled 行；`allActive===false` 且来自 `fromAll` 时它可能 disabled → `target_disabled`；若已被删除则 `undefined` → `target_missing`）。
4. 否则（无全量参与）退回 `id === targetId` 的旧回退行。

因此：**`all` 启用时**，只有 enabled 的显式行能覆盖 `all`——enabled 的显式群行（即使 `mentionOnly=false`、即使 `replyMode='off'`）仍然治理；disabled 的 at-me/group 行被忽略，治理行落到 `all`（已 @ 群消息若没有 enabled at-me 覆盖行则按 `all` 行策略；未 @ 群消息由 `all` 的 mention 设置决定早停）。**`all` 被禁用或删除时**沿用旧规则：显式群行（含 disabled）仍优先并可由闸门报 `target_disabled`，`fromAll` 的历史消息按旧 fallback 处理。旧线程的 `thread.targetId` 指向谁不影响上述群消息解析。

**单聊消息（`messageKind==='dm'`）**：

1. 若 `allActive || fromAll || targetId === '@all'`（进入全量上下文，包括旧线程 `thread.targetId` 指向旧 dm 行的场景）：
   1. `targetId` 绑定着一条 `kind='dm'` 的显式行（线程由显式单聊行创建/送达，且不是 `@all`）→ 返回该行（“先到者绑定”在 `enabled` 满足时保持）。**`allActive===true` 时仅当该绑定行 `enabled===true` 才返回**；禁用时跳过它（不返回、不报 `target_disabled`），继续按下面处理并最终回落 `all`。`allActive===false` 时旧行为：不看 `enabled`，返回该禁用绑定行（闸门 `target_disabled`）。
   2. 否则按 `rows` 顺序找第一条 `kind='dm'` 的行，其 id 去掉可选的 `open:` 前缀后等于以下任一非空标识：`threadKey` 去掉 `dm:` 的 peer、`sender.userId`、`sender.openDingTalkId` → 返回它。`allActive===true` 时**只匹配 `enabled===true` 的 dm 行**（跳过 disabled 的；所以先有一个 disabled `open:`/裸 id 行、后有 enabled 行时取 enabled 行）；`allActive===false` 时与旧逻辑一致，不看 `enabled`。`open:<openDingTalkId>` 在 open-id-only 的全量单聊首个事件上可精确命中；裸 `userId` 行只有在事件里的某个标识与之相等时才命中。
   3. 否则若 `allActive || fromAll` → 返回 `allRow`（`allActive===true` 时即启用的 `all` 行；禁用 `all` 的 `fromAll` 历史消息仍返回 disabled `allRow` → `target_disabled`）。
   4. 否则（线程由 `@all` 创建但 `all` 行已不存在、且没有任何显式行命中）→ `undefined`（`target_missing`）。
2. 否则（没有全量参与，`allActive===false` 且不是 `fromAll`/`@all` 创建者，例如旧三字段 lookup）→ `id === targetId` 的旧规则（不看 `enabled`）。

**已接受的残余限制（R3，仍不改）**：全量单聊事件只带发送者的 open id，没有 staff id。若显式覆盖行写的是裸 `userId`（如 `u-staff`），而该会话的首条消息只经全量单聊流先到，`sender.userId` 与 `peer` 都只是 open id，无法证明它就是那一行，于是按未配置会话回落到 enabled `all` 行的兜底策略（默认 `review` 草稿）。若显式流先到且该行 enabled，线程 `targetId` 绑定到该 `dm` 行，后续仍走它；若覆盖行写成 `open:<openDingTalkId>` 且 enabled，全量流先到也能在 1.2 精确命中。第一版不引入持久别名映射、不改发现存储、不猜身份——需要稳定覆盖请把显式单聊行的 id 写成 `open:<openDingTalkId>` 并保持启用。显式行 disabled 时在 `all` 启用期间一律不覆盖（由 `all` 接管）。

### 11.3 回复闸门、任务审批与早停同源

- `gateReply` 用 `findTargetRow(settings, targetLookupOf(message, thread))` 选治理行，随后仍按 §2 的顺序判定：监测关闭/暂停 → 行缺失/禁用/`off` → 发送者名单 → 群 @ 要求（`target.mentionOnly || reply.requireMentionInGroups`；只有 `conversationType==='group'` 才要求 `addressed`）→ 广播 → 防环 → 静默/限速/`autoReply` → 行的 `review`。`all` 行不新增特例；`replyMode='auto'` 的 `all` 行对匹配它的 @ 群消息与单聊都自动回复（包括按 §11.6 被接受为自聊输入的 all-dm 消息），`review` 都落草稿，`off` 都拒。`all` 启用时禁用显式行不会走到闸门的 `target_disabled`，因为它已被 `findTargetRow` 跳过。
- 回复闸门第 6–7 条的发送者名单只按通道交付的 `senderId` 精确匹配（不是跨命名空间按通讯录 userId）：仅含通讯录 userId 的 `blockedSenders` 不会屏蔽 open-id-only 的发送者，`allowedSenders` 则会 fail-closed；详见 §11.5。**all-dm 自聊输入放行只绕过 self 丢弃，后续分类、闸门（含发送者名单）、审批全部照常适用**（名单限制不因此改变）。
- `approvalModeFor(settings, lookup)` 是 `findTargetRow(...)?.approvalMode ?? 'manual'`，在任务**捕获时**解析并写进 `decide` payload；治理行是谁，任务就按谁的模式裁决（`all` 默认 `manual`；`all` 启用时启用 at-me 行在 @ 群消息上覆盖、启用显式 group/dm 行优先；禁用的显式行被忽略，任务裁决跟随 enabled `all` 或启用覆盖行）。`all` 未启用时仍按旧解析（含 disabled 行 → 其 `approvalMode`）。
- **分类前早停 `earlyGateForGroup(settings, lookup)`**（`effects-chat` 在调用模型之前、消息已落库之后调用）：只有同时满足① `messageKind==='group'`；② `addressed===false`；③ 由同一个 `findTargetRow` 得到的治理行是 **`kind='all'` 且 `enabled===true`**；④ `(governed.mentionOnly || settings.reply.requireMentionInGroups)` 为真——才返回 `'not_addressed'`，effect 执行 `defer(decisionId, 'not_addressed')`，**零分类模型调用、无任务、无草稿**；消息、线程与 `deferred` 决策仍已持久化。它不按 `message.targetId` 判断来源，也不检查 `replyMode`/`approvalMode`/发送者名单。判定框架未变，但治理行随 `findTargetRow` 变化：**`all` 启用时被禁用的显式 group 行不再挡早停**，未 @ 群消息由 enabled `all` 治理并按上述条件早停。
- 治理行是 **enabled 的显式 `group` 行**、`all` 行被禁用或已删除、群 @ 消息、单聊或普通 `at-me` 事件时**都不早停**，继续走既有分类→捕获/闸门流程：`off` 报 `target_off`，`all` 禁用/删除报 `target_disabled`/`target_missing`（`all` 启用时禁用的显式行不会成为治理行，因此不会由它报 `target_disabled`），任务仍可被捕获并按治理行的 `approvalMode`（默认 `manual`）等待人工批准。分类仍可能产生消耗与待批准任务（尤其 `replyMode='off'` 的 enabled 显式行、`all` 行禁用、或 `mentionOnly=false` 且全局也关闭时），这是既有语义而非漏网。
- 表格化（`all` 行为**启用**；`all` 未启用时的旧行为见下方注）：

| 情况                                                                                         | 治理行                       | `earlyGateForGroup`              | `gateReply`（chat）                                | `approvalModeFor`（task）           |
| -------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------- | -------------------------------------------------- | ----------------------------------- |
| 仅启用 `all`（`mentionOnly` 或全局要求 @），未 @ 群消息                                      | `all`                        | `not_addressed`（模型前停）      | 不执行                                             | 不捕获                              |
| 仅启用 `all`，群消息已 @                                                                     | `all`                        | 不早停                           | 按 `all.replyMode`（默认 `review`）                | `all.approvalMode`（默认 `manual`） |
| 仅启用 `all`，单聊（包括主人发送者被识别为自聊输入，§11.6）                                  | `all`                        | 不早停                           | 按 `all.replyMode`（默认 `review`；`auto` 则允许） | `all.approvalMode`（默认 `manual`） |
| `all` 启用 + **启用**的 at-me 行，群消息已 @                                                 | `at-me`                      | 不早停                           | 按 at-me 行                                        | 按 at-me 行                         |
| `all` 启用 + **禁用**的 at-me 行，未 @ 群消息                                                | `all`                        | `not_addressed`                  | 不执行                                             | 不捕获                              |
| `all` 启用 + 禁用的 at-me 行，已 @ 群消息（无启用的显式群行）                                | `all`                        | 不早停                           | 按 `all`（默认 `review`）                          | 按 `all`（默认 `manual`）           |
| `all` 启用 + 启用的 at-me 行或显式群行（enabled）                                            | 启用覆盖行                   | 不早停                           | 按该行                                             | 按该行                              |
| `all` 启用 + **禁用**的显式群行（无启用 at-me 覆盖），未 @ 群消息                            | `all`（disabled 群行被忽略） | `not_addressed`（若 `all` 需 @） | 不执行（早停）或按 `all`                           | 不捕获（早停）或按 `all`            |
| `all` 启用 + **禁用**的显式群行，已 @ 群消息（无启用 at-me 覆盖）                            | `all`                        | 不早停                           | 按 `all`                                           | 按 `all`                            |
| `all` 启用 + **启用**的显式群行，未 @ 群消息（enabled at-me 覆盖已 @ 另计）                  | 显式群行                     | 不早停                           | 按群行；`mentionOnly=false` 且全局关时可自动回复   | 按群行                              |
| `all` 启用 + 显式 dm：enabled 的绑定/身份命中行 → 按行；disabled 的绑定/身份行被跳过 → `all` | enabled 显式 `dm` / `all`    | 不早停                           | 按治理行                                           | 按治理行                            |
| `all` 禁用或删除，未 @ 群消息（无显式群行）                                                  | `all`（禁用）/ 无            | 不早停                           | `target_disabled` / `target_missing`               | 捕获并按行/默认 `manual`            |

> **`all` 未启用（禁用/不存在）时的旧行为不变**：显式 group/dm 行无论 enabled 都优先于 `all`；禁用的显式行会成为治理行并由闸门报 `target_disabled`（显式群行在 `all` 禁用时仍不早停）；`fromAll` 的历史消息按旧全量上下文分支与 fallback（`all` 禁用 → `target_disabled`，删除 → `target_missing`）；普通 `at-me` 事件仍首行优先（不看 enabled）。这些由 `brain-policy`/`pipeline-all-conversations` 的旧路径回归用例钉住。

### 11.4 全量模式的操作提示

- 沿用目标策略，默认**群只 @、单聊与未配置会话先进草稿**：新 `all` 行只有一个 `replyMode`，默认 `review`，因此没有启用 at-me/显式行覆盖时，群 @ 与单聊（包括被接受的自聊输入）都会生成待人工发送的草稿（未 @ 群消息在治理行为启用的 `all` 时已被早停挡下）；单聊与未配置会话不会因升级或添加而自动回复。需要自动回复时把 `all` 行显式改成 `auto`，或保留**启用**的 `at-me`/显式行按它的策略。任务新行默认 `manual`（人工批准），`auto-approve`/`auto-reject` 只能显式选择。
- **停用旧目标行后由 `all` 接管（v0.11.1）**：`all` 启用时只有 enabled 的显式行覆盖；把旧的 `group`/`dm` 行 `enabled=false` 不会再把对应会话挡成 `target_disabled`，而是回落到 `all` 行策略（如默认 `review` 草稿或显式 `auto`）。若希望旧的自聊/群/单聊行继续用自己的 `replyMode`/`approvalMode`/`mentionOnly`，保持它 enabled（例如把自聊 dm 行保持 `auto` + `auto-approve`，就会优先于 `all` 并按该行发送/裁决）；两者可随时在目标页切换，无需改代码或删历史。`all` 被禁用/删除时旧规则恢复（禁用显式行再次产生 `target_disabled`）。
- **自聊输入（v0.11.1 / 修复 1）**：在全量**单聊**流（目标为 `all` 且事件来自 `o2o_all`，具体 `deliveryKind==='dm'`；`normalizeEvent` 只看目标 `kind` 与流类型，不检查 `all` 行当时是否 `enabled`——生产环境 `all` 被禁用时不会启动该订阅）上，主人自己发送的消息只要被既有本地 self 判定识别（`ownerUserId` 等值或 `ownerNick` 昵称严格相等），**不再按 `self` 丢弃，而是作为自聊输入继续入站/分类/回复**；助手发出去的回帖回流仍由分类前的 `isEcho` 判 `deferred / echo`（不调用模型、不重复回复）。全量**群聊**流中主人自己的消息仍被 `self` 过滤；普通显式 `dm`/`group`/`at-me` 目标行为不变（显式裸 `dm` 自聊行 `id===ownerUserId` 的放行规则保持）。修复前 v0.11.0 的 all-dm 自聊消息会被误当 `self` 丢弃、state.db 完全没有记录；若主人身份无法识别（例如 auth 返回 staff id、事件只有另一 open id 且 `ownerNick` 缺失或不匹配），all-dm 消息不会被过滤而是按普通 DM 进入（可能生成回复草稿/自动回复），需按 §11.6 在真实账号验证身份字段对应关系。详见 [WS22-fix1 报告](test-reports/WS22-fix1.md)。
- **关闭/删除不删除历史**：停用或删除 `all` 行只停止两条订阅；已记录的消息、会话、任务、审批、草稿、工作区目录与 DSH 注册表都不回收。已排队 effect 仍按各自落地时的 payload 继续（若随后 `all` 被禁用，后续 compose/approval 可得到 `target_disabled`，旧行为不变）。
- **不做开启时间水位（第一版）**：不新增持久字段，也不按 `receivedAt > enabledAt` 过滤。`dws --ttl` 仍取 `dws.eventTtlHours`（默认 24，范围 1–720）；关闭期间到重新开启前、仍在 TTL 窗口内且插件从未记录过的新消息，重开后可能被补收并处理（再受当前策略约束）。`message_id` 去重防止已记录消息重复生成 decision。首次或重新开启前先核对 `dryRun`、回复模式、审批模式与测试目标，避免把补收误当实时新消息。
- **回退注意**：v0.10.1 及更早版本的 strict schema 不识别 `kind='all'`。回到旧版前先停用/移除 `all` 行；若带着 `all` 行回退，旧版会把整个 `targets` 块回读为默认 `rows=[]` 并记录 warning（库中原始行未被改写；不保存目标块的情况下重新升级可恢复；回退期间不要保存目标块）。从 v0.11.1 回退到 v0.11.0 无 schema/字段变化，但会恢复 v0.11.0 的旧缺陷（all-dm 自聊输入被丢、disabled 显式行压住 all）。

### 11.5 发送者名单的命名空间边界（SF-1，已知限制；不改变匹配语义）

- `gateReply` 的两张名单规则不变：`blockedSenders` 优先；`allowedSenders` 非空时只允许命中者；两者都是把条目去首尾空白后与消息的 `senderId` **全等**比较（大小写敏感，不按昵称）。`senderId` 来自 `toBrainMessage(message)` 的 `message.senderId`，即**通道归一化后交付的发送者标识**：事件有 staff id 时通常是它；但**事件只有 `sender_open_dingtalk_id`（没有 `sender_staff_id`）时，归一化把 open id 同时放进 `sender.userId` / `sender.openDingTalkId`**——WS22 的两条全量流按 flatten schema 就是这种形状（既有 flatten 群/单聊流无 staff id 时同样如此）。
- 因此在全量流上：
  - 名单里按通讯录 **`userId`（staff id）**填写、而事件发送者只有 **open id** 时，**`blockedSenders` 不会命中**（不会判 `sender_blocked`，是否回复继续由任何其它规则决定）；
  - `allowedSenders` **仅含通讯录 userId** 时，open-id-only 发送者得到 **`sender_not_allowed`**（fail-closed，不放行）；
  - 若把条目写成事件交付的那个 open id（去空白后全等），则 `blockedSenders` 可命中 `sender_blocked`，`allowedSenders` 可命中放行。自动化测试只在合成事件上固定了这四条（`tests/brain-policy.spec.ts` 的策略矩阵与 `tests/pipeline-all-conversations.spec.ts` 的真实 Runtime/SQLite/effects + 假通道回归），没有改动 `gateReply` 去跨命名空间匹配。
- **怎么填、当前限制**：`reply.allowedSenders` / `reply.blockedSenders` 是 `settings.reply` 的字符串数组字段，设置页「回复」block 以通用字符串列表渲染（「添加一条」后手工输入原始条目，删除按行）；`src/client/fields.tsx` 没有联系人选择器或 open id 选择器，也不把通讯录 userId 解析成 open id，目前**没有**“从发现结果/target 行自动生成发送者名单”的 UI 路径。要给全量流配置名单，唯一可行形态是手工填事件/调试摘要或日志契约里交付的 `sender_open_dingtalk_id`（该字段在 dws 1.0.71 flatten schema 的 [D] 级离线证据中存在，真实事件值未活体验证）；真实字段是否稳定、该 open id 是否就是名单匹配可用形态、auth 是否区分 owner userId 与 open id 都需要活体验证，第一版不声称“按通讯录 userId 填名单即可在全量流生效”。
- **建议**：在真实账号未核对前，把 `all` 行的默认 `replyMode='review'` 与 `approvalMode='manual'` 当作主要安全边界，不要仅依赖 `blockedSenders` 屏蔽某个通讯录用户（可能屏蔽不到 open-id-only 发送者）；若需要只允许特定人自动回复，先在小范围测试真实发送者 `senderId` 并验证 `allowedSenders` 命中后再开启。
- **启用前活体验证清单（发送者身份与名单）**：① 抓取一条真实全量群/单聊事件的发送者字段：`sender_open_dingtalk_id` 是否总有、是否也带 staff id/其它别名，`sender` 昵称是什么，归一化后的 `senderId`/`senderOpenDingTalkId` 实际值；② 运行 `dws auth status --format json`（或当前版本的等价命令）确认返回的 `userId`/`staff_id`/`user_name` 等别名的值与类型，是否区分 owner 的 staff userId 与 open id；③ 在测试账号实测名单：分别用通讯录 userId 与事件交付的 open id 填 `blockedSenders`、`allowedSenders`，观察真实事件下 `sender_blocked`/`sender_not_allowed`/放行结果以及面板纯字符串保存是否生效；④ 这些真机结果未取得前，文档和实现只按“名单按交付的 senderId 匹配、userId 条目不命中 open-id-only 发送者”这一保守口径描述。

### 11.6 本地自消息过滤的前提、兜底与全量单聊自聊输入（v0.11.1 修订 SF-2）

- 归一化的本地 self 判定（`src/channel/normalize.ts`）仍是两个信号：① **id 等值**：`context.ownerUserId` 等于事件发送者 id（`sender_staff_id`/`sender.userId`）或 `sender_open_dingtalk_id`；② **昵称兜底**：`context.ownerNick` 去空白后与事件 `sender` 昵称**严格相等**。`ownerUserId` 来自 `probeAuth()` 的 `user_id`/`staff_id`/open id 等别名首个可用值，而全量事件只有 `sender_open_dingtalk_id` 与 `sender` 昵称。
- **显式目标的旧行为不变**：只有显式自聊 `dm` 行（`target.kind==='dm'` 且 `target.id === ownerUserId`，裸 userId 形态）在识别到主人发送者时放行；显式 `group`/`at-me` 与 `open:` 形式的 dm 行仍对识别到的自消息返回 `{skip:'self', detail:'sender-is-owner'}`。
- **WS22-fix1（v0.11.1）新语义：全量单聊流继承自聊输入放行。** 当 `target.kind==='all'` 且具体 `deliveryKind==='dm'`（`o2o_all` 流）时，凡被上述本地 self 判定识别为主人的消息，**不返回 `skip:'self'`**，而是当作自聊输入继续：`kind:'dm'`、`targetId:'@all'`、`conversationType:'direct'`、`threadKey:'dm:<senderUserId>'`（实发 open id 时即 `dm:<owner open id>`，与既有自聊线程一致）、`addressed:true`，然后进入正常的入站/去重/分类/回复/任务/审批闸门；`all` 行的 `replyMode`/`approvalMode` 照常决定草稿/自动发送/审批方式（若启用显式自聊 `dm` 行则仍由该行覆盖）。助手回复的回流（也是主人发送者）由既有 `isEcho` 在分类前判 `deferred / echo`（模型不调用、不重复发送）；`compose` 的 echo 检查仍为兜底。放行只绕过 self 丢弃，**不**绕过发送者名单（§11.5）、广播、限流、防环或审批。
- **全量群流不继承**：`all-group` 流中主人自己的消息仍按 `skip:'self'` 过滤（即使正文 @ 主人/`@我`）；普通显式目标不变。**识别不出主人时不保证被视为自聊**：若真实 `auth status` 返回 staff id，而全量事件 only 带另一 open id，`selfById` 不命中；此时 `ownerNick` 与事件昵称严格相等才会被识别为主人（在 all-dm 上 → 自聊输入放行；在 all-group 上 → `skip:'self'`）。如果 `ownerNick` 缺失/不同，all-dm 消息**不会被过滤**，而是按普通 DM（发送者 open id、`addressed:true`）进入分类/回复；all-group 消息按普通群消息进入（是否 `addressed` 由正文 @ownerNick/`@我` 决定）。这是 SF-2 身份命名空间的边界，v0.11.1 未改变识别方式，也没有引入持久别名/身份猜测。
- **启用前必须真机验证（未验证前不得宣称保证）**：用真实账号核对 `dws auth status --format json`（或等价命令）返回的 `userId`/`staff_id`/`user_name` 等别名与全量事件 `sender_open_dingtalk_id`/`sender` 的对应关系；实际让主人自己的账号在测试群 @ 与测试单聊中各发一条：① 单聊消息应被本地识别为主人（id 等值或昵称兜底命中）并作为自聊输入进入、按 `all`/显式行策略得到回复或草稿（而不是在 state.db 中完全没有 DM 记录）；② 助手回复的回流被 `deferred / echo`、模型不重复调用；③ 群聊里主人自己的消息仍被 `skip:'self'` 过滤；④ 昵称缺失或改名时记录实际行为（是否会按普通 DM 进入）。dws skill 文档称当前用户自发消息会做 self-loop 过滤，但本插件未真机验证该上游保证，仍保留本地 self 过滤作为第二道。自动化回归只覆盖合成事件的本地逻辑（`channel-normalize`、`brain-policy`、`pipeline-all-conversations`），不代替真实账号验收；详见 [WS22-fix1 报告](test-reports/WS22-fix1.md) 与 [013 安全](013-security.md) §16。

## 12. 人工审核与发送授权（WS23 / v0.12.0；v0.12.1 历史读源纠正）

`review` 模式（显式 `replyMode='review'`、静默时段、限速、最小间隔、`autoReply=false` 或 `all` 默认策略等导致的降级）只产生 `drafted` 草稿，**绝不自动外发**。v0.12.0 起，主人在面板「审核」页签可对每张卡二选一：

| 动作         | 授权含义与路径                                                                                                                                                                                                                                                                                                                                           | 结果                                                                                                                                                                                                                                                                                 |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **原样批准** | 人工确认把库内持久化的草稿原文发送到由持久化消息/线程证明的目标；`ReplyReviewService.approve(decisionId)` 只取 `decision.draft.text` 与 `threadTarget(thread, message)`，调用 `Engine.queueReply`（人工审核来源 `{ by:'owner' }`），随后同一同步片段内 `effects.enqueue('send', outboundId, …)`。不读请求体中的正文/目标，不重跑模型、分类、闸门或检索。 | `drafted → sending`，唯一 `pending` Outbound（写入 `thread_key`），追加 `reply.approved` 与既有 `reply.queued`；成功文案只到“已批准并进入发送队列”。最终送达仍由既有 Outbound/发送层回执决定：`sent` 才表示通道确认；`send_unknown` 不自动重发；pending 由既有 `resumeOutbox` 恢复。 |
| **驳回**     | 人工决定不发送此草稿；`Engine.rejectDraftReply`，不需要目标上下文，不创建 Outbound、不入队发送、不调用发送层。                                                                                                                                                                                                                                           | `drafted → rejected`（终态），追加 `reply.rejected { decisionId }`；不再出现在审核列表。                                                                                                                                                                                             |

边界与既有语义：

- **批准是唯一的人工发送入口，不是第二条发送路径**：仍只经 `Engine.queueReply → Outbound → effects('send') → channel.send`；没有直接调用通道或另造 effect。可选人工审核来源是 `queueReply` 的增量参数，自动回复调用不传它，自动回复的事件/状态/发送行为不变。
- **不重查、不撤回**：批准只验证决策仍 `drafted`、草稿可读、持久化原消息/线程存在且归属该线程并能推导出可发送目标（否则 `409 reviewContextMissing`，不推进状态、仍可驳回）。批准成功后不重新执行 `gateReply`、不重读 `replyMode`/名单/静默/限速/审批模式，也不因之后目标行被停用、删除或模式改变而撤回已入队发送——人工批准即对该原文与目标的一次性授权。批准成功后再调用批准/驳回会被拒为 `409 notReviewable`（重复/并发失败方或已有 Outbound 状态/归属不一致 fail-closed，不复用旧 Outbound）。
- **不新增外发能力**：不能编辑草稿、换目标、批注、批量批准/驳回、重新生成、撤回已批准发送或重发；批准不改变发送者名单、任务审批门、任务自动模式（`approvalMode`）、`dryRun` 或发送层 AI 角标/幂等/回执规则。`dryRun` 等发送层设置仍按原语义作用于入队后的发送。
- **审核历史只读且来自外部目标会话（v0.12.1）**：审核历史由 `ReplyReviewService.list`/`review-read` 经可选 `ChannelHistoryPort.recentMessages` 只读查询目标会话的 DWS 最近消息——群聊 `--group <conversationId>`；单聊按目标 peer `--open-dingtalk-id`/`--user`（不再把存储 cid 当群查询）；每卡最近 5 条可读文本、时间升序（同秒按 DWS raw desc 反转）、合法空文本/媒体/系统消息跳过；历史不缓存、不落库、无本地回退，不读本地 `messages`/`outbound`。目标必须由持久 message+thread 证明（`threadKey` 一致；DM 可证明 peer），否则该卡不查 reader、`unavailable`。历史读取不改变任何状态或入队，也不触发模型调用/发送。
- **历史/上下文降级是安全收紧（边界以 v0.12.1 为准）**：卡片目标/上下文缺失时 UI 禁用批准（API 批准以 `409 reviewContextMissing` 拒绝、不推进状态、仍可驳回）；历史不可用/畸形/超时只令该目标卡 `history.status='unavailable'`，UI 禁用批准、驳回仍可；空历史 `status='ok'` 不妨碍批准。**服务端批准 API 仍仅依持久 target/context 校验、不因历史不可用拒绝（既有语义），但 UI 保留历史 unavailable 禁用批准并提示；** 目标/历史读取均为只读，不改变任何状态、不入队。
- **撤销与限制**：已入队发送不能在审核页撤销；无实时推送（手动刷新/分页）；每卡历史最多 5 条可读文本、来自目标会话只读 DWS 的一页 `desc` 窗口（`--limit` 50–100 行；wanted=5 时为 50；可读不足 wanted 返回已有、未做第二页续读）；外部历史不缓存、不落库；失败/超时只降级该目标卡；旧本地 `outbound.thread_key`/索引/回填仅 schema 兼容、不再是历史读源。审核批准仍不重查设置、不撤销已入队发送、无自动发送、不重跑模型/分类/检索/闸门（v0.12.1 未改）。详见 [WS23 设计](pr/WS23-review-inbox.md)、[WS23 历史会话纠正设计](pr/WS23-history-conversation-fix.md) 与 [WS23-fix1 测试报告](test-reports/WS23-fix1.md)。

## 相关文档

- [010 设计摘要](010-design.md)
- [003 执行](003-execution.md)
- [004 提示词](004-prompts.md)
- [011 设置合约](011-settings-contract.md)
- [013 安全](013-security.md)
