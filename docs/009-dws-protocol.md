# 009 DWS 协议（个人授权通道）

> 当前状态：WS2 实现完成；WS15 补齐服务端拒绝的可观测性、单聊发现与 `open:` 出站规则；WS19 增加任务成果的文件发送（`+messages-send --msg-type file`）；**WS21（v0.10.1，已合并到 `main` 并打 annotated tag `v0.10.1`，未发布 npm、未创建 GitHub Release）让文本正文改走 stdin（`--body-stdin --markdown -`），不再放进 argv**，文件发送与无正文路径不变。本文描述 `src/channel` 如何调用本机 `dws`（v1.0.66 help/实测历史契约 + v1.0.71 help 与 v1.0.71/v1.0.72 非发送 dry-run + 实现），并逐项标注证据等级。
>
> 证据标记：
>
> - **[F]** 已由 `tests/fixtures/fake-dws.mjs` 夹具覆盖，可在本仓库复跑；
> - **[H]** 来自 `dws` v1.0.66 help / 既有实测记录，本工作流**未重新对真机执行**；
> - **[T1]/[T2]/[T3]/[T4]** 需要真机按 T0–T4 逐级验证（T1 目标/观察，T2 单条发送，T3 @我，T4 任务）；
> - **[D]** 真实 CLI **非发送** dry-run：经生产构造/接缝执行，命令带 `--dry-run`、输出 `executed:false`，只能证明参数形状被接受与计划回显保真，不是送达证据；
> - **[P]** provisional：实现按防御性解析编写，字段名或语义尚待真机确认。

## 1. 通道边界

`src/channel` 是**唯一**允许启动 `dws` 子进程的层。它不做领域决策、不写 Store、不 import `@deepseek-ai/*`；app 通过 `DingTalkChannel` facade 注入设置读取函数与 logger。

硬规则：

- 所有子进程都用参数数组启动（无 shell 字符串拼接）、`windowsHide: true`、stdout/stderr 显式 UTF-8 解码。
- 默认日志不含消息正文、token、clientSecret、账号 id、完整原始 payload。
- 不主动发起任何真实订阅或发送；测试只运行 fake 可执行文件。

## 2. 事件键 **[H]**

| 目标 kind              | `event_key`                                                                                                                                    | 适用场景                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `at-me`                | `user_im_message_receive_at`                                                                                                                   | 群聊中 @ 本人                                                                              |
| `dm`                   | `user_im_message_receive_o2o`                                                                                                                  | 指定单聊                                                                                   |
| `group`                | `user_im_message_receive_group`                                                                                                                | 指定群（全部消息）                                                                         |
| `all`（WS22 逻辑目标） | `user_im_message_receive_group_all`（`ALL_EVENT_KEYS.group`）与 `user_im_message_receive_o2o_all`（`ALL_EVENT_KEYS.dm`），**两条独立单键订阅** | 全量群聊 / 全量单聊；证据 [D]（仅本机 dws 1.0.71 catalog/schema/单键 dry-run，未活体验证） |

事件键由 `src/channel/targets.ts` 的 `EVENT_KEYS` 冻结；改键属于协议变更，不是配置变更。`at-me` 是全局订阅，同一时刻只允许一个（重复行会被 `dedupeTargets` 丢弃）。WS22 的两条全量键冻结在独立的 `ALL_EVENT_KEYS`（`EVENT_KEYS` 仍恰好三键）；`dedupeTargets` 对启用的 `all` 行同样只保留第一条，逻辑目标在 `subscriptionSpecs` 中展开成两条物理规格，不把 `all` 或 `@all` 传给 dws。证据等级 [D]：本机 dws 1.0.71 `event list --category im` 中两键存在且 enabled、`rule_type=all`、无 required params；两者各自单键 `event consume <key> --flatten --ttl … --dry-run` 通过；`event schema <key> --flatten` 字段集合相同（顶层 `type` 的值为固定事件键，可区分两种流；含 `conversation_id`、`sender_open_dingtalk_id`、`sender`、`content`、`message_id` 等；没有 `sender_staff_id`、`conversationType`、标题）。真实账号订阅/收发/停止/TTL 回放/权限均**未**活体验证。

`at-me` 目标行的 `id` 只作为消息的 `targetId` 透传，不参与订阅参数；WS5 会把该行初始化为 `at-me`。

`dm` 目标的 id 只有两种合法形态：对端 `userId`（走 `--user`），或 `open:<openDingtalkId>`（走 `--open-dingtalk-id`）。**会话 ID（`cid…=`）不是合法形态**：它指向一段聊天而不是一个人，`event consume … --open-dingtalk-id <conversation id>` 会被服务端拒绝（实测 `SYSTEM_ERROR: subscribeUser failed: registerToEventCenter failed`）。`src/channel/targets.ts` 的 `parsePeerAddress` 因此在本地就把 `cid…=` 与 `open:cid…=` 判为 `invalid-target`，并提示改填 `userId` 或 `open:<openDingtalkId>`；`validateTarget` 的 `--dry-run` 也会在构造参数阶段直接失败。

## 3. 订阅命令 **[H]**

```text
dws event consume <event_key> --flatten -f ndjson --ttl <hours>h
    [--group <openConversationId>]
    [--user <userId> | --open-dingtalk-id <openDingTalkId>]
    [--profile <profile>]
```

- **目标只用显式 ID**：`group` 用 `openConversationId`；`dm` 用对端 `userId`，只拿到 open id 时目标 id 写成 `open:<id>`、订阅走 `--open-dingtalk-id`；`at-me` 不传任何目标参数（事件键本身就是全局 @ 订阅）。名称从不在订阅路径上被解析。
- **`dm` 不接受会话 ID**：`cid…=` / `open:cid…=` 在本地被拒绝（见 §2 末段）。`--dry-run` 只证明参数被解析，不证明服务端能注册，所以这类 id 必须在参数构造阶段拦下。
- **TTL** 取 `settings.dws.eventTtlHours`（默认 24，范围 1–720），以 Go duration 形式传 `<hours>h`，断线重连只补收有界窗口。**T1 实测**：`--ttl 1` 被 dws 拒绝（exit 3，`invalid argument "1" for "--ttl" flag: time: missing unit in duration "1"`），因此 v1 固定整数小时 + `h` 后缀，不接受裸数字。
- **就绪行**（stderr）**[H]**：
  ```text
  [event] ready event_key=<key> bus_pid=<n> subscribe_id=<id>
  ```
  缺少 `subscribe_id` 的行不视为就绪：没有 id 就无法清理订阅。
- **`--dry-run`** 只打印计划并退出，不创建订阅。`validateTarget` 用它做非破坏校验；非零退出、超时、`not logged in`/`未登录` 之类的授权错误都判为无效。
- **`group` 目标接收群内全部消息**，`mentionOnly` 与 `addressed` 由归一化/决策层处理，订阅参数不承担该过滤。
- **WS22 全量订阅 [D]（两进程、两规格）**：一个 `all` 逻辑目标由 `subscriptionSpecs` 生成两条与 `ConsumeSpec` 等价的规格，参数分别是 `event consume user_im_message_receive_group_all --flatten -f ndjson --ttl <h>h [--profile p]` 与 `event consume user_im_message_receive_o2o_all --flatten -f ndjson --ttl <h>h [--profile p]`，两者都**不带** `--group/--user/--open-dingtalk-id`；`target.id`（`@all`）只用于 `targetKey` 与消息 `targetId`，不进入 argv；`--ttl` 仍取 `settings.dws.eventTtlHours`，`--profile` 位置与普通订阅相同。`validateTarget` 对普通目标保持一次 `--dry-run`，对 `all` 对两条规格分别 `--dry-run`、两条都 exit 0 且非认证失败才有效，错误带 `group_all:` / `o2o_all:` 前缀。真实服务端对两条并发订阅的注册、权限与停止行为未活体验证。

