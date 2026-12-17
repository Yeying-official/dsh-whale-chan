# 010 设计摘要

> **v0.12.1 合并快照（2026-12-17，WS23 审核历史目标会话纠正；已合并 `main` `c2ca023`；未打 tag、未发布）**：已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；合并前独立 verifier 在 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 在主检出 `E:\DSHWork\dsh-Whale-chan-Assistant` 于 `main` `c2ca023` 实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**，Duration **41.97s**；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN；本次仅文档合并坐标回填提交见 `git log`。版本 `0.12.1`；管理 API 仍 27、设置仍 64/11、面板仍 9 页签、schema 仍 v3，`engines.dsh`/兼容声明/依赖/`cordis.patch.yml` 未改；仅审核历史改读目标会话的 DWS 最近 5 条可读文本（群 `--group <conversationId>`、单聊按 peer `--open-dingtalk-id`/`--user`；同秒按 raw desc 反转、空文本/媒体/系统跳过；不读本地 `messages`/`outbound`、不缓存/不落库、无本地回退），`outbound.thread_key` 仅 schema 兼容不再是历史读源。后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行）。详见 [WS23-fix1 报告](test-reports/WS23-fix1.md) 与 [纠正设计](pr/WS23-history-conversation-fix.md)。
> 历史状态快照（v0.12.0，2026-12-16 更新；审核历史口径已被 v0.12.1 替代）：本文是 WS0 冻结的设计基线。实现状态以 [007 架构](007-architecture.md) 与 [005 面板](005-panel.md) 为准；**历史版本 v0.12.0（WS23 消息审核收件箱）已通过 PR #3 合并到 `main`，merge commit `c05a880`（parents `1d2702b` + `6d972c1`），提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`；已构建/验证；未打 tag、未发布 npm/GitHub Release**；`main` 上最近合并并带 annotated tag 的版本是 `0.11.1`（merge `1d2702b`，tag `v0.11.1`）。WS0–WS22 已有历史实现与验证记录：v0.11.0（WS22 全部会话）已合并 `main` `6d7c3f8`（当时未观察到 annotated tag、未发布 npm；v0.11.1 修复 all-dm 自聊输入与 disabled 显式行压住 `all`，已合并 `main` `1d2702b` 并带 tag；详见 [WS22-fix1 报告](test-reports/WS22-fix1.md)）。历史状态（v0.10.1 时）：WS0–WS21 实现完成，当时版本 `0.10.1`（2026-12-15，已通过 PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）合并到 `main`，**已创建并推送 annotated tag `v0.10.1`（指向 `a895bf6`）；未发布 npm、未创建 GitHub Release**；v0.10.0 已于 2026-12-14 合并并本地打 tag `v0.10.0`）。Windows 真机 T0–T4 与工作区复验在 v0.2.0 完成；v0.3.0 的人设默认/预设与 v0.4.0 的会话归档/工作区恢复由自动化测试覆盖，v0.4.0 另做了一次定向真机验活（归档 → 下一条消息）；v0.5.0 的订阅/单聊修复、v0.6.0 的回复预算/重试与 v0.8.0 的自聊单/审批模式只有自动化测试，未真机验收；v0.7.0 的本地知识库 MCP 有自动化测试与一次针对真实 OntoRAG 的定向验活，但未做 in-DSH 桌面端复核；v0.9.0 的任务成果外发只有单元/集成测试与 fake `dws` 证据，真实文件发送未验证；v0.10.0 做 DSH `0.3.0-rc.1` 的宿主契约适配，已在该版本上完成装载/启用/面板验活，但真实钉钉收发与任务执行未验证；v0.10.1 只改文本回复的传输方式——正文经 stdin 而非 argv 传给 `dws`（修复 Windows npm `dws.cmd` 截断多行正文却回执成功的缺陷），有自动化测试、Windows `.cmd` 包装对照与真实 v1.0.71/v1.0.72 非发送 dry-run 证据，**真实送达/渲染、旧版 v1.0.66 的 stdin 支持、真实 profile 组合与 macOS/Linux 未验证**。归档/恢复、订阅健康、知识库、成果投递与正文 stdin 都不改变 DSH 兼容声明；**v0.10.0 是唯一一次改动**——`engines.dsh` 变为 `^0.2.1-rc.5 || ^0.3.0-rc.1`，`dsh.compatibility` 同时标记两个版本（当时 schema 为 2；当前 v0.12.0 为 schema v3，见下条）。