### 3.1 服务端拒绝、退避与冷却（WS15）

`dws` 把被拒绝的订阅写成 **stdout 上的一行结构化 JSON**，而不是事件，也不是退出码：

```json
{
  "error": {
    "category": "api",
    "server_error_code": "SYSTEM_ERROR",
    "reason": "personal_subscription_unknown",
    "message": "subscribeUser failed: registerToEventCenter failed"
  }
}
```

（实测样例：`reason` 的取值与其余字段以服务端实际返回为准，实现只要求 `error` 是对象并按下面的顺序取字符串。）

旧实现把这一行当事件消费，于是真正的拒绝原因被记成 `malformed`（“不是事件”），`lastError` 只剩退出码。现在 `supervisor` 先判断 `parsed.error` 是否为对象：是就当作服务端拒绝处理，不进入事件解码。

规则：

- **记原因**：`message` → `cause` → `reason` 依次取第一个字符串，`redact` + 压成单行 + 截断 240 字符后写入该目标的 `lastError`（`GET channel` 与面板「订阅」列直接展示）。
- **退避**：`delay = min(dws.restartBackoffMaxSeconds, max(指数退避, retry_after_seconds × 1000))`。服务端给的 `retry_after_seconds` 只在**比本地退避更长**时生效，且永远不超过配置上限（默认 60 s，范围 10–300）。
- **停止重启**：连续 **3** 次服务端拒绝、且**本次拒绝没有给出** `retry_after_seconds` 时，说明目标本身错了（id 形态不对、无权限、被禁用），继续重试只会用新的退出噪音盖住同一句原因。此时状态置 `failed`、不再安排重启，原因留在 `lastError`；修好配置后保存目标或重启插件即可重试。注意重试提示是 **attempt 级**的：每次重新启动都会清空，所以判据是“累计已 3 次 + 第 3 次这条拒绝本身没有提示”；前几次即使带过提示，只要本次没有且累计已到 3 次，同样停止。
- **`dws` 侧冷却**：真机排查时观察到 `dws` 本机会在 `personal_subscription_attempts.json` 里记录订阅尝试，短时间内重复订阅同一目标会被它自己限流，表现为新的失败直到冷却结束。插件无法也不应绕过这个冷却；遇到“刚改完 id 仍失败”先等一会或清掉该文件再试。这一条来自修复前的排查记录，**本轮没有重新在真机上验证**。
- **排查入口**：`dws event status` 列出当前仍在运行的订阅与其 `Consumers`（消费方）。插件为每个目标起一个 `dws event consume`，所以“目标页显示 ready 但 `event status` 里没有对应订阅”基本等于插件进程已被替换或订阅已被外部停掉；反过来，“`event status` 里有订阅但插件没有这个目标”是孤儿订阅，用 `dws event stop <subscribe_id> --yes` 清理。

### 3.2 Windows 命令解析

DSH 宿主进程不保证继承交互 shell 的 `PATH`。Windows 上 npm 全局安装的 `dws` 实际是 `%APPDATA%\npm\dws.cmd`；`cross-spawn` 对裸命令只按 `PATH` 找 `.exe`/`.cmd`，宿主 `PATH` 缺少 npm 全局目录时就会解析失败（现象：health `available=false`，而终端里 `dws --version` 正常）。

`src/channel/command.ts` 的 `resolveDwsCommand(command, env, platform)` 统一处理：

1. 非 `win32`、命令含 `/` 或 `\`、或已带 `.exe`/`.cmd`/`.bat`/`.ps1` 扩展名 → **原样返回**；
2. `win32` 裸命令按顺序在以下目录查找 `<command>.cmd` → `<command>.exe` → `<command>.bat` → 无扩展名原文件：
   - `PATH`（兼容 `Path` 键）的每个目录；
   - `%APPDATA%\npm`；
   - `%ProgramFiles%\nodejs`；
   - `%LOCALAPPDATA%\Programs\nodejs`（目录存在时）；
3. 命中第一个存在的文件 → 返回绝对路径，并按 command + 相关环境变量缓存；
4. 全部未命中 → 返回原命令，让 spawn 错误保持可见，而不是伪造路径。

所有实际 spawn 的入口共享这一条规则：`createRunner` → `runOnce`（`probeAuth`、`send`、`discover`、`validate`）与 `DwsProcess.start`（supervisor）都会在启动前解析，调用方不需要各自重复处理。`settings.dws.binaryPath` 可以是绝对路径；一旦配置成路径，解析直接原样返回，等于显式覆盖。通道日志会打印一次解析后的 `dws command`，health 的每个目标带 `command` 字段（仅路径，不含账号/token）。

**Windows `.cmd` 的参数边界（WS21）**：npm 的 `dws.cmd` 是批处理包装，含换行的 argv 元素经它展开后会被截到首行，而 `dws` 仍会正常执行并返回成功回执。命令解析与 `cross-spawn` 的数组启动并不能阻止 `cmd.exe` 重新展开参数，所以**文本正文绝不能进入 argv**：v0.10.1 起文本发送无论解析结果是 `.exe` 还是 `.cmd`，正文都只经 stdin（见 §5 与 §5.4）。订阅、发现、校验等无正文命令仍走原有 argv 路径。

## 4. NDJSON 归一化

一行一个 JSON 对象，允许浅层包封 `data` / `event` / `message` / `payload`（最多两层）。字段名在 dws 各版本间出现过 snake_case 与 camelCase 混用，因此按别名表解析。

### 4.1 字段别名与证据

| 归一化字段     | 接受的别名（按优先级）                                                                                                              | 证据              |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| 消息 id        | `message_id`（首选）`msgId` `messageId` `msg_id`；`eventId`/`event_id` 仅兜底                                                       | [F] T3            |
| 会话 id        | `conversation_id` `conversationId` `openConversationId` `chatId` `chat_id`                                                          | [F] T3            |
| 会话类型       | `conversationType` `conversation_type` `chatType`；缺失时按具体 kind 推断（WS22 的 `all` 按流：群流→group、单聊流→direct，见 §4.5） | [F] T3 / WS22 [D] |
| 发送者 userId  | `sender_staff_id`/`senderStaffId` 优先，其次 `sender_open_dingtalk_id`                                                              | [F] T3            |
| 发送者昵称     | `senderNick` `senderName` `sender_name` `nick`；T3 群事件用 `sender`                                                                | [F] T3            |
| 发送者 open id | `sender_open_dingtalk_id` `senderOpenDingTalkId` `openDingTalkId`                                                                   | [F] T3            |
| 正文           | `content`（字符串）`text` `messageText` `body` `msgContent`；支持嵌套                                                               | [F] T3            |
| 发送时间       | `event_time` → `timestamp`（epoch ms）→ `create_time`（本地字符串）                                                                 | [F] T3            |
| 提及列表       | 从正文 `@([^\s@]{1,32})` 解析；兼容 `atUsers`/`mentions` 结构化字段                                                                 | [F] T3            |
| 会话标题       | `conversation_title` 等；缺失时普通目标回退到 `context.target.label`，`all` 目标**不**回退（无标题 → 核心用 `@全部`/对端昵称占位）  | [P] / WS22 [D]    |
| 消息类型       | `eventType` `msgtype` `msgType` `messageType` `event_type`                                                                          | [P]               |

时间支持三种写法：epoch 秒（≤10 位）、epoch 毫秒、可解析日期字符串；无法解析时回退到本机接收时间。正文超过 20 000 字符截断（`DEFAULT_MAX_TEXT_CHARS`）。

### 4.5 全量流的识别与归一化（WS22，[D]）

- **只用两条全量键的 payload 顶层 `type` 区分流**：`normalizeEvent` 对 `target.kind==='all'` 读取 raw 的 `type` 字段（固定字段，不是 `TYPE_FIELDS` 里的 `eventType`/`msgtype` 等别名）；值等于 `ALL_EVENT_KEYS.group` 即全量群流，等于 `ALL_EVENT_KEYS.dm` 即全量单聊流。`NormalizeContext.stream?: 'group'|'dm'` 由 supervisor 仅对 `all` 子进程传入（来自 `spec.messageKind`），作为 raw `type` 缺失时的回退。raw 与 context 都有且不一致 → `malformed/stream-mismatch`；两者都没有可识别的流 → `malformed/unknown-stream`。非 `all` 目标不解读 raw `type`，完全沿用旧路径。
- **具体 `deliveryKind`**：`all` 目标先由流得到 `group` 或 `dm`，之后的 `conversationType`（声明值优先，否则 `dm`→`direct`、`group`→`group`）、`conversationId`（声明字段优先，direct 可回退到 sender、group 缺失仍 malformed）、`addressed`（`dm` 恒 true；群只看正文 `@<ownerNick>`/`@我`，`ownerNick` 缺失恒 false）、媒体/空文/广播/撤回等跳过顺序都以 `deliveryKind` 作为未声明时的默认；输出的 `kind` 始终是具体的 `deliveryKind`（`group` 或 `dm`）。**`threadKey` 与原规则一致地按最终 `conversationType` 推导，而不是直接按 `deliveryKind`**：`conversationType==='direct'` → `dm:<sender>`，否则 `group:<conversationId>`；若 payload 声明了 `conversationType` 则以声明值为准（不被 `deliveryKind` 覆盖；真实全量事件没有该字段时最终类型就是流种类）。输出的 `targetId` 仍是 `target.id`（`@all`）；`sender` 字段规则不变（staff id 缺失时回退 `sender_open_dingtalk_id`，并保留 `openDingTalkId`）。没有 `conversationType`/staff id/标题本身**不是** malformed，由流种类补足。
- **自聊输入（v0.11.1 / WS22-fix1 修订）**：`selfConversation` 对显式目标仍只认 `target.kind==='dm' && target.id===ownerUserId`；但 `selfAccepted = selfConversation || (isAll && deliveryKind === 'dm')`——**全量单聊流（`o2o_all`）上，被本地 self 判定识别为主人的发送者（`selfById || selfByNick`）不判 `self`，而是作为自聊输入继续归一化**（`kind:'dm'`、`targetId:'@all'`、`conversationType:'direct'`、`threadKey:'dm:<senderUserId>'`、`addressed:true`），后续由目标策略与闸门决定回复/草稿/任务。**全量群流（`group_all`）仍对主人自己的消息跳过 `self`**；显式 `group`/`at-me`/其它 `dm`/`open:` dm 目标保持旧过滤（显式裸 dm 自聊行放行不变）。识别不出主人（例如 auth 返回 staff id、事件只有另一 open id 且 `ownerNick` 缺失/不同）时，all-dm 消息**不会被过滤**，而是按普通 DM 进入；详见 §4.6。
- **不拿 label 当标题**：普通目标的 `title = rawTitle ?? target.label` 不变；`all` 只输出 raw 真正提供的标题（缺失即不输出），核心 `newThread` 对无标题全量群回退通用占位 `@全部`、单聊回退对端昵称。全量 payload 其它类型（撤回/系统/媒体等）继续走既有跳过顺序。

**T3 实测的群事件 flatten 结构**（占位符）：

```json
{
  "type": "user_im_message_receive_group",
  "event_id": "<event-id>",
  "timestamp": 1793685862067,
  "subscribe_id": "<sub-id>",
  "message_id": "<msg-id>",
  "conversation_id": "<cid>",
  "sender": "<发送者昵称>",
  "sender_open_dingtalk_id": "<open-id>",
  "content": "@<主人昵称> T3 抓包",
  "create_time": "2026-11-03 14:04:17",
  "event_time": 1793685857502
}
```

- `message_id` 才是消息 id；`event_id` 是事件 id，仅当 `message_id` 缺失时兜底，避免把同一事件重投当成新消息。
- 群事件**没有** `senderStaffId`、`conversationType`、`atUsers`、`title`、`mentions`。`sender` 是昵称字符串；`sender_open_dingtalk_id` 是唯一发送者标识，作为 `sender.userId`，并同值写入 `openDingTalkId`。**群事件白名单必须按 openDingtalkId 配置**。
- `content` 是纯文本，@ 只出现在文本里，因此 `addressed` 按 `@<ownerNick>` / `@我` 判断；`ownerNick` 来自 `auth status` 的 `user_name`/`userName`（`probeAuth().userName`）。没有 ownerNick 时群消息一律不视为 addressed。
- `event_time`/`timestamp` 是 epoch ms；`create_time` 是无时区本地字符串，只在缺少 epoch 字段时按宿主本地时区解析。
- 会话类型缺失时按目标 kind 推断（`group`/`at-me` → `group`，`dm` → `direct`），不判 malformed。
- 事件没有标题时用设置里的目标名称（`context.target.label`）作为 `title`，避免 thread 标题退化为会话 id。

`conversationType` 值映射 **[P]**：`direct`/`p2p`/`single`/`1`/`one-to-one` → `direct`；`group`/`2`/`chat`/`groupchat` → `group`；缺失时按目标 kind 推断（`dm` → direct，其余 group）。

### 4.2 `addressed` 判定 **[F]**

| 目标 kind | 规则                                                                            |
| --------- | ------------------------------------------------------------------------------- |
| `at-me`   | 恒为 `true`（事件键本身保证被 @）                                               |
| `dm`      | 恒为 `true`                                                                     |
| `group`   | 正文含 `@<ownerNick>` 或 `@我`；`ownerNick` 未知时恒为 `false`（T3 无 atUsers） |

`@所有人` 广播：当 `settings.reply.ignoreBroadcast` 为真且没有直接 @ 本人时，整条消息跳过（skip `broadcast`）；若同时直接 @ 了本人，仍按 `addressed: true` 保留。

**group 的 `mentionOnly` 由 WS3 策略层执行（WS15 起真正生效）**：通道始终如实输出 `addressed`，不会在通道层丢弃未 @ 的群消息（订阅本身接收群内全部消息）。是否回复、是否只看提及，由 `policy.findTarget` + `gateReply` 基于 `addressed` 与 `mentionOnly` 决定：先按消息来源选目标行（at-me 消息 → 全局 at-me 行；否则 `group:<cid>` 会话行；最后回退到创建线程的行），群消息在 `target.mentionOnly || settings.reply.requireMentionInGroups` **任一为真**时要求 `addressed`，否则 `not_addressed`；`at-me` 与 `dm` 恒视为已定向，`mentionOnly` 对它们无效。这个“任一为真”是**或**语义：全局开关不能放宽目标行的收紧。

### 4.3 跳过原因（固定顺序）**[F]**

| 顺序 | skip          | 条件                                                                                                                                                              |
| ---- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `unsupported` | 撤回/系统/群成员变化/已读/reaction 等类型，或带 `recallAt`/`isRecall`                                                                                             |
| 2    | `malformed`   | 非对象、缺消息 id、缺发送者、群消息缺会话 id                                                                                                                      |
| 3    | `self`        | 发送者 open id/userId 命中 ownerUserId，或昵称等于 ownerNick（无 staffId 时兜底）；显式自聊 dm 目标与 v0.11.1 起的 all-dm 流中识别到主人的消息除外（见下与 §4.6） |
| 4    | `broadcast`   | 纯广播且未直接 @ 本人，且 `ignoreBroadcast` 打开                                                                                                                  |
| 5    | `unsupported` | 正文为空但检测到图片/文件/语音/视频等媒体迹象（`detail=media-only`）                                                                                              |
| 6    | `empty`       | 正文为空**且**没有任何媒体迹象                                                                                                                                    |

**`self` 的例外（自聊输入）**：① 显式 `dm` 目标行的 id 与 `ownerUserId` 在两侧 trim 后相等时，该会话是主人自己的单聊（“自聊”），其被识别为主人的入站消息视为**预期输入**，不再按 `self` 跳过；其它显式目标（其它 dm、群、at-me、`open:<openDingTalkId>` 形态）保持原有过滤，`reason=self`、`detail=sender-is-owner` 不变（显式 `open:` 形态无法与 ownerUserId 比较，必须继续过滤）。② **v0.11.1（WS22-fix1）起，全量单聊流（`target.kind==='all'` 且 `deliveryKind==='dm'`）中被 `selfById` 或 `selfByNick` 识别为主人的消息同样不再跳过 `self`，而是当作自聊输入继续**（`kind:'dm'`、`targetId:'@all'`、`addressed:true`）；全量群流（`group_all`）仍对主人自己的消息判 `self`。识别不出主人时 all-dm 不会过滤，而按普通 DM 进入（见 §4.6）。**[F]/[D]**

自聊的副作用：助手自己的回复会作为一条入站事件回来（在 all-dm 上也是主人发送者，会被接受为输入）。brain 的 `isEcho` 在**分类之前**比对同一 `threadKey` 最近的出站正文并直接 `defer(reason=echo)`，因此不消耗分类模型调用，也不会被误判为 task；`compose` 原有的 echo 检查保留为兜底。普通会话行为不变：与出站正文完全相同的消息本来就会在 `compose` 被丢弃。**[F]** v0.11.0 运行态中 all-dm 自聊消息在归一化阶段被误判 `self` 丢弃（未落库、无决策）；v0.11.1 修复后其真实回声 `deferred/echo` 行为仍需真机验证。

纯媒体事件在 v1 **不回复**：核心 `InboundMessage` 没有附件字段，回复一张没有说明的图片也没有意义，因此以 `unsupported` + `detail=media-only` 跳过；带文字说明的图文仍按文字处理。

`threadKey`：`dm` → `dm:<对端 userId>`，只有 open id 时用裸 open id（`open:` 只是发送侧前缀，`threadKeyOf` 会去掉它，避免同一会话出现两个键）；群（含 `at-me` 落在群内）→ `group:<openConversationId>`。`targetId` 取目标配置的显式 id。

### 4.4 调试摘要 **[F]**

`dws.debug` 或 `advanced.debugPayloads` 打开时，只输出：

- 顶层字段**名**（最多 40 个，不含值）；
- 白名单结构字段的值：`eventType` `msgtype` `msgType` `conversationType` `createAt` `createTime` `timestamp` `title` `conversationTitle`，每个截断 120 字符并先 `redact`。

消息正文、发送者、msgId、conversationId 永不出现在摘要里。

### 4.6 全量流的本地自消息过滤前提与 all-dm 自聊输入（WS22；v0.11.1 修订，[D]，未活体验证）

- `normalizeEvent` 的本地 self 判定是：`selfById`（`context.ownerUserId` 非空且等于事件 `senderUserId` 或 `senderOpenId`，即事件 `sender_staff_id` 或 `sender_open_dingtalk_id`）或 `selfByNick`（`context.ownerNick` 去空白后与事件 `sender` 昵称**严格相等**）任一为真。显式目标只有自聊 `dm` 行（`target.kind==='dm' && target.id===ownerUserId`）例外，仍放行；显式 `group`/`at-me`/其它 `dm`/`open:` dm 行对判定为主人的消息返回 `{skip:'self', detail:'sender-is-owner'}`（空 owner id 绝不放行）。
- **v0.11.1（WS22-fix1）全量单聊继承自聊输入放行**：当 `target.kind==='all'` 且具体 `deliveryKind==='dm'`（`o2o_all` 事件键/流上下文）时，凡被上述 `selfById || selfByNick` 识别为主人的发送者都**不再 `skip:'self'`**，而是作为自聊输入继续：随后输出的 `kind:'dm'`、`targetId:'@all'`、`conversationType:'direct'`、`threadKey:'dm:<senderUserId>'`、`addressed:true`，进入入站/分类/回复/任务/审批闸门（`all` 行策略或启用的显式自聊行策略照常生效）。**全量群流（`group_all`）不继承**：主人自己的群消息无论是否 @ 仍 `skip:'self'`。助手回帖的回流（也是主人发送者）经同一路径被接受为入站，再由 `effects-chat` 分类前的 `isEcho`（比对同会话最近 outbound 文本）判 `defer(reason='echo')`，不调用模型、不重复发送；`compose` 的 echo 检查保留为兜底。放行只绕过 self 丢弃，不绕过发送者名单、广播、限流、防环、AI 角标、审批门。
- **id 命名空间前提（SF-2 仍成立）**：`ownerUserId` 来自 `probeAuth()` 对 `user_id`/`staff_id`/open id 等别名取首个可用值；全量事件按 flatten schema 只有 `sender_open_dingtalk_id` 与 `sender` 昵称（没有 staff id）。如果真实 auth 返回的是 staff id 而事件里是另一个 open id，`selfById` **不命中**，此时只有 `ownerNick` 与事件 `sender` 昵称严格相等才靠 `selfByNick` 识别为主人：在 all-dm 上 → 作为自聊输入放行；在 all-group 上 → `skip:'self'`。若昵称也缺失/不同/改名，则**识别不出主人**：all-dm 消息不会过滤而是按普通 DM（发送者 open id、`addressed:true`）进入分类/回复流程，all-group 消息按普通群消息进入（按正文是否 @ownerNick/`@我` 决定 `addressed`）；所以不能把“全量流不会回复主人自己的消息”或“一定被过滤”当成保证。合成回归固定这些边界：`ownerUserId='u-owner-staff'`、事件 `sender_open_dingtalk_id='od-owner-open'` 且无 `ownerNick` 时 all-dm 进入归一化结果（普通 DM）；同一事件带匹配 `ownerNick` 时 all-dm 进入结果且为自聊输入（`kind:'dm'`、`targetId:'@all'`、`threadKey:'dm:od-owner-open'`、`addressed:true`），all-group 则返回 `skip:'self'`；`ownerUserId` 等于事件发送者 open id 时 all-dm 同样接受、all-group 仍 `skip:'self'`；显式自聊 dm 行/其它显式目标规则不变。测试只证明本地判定逻辑，不证明真实账号上两信号必然匹配。
- **运行态背景（v0.11.0 实测事实，由 lead 只读诊断核实）**：v0.11.0 运行实例中 `all` 启用、旧自聊 dm 行 disabled；`dws event status` 显示 `o2o_all` consumer `received=2 dropped=0`，但 state.db 没有 DM 消息/决策——该自聊线程的 `sender_open_dingtalk_id` 与 auth `user_id` 不是同一标识，靠 `ownerNick` 命中 `selfByNick` 被旧版 `self` 规则丢弃。v0.11.1 修复本文件所述判定；修复后的真实账号验收由 lead 之后执行，本轮自动化不代表真机已验证。
- dws skill 文档称当前用户自发消息会做 self-loop 过滤，但**本插件未真机验证该上游保证**，仍保留本地过滤/识别作为第二道，不把它当作已证实的兜底。**启用 `all` 前须用真实账号逐项验证**：`dws auth status --format json`（或等价命令）返回的 `userId`/`user_name` 等字段与全量事件 `sender_open_dingtalk_id`/`sender` 的对应关系；实际在测试单聊发一条确认被识别为自聊输入并落库/按策略回复或草稿；确认助手回帖回流 `deferred/echo` 且模型不重复调用；实际在测试群 @ 一条确认主人自己的群消息仍 `skip:self`；记录昵称缺失/改名时 all-dm 按普通 DM 进入的实际行为。未完成前不得宣称“全量单聊自聊已活体验证”或“全量流保证过滤主人自己的消息”。

## 5. 发送 **[H]** + **[F]**

当前形状（v0.10.1 / WS21 起；正文只走 stdin）：

```text
dws chat +messages-send --as user --ai-tag --idempotency-key <key> --wait-delivery -f json
    --yes
    [--chat-id <openConversationId>]
    [--user <userId> | --open-dingtalk-id <openDingTalkId>]
    --body-stdin --markdown - [--profile <name>]