> **WS23 更新（2026-12-16，v0.12.0 历史记录；其中审核历史口径已被 v0.12.1 替代）**：v0.12.0 已通过 PR #3 合并到 `main`，merge commit `c05a880`（parents `1d2702b` + `6d972c1`），提交链 `d470747` 设计 / `cab2d86` 后端 / `4286157` 前端 / `b1cd704` 文档与版本 / `6d972c1` 最终验证记录 / `c05a880` 合并；已构建/验证（合并后主检出 `pnpm check` exit 0，1424 passed + 3 skipped tests，Duration 47.69s）；未打 tag、未发布 npm/GitHub Release；后续仅文档坐标回填提交见 `git log`；v0.11.1（WS22-fix1）已合并 `main` `1d2702b` 并带 annotated tag `v0.11.1`。WS23 新增「审核」页签与 3 条管理 API（合计 27）、`state.db` schema v3 与 `outbound.thread_key`（单向迁移，旧程序不能打开 v3，升级前备份 `state.db`）；设置仍 64 字段 / 11 block；`review` 草稿可原样批准经既有 `Engine.queueReply → Outbound → send` 入队或驳回，但无编辑/换目标/批量/撤回/重发。以下设计基线正文（含当时 0.11.0 候选文字）为历史记录，当前契约以 §10 与 [011](011-settings-contract.md) 为准。

## 1. 产品目标

「DSH助理 · 钉钉助理」是运行在 DeepSeek Harness 中的个人助理。它以本机 `dws` 的个人授权读取用户可见的钉钉消息，判断一条消息是否需要回复、补充检索或转成可执行任务，并把需要人负责的动作放回 DSH 面板处理。

目标不是把DSH助理做成一个“全自动群机器人”，而是：

- **少打扰**：默认只在明确提及、私聊或白名单目标中响应；免打扰、频率上限和最小间隔是硬边界。
- **可解释**：每条回复和每个任务都能追溯到来源会话、消息、决策和批准记录。
- **可停止**：暂停监控、关闭自动回复、拒绝任务和杀死通道进程都是一等操作。
- **可恢复**：入站事件、待发消息和任务状态在本地持久化；进程重启不重复发送、不丢失待办。
- **人的批准在面板**：AI 可以捕获任务，但不能替人批准任务。

默认值决策：`monitor.quietHours.enabled = true`（本地时间 22:00–08:00），`monitor.replyDuringQuiet = false`；即默认在夜间不主动回复，但消息仍记录。没有启用目标时，监听循环只做授权与游标空转，不产生 Decision、Effect 或发送。

## 2. 通道：dws 个人授权

通道使用本机 `dws` 的个人授权，而不是钉钉机器人。个人授权决定了助手能看到的口径：当前登录用户可见的会话与消息。因此产品必须始终把“用户自己的授权”与“对外发言”区分开，不能把个人身份当成机器人身份。

### 2.1 事件键

WS0 不订阅任何事件。WS1 先通过 `dws` 的类型、help 和 schema 实测确认事件键，再把事件键冻结进通道适配器；本文不猜测具体字符串。设计上只接受三类经实测确认的事件：

- 个人消息事件（新消息与可恢复的补收游标）；
- 提及事件（群聊中 @ 当前用户）；
- 会话或成员变化事件（用于更新 Thread 标签，不用于自动发言）。

适配器必须保存 `eventId` 或等价的稳定幂等键；没有稳定键的事件不得进入决策层。目标列表为空时，监听循环只做授权与游标空转，不产生 Decision、Effect 或任何发送副作用。

### 2.2 发送参数

发送只经 `channel.sender` / `sender` 层，入参必须显式包含：