```

- **正文只在 stdin**：`--body-stdin` 与 `--markdown -` 成对出现，`-` 是“正文来自 stdin”的哨兵；正文以 UTF-8 原文（不 trim、不增删换行）写入子进程 stdin 并关闭（EOF）。argv 中不出现正文，不做 shell 拼接。
- `--markdown -` 与 `--text` 互斥；真实 v1.0.71 help 说明 stdin 正文最多 **256 KiB** **[H]**（仅 help 声明，真实上限/超限错误未验证）。
- `--ai-tag` 由代码固定追加，模型输出无法移除。
- 群与 `at-me` 回复都用 `--chat-id <conversationId>`；单聊用 `--user <userId>`。
- **`open:` 前缀的单聊目标必须走 `--open-dingtalk-id <openDingTalkId>`**：裸 open id 与 `userId` 无法从形状上区分，按 `--user` 发出去会被 `dws` 拒绝（“用户不存在/无法解析”一类错误），因此 `threadTarget` 为单聊输出 `open:<openDingTalkId>`（事件里只有 `sender_open_dingtalk_id`），由发送层按前缀选参数；`threadKeyOf` 再去掉前缀，让计数与防环仍落在同一个 `dm:<peer>` 会话上。裸 `userId` 仍用 `--user`。
- 没有 `idempotencyKey`、正文为空、目标会话 id 为空时**不 spawn**，直接判 `failed`。
- **非交互确认 `--yes`**：dws 在非交互环境要求显式确认，缺失时 exit 3 并返回 `{"error":{"category":"validation","reason":"confirmation_required",...}}`。发送总是发生在主人已配置/已批准的流程里，不能等待交互确认，因此固定的发送请求构造器追加 `--yes`；`event stop` 同样使用 `--yes`。**历史 T2 实测**：不带 `--yes` 的发送被 dws 拒绝（exit 3，`confirmation_required`），修复后通过。WS21 之前该职责由 `buildSendArgs` 承担（历史，已被 `buildSendRequest` 取代）；`--yes` 与非交互语义未变。
- **实现归属**：`buildSendRequest(outbound, settings)` 返回不可拆分的 `{ args: readonly string[], stdin: string }`；`sendDetailed` 经 `CommandRunner.runWithInput(args, { stdin, timeoutMs: 30_000 })` 发送。旧 `buildSendArgs` 与 argv 正文构造已退役，**没有单行特例、自动回退或配置开关**；runner 缺 `runWithInput`（或实现非法）时在 spawn 前 `failed`，绝不调用 `run` 或把正文塞回 argv。
- **证据等级**：新 argv 形状与 stdin 投递由 `tests/channel-send-stdin.spec.ts`、`tests/channel-process.spec.ts` 与 Windows 真实 `.cmd` 包装的 fake 对照覆盖 **[F]**；真实 v1.0.71 `.exe` 与 v1.0.72 `.cmd` 经生产接缝、默认配置、合成目标/幂等键执行带 `--dry-run` 的非发送计划，exit 0、`executed:false`、计划回显正文与 stdin 逐字节相等 **[D]**。真实送达、渲染与真实容量未验证。WS21 之前的形状 `--markdown <正文>` 是历史记录（v1.0.66 的 T2 只用过单行正文），现已退役。

### 5.1 回执语义 **[F]**

| 情况                                                                                               | 结果                                                          | 上层动作                                                                                                                      |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 退出 0 + `deliveryStatus` 为 `delivered`/`sent`/`ok`（或缺失但 `success:true`/`errcode:0`/有回执） | `sent`                                                        | 记录 `openMessageId`（优先）/messageId/processQueryKey，Outbox 置 sent                                                        |
| 退出 0 + `deliveryStatus` 为非白名单值（如 `unknown`/`pending`/`failed`）                          | `unknown`                                                     | **禁止重发**，detail 记录 `deliveryStatus`                                                                                    |
| 退出 0 但没有任何确认回执                                                                          | `unknown`                                                     | **禁止重发**，等待人工/对账                                                                                                   |
| 退出 0 + 明确失败（`success:false`、非零 errcode）                                                 | `failed` 或 `gone`                                            | 写审计；`gone` 标记目标失效                                                                                                   |
| 退出非 0 + 明确“目标不存在/不是成员/群不存在”                                                      | `gone`                                                        | 标记目标失效，停止向该目标发送                                                                                                |
| 退出非 0 + 重复幂等键（`CONFLICT_ERROR` / `Request is repeated with uuid`）                        | `unknown`                                                     | **禁止重发**，detail 记录 duplicate idempotency key                                                                           |
| 退出非 0 + 明确拒绝（invalid/denied/forbidden/无权限…）                                            | `failed`                                                      | 记录错误，不自动重试                                                                                                          |
| 退出非 0 但无法分类                                                                                | `unknown`                                                     | **禁止重发**                                                                                                                  |
| 超时、无输出、spawn 失败前的信号中断                                                               | `unknown`（spawn 失败为 `failed`）                            | 超时禁止重发                                                                                                                  |
| 子进程不读 stdin、提前退出（EPIPE）、大正文写入被输入侧错误中断                                    | 仍由退出码与输出决定；无回执即 `unknown`，明确拒绝为 `failed` | 输入错误不制造 `sent`；`unknown` 不重发；生产日志/错误不落正文（测试 fake 临时 ledger 在用例后清理）；30 s 超时保持 `unknown` |
| 进程无法启动（ENOENT 等）                                                                          | `failed`                                                      | 明确未发出，允许按幂等键重试                                                                                                  |
| `advanced.dryRun` 打开                                                                             | `skipped`                                                     | 不 spawn、不改变 Outbound 状态                                                                                                |

**unknown 语义**：通道无法证明消息是否送达，调用方不得重发同一 `idempotencyKey`；只能落 `send_unknown` 并等待对账/人工处理。这是 Outbox 设计的硬约束。

**skipped 语义**：演练模式下通道没有尝试发送，这不是失败，也不是成功。上层不得把 Outbound 置为 `failed`/`sent`，应保持原状态（或由 WS5 单独标记演练），更不得按失败重试。

### 5.2 幂等键

`Outbound.idempotencyKey` 是唯一外部去重键：同一键最多产生一条钉钉消息。键由 app 生成并持久化（WS5），通道只透传给 `--idempotency-key`，从不自行生成或替换。

**重复 key 的语义（T2 实测）**：同一幂等键第二次发送时，dws 返回 exit 1 与 `{"error":{"category":"api","server_error_code":"CONFLICT_ERROR","reason":"business_error","message":"Request is repeated with uuid '<key>'"}}`。这证明第一次请求已被受理，不是失败也不是新的发送；通道映射为 `unknown`（detail=`duplicate idempotency key`），上层不得重发，应按 Outbox 记录对账。

### 5.3 文件发送（WS19）**[H]** + **[F]**

任务成果的文件投递复用同一条 `chat +messages-send`，只把消息类型换成文件：

```text
dws chat +messages-send --as user --ai-tag --idempotency-key <key> -f json --yes
    --msg-type file --file <basename>
    [--chat-id <openConversationId> | --user <userId> | --open-dingtalk-id <openDingTalkId>]
    [--profile <profile>]