- `kind`（`at-me`、`group` 或 `dm`）与目标 ID；
- 纯文本或受支持的消息内容；
- 对应的 `threadKey`、来源消息和 Outbox 记录 ID；
- 固定的 AI 标识（由代码追加，不由模型生成）；
- 客户端生成的请求 ID，用于恢复时去重。

禁止默认群发、禁止隐式 @所有人、禁止进入发送层的“自由文本命令拼接”。所有目标先经过设置白名单与授权检查。

### 2.3 进程与信号

`src/channel` 是唯一允许启动 `dws` 子进程的层。通道在 Runtime 停止时：

1. 先停止接收新事件；
2. 向子进程发送 SIGTERM，等待有限宽限期；
3. 仍未退出则强制结束；
4. 记录退出状态，保留游标，交由下一次启动恢复。

不得在卸载后留下孤儿进程。Windows 上的子进程终止语义在实现时另做实测，并记录到 spike/实现说明中。

### 2.4 显式 ID

入站事件 ID、Thread 键、任务 ID、Approval ID、Outbox ID 都必须是显式值，不能依赖数组下标、时间戳或进程内自增。跨重启的恢复、审计和幂等全部以这些 ID 为准。

## 3. 分层与依赖规则

| 层             | 职责                                              | 允许依赖                              | 禁止                                  |
| -------------- | ------------------------------------------------- | ------------------------------------- | ------------------------------------- |
| `src/shared`   | 设置 schema、字段表、API 合约、视图模型、边界常量 | 浏览器和 Node 都能用的纯模块          | Node 内置模块、宿主实现               |
| `src/core`     | Thread、Decision、Task、Approval 等领域规则       | 本层、`src/shared` 的纯类型           | I/O、环境变量、定时器、任何其他项目层 |
| `src/app`      | 组合 Runtime、HTTP、持久化、Outbox、Passes        | core、shared、端口接口                | 直接启动 dws；直接向钉钉发送          |
| `src/channel`  | dws 子进程、事件解码、发送参数                    | shared、app 提供的端口                | 领域决策；绕过 sender                 |
| `src/sender`   | 唯一发送出口与发送幂等                            | shared、channel 端口                  | 读取业务状态；生成决策                |
| `src/executor` | DSH 会话、工作区、权限预设与任务执行              | app/core 提供的端口                   | 自己发钉钉消息                        |
| `src/client`   | Web 面板                                          | shared 的类型与字段表、DSH 客户端服务 | 宿主实现、Node 内置模块、发送层       |

WS1 的契约测试保证：`core` 只 import 本层模块与 `shared` 的纯类型，不 import `node:*`、`@deepseek-ai/*` 或 `app`、`channel`、`executor`、`client`；`shared` 不 import Node 内置模块；`client` 不 import `app`、`channel`、`sender`、`executor` 或 `core`。以后新增跨层调用必须通过 app 暴露的窄接口，不允许用“图方便”的相对导入破坏方向。

## 4. 领域模型与任务状态机

### 4.1 概念

- **Thread**：一个可追踪的会话，键由目标与会话确定；保存最近消息时间、对端与 inbound/replied/tasks 计数。
- **Message**：入站消息；保存稳定事件 ID、发送者、正文、时间与提及列表，按 ID 幂等。
- **Decision**：对一条消息的判断与后续动作（分类、草稿、发送回执或任务引用），带原因与时间。
- **Task**：从消息捕获的可执行单元；记录来源 Thread、请求者、标题、状态、Approval 与 Assignment 引用。
- **Approval**：人对待执行任务的明确授权；有有效期，只有 `pending` 能被批准，迟到批准无效。
- **Assignment**：已批准任务到执行器 Session 的派工记录；记录工作区、状态、时间与结果。
- **Outbound**：已排队的对外消息；`idempotencyKey` 唯一，状态由通道回执推进。
- **Session generation**（WS14）：一个会话“第几代”回复器/worker 会话的持久标记，`g0` 与历史 id 逐字节一致；只有当当前会话被归档（或被宿主归档闸门拒绝）时才前进一代。它不属于领域表，存于 KV，只增不减，因此归档是“换新会话”，不是“删历史”。

### 4.2 任务状态机