```

- **`--file` 只传 basename**：`dws` 按**自己的工作目录**解析文件名，所以 `sendFileDetailed` 用 `cwd = dirname(filePath)` 启动子进程。调用方的绝对路径不出现在 argv、日志或错误里；文件名必须是单个安全路径段（空、`.`、`..`、含分隔符或以 `-` 开头都在本地拒绝，后者会被 `dws` 当成参数）。
- **不发送 `--wait-delivery`**：`dws` 的 help 只对文本/引用回复承诺该回执；给文件发送加它会在上传前被拒绝。因此文件的结果分类与文本一致：exit 0 + 可识别回执 → `sent`；超时、无回执或无法分类 → `unknown`（**禁止重发**）；明确拒绝 → `failed`；目标不存在/不是成员 → `gone`。
- **单文件一条消息**：一次 `sendFile` 只发一个文件；一个任务有 N 个文件 × M 个收件人就是 N×M 条消息，**串行**执行（没有并行上传）。幂等键为 `task-deliver:<taskId>:<assignmentId>:<recipientIndex>:<fileIndex>`，逐槽位固定，重试不会复用别的文件/收件人。
- **超时 180 秒**（`FILE_SEND_TIMEOUT_MS`）：文件先上传后发消息，20–100 MiB 的文件可能比文本慢得多；超时按 `unknown` 处理，绝不重发。
- **参数顺序**：文件相关参数在前，目标与 `--profile` 在后，保证文件名是 `--file` 的值而不是被误读的选项。
- **`advanced.dryRun`**：`ChannelRuntime.sendFile` 在 dry run 下不 spawn `dws`，返回 `skipped`；上层把它记为投递跳过，不是失败。

**证据标记**：命令形状与参数语义为 **[H]**（`dws` v1.0.66 help）；参数构造、目录/文件名/目标/幂等键的本地拒绝、`cwd`、`--wait-delivery` 缺席、回执分类与超时由 `tests/channel-file-send.spec.ts` 的 fake `dws` 夹具覆盖 **[F]**。以下仍是 **[P]/未验证**：

1. `--msg-type file` 在真实登录态下的字段集合与大小上限；
2. `--file` 是否接受 180 秒内的慢速上传，以及超时后服务端是否会完成上传（因此只能记 `unknown`）；
3. 文件回执是否与文本一样带 `openMessageId`/`deliveryStatus`/`idempotencyKey`，还是会返回另一组字段；
4. 同一条消息里文件名包含空格、中文或超长时的服务端行为（本地只限制 260 字符与路径安全）；
5. 群与单聊对文件消息的权限差异（是否需要管理员授权）。

WS21 只改文本发送：文件发送的参数形状、超时、`--file` 与 `cwd` 约定均未改，也没有重新做真机验证。

### 5.4 正文 stdin 接缝、EPIPE 与终态（WS21）

`runOnce` / `createRunner().runWithInput` 的语义（`tests/channel-process.spec.ts` 与 `tests/channel-send-stdin.spec.ts` 覆盖 **[F]**）：

- **无 stdin 时不变**：`stdin` 省略时 `stdio[0]` 仍为 `ignore`，不触碰子进程 stdin；`run()` 与所有无正文命令的行为保持原样。
- **原文传输**：提供 `stdin` 时以 pipe 打开并 `end(stdin, 'utf8')`，由 Node 可写流处理缓冲与背压；不追加/删除换行、不 trim、不改编码。空字符串也会打开并立即关闭 stdin。
- **超时与清理**：沿用既有超时（发送默认 30 s）、强制等待宽限、输出字节上限与 `spawn` 错误语义；超时或结算时销毁输入管道，未读完的缓冲写入不会在子进程退出后继续挂着管道。
- **EPIPE / 子进程不读 stdin**：输入流全程挂 `error` 监听吸收错误，子进程提前退出或忽略 stdin 不产生未捕获异常，也不把输入侧错误写成 `error` 字段或伪造 `failed`；**结果仍由退出码与输出/回执决定**：exit 0 无回执 → `unknown`，明确拒绝 → `failed`，不可分类的非零退出 → `unknown`。`unknown` 是终态：不重发、不替换幂等键。
- **测试证据等级**：`channel-send-stdin.spec.ts` 用 fake `dws` 与实际 Windows `.cmd` 批处理包装测试 >128 KiB 且 <256 KiB 的多行中文/CRLF/LF/emoji/CJK 扩展 B/前导 `-`/首尾换行正文逐字节一致；通用 `channel-process.spec.ts` 用约 650 KiB 正文验证流背压，只代表 Node 流语义，不冒充实 `dws` 的容量承诺。测试 fake 的临时 ledger 会为断言临时保存正文，并在用例后清理；生产日志/错误不记录正文。

## 6. 停止、信号与订阅生命周期

`DwsProcess.stop()` 的顺序 **[F]**：

1. `stdin.end()`（文档化的优雅停止）；
2. 等待 `graceMs`（默认 5 s）；
3. 仍未退出 → `SIGTERM`；
4. 等待 `termMs`（默认 3 s）；
5. 仍未退出 → 状态 `orphaned`，并 best-effort 执行 `dws event stop <subscribe_id> --yes` 清理订阅。

**任何路径都不发送 `SIGKILL`。** 孤儿进程会留在 health 里（`orphaned` + `lastError`），由运维处理。

Supervisor 行为 **[F]**：

- 每个物理订阅规格一个进程（普通 target 一条规格；WS22 `all` 逻辑目标两条规格 `all-group`/`all-dm`，各一个 `DwsProcess` 与独立 `readyAt`/`subscribeId`/`failures`/退避/定时器/promise 链）；同一物理规格不存在并发进程（有进程或重开定时器时拒绝再次 launch）。一个子流失败/重启不影响另一子流，`all` 的每次服务端拒绝计数独立。`stopTarget(idOrKey)` 先按物理 runtime key 精确匹配，否则停掉所有 `target.id` 相同的子流（`@all` 两个都停）并保留健康记录；`stop()` 收敛全部子流。对外 `health()` 仍每个逻辑目标一条 `TargetHealth`：`all` 聚合为 `targetId='@all'`、`kind='all'`，状态优先级 orphaned → failed → starting → 全部 ready → stopped，计数求和，不暴露代表性 `subscribeId`，`readyAt` 仅在聚合 ready 时取最晚子流，`lastError` 在 failed/orphaned 时带 `group_all:`/`o2o_all:` 前缀拼接、去重并限制 480 字符。`parseReadyLine` 未改。
- 意外退出按 1 s → 2 s → 4 s … 退避重启，上限 `settings.dws.restartBackoffMaxSeconds`（默认 60 s）；就绪后重置连续失败计数。
- 目标 id 非法（如 `open:` 空 id）是配置错误：状态 `failed`，**不重启**。
- 事件按到达顺序交给 sink：每个 target 一条 promise 链，慢 sink 不阻塞 stdout、也不乱序；sink 抛错被捕获并记 warn，不中断通道。
- `stop()` 清空所有重开定时器、等待每个子进程收敛、等待 sink 链排空；`stopTarget(id)` 保留该 target 在 health 中可见（`stopped` 或 `orphaned`）。

### Windows 注记 **[T1]**

Node 的 `child.kill('SIGTERM')` 在 Windows 上等价于强制终止，POSIX 信号无法送达子进程；因此第 1 步 `stdin.end()` 才是 Windows 上的主要优雅停止路径。真机 T1 必须确认：关闭 stdin 后 `dws event consume` 能自行退出并清理订阅；若不能，`orphaned` + `dws event stop` 是兜底，而不是 kill -9。

## 7. 授权探测 **[H]** + **[F]**

```text
dws --version
dws auth status --format json
```

`probeAuth` 只提取：`available`（`--version` 是否成功）、`version`、`authenticated`、`token_valid`/`tokenValid`、`expires_at`/`expiresAt`。任何超时、非零退出、非 JSON 输出都降级为 `available:false` 或布尔 false，不抛异常、不记录原始 payload、不记录 corpId/userId/token。授权失败时通道进入可观察错误态，不猜测性降级。

**owner 身份**：`probeAuth` 还返回可选的 `userId`（`auth status` 载荷里的账号 id，接受 `user_id`/`userId`/`staff_id`/`staffId`/`open_dingtalk_id`/`openDingTalkId` 别名）。它只交给宿主用于自消息过滤：**绝不写日志、绝不持久化、绝不写入文档**。宿主把它作为 `ownerUserId` 注入 `DingTalkChannel`，`start` 在“存在 enabled target 且 `ownerUserId` 为空”时抛 `ChannelError('owner-unknown')` 并拒绝订阅；通道**不再**从 at-me 行 id 回退猜测。缺失时强行启动会让助手把自己的回复当成新消息，形成回环。

## 8. 目标发现 **[H]** + **[F]**

```text
dws chat +chat-search --query <q> --limit 50 --format json
dws contact user search --query <姓名> --format json
```

- **群目标走 `+chat-search`**：返回 `{ chats: [{ name, openConversationId, … }] }` 已记录 **[H]**；实现从 `chats`/`conversations`/`items`/`list`/`results`/`data` 中容错取数组，按 `openConversationId` 等字段建候选，并按名称/ID 子串在本地再过滤一次。
- **单聊目标走 `contact user search`（WS15 变更）**：这是目前唯一被实测返回**人**的标识的命令——候选带 `userId` 与/或 `openDingTalkId`。`--query` 必填（该命令没有“列出全部联系人”的契约），搜索由 `dws` 按联系人姓名执行，因此本地**不再**按显示名过滤：`nick` 与 `name` 不同的联系人会被本地过滤误杀。结果按 `userId` 优先，只有 `openDingTalkId` 时生成 `open:<openDingTalkId>`；两者都有时把 `openDingTalkId` 放进候选的 `description` 供人工核对。
- **`chat +chat-list --types p2p` 不再是单聊订阅来源**：实测它只返回 `openConversationId`（会话 ID）与名称，**没有** `userId`/`openDingtalkId`。会话 ID 指向聊天而不是人，拿它去 `--open-dingtalk-id` 订阅会被服务端拒绝（`SYSTEM_ERROR: subscribeUser failed: registerToEventCenter failed`），拿它去 `--user` 发送也解析不到人。因此 v0.5.0 起该命令不再用于发现；旧版本用它生成的 `dm` 行必须手工改成 `userId` 或 `open:<openDingtalkId>`。
- 发现结果最多 50 条、按 `kind:id` 去重，只作为**待人工确认的候选**；名称永远不会被自动转换成订阅或发送目标（`TargetCandidate.source` 记录它来自 `chat-search` 还是 `contact-search`）。
- 非 JSON 输出、非零退出、超时分别抛出 `ChannelError` 的 `dws-output`、`dws-failed`、`dws-timeout`，错误信息脱敏并截断。

> 证据边界：`contact user search --format json` 的字段形状来自修复前的一次实测记录（`userId`/`openDingTalkId` 同时出现），实现对其余别名（`staffId`、`user_id`、`open_id` 等）做容错解析；同名联系人、重名与分页语义**未验证**，见 §9。

## 9. 未验证（provisional）清单

以下行为/字段在实现中已被夹具覆盖，但**尚未在真机确认**；T1–T2 验证时按顺序核对，任何不一致都必须先改文档与测试再改实现：

1. `user_im_message_receive_*` 三个事件键在登录态下的实际可用性（[H] 来自 help）。`at-me` 在修复前的排查中曾以 `--ephemeral` 临时探测到 ready；`group` 由 T3 证实；`o2o`（单聊）尚未实测 ready。
2. NDJSON 字段名：群 flatten 的真实结构已由 T3 证实（见 §4.1）；**单聊（o2o）事件已实测只带 `sender_open_dingtalk_id`，没有 `sender_staff_id`**，所以单聊回复必须用 `--open-dingtalk-id`（这是 D2 的根因）；`at` 事件类型、`conversationType` 的显式取值集合、`create_time` 在其它时区的表现仍待补充。
3. `+chat-search` 的 `--format json` 是否在所有版本被接受（本版的群发现依赖它）；`+chat-list --types p2p` 已确认**只返回会话 ID、没有人员 id**，因此不作为发现来源，也不再列为待验证项。
4. `auth status --format json` 的字段名、`expires_at` 格式与账号 id 字段（`user_id`/`userId`/`staff_id` 等别名）。
5. `+messages-send` 的成功回执字段已由 T2 证实为 `openMessageId` + `deliveryStatus` + `idempotencyKey`；其他失败码的分类与 `--wait-delivery` 的边界行为仍待补充。
6. Windows：`stdin.end()` 是否能优雅结束订阅；`dws event stop <id> --yes` 的实际语法与权限。
7. `--ttl` 的补收窗口语义（单位已由 T1 证实必须带 `h`，v1 固定整数小时）；断线后是否重复投递旧事件。
8. `--profile` 在 `event consume` / `auth status` / `send` 上的位置与可接受性。
9. `open:<id>` 前缀是本项目的显式约定（不是 dws 语法），用于区分 `--user` 与 `--open-dingtalk-id`；本地由 `parsePeerAddress` 与测试钉住，服务端只看到裸 id。
10. 群目标“订阅全部消息 + 本地 mention 过滤”的权限前提（是否要求管理员授权）。
11. `contact user search` 的**同名/重名联系人排序**与分页语义；字段形状只在一次实测中确认（含 `userId` 与 `openDingTalkId`），别名容错未经真机逐项核对。
12. `dws` 侧 `personal_subscription_attempts.json` 的冷却窗口与清理方式：来自修复前的排查记录，本轮未重新验证；实现不读写该文件，只保证不绕过它。
13. 服务端拒绝里的 `retry_after_seconds`：实现只接受正数字（秒）并按 `max(指数退避, 该值)` 且封顶 `dws.restartBackoffMaxSeconds`；其它单位的真实表现未验证。
14. **文件发送（WS19）**：`--msg-type file` 的真实字段集合、大小上限、回执字段（是否仍带 `openMessageId`/`deliveryStatus`）、群/单聊权限差异与慢速上传行为都未验证；命令形状来自 help，参数构造与回执分类由 fake `dws` 覆盖。
15. **`--file` 的路径解析（WS19）**：当前实现依赖“`dws` 严格按子进程 `cwd` 解析 `--file` 的相对路径”，因此只传 basename、把绝对路径留在命令行之外；这一点**尚未真机验证**（若 `dws` 改用其它基准目录，文件会找不到或发错，必须先改实现/文档）。见 §5.3 与 [WS19 报告](test-reports/WS19.md)。
16. **正文 stdin 的真实送达与渲染（WS21）**：真实 v1.0.71 `.exe` 与 v1.0.72 `.cmd` 只做到非发送 dry-run（`executed:false`）的 plan 回显保真；真实账号接收、服务端 Markdown 渲染、真实长正文上限与超限错误形状、限流/拒绝表现**未验证**。真实 dry-run 使用默认配置、不带 `--profile`；含 `--profile` 的 stdin 组合只在 fake 中覆盖。
17. **旧版 `dws` 对 `--body-stdin` 的支持（WS21）**：历史 v1.0.66 只证明 help 与单行 T2，**是否支持 `--body-stdin` 未知**；v1.0.71/v1.0.72 的 help 与 dry-run 不能外推到其它版本。`dws` help 声明 stdin 正文 ≤256 KiB 仅是 help 证据，测试正文范围不构成服务端承诺。
18. **非 Windows 平台（WS21）**：macOS/Linux 未运行；新的发送形状在 POSIX 上未验证。Windows 上 `.exe` 直启与 `.cmd` 包装均走同一 stdin 形状，但真实发送只在 dry-run 层面验证。
19. **全量事件流（WS22，[D] 仅离线协议证据）**：`user_im_message_receive_group_all` 与 `user_im_message_receive_o2o_all` 只在本机 dws 1.0.71 的 `event list --category im`（存在、enabled、`rule_type=all`、无 required params）、`event schema --flatten`（两键字段集合相同，顶层 `type`、`conversation_id`、`sender_open_dingtalk_id`、`sender`、`content`、`message_id` 等；无 `sender_staff_id`/`conversationType`/标题）与各自单键 `--dry-run` 中核对过。**真实账号订阅注册、两条并发订阅的权限、真实群/单聊消息的收发、停止与 `--ttl` 断线回放、事件在真实账号上的具体字段形状与是否带媒体/撤回/系统类型、`@all` 单聊是否只带 open id、真实热路径下的排序/重复投递**都未活体验证；测试只证明 fake dws 与本地逻辑。parser 对未观察到的字段形态保持原有别名容忍与 fail-closed malformed。
20. **全量模式的发送者身份、名单与自消息过滤未活体验证（WS22；v0.11.1 更新）**：① 真实全量事件的发送者身份字段（`sender_open_dingtalk_id` 是否总有、是否也带 staff id 或其它别名、`sender` 昵称）与归一化后的 `senderId` 实际值未核对；② `dws auth status --format json`（或当前版等价命令）返回的 `userId`/`staff_id`/`user_name` 等别名是否区分 owner 的通讯录 userId 与 open id、与事件字段如何对应未核对（v0.11.0 运行态已观察到 `sender_open_dingtalk_id` 与 auth `user_id` 不同、同一主人靠昵称匹配，见 [WS22-fix1 报告](test-reports/WS22-fix1.md)）；③ 名单配置可用形态未验证——`reply.blockedSenders`/`allowedSenders` 仅按通道交付的 `senderId` 去空白全等匹配，事件只有 open id 时 `senderId` 即该 open id，按通讯录 userId 填的条目不命中（屏蔽不会生效，允许名单 fail-closed 拒绝）；设置页只是手填原始字符串的列表，若要给全量流配名单需填事件交付的 open id，但无发现/映射 UI，真实事件中该形态是否可用未验证；④ 本地 self 识别依赖 `ownerUserId` 等值或 `ownerNick` 与事件昵称严格相等的兜底（见 §4.6），真实 auth 返回 staff id 而事件只带 open id 时仅剩昵称兜底；v0.11.1 起 all-dm 上被识别为主人则作为自聊输入放行，all-group 仍 `skip:self`；识别不出时 all-dm 按普通 DM 进入而不被过滤，all-group 按普通群消息进入。未实测前不能宣称“全量流保证过滤主人自己的消息”，也不能把 all-dm 自聊输入/回声行为写成真机已验证；dws skill 文档称上游会做 self-loop 过滤，本插件未真机验证该上游保证，仍保留本地过滤/识别作为第二道。以上须在真实账号测试环境逐项验证并记录后才可改写成已验证。
21. **v0.11.1 修复后的真实验收待做（WS22-fix1）**：本轮自动化（`normalizeEvent` 纯函数 + Runtime/SQLite/effects 集成 + fake 通道/模型）证明合成事件上 all-dm 自聊输入被接受、auto 回复目标 `open:<owner open id>`、回帖回流 `deferred/echo` 不调用模型、review 写草稿不发送；以及 all 启用时 disabled 旧 dm/group 行被忽略、enabled 显式行仍优先、all 禁用/不存在时旧行为不变。**尚未在真实运行实例上验证修复后的 v0.11.1**（真实 dws `o2o_all` 事件进入 state.db、真实回复送达、真实回声、真实 `allowedSenders` 等名单交互、任务/审批等仍在 lead 后续真机验收项中）；v0.11.0 运行态下 `o2o_all received=2 dropped=0` 但 DM 未落库的缺陷事实不能当作修复后的结果，反之自动化也不能当作活体验证。

## 相关文档

- [010 设计摘要](010-design.md)
- [006 部署](006-deployment.md)：安装、登录、排障与 `--dry-run` 验证
- [013 安全](013-security.md)
- [WS2 测试报告](test-reports/WS2.md)