```text
awaiting-approval
  ├─ approve ─> approved ─> running ─> succeeded
  │                            └────> failed
  ├─ reject ─> rejected
  ├─ cancel ─> cancelled
  └─ ttl ───> expired
approved / running ── cancel ─> cancelled
```

硬规则：

- `awaiting-approval` 是执行前唯一可被批准的入口。
- 没有 `Approval.status === 'approved'` 的任务不得进入 `approved`，更不得进入 `running`。
- Approval 过期后，迟到批准无效，任务必须转 `expired`，不得“补执行”。
- 拒绝、取消、失败都要写审计；恢复时不得把已终止任务重新启动。

## 5. Effects、Passes 与 Outbox

领域判断与副作用分离：

- **Pass**：可重入的纯阶段推进，读取快照，产出零个或多个 Effect；同一输入重复运行结果一致。
- **Effect**：要提交的副作用意图，如“发送回复”“派工任务”“写通知”，携带显式幂等键。
- **Outbox**：唯一的外部提交边界。先持久化 Effect，再执行；执行结果回写同一 Outbox 记录。

发送成功以渠道返回的显式消息 ID（或等价确认）为准。Outbox 允许至少一次投递，但同一幂等键最多产生一条外部消息；恢复时先查 Outbox 与渠道确认，再决定重发还是标记完成。任何“先发送、后落库”的实现都视为违反设计。

## 6. 人设与检索

人设字段（`persona`）是唯一的人设来源：名字、身份、语气、语言、签名、规则、背景知识、示例和长度上限。回复提示词由这些字段组装；规则不得覆盖下面的安全约束。

检索（`research`）通过 DSH 的 `web` 能力完成，不自行拼接外部搜索 API。默认只在明确问题中检索，限制结果数、超时和缓存，并保留引用；检索失败时按“无检索结果”回复，不阻塞任务流。

v0.7.0 起，本地知识库（`src/knowledge`，MCP over HTTP）是**可选的第二检索来源**：它由主人在面板显式配置（最多 3 台），与网页检索并行、互不阻塞；未配置或关闭时该功能是 no-op，回复提示词与之前逐字节一致。它只提供事实与文档标题，不提供可引用 URL，也不改变批准、发送与权限规则。

## 7. 批准默认在面板

批准、拒绝和取消默认只在 DSH Web 面板的 `whale-chan` 页面完成。钉钉侧只显示“等待批准”的状态，不提供批准按钮，也不通过聊天文本改变 Approval。

v0.8.0 起，目标行可以显式选择 `auto-approve` / `auto-reject`（默认 `manual`）：自动模式在任务捕获后调用与面板批准**相同**的领域命令，只是触发者记为 `approval-mode`。它不绕过批准记录——领域仍先写 `pending` Approval，再批准/拒绝并派工；派工、工作区与权限规则完全不变。这是主人预先给出的授权，不是隐式默认。

管理 API 的批准/拒绝端点必须校验：任务存在、Approval 属于该任务、状态为 `pending`、未过期、请求来自同源面板。批准成功后写入 Decision/审计，再以 Outbox 推进 `queued`；不允许 HTTP handler 直接调用执行器。

`/whale-chan/api/*` 的暴露面在 v0.10.0 被写成了显式契约：路由声明 `auth: 'anonymous'`（DSH `0.3.0` 起 `webServer.register` 的默认值是 `required`，不声明就会被宿主凭据认证挡住），但准入仍由三层依次决定——宿主的 Host/Origin 信任栅栏、宿主 policy（`anonymous` **只跳过凭据认证**）、插件自身的 `x-whale-chan-request: 1` 守卫；服务不发 CORS 头、不处理 preflight。这与 v0.9.0 的威胁模型逐条相同，**不是新增的匿名入口**，也不是安全性的放宽或收紧。

### 7.1 任务成果投递（v0.9.0）

任务成果的对外发送也是一条**有授权的显式路径**，原则与批准一致：

- **批准即授权**：任务说明要求把成果交给某人/某群时，worker 在汇报末尾写 `whale-delivery` 清单；主人在面板批准任务，即同时授权清单中的收件人与文件，成功后自动发送，不再二次确认。清单是 worker 根据任务原文生成的，批准时应核对任务说明。
- **只发任务工作区内的文件**：文件必须是任务工作区内的相对路径，发送前按真实路径（`realpath`）确认仍在工作区下、是普通文件、数量与单文件大小不超设置上限；任一不满足就整次拒绝，不做部分发送。
- **收件人必须可确定**：显式 id 优先；只给名字时，只有唯一精确匹配才发送，同名/找不到都记为失败，绝不猜测。
- **失败可见，任务不变**：投递是成功之后独立的一次运行（`done`/`skipped`/`failed`），失败、未确认、文件缺失与解析失败都写在任务详情的只读投递区块与审计里；任务仍是 `succeeded`，完成回帖照常。
- **无清单零动作**：任务没有要求外发时 worker 不写清单，插件不写记录、不发消息、不改变任务详情。`delivery.enabled=true` 只是允许这条链路，不是“默认给每个任务发文件”。
- **未确认不重发**：`unknown`（回执无法证明）永不重发，`failed`/`gone` 也不自动重试；宁可让人对账，也不重复上传文件。

## 8. 安全

- **AI 角标固定**：发送层在所有助手消息上追加固定标识；模型输出不能移除或伪造它。
- **防回环**：只处理确认来自人的消息；忽略机器人、自己、系统通知和明显的转发/广播；发送后不把回显当成新输入。v0.8.0 的显式目标例外是“目标 id 等于主人 `userId` 的 `dm`”自聊单；**v0.11.1 起全量单聊流（`all-dm`）中被本地判定识别为主人的发送者也作为自聊输入放行（全量群流仍过滤 self；识别不出主人时 all-dm 按普通 DM 进入），助手自己的回复仍会在分类前按 `isEcho` 判回声丢弃。** 详见 [WS22-fix1 报告](test-reports/WS22-fix1.md)。
- **限流**：按会话的每小时上限、最小间隔、目标上限和任务并发上限共同限制；触发限制时记录并停止，而不是排队无限增长。
- **日志脱敏**：默认不记录 token、cookie、手机号、完整消息正文；调试正文必须显式打开，并在审计中提示。凭证永远不进入仓库、设置快照或普通日志。
- **最小权限**：任务使用配置的权限预设，危险预设必须由人显式选择；工作区根目录和可执行路径受白名单约束。成果投递只读任务工作区内的普通文件，`--file` 只传文件名（工作目录设为文件所在目录），清单里的绝对路径与 `..` 越界在解析阶段就被拒绝。
- **正文不进 argv（v0.10.1）**：文本正文（可能含私密对话内容）不再出现在进程 argv 或 Windows `.cmd` 批处理展开中；`buildSendRequest` 把固定 argv 与原文 stdin 作为一次请求返回，`runWithInput` 以 UTF-8 原样写入并关闭 stdin，不 trim、不增删换行。runner 缺 stdin 能力时在 spawn 前 `failed`，不退回 argv。参数仍是数组、无 shell 拼接；文件发送路径不变。真实钉钉送达与服务端渲染未验证。
- **失败关闭**：dws 不可用、授权过期、Schema 变化、未知事件或 Outbox 不一致时停止发送并进入可观察错误态，不做猜测性降级。
- **管理路由只对本机同源开放**：所有 `/whale-chan/*` 请求必须带 `x-whale-chan-request: 1`，服务不发 CORS 允许头、不处理 preflight；v0.10.0 起路由显式声明 `auth: 'anonymous'`，只是把这段既有语义写成契约——宿主侧的 Host/Origin 栅栏仍在 policy 之前，暴露面与 v0.9.0 相同。

## 9. 测试群与真机护栏

真机测试只在 `AI工程师孵化中心` 测试群进行，按 T0–T4 逐级放行：

- **T0**：只读检查 `dws` 版本与 `auth status` 的布尔结果，不订阅、不发送。
- **T1**：在测试群开启事件接收，断网/重启验证游标、去重和恢复，不自动回复。
- **T2**：只发草稿或面板确认后的回复，验证 AI 角标、限流和防回环。
- **T3**：群内 @ 我全链路，从事件接收、分类、回复到回执。
- **T4**：端到端任务，从捕获到面板批准、执行、回传；失败路径必须先行演练。

护栏：只允许测试群目标、默认提及限制、自动回复默认关闭、演练模式默认开启；每次放量前检查目标 ID 和回复上限；出现非测试群消息立即停止通道并保留审计。v0.2.0 的 T0–T4 与工作区复验已完成，验收后测试群目标已停用。

## 10. 版本、PR 与文档同步

- 包版本遵循 SemVer。**当前（2026-12-17）**：v0.12.1（WS23 审核历史目标会话纠正；已合并 `main` `c2ca023`；未打 tag、未发布 npm/GitHub Release）。已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；合并前独立 verifier 在 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 在主检出 `E:\DSHWork\dsh-Whale-chan-Assistant` 于 `main` `c2ca023` 实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**，Duration **41.97s**；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN；代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`；本次仅文档合并坐标回填提交见 `git log`。`main` 最近带 annotated tag 为 0.11.1。当前合约：管理 API **27 条**、设置 **64 字段 / 11 block**、`state.db` **schema v3**、面板 **9 页签**（第 3 个「审核」页）。审核历史只读目标会话 DWS 最近 5 条可读文本，不读本地 `messages`/`outbound`、无本地回退；`outbound.thread_key`/索引/回填仅 schema 兼容、不再是历史读源。批准仍只原样入队、不重跑模型/设置、不撤销已入队发送；服务端批准不因历史不可用拒绝，UI 保留 unavailable 禁用批准提示与驳回。`engines.dsh` 与 `dsh.compatibility` 未改。后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行）；取舍与证据见 [WS23 历史会话纠正设计](pr/WS23-history-conversation-fix.md) 与 [WS23-fix1 测试报告](test-reports/WS23-fix1.md)。
- 包版本遵循 SemVer。**历史快照（v0.12.0，2026-12-16；审核历史口径已被 v0.12.1 替代）**：v0.12.0（WS23 消息审核收件箱）已通过 [PR #3](https://github.com/Yeying-official/dsh-whale-chan/pull/3) 合并到 `main`，merge commit `c05a880`（parents `1d2702b` + `6d972c1`），提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`；已构建/验证（合并后主检出 `pnpm check` exit 0，1424 passed + 3 skipped tests，Duration 47.69s；`git status` 干净）；未打 tag、未发布 npm/GitHub Release。`main` 上最近合并并带 annotated tag 的版本是 `0.11.1`（merge `1d2702b`，tag `v0.11.1`）；v0.11.0 历史合并 `6d7c3f8`、v0.10.1（PR #2，已推送 tag 指向 `a895bf6`）与更早版本记录保留。当前合约：管理 API **27 条**、设置 **64 字段 / 11 block**、`state.db` **schema v3**（v2→v3 单向增量：`outbound.thread_key` 可空列 + `outbound_thread_sent(thread_key,status,sent_at)` + `decisions_status_updated(status,updated_at,id)`，按精确证据回填，旧程序不能打开 v3，升级前备份 `state.db`，回退恢复备份）、面板 **9 页签**（新增第 3 个「审核」页）；`review` 草稿由审核页原样批准进入既有 outbox 或驳回不发送，无第二条发送路径，批准不重查设置、不撤销已入队发送。兼容的 DSH 版本写入 `engines.dsh` 与 `dsh.compatibility.dshReleases`（`^0.2.1-rc.5 || ^0.3.0-rc.1` 未改）；WS23 未新增依赖/设置字段/宿主兼容变更。取舍与证据见 [WS23 设计](pr/WS23-review-inbox.md) 与 [WS23 测试报告](test-reports/WS23.md)。
- 分支使用 `feat/...`，提交遵循 Conventional Commits；PR 模板要求目标、方案、影响面、测试证据、风险和文档同步。
- 任何共享合约变化必须同步：`settings.ts`、`fields.ts`、`api.ts`、`models.ts`、locale、`docs/011-settings-contract.md` 和契约测试。
- 合并前必须有 `pnpm check`、`node scripts/check-pack.mjs` 和干净工作区；合并与安装到 profile 由人工执行，不由实现代理自动完成。
