# DSH助理 · 钉钉助理

> **DSH Assistant · DingTalk Assistant** — a DeepSeek Harness desktop plugin that replies as you, in your own DingTalk account, within a persona you define.
> It watches @-mentions, selected groups and DMs, answers with web research when needed, and turns actionable requests into tasks that you approve in the DSH panel (or that a target's explicitly chosen approval mode decides).
> Status: **v0.11.0（WS22 全部会话监控目标）实现候选，仅在分支 `feat/ws22-all-conversations`（worktree `dsh-b90ea7bd-a7df`，基线 `main` `5ad6e66` + 设计提交 `ea8e08e`/`88b9162`）完成实现、测试、文档与版本号收口；待 lead 独立测试/审核/合并；未合并 `main`、未创建或推送 tag `v0.11.0`、未发布 npm、未创建 GitHub Release**。当前 `main` 上已合并并打 annotated tag 的版本仍是 v0.10.1。WS22 让用户在「目标」页添加/开启/关闭一个「全部会话」逻辑目标（`kind='all'`，固定 id `@all`、`rows` 中至多一条，新行默认 `replyMode='review'`、`mentionOnly=true`、`approvalMode='manual'`）：启用后通道启动两条独立的单键全量订阅（`user_im_message_receive_group_all` 与 `user_im_message_receive_o2o_all`，各一子进程、独立 ready/重试/清理），宿主把两流聚合为一条 `targetId='@all'` 的健康记录；当前账号收到新增消息的任意群聊/单聊都进入既有入站、`message_id` 去重、分类、回复、任务、审批与工作区流水线。消息仍归一化为具体 `group`/`dm`（`targetId='@all'` 只作来源标记），沿用目标策略：无启用的 `at-me`/显式群行时群 @ 与单聊先生成草稿、任务等人批准；**启用的 `at-me` 行**覆盖群 @，禁用的不覆盖而回落显式群行 → `all` 行；`open:<openDingTalkId>` 显式单聊行可在全量单聊先到时精确匹配，裸 `userId` 行在 open-id-only 首条先到时安全回落 `all` 行（第一版已知限制）。分类前早停只在治理行是启用的 `all` 行且未 @ 群消息且 `(all.mentionOnly || reply.requireMentionInGroups)` 时发生（模型前 `defer(not_addressed)`，消息/线程/决策仍落库）；显式群行（含禁用）、`all` 行禁用或删除、已 @ 消息、单聊与普通 `at-me` 不早停。工作区仍按会话惰性创建（`all` 不预建、不可归档；无标题全量群标题 `@全部` 加线程摘要；`all` 行备注不当标题；任务/回复/执行器/HTTP 批准共用目录）；关闭/删除只停订阅、不删历史；第一版**不做开启时间水位**。契约计数不变：设置仍 **64 叶子字段 / 11 block**（`kind` 增允许值与 `replyMode` 条件默认，非新叶子字段）、管理 API 仍 **24 条**、schema 仍 **v2** 无迁移、面板仍 **8 页签**；`engines.dsh`、`dsh.compatibility`、依赖与 `cordis.patch.yml` 未改；旧三类行缺省 `replyMode` 仍 `auto`、`SETTINGS_DEFAULTS` 快照不变；版本号仅在 `package.json`、`PLUGIN_VERSION`、`check-pack` 三处 `0.10.1 → 0.11.0`。**自动化证据（2026-12-16，Windows / Node 24.15.0 / pnpm 11.4.0，仅自动化与 fake `dws`）**：`pnpm typecheck` 通过；`pnpm test` **75 passed + 1 skipped（76 files）/ 1317 passed + 3 skipped**（v0.10.1 基线 74 passed + 1 skipped / 1219 passed + 3 skipped，新增 98 条，含新 `tests/pipeline-all-conversations.spec.ts` 19 条）；设计聚焦 16 spec **421 passed**；`pnpm build` 成功；`pnpm pack:check` 16 artifacts / icon 711 bytes；`pnpm format:check` 全绿；`pnpm docs:settings` 生成 64 字段后 `git diff --exit-code docs/011-settings-contract.md` 零差异。**未验证（不得当成真机结论）**：真实钉钉账号的两条全量流订阅注册、并发订阅权限/限流、真实消息收发、事件真实字段形状、停止、`--ttl` 回放、真实发送与任务执行均未活体验证——两条全量事件键只有本机 `dws 1.0.71` 的离线 `event list --category im`（存在、enabled、`rule_type=all`、无 required params）、`event schema --flatten`（字段集相同；顶层 `type` 区分流）与各自单键 `--dry-run` 证据（[D] 级）；未在运行中的 DSH 桌面端装载/重载本分支 bundle；macOS/Linux 未验证。**回退前先停用/移除 `all` 行**：旧版 strict schema 不识别 `kind='all'`，带着 `all` 回退会把整个 `targets` 块回读为默认 `rows=[]` 并记录 warning（未保存目标块时原库行保留，重新升级可恢复）。见 [WS22 设计](docs/pr/WS22-all-conversations.md)、[WS22 测试报告](docs/test-reports/WS22.md)、[CHANGELOG](CHANGELOG.md) 的 `[0.11.0]` 条目。历史状态：v0.10.1（2026-12-15 已通过 PR #2 合并到 `main`、tag `v0.10.1` 指向 `a895bf6`、未发布 npm；修复 Windows `.cmd` 多行正文截断、文本正文经 stdin 发送；真实多行送达/渲染、真实文件发送与旧版 v1.0.66 的 stdin 支持未验证）；v0.10.0（DSH 0.3.0-rc.1 兼容）；v0.9.0（任务成果交付 manifest）；v0.8.0（自聊单与目标级审批模式）；v0.5.0–v0.7.0 等历史结论与真机范围见下文各节、[CHANGELOG](CHANGELOG.md) 与 [兼容矩阵](docs/compatibility.md)。

DSH助理是运行在 DSH 桌面端里的**个人钉钉助理**：用主人本人的钉钉账号（`dws` 个人授权，不是机器人），按主人写的人设回复 @我、指定群与指定单聊；需要动手的事先变成任务，只有主人在面板里批准后，才会在 DSH 会话中执行，结果再回到原会话。任务成果需要交给别人时，worker 在最终汇报末尾写一份清单，插件在任务成功后把任务工作区里的文件发给指定的人或群。

它不追求“全自动群机器人”，而是把三件事做稳：**少打扰**（提及/私聊/白名单才响应）、**可解释**（每条回复与任务都能追溯到消息、决策和批准记录）、**可停止**（暂停、关自动回复、拒绝任务、卸载插件都是一等操作）。

> 显示名与内部标识是两件事：面板与插件显示 **DSH助理**；**人设默认值为空**，只保留默认标签「鲸鱼酱」，「蓝白鲸鱼女仆」是可选预设模板，可在面板「人设」页一键载入后自行保存。内部包名 `dsh-whale-chan-assistant`、状态目录 `~/.dsh-whale-chan`、API 前缀 `/whale-chan`、panel/session/preset id 与数据库都不随显示名或人设变化。详见 [014 人设默认值与预设](docs/014-persona-defaults.md)。

## 功能

| 能力                                     | 当前实现                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 个人账号事件订阅                         | `dws event consume` 长连接，支持 `@我`、指定群、指定单聊三类目标；目标只用显式 ID，名称不参与订阅                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 全部会话监控（v0.11.0 / WS22，分支候选） | 目标页可添加/开启/关闭/删除一个 `all` 逻辑目标（固定 id `@all`、至多一条、默认 `review`/`manual`/`mentionOnly=true`）；启用后通道起两条独立单键全量订阅（全量群聊 `user_im_message_receive_group_all` + 全量单聊 `user_im_message_receive_o2o_all`，各一子进程、独立 ready/退避/清理），宿主聚合为一条 `@all` 健康记录。所有有新增消息的群聊/单聊进入既有流水线；消息仍为具体 `group`/`dm`，工作区仍按会话惰性创建（`all` 不预建不归档、无标题全量群 `@全部` 加摘要、备注不当标题）。沿用策略：无启用 `at-me`/显式群行覆盖时群 @ 与单聊落草稿；启用的 `at-me` 行覆盖群 @，禁用的不覆盖、回落显式群行→`all`；`open:` 显式单聊精确覆盖，裸 `userId` 行在 open-id-only 全量单聊先到时回落 `all`（已知限制）。只有治理行为启用 `all` 的未 @ 群消息在模型前早停（仍落库）；不做开启时间水位。**仅自动化+fake dws 证据，真实账号订阅/收发/停止/TTL 回放/真实发送与任务执行未活体验证** |
| 人设化回复                               | 默认空人设（仅保留名字「鲸鱼酱」）；可选「蓝白鲸鱼女仆」预设，一键载入后保存；名字、身份、语气、语言、签名、行为规则、背景知识与示例均可编辑；回复长度 1–800 字，人设总长 6000 字符；**正文上限与引用脚注预算分离**（引用另有 600 码点上限，只取舍引用、不动正文），生成失败可**自动重试一次**（`reply.autoRetry`，默认开）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 消息分类                                 | `chat` / `question` / `task` / `ignore` 四类；JSON 严格校验，低置信、超时、非法输出一律降级，不发送                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 联网检索                                 | 只对问题类消息检索，结果数、超时、缓存与引用可配；检索失败按“没有资料”处理，不阻塞回复                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 本地知识库（MCP）                        | 问题类检索**并行**查询主人在「知识库」页配置的本地 MCP 服务器（最多 3 台，0 台即 no-op；HTTP JSON-RPC）；未配置即 no-op，提示词与 v0.6.0 逐字节一致；事实与文档标题进入提示词，文档名**永不**变成 URL 或引用来源；只调一个只读查询工具，响应 ≤512 KiB、每台 1–30 s 超时、整次调用 80% 软预算（慢知识库不丢网页事实），key 不进 `GET knowledge`/日志/错误                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 静默时段 / 限速                          | 默认 22:00–08:00 不自动回复；每会话每小时上限、最小间隔、连续 AI 回复 3 条防环；触发限制落草稿而不是硬拒                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 任务捕获与批准                           | 消息里的待办先进入 `awaiting-approval`；默认只有面板批准才创建 DSH worker 会话，迟到批准、重复批准、取消后复活都会被拒绝；目标行可显式改成自动模式（见下一行）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 目标级审批模式                           | 目标行 `approvalMode`：人工审批（默认）/ 自动批准 / 自动拒绝。自动批准在任务**捕获后立即**批准并派工（与面板批准共用同一条 `launch` 链路与工作区），自动拒绝立即拒绝；自动决定记录 `decided_by=approval-mode`，审计 actor 仍显示 `owner`；模式在捕获时解析，之后改设置不回溯                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 自聊单                                   | 目标为 `dm` 且 id 等于主人自己的 `userId` 时，主人账号发出的消息不再被 self 过滤；群、@我、其它单聊与 `open:` 形态仍过滤。助手自己的回复回到自聊单时在分类前按回声丢弃（每回合一次决策、零分类调用）；需要显式添加该目标行才生效                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 任务执行与回帖                           | 每任务一个 `dsh-whale-chan-worker` 会话；默认落在该会话的共享工作区（`<stateDir>/workspaces/conversation-<digest>`）；成功才把摘要回原会话，失败只写审计                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 任务成果外发                             | 任务说明要求把成果交给指定人/群时，worker 在最终汇报末尾写一份 `whale-delivery` fenced JSON 清单（收件人 + 工作区内相对路径文件）；任务成功且清单有效时，插件先校验文件（真实位于任务工作区内、普通文件、默认单文件 ≤20 MiB、默认 ≤5 个，均可在设置里调整），再经 `dws chat +messages-send --msg-type file` 逐个发送。任务批准即视为对清单的授权；**默认开启，但没有清单的任务零动作**；失败、未确认、文件缺失/越界、收件人无法唯一解析都在任务详情可见且不改变任务状态；`unknown` 永不重发                                                                                                                                                                                                                                                                                                                                                                                      |
| 会话归档与自愈                           | 目标页一键归档该目标工作区的全部会话（确认弹窗、可选停止运行中会话）；当前回复会话被归档后下一条消息换新回复器会话，任务会话被归档或工作区被移除后下一次运行换新 worker 会话并重建记录；v0.4.0 已在 Windows 真机定向验活（归档 → 下一条消息）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 订阅健康与单聊修复                       | 每个目标一条 `dws event consume` 子进程，`GET channel` 与目标页「订阅」列显示 `state`/`restarts`/`lastError`；服务端拒绝按 `retry_after_seconds` 退避、连续 3 次无重试提示即停止重启；单聊改由通讯录按姓名发现，只接受 `userId` 或 `open:<openDingtalkId>`，出站保留 `open:` 前缀走 `--open-dingtalk-id`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 管理 API                                 | 24 条 `/whale-chan/api/*` 冻结路由；同源头校验、分页、稳定错误码、设置 revision 乐观并发                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 八页签面板                               | 概览、会话、任务、目标、人设、知识库、设置、审计；中英双语、深色主题、键盘与读屏可用、移动端单列                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 持久化                                   | SQLite `state.db`（schema v2，13 张表，WAL）；设置历史、审计事件、effect 队列与 outbox 都在本地                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 单实例与健康检查                         | `stateDir/.lock` 锁；第二个实例启动失败；健康检查覆盖目录、数据库、锁、设置、模板、授权、通道、effect、执行器                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Windows 命令解析                         | 自动解析 npm 全局 `dws.cmd`（PATH、`%APPDATA%\npm`、Node 安装目录），也可用 `dws.binaryPath` 显式覆盖                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## 面板

截图来自 WS6 的面板预览（mock 数据），已裁掉测试用的会话名、目标 ID 与消息正文，仅保留界面结构；健康状态以你机器上的实际显示为准。

<p align="center">
  <img src="docs/assets/panel-overview.jpg" alt="概览页：监控状态、待办计数与快捷入口" width="700">
  <br>
  <em>图 1 · 概览：监控开关、待批准/运行中/会话/目标计数与健康检查</em>
</p>

<p align="center">
  <img src="docs/assets/panel-settings.jpg" alt="设置页：监控、静默时段与回复开关" width="920">
  <br>
  <em>图 2 · 设置：按 block 保存，静默时段默认 22:00–08:00，支持跨午夜</em>
</p>

<p align="center">
  <img src="docs/assets/panel-approve.jpg" alt="任务批准弹窗：工作区与备注" width="560">
  <br>
  <em>图 3 · 任务批准：工作区留空时回退到设置中的任务根目录，备注写入批准记录</em>
</p>

<p align="center">
  <img src="docs/assets/panel-persona.jpg" alt="人设页：表单与本地实时预览" width="920">
  <br>
  <em>图 4 · 人设：表单与本地预览，不调用模型；字数、签名与 emoji 规则即时可见</em>
</p>

## 架构

```mermaid
flowchart TB
  subgraph Client["DSH Web 面板"]
    UI["八页签 UI"] --> API["HTTP 客户端"]
  end

  API -->|"24 条 /whale-chan/api 路由"| HTTP["app · HTTP handler"]
  HTTP --> RT["app · Runtime 组合根"]
  RT --> EFF["Effects 持久队列"]
  RT --> PASS["Passes<br/>批准过期 / 授权探测"]
  EFF --> FLOW["回复流水线<br/>classify → research → compose → send"]
  EFF --> TASK["任务流水线<br/>launch → finish → send"]
  EFF --> DELIVER["app · deliver effect<br/>清单校验 / 文件发送"]
  FLOW --> CORE["core · Engine 状态机"]
  TASK --> CORE
  CORE <--> DB[("SQLite state.db<br/>schema v2 · 13 张表<br/>含 KV 投递记录")]
  FLOW --> BRAIN["brain · 人设 / 策略 / 检索"]
  BRAIN --> KB["knowledge · 本地 MCP 客户端<br/>(最多 3 台, 可选)"]
  KB -.-> MCP["本地 MCP 服务器<br/>(HTTP JSON-RPC)"]
  TASK --> EXEC["executor · DSH worker 会话"]
  FLOW --> CH["channel · dws 子进程"]
  TASK --> CH
  DELIVER --> CH
  CH <--> DWS["dws 个人授权"]
  EXEC <--> SESS["DSH 会话"]
  PASS --> CORE
```

- 浏览器只经 HTTP 合约读状态、发命令；面板不导入宿主实现，也不直接发钉钉消息。
- `/whale-chan` 前缀路由由 `src/app/http.ts` 的 `managementRoute()` 构造并显式声明 `auth: 'anonymous'`（DSH 0.3.0 的 `webServer.register` 默认值是 `required`）；三层准入——宿主 Host/Origin 信任栅栏 → policy 只跳过凭据认证 → 插件 `x-whale-chan-request: 1` 守卫——与 v0.9.0 相同，不是新增匿名入口。
- `effects` 是唯一的异步驱动者：分类、检索、生成、发送、任务启动与结果回帖都是持久 effect；任务成功后如果 worker 留了清单，`deliver` 是又一个持久 effect，崩溃后只恢复 `pending` 的 outbox 与未完成的投递。
- `channel` 是唯一启动 `dws` 子进程的层；`executor` 不写领域存储、不直接发消息；任务结果统一走 outbox，成果文件走 `channel.sendFile`（`+messages-send --msg-type file`）。v0.10.1 起文本正文（普通回复与任务结果回帖共用）不再放进 argv：`buildSendRequest` 返回 `{ args, stdin }`，`sendDetailed` 经 `CommandRunner.runWithInput` 把原文写入 stdin，argv 固定含 `--body-stdin --markdown -`；runner 缺该方法时失败关闭、不退回 `run`。
- **全部会话（WS22）**：目标行 `kind='all'`（`@all`）在 `subscriptionSpecs` 中展开为两条物理单键订阅规格，由 `ChannelSupervisor` 各起一个 `DwsProcess`（独立 ready、退避、服务端拒绝计数、sink promise 链与 best-effort `event stop` 清理）；`health()` 按逻辑目标聚合为一条 `TargetHealth`。消息仍由 `normalizeEvent` 归为具体 `group`/`dm`（raw `type`/supervisor 流上下文识别全量流，冲突或未知为 malformed），`toBrainMessage` 仅把 `sourceTargetId`/`senderOpenDingTalkId` 交给策略查找（不进提示词/日志）。`targetLookupOf` + `findTargetRow` 是回复闸门、任务 `approvalMode` 与 `earlyGateForGroup` 的唯一选行来源：启用的 `at-me` 行覆盖群 @，禁用的不覆盖；显式群/单聊行优先于 `all`；治理行是启用的 `all` 且未 @ 群消息且要求 @ 时 `effects-chat` 在模型前 `defer(not_addressed)`（消息/线程/决策已落库）。工作区仍按具体 `threadKey` 惰性建目录：`targetThreadKey(all)=undefined`、`taskWorkspace` 忽略 `all` 行备注、无标题全量群线程标题 `@全部` 且工作区标题追加线程摘要；`all` 不预建、归档被 `per_conversation_workspace` 拒绝。详见 [007 架构](docs/007-architecture.md) §6.12 与 [002 授权与回复策略](docs/002-authorization.md) §11。
- `knowledge` 只是 `brain` 检索出口的一个实现：它把网页与本地 MCP 的结果合并，未配置时对主流程零影响；它不写库、不建会话、不发消息。
- 目标行的 `approvalMode` 只决定“任务捕获后怎么裁决”：`decide` 是又一个持久 effect，自动批准仍先写 Approval 再走与面板批准相同的 `launch`，没有第二条执行入口；自动模式默认关闭。面板仍是 8 个页签、管理 API 仍 24 条、设置 **64 字段 / 11 block**。
- 任务成果投递不新增表与路由：每个 (任务, 收件人, 文件) 的尝试记录与整次投递摘要存在 `state.db` 的 KV 表（`delivery.item:*` / `delivery.task:*`），`GET tasks/:id` 多了只读的 `delivery` 字段；任务状态机不变，投递失败只单独记为 failed。详细依赖方向、表结构与 effect 语义见 [007 架构](docs/007-architecture.md) §6.11。

## 系统要求

| 组件        | 要求                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DSH Desktop | `0.2.1-rc.5` 或 `0.3.0-rc.1`（`engines.dsh` 同时声明；其它版本未验证，见 [兼容矩阵](docs/compatibility.md) §2）                                                                                                                                                                                                                                                                                                                        |
| Node.js     | 24（桌面端 `0.3.0-rc.1` 自带 24.22.3；`engines` 允许 `^22.19.0 \|\| >=24.0.0`，但 22.x 未实测）                                                                                                                                                                                                                                                                                                                                        |
| `dws`       | `1.0.66` 为历史真机基线；v0.10.1 的非发送 dry-run 在 `1.0.71`（`.exe`）与 `1.0.72`（npm shim）上完成。**WS22 的两条全量事件键（`user_im_message_receive_group_all` / `user_im_message_receive_o2o_all`）只有 `1.0.71` 的离线 catalog/schema/各自单键 dry-run 证据，真实账号订阅/收发/停止/TTL 回放未验证**。已完成 `dws auth login` 的**个人授权**；机器人账号不适用；其它版本未验证，见 [兼容矩阵](docs/compatibility.md) §3 与 §5.12 |
| 操作系统    | Windows 10/11（已实测）；macOS / Linux 未验证，见 [兼容矩阵](docs/compatibility.md)                                                                                                                                                                                                                                                                                                                                                    |
| 模型        | DSH 宿主默认模型，或在「设置 → 模型」中为回复器/执行器分别指定 provider、model 与 effort                                                                                                                                                                                                                                                                                                                                               |
| 磁盘        | 状态目录默认 `~/.dsh-whale-chan`；SQLite 数据库、会话工作区（`workspaces/`）与按需的任务目录都在本机                                                                                                                                                                                                                                                                                                                                   |

## 安装

本插件是 DSH 的 Cordis bundle，`private: true`，**不发布到 npm**。本机已验证的安装形态是：`desktop` profile 里的一条 `link:` 依赖指向本仓库，安装后重启 DSH，侧栏出现「DSH助理」。

### 1. 准备

```bash
pnpm install --frozen-lockfile
pnpm check          # typecheck + 全部测试 + build
pnpm build          # 生成 lib/index.js 与 lib/client.js
```

如果只安装、不改代码，`pnpm install --frozen-lockfile && pnpm build` 即可；`pnpm check` 用于确认本地环境能复现门禁。

### 2. 在 DSH 桌面端安装本地 bundle

1. 启动 DSH Desktop `0.2.1-rc.5` 或 `0.3.0-rc.1`，确认侧栏出现「插件」。
2. 打开「插件」→「添加插件」；选择「安装第三方插件」（不同版本可能直接打开输入框）。
3. 在「包名或地址」中填入**本仓库的绝对路径**，例如 `E:\DSHWork\dsh-Whale-chan-Assistant`。安装器支持 npm 包、Git 仓库和本地目录；本地目录会以 `link:` 依赖写入 profile。
4. 点击安装，等待完成。界面提示「请重启 DSH」时重启桌面端。
5. 重启后侧栏出现「DSH助理」，打开面板应看到「已连接」与版本 `0.11.0`（仅本 WS22 分支构建；`main` 上已合并并打 tag 的版本仍是 v0.10.1 @ `a895bf6`；历史见 [CHANGELOG](CHANGELOG.md)）。

> 桌面端的 `desktop` profile 由桌面端保留，命令行 `dsh plugin --profile desktop ...` 不用于管理它；请使用上面的 GUI 入口。自建 profile 可以用 `dsh plugin --profile <name> add <本地路径>`，该命令由 DSH CLI 转发给 profile 内的 pnpm。

### 3. 开发模式

安装的是本地目录（`link:`）时，修改代码后执行 `pnpm build`，再重启 DSH 或重新加载 bundle。宿主包与客户端包都在 `lib/`；`src/` 不会被打包，也不会被安装。

### 4. 验证

- 侧栏「DSH助理」面板能打开，概览显示版本 `0.11.0`（仅本 WS22 分支构建；未合并/未打 tag）与状态目录。
- `GET /whale-chan/api/state` 返回 200；管理请求必须带 `x-whale-chan-request: 1`。管理 API 仍为 **24 条**（v0.11.0 / v0.10.1 / v0.10.0 均不新增路由；v0.7.0 的三条知识库路由仍在）。WS22 的验证清单另加：目标页类型下拉出现「全部会话」、点「添加全部会话」出现只读 `@all` 行（默认 `review`/`manual`/启用/仅 @ 开）、校验返回两条全量流结果；已运行的实例需重新构建并重载本分支 bundle 才会报告 `0.11.0`（本轮未做真机重载）。管理路由在 DSH 0.3.0 上显式声明 `auth: 'anonymous'`，宿主的 Host/Origin 信任栅栏与插件的 `x-whale-chan-request: 1` 同源守卫都与 v0.9.0 相同。
- 设置页出现**「任务成果投递」**block（`delivery`）：总开关默认开，接收人/文件上限各 1–10（默认 5），单文件上限 1 MiB–100 MiB（默认 20 MiB）；保存后 `GET /whale-chan/api/settings` 的 `delivery` 块与界面一致。
- 任务详情在结果卡片下方出现**投递区块**（有投递记录时）：状态徽标（已完成/已跳过/失败）、计数、收件人、工作区相对路径文件与逐项结果；没有清单的任务详情**没有这个区块**，行为与 v0.8.0 一致（零动作）。
- `GET /whale-chan/api/targets` 的每一行带 `approvalMode`（默认 `manual`）；「目标」页出现「审批模式」列，切到自动批准/自动拒绝时下方有对应警示。
- 概览的健康检查里 `stateDir`、`database`、`lock`、`settings`、`prompts` 为正常；`channel` 在未配置目标时为 idle，这是正常状态。
- 「目标」页的「工作区」区块能显示：已启用的群/单聊给出具体目录（「已创建」，可复制路径），`@我`/`open:` 单聊显示「按会话创建」。该区块只读，路径与 `GET /whale-chan/api/targets` 的 `workspace.path` 一致；`ready` 行右侧还有「归档会话」按钮，点开先确认、再归档。
- 同一页的目标表右侧有只读「订阅」列：每行显示订阅状态（就绪/启动中/已停止/失败/残留）、重启次数与失败原因。它来自 `GET /whale-chan/api/channel`，该路由不可用时只显示「订阅状态不可用」，不影响编辑与保存。
- 自聊单（可选）：在「目标」页添加 `dm` 行并把 id 填成主人自己的 `userId`，用本人账号给这个单聊发一条消息，应收到回复；助手自己的回复回到会话后只留下 `defer(reason=echo)` 的决策、不会触发分类。`open:` 形态的自聊目标不享受例外。该链路**未在真实账号上验收**，见 [WS18 验收报告](docs/test-reports/WS18.md)。
- 归档验活（可选，确认目标后有测试群时）：对一个 `ready` 目标点「归档会话」→ 确认；结果应显示已归档/原本已归档计数与「下一条钉钉消息将使用新会话」。随后在群里发一条普通聊天消息，确认回复出现在**新**会话里、旧会话仍在 DSH 中可查。完整链路见 [WS14 真机验活报告](docs/test-reports/WS14-live.md)。
- 知识库验活（可选，本机有 MCP 知识库时）：在「知识库」页添加并保存一台服务器 →「测试连接」应显示延迟与「已找到查询工具」→「检索测试」应返回事实/文档，且 key 不会出现在结果或日志里。实测证据（真实 OntoRAG，2026-11-30）见 [WS17 验收报告](docs/test-reports/WS17.md)；该验活走的是检索与 HTTP 路径，**没有**在运行中的 DSH 桌面端里复核页签本身。

## 首次配置

按顺序做，前一步不通过就不要进入下一步。

1. **确认 `dws` 与授权**

   ```bash
   dws --version
   dws auth status --format json
   dws auth login        # 仅在未登录或 token 失效时执行
   ```

   历史真机基线为 `1.0.66`；v0.10.1 的真实非发送 dry-run 在 `1.0.71`（`.exe`）与 `1.0.72`（npm shim）上完成（未真实发送；旧版 `1.0.66` 是否支持 `--body-stdin` 未知）。不要把 `auth status` 原始输出贴进 issue：其中可能包含账号标识。插件只保留版本、授权布尔与过期时间。

2. **发现并保存目标**

   打开「目标」→ 选择类型（群聊 / 单聊 / @我）→ 输入关键词 →「搜索」→ 从候选里加入草稿 → 保存；要监控所有有新消息的会话，点下方「添加全部会话」后保存（见 [使用 → 全部会话](#全部会话v0110--ws22)）。名称只用于展示，不参与订阅与发送；三类发现目标与 `all` 的 ID 形态不同：
   - **群聊（`group`）**：填 `openConversationId`（发现结果直接给出）。
   - **单聊（`dm`）**：填对端 `userId`，或 `open:<openDingtalkId>`（带 `open:` 前缀才会走 `--open-dingtalk-id`）。会话 ID（`cid…=`）指向聊天而不是人，服务端会拒绝订阅，插件现在直接在本地判 `invalid-target`；单聊请用「搜索」+ **联系人姓名**重新发现，`chat +chat-list --types p2p` 不再是单聊来源。
   - **@我（`at-me`）**：全局订阅，行里的 `id` 只是消息标记，不参与订阅参数。
   - **全部会话（`all`）**：不通过发现添加；点「添加全部会话」→ 保存。`id` 只读固定为 `@all`（来源标记，不参与订阅参数），每份设置至多一条；新行默认 `replyMode=review`、`approvalMode=manual`、`mentionOnly=true`、`enabled=true`。

   `mentionOnly`（「仅 @」）在**群聊**与 `all` 行可编辑：群消息在目标行 `mentionOnly` 或全局「群聊必须 @」任一为真时要求已 @ 助理，否则不回复（`all` 行只约束全量群聊流）；`@我` 与单聊本来就算已定向，开关对它们无效（面板会禁用并提示）。首次建议只加一个测试群或自己的单聊。保存后，启用的群/普通单聊会立刻创建会话工作区并显示在下方只读的「工作区」区块；`@我` 与 `open:` 单聊显示「按会话创建」，在收到首条消息时创建。

3. **填写人设**

   打开「人设」，至少填名字、身份、语气与回复规则；右侧预览在本地生成，不调用模型。不想从零写可以点「载入预设：蓝白鲸鱼女仆」填入整套二创模板（只改草稿、不会自动保存），或点「恢复默认（空人设）」清空。保存后用一次 @我 或单聊验证语气与字数。预设、来源与非官方声明见 [014 人设默认值与预设](docs/014-persona-defaults.md)。

4. **确认设置**

   「设置」按 block 保存：
   - 监控：启用消息监控；轮询间隔默认 45 秒。
   - 静默时段：默认启用 22:00–08:00，`replyDuringQuiet=false`。
   - 回复：`autoReply`、群聊是否必须 @、允许/屏蔽发送者、每小时上限与最小间隔、`autoRetry`（失败时自动重试一次，默认开）。
   - 模型：回复器与执行器可分别指定 provider/model/effort；留空使用宿主默认。
   - 任务：批准有效期、并发上限、超时与默认工作区根目录。
   - 任务成果投递：总开关（默认开）、每次最多接收人/文件数与单文件字节上限（默认 20 MiB）。默认开启不等于会发送：只有任务说明要求外发、且 worker 输出了清单才会投递。
   - 高级：首次联调可打开 `dryRun`，此时发送只返回 `skipped`，不真正发出。

5. **（可选）接入本地知识库**

   如果本机有 MCP 知识库（例如 OntoRAG，端点形如 `http://127.0.0.1:51154/mcp`），打开「知识库」页：启用总开关 →「添加服务器」→ 填 **MCP 地址**、**认证方式/认证头**（OntoRAG 用 `header` + `X-API-Key`）与 **API Key**、**查询工具**（如 `query_knowledge`）与查询参数名（如 `query`），可选附加参数（如 `{"mode":"mix"}`）→ 保存 →「测试连接」→ 用「检索测试」验证一次。最多 3 台；**不配置就是 no-op**，不影响回复行为。字段、降级与排障见 [015 本地知识库 MCP](docs/015-knowledge-mcp.md) 与 [013 安全基线](docs/013-security.md) §12。

6. **确认健康**

   回到「概览」看健康检查：`dws` 可用且已授权、`stateDir` 可写、数据库 schema v2、模板已加载、通道 `idle`（未配置目标）或 `ready`。健康徽标为「降级」时先看 `checks[].detail`，不要直接改数据库。知识库没有独立健康检查项；它的可用性在「知识库」页里由状态徽标与「测试连接」体现。

## 使用

### 自动回复

- **@我**：启用 `@我` 目标后，群里直接 @ 主人会触发；`at-me` 事件键本身保证 `addressed`。
- **指定群**：订阅群内全部消息，是否回复由「仅 @」、发送者名单、广播过滤与回复模式共同决定。目标行「仅 @」与全局「群聊必须 @」是**或**关系：任一为真就只回 @ 助理的消息。
- **指定单聊**：按对端 `userId`（或 `open:<openDingtalkId>`）订阅；单聊默认视为已对主人说话，`mentionOnly` 不参与判断。
- 同一个群同时被 `@我` 与群目标订阅时，普通消息按群目标行策略、@ 消息按 `@我` 行策略，互不覆盖。
- 回复是否自动发出由策略决定：`auto` 直接进入 outbox；`review` 只生成草稿；`off` 不生成。静默时段、限速、防环都会把 `auto` 降为 `review`。
- v1 的 `review` 草稿**没有面板发送入口**：面板只读，不会显示草稿内容；需要回复时请在钉钉里手动处理。这是当前版本已知限制，不是配置错误。

### 全部会话（v0.11.0 / WS22）

- **在哪开启/关闭**：打开「目标」→ 点击行编辑器下方的「添加全部会话」→ 保存。新行类型为 `all`、ID 只读固定为 `@all`（只是来源标记，不参与订阅参数）、默认回复模式 `review`、审批模式 `manual`、「仅 @」开、启用开；`rows` 中至多一条 `all`（已有后按钮禁用，服务端也拒绝重复）。把任意行的类型下拉切到 `all` 会立即把该行 ID 设为 `@all` 并回落安全默认 `mentionOnly=true` / `replyMode='review'` / `approvalMode='manual'`（保留描述备注与启用状态）；从 `all` 切回其它类型会清空 `@all`，需重新填写真实 ID。关闭/删除 `all` 行只停止两条订阅，**不删除**历史消息、会话、任务、审批、草稿、工作区目录或 DSH 注册表；需要保留目标行时把「启用」关掉即可。
- **它实际做什么**：启用后通道为个人授权账号启动两条独立的单键全量订阅（全量群聊 `user_im_message_receive_group_all` 与全量单聊 `user_im_message_receive_o2o_all`，各一子进程、独立 ready/进入退避/清理），`GET channel`/目标页「订阅」列仍把两流聚合为一行 `@all` 徽标（不显示逐流明细）。任意群聊/单聊只要有新增消息都进入既有入站、`message_id` 去重、分类、回复、任务、审批与工作区流水线；消息仍归一化为具体 `group`/`dm`（整个线程与会话仍是 `group:<cid>` / `dm:<对端>`），不会出现“all 线程”。目标页仍只有全局目标行，会话列表仍只来自真实收到的消息（不做通讯录发现/自动关注，不反查真实姓名/群名/部门）。
- **沿用目标策略与安全边界**：新 `all` 行默认**群只 @、单聊与未配置会话先进草稿**（`review`），任务默认**人工批准**（`manual`）。因为一个 `all` 行只有一个 `replyMode`，无启用的 `at-me`/显式群行覆盖时，群 @ 与单聊都会生成待人工发送的草稿；要自动回复请把该行显式改成 `auto`，或保留一条启用的 `at-me` 行。**群 @ 的覆盖只看启用的 `at-me` 行**：全量启用且有启用的 `at-me` 行时，所有来源的群 @ 消息（不论来自全量群流还是显式群流）都取该 `at-me` 行；禁用的 `at-me` 行不覆盖，回落到该会话的显式 `group` 行，再回落到 `all` 行。显式群/单聊行始终优先于 `all` 行；`open:<openDingTalkId>` 写法的显式 `dm` 行可在全量单聊先到时精确命中；若显式行写的是裸 `userId` 而该会话首条消息只经全量单聊流先到，事件里只有 open id，无法证明身份，按未配置会话回落 `all` 行策略（默认 `review` 草稿）——需要稳定覆盖请把显式单聊行写成 `open:<openDingTalkId>`。本地仍保留自消息过滤（全量流**不**继承自聊 `dm` 例外，需自聊请显式添加自聊 `dm` 行）、`@所有人` 广播丢弃、发送者名单、限流、防环、AI 角标、`unknown` 不重发与审批门：全量只扩大“哪些会话能被看到”，不是发送或执行权限。**但本地自消息过滤依赖 `ownerUserId` 与事件发送者标识等值或 `ownerNick` 昵称兜底，发送者名单只按通道交付的 `senderId` 精确匹配——两者都有下面说明的命名空间边界，启用前必须用真实账号核对。**
- **发送者名单的命名空间边界（SF-1，已知限制，本 PR 不改匹配语义）**：`reply.blockedSenders` / `reply.allowedSenders` 两张名单都是「设置 → 回复 → 允许/屏蔽的发送者」里的纯字符串列表（面板只是「添加一条」输入原始值，不做选人解析，也不把通讯录 userId 转成 open id）。闸门只把名单条目与**通道交付的 `senderId`** 去首尾空白后全等比较；当事件只有 `sender_open_dingtalk_id` 而没有 staff id 时，`senderId` 就是该 open id（全量群/单聊 flat 事件正是这种形状，既有 flatten 群/单聊流亦然）。因此：**按通讯录 `userId` 填写的条目不会命中这类发送者——`blockedSenders` 不会屏蔽它（仍可能按其它规则回复），`allowedSenders` 则会 fail-closed 拒绝（`sender_not_allowed`，不会放行）**。若要为全量流配置名单，需要填写通道交付的 open id（即事件/调试摘要里的 `sender_open_dingtalk_id`）；目前面板没有联系人选择器或 open id 发现/映射工具，只能手工把该 open id 填进名单列表，真实 dws 事件中它是否稳定可用、auth 返回的身份别名与该 open id 的对应关系都必须先活体验证。本 PR 只补测试固定现状与文档，未扩大或改变 `gateReply` 的匹配。
- **自消息过滤依赖身份等值或昵称兜底（SF-2，未活体验证前不要当作保证）**：本地 `normalizeEvent` 的 self 判定有两条：`ownerUserId === 事件 senderId`（或等于 `sender_open_dingtalk_id`），或 `ownerNick` 与事件 `sender` 昵称严格相等。`ownerUserId` 来自 `probeAuth()` 的 `user_id`/`staff_id`/open id 等别名中的首个可用值，而全量事件只有 `sender_open_dingtalk_id` 与 `sender` 昵称；**若真实 auth 返回的是 staff id、事件里是另一个 open id，按 id 不命中，只能靠昵称严格相等的兜底**（昵称缺失/不同则不过滤）。因此在启用 `all` 前必须用真实账号验证 auth status 的 `userId`/`user_name` 与全量事件 `sender_open_dingtalk_id`/`sender` 的对应关系，并实际确认主人自己发出的群/单聊消息被 self 过滤（id 等值或昵称兜底命中）。dws skill 文档称当前用户自发消息会做 self-loop 过滤，但**本插件未真机验证该上游保证**，仍保留本地 self 过滤作为第二道；在验证完成前不要把“全量流保证过滤主人自己的消息”当作已证实。合成测试只固定这两种判定路径：不同命名空间且无匹配 `ownerNick` 时不按 id 过滤，匹配 `ownerNick` 时才按昵称过滤。

- **模型前早停（省分类调用）**：只有治理行是**启用的 `all` 行**、消息是未 @ 的群消息、且 `(all.mentionOnly || reply.requireMentionInGroups)` 为真时，宿主在调用模型前把它记为 `deferred / not_addressed`（消息、线程与决策仍已落库，无任务、无草稿、零分类调用）；`replyMode='off'`、`approvalMode`、发送者名单都不影响这一步的判定，仍留待分类后的回复闸门处理（因此保留进分类的路径——群 @、显式群行治理、`all` 行禁用、或 `all` 启用的 `mentionOnly=false` 且全局也关——仍可能花分类调用并捕获待批准任务，默认 `manual` 不会自动执行）。治理行是显式 `group` 行（含禁用/`off`）、`all` 行被禁用或已删除时**不早停**，仍按既有分类/任务捕获/闸门语义：禁用或 `off` 的治理行由闸门报 `target_disabled`/`target_off`，任务按该行 `approvalMode`（默认 `manual`）等待人工批准。
- **工作区仍按会话**：同一个会话（无论是全量流、`at-me` 还是显式群/单聊行带来）共享 `<root>/conversation-<digest>` 一个目录——回复器、该会话的所有任务、HTTP 批准后的执行与任务成果投递都在这里；不同会话路径不同。`@我`、`all` 与 `open:` 单聊是全局订阅，不在启动时预建目录，首条消息到达时按具体线程惰性创建；`all` 行不预建聚合目录、不可归档（`per_conversation_workspace`），因此目标页的工作区区块对它显示「按会话创建」且没有归档按钮。两个无标题全量群在线程里都显示通用占位 `@全部`，DSH 工作区标题是 `钉钉 · @全部 · <8 位线程摘要>`（按 `threadKey` 区分，路径与标题都不使用 `all` 行的备注 `label`；后续收到真实标题时显示标题）；任务工作区解析遇到 `all` 行也忽略其备注而用线程标题。旧的三类目标工作区/标题规则不变。
- **默认与校验**：`replyMode` 缺省值只有 `all` 行是 `review`，旧三类行仍 `auto`；`all` 行其余默认同旧（`mentionOnly=true`、`approvalMode='manual'`、`enabled=true`）。点「校验」会向 dws 跑两条 `--dry-run`（`group_all` / `o2o_all`），两条都成功才有效，失败原因带 `group_all:` 或 `o2o_all:` 前缀（仍可能有服务端注册失败未被 `--dry-run` 发现）。发现 API `POST targets/discover` 传 `kind:'all'` 返回空候选（与 `@我` 一致）；面板的发现入口仍只有群聊/单聊/@我。
- **TTL / 不做开启时间水位（第一版已知限制）**：关闭只停订阅，不保留“上次开启时间”，也不按 `receivedAt > enabledAt` 过滤；`--ttl` 仍取 `dws.eventTtlHours`（默认 24，范围 1–720）。关闭期间到重新开启前、仍在 TTL 窗口内且插件从未记录过的新消息，重新开启后可能被补收并处理（受当前策略约束：未 @ 群消息在启用的 `all` 下不入模型、单聊默认 `review` 草稿、任务默认人工批准）。`message_id` 去重防止已记录消息重复生成 decision。首次/重新开启前请先确认 `dryRun`、`replyMode`、`approvalMode` 与测试目标，避免把补收误当实时新消息；要严格只处理开启之后需后续独立契约。
- **证据与限制（请与上面的行为一起阅读）**：两条全量事件键只有本机 `dws 1.0.71` 的离线 `event list --category im`（存在、enabled、`rule_type=all`、无 required params）、`event schema --flatten`（字段集相同；顶层 `type` 用于区分流；无 `sender_staff_id`/`conversationType`/标题）与各自单键 `--dry-run` 证据（[D] 级）。**真实账号的订阅注册、两条并发订阅的权限/限流、真实群/单聊消息收发、停止、`--ttl` 断线回放、真实字段形状、真实发送与任务执行都未活体验证**；自动化测试只证明 fake `dws` 与本地逻辑；新目标行也尚未在运行中的 DSH 桌面端人工点验。`review` 草稿仍没有面板发送入口（既有 v1 限制）；对外健康只有一条聚合记录（逐流排障看 `lastError` 的 `group_all:`/`o2o_all:` 前缀与 supervisor 日志的流名/event key）。回退到 ≤0.10.1 前先停用/移除 `all` 行（旧 strict schema 不识别 `kind='all'`，会把整个 `targets` 块回读为默认 `rows=[]` 并记 warning；不保存目标块时原始库行保留、重新升级可恢复）。

### 任务

1. 分类器把消息判为 `task` 后，任务进入「任务」页的「待批准」，并生成一条有有效期的 Approval。
2. 打开任务详情 →「批准」；可填工作区（必须是绝对路径）与备注。**留空时使用该任务所属会话的共享工作区**（默认根 `<stateDir>/workspaces/conversation-<digest>`）；填了绝对目录则按填写的执行，这是人工例外。
3. 批准后 DSH 创建 `whale-task-<taskId>-<后缀>` 会话，按 `tasks.permissionPreset`（默认 `workspace-write`）运行；任务消息只投递一次。
4. 成功时把摘要回到原会话；失败、超时、取消只写审计通知，不发钉钉消息。`failed` 任务可以重试（新派工、新会话）；`cancelled` 不会自动重试。
5. 拒绝、取消、过期都是终态；迟到的批准无效。

### 任务成果外发（v0.9.0）

- **触发条件**：只有任务说明明确要求“把成果交给某个人或某个群”时，worker 才在最终汇报的**最后**写一份清单；任务没有要求时完全不写，插件零动作。默认 `delivery.enabled=true` 只是允许这条链路，不是“每个任务都发文件”。
- **清单格式**：一个语言标记为 `whale-delivery` 的 fenced JSON 代码块，例如：

  ````text
  ```whale-delivery
  {"recipients":[{"kind":"user","name":"张三"},{"kind":"group","name":"项目群"}],"files":["report.md"]}
  ```
  ````

  `recipients` 的 `kind` 只能是 `user` 或 `group`；任务原文给了标识就照抄 `userId`/`openDingTalkId`/`conversationId`，只知道名字时写 `name`（只有**唯一精确匹配**才发送）。`files` 必须是任务工作区内的相对路径；绝对路径、盘符、`..` 越界与超长路径会被拒绝。

- **授权与发送**：任务批准即视为对清单收件人与文件的授权，不再二次确认。任务成功后插件先逐个校验文件（`realpath` 必须在任务工作区内、普通文件、数量与单文件大小不超上限），全部通过后才经 `dws chat +messages-send --msg-type file` 一个文件一条消息地发送；`--file` 只传文件名，工作目录设为文件所在目录，绝对路径不出现在命令行与日志里。插件在把汇报展示给发起人之前移除清单块，所以群回复里不会有这段 JSON。
- **失败可见、任务不变**：投递失败、结果未确认、文件缺失/越界、收件人无法唯一解析，都会在任务详情的投递区块里逐项显示原因，**任务本身仍是 `succeeded`**；投递是独立的一次运行（`done` / `skipped` / `failed`）。`unknown` 永不重发，`failed`/`gone` 也不自动重发。
- **没有清单就什么都不做**：不写投递记录、不发消息、不改任务详情；这是默认路径。
- **限制**：`delivery.enabled=false` 时整次投递记为 `skipped`（原因 `delivery_disabled`）；`dryRun` 下文件发送返回 `skipped`，不算失败；文件发送单条超时 180 秒；一个任务的投递记录没有 TTL。**本版只有单元/集成测试与 fake `dws` 夹具证据，真实 `dws` 文件发送未验证**，见 [WS19 验收报告](docs/test-reports/WS19.md)。

### 工作区（v0.2.0）

- **一个会话一个目录**：每个钉钉群或普通单聊在 `<root>/conversation-<sha256(threadKey) 前 16 位>` 拥有独立目录，该会话的回复器会话与它派生的每个任务会话**共用**这个目录。任务写下的文件，后续回复可以直接读到；不同会话即使标题相同也互不干扰。
- **根目录**：「设置 → 任务 → 工作区根目录」（`tasks.workspaceRoot`）现在是**回复与任务共用的根**，留空使用 `<stateDir>/workspaces`。写成相对路径会被忽略并记录 warning，回退到默认根。
- **目录名不含标题**：目录名只由会话键的摘要决定，标题、群名或会话 id 都不会成为路径段，避免 Windows 保留名、分隔符与超长名。
- **启用即预建**：启用的群与普通单聊在启动或保存目标后就会创建目录并写入 DSH 工作区列表（标题 `钉钉 · <目标名>`）；`@我` 是全局订阅、`open:` 单聊只有发送用 id、`all`（全部会话）覆盖所有会话，它们在**首条消息时**按具体线程惰性创建（`all` 不预建聚合目录）。
- **旧数据不迁移**：升级到 v0.2.0 后，旧会话、旧 `<stateDir>/workspace`（回复器共用目录）与 `tasks/<taskId>` 原样保留；新消息使用新会话与新目录，旧历史仍可在 DSH 中打开。回复器会话布局升到 v2，升级后第一次回复会新建会话，旧会话不被删除。
- **显式目录仍是人工例外**：批准弹窗里填写的绝对目录优先于会话工作区；插件不会改名该会话，也不会把目录搬走。

### 会话归档与自愈（v0.4.0）

- **入口**：「目标」→「工作区」表格的「操作」列 →「归档会话」。只有 `ready`（有单一工作区）的目标有按钮；`@我`、`all`（全部会话）与 `open:` 单聊按会话创建，没有单一工作区，不显示入口（对 `all` 的归档请求被宿主以 `per_conversation_workspace` 拒绝）。
- **一次归档一个工作区的全部会话**：候选是该工作区在 DSH registry 里的会话、会话头 `cwd` 指向该目录的会话，以及当前回复器；结果如实分为「已归档 / 原本已归档 / 运行中未归档 / 未找到 / 失败」，运行中会话会列出它正在做什么。默认不打断运行中的工作；勾选「同时停止正在运行的会话」才会取消它们（任务可能因此失败）。
- **只隐藏，不删除**：不删目录、不删文件、不删会话日志，也不提供 unarchive。归档后旧会话仍可在 DSH 里查看；**成功归档了当前回复会话后，下一条钉钉消息会用新会话**，而被拒绝归档的运行中会话（默认 `stopActivity=false`）仍会继续使用；在 DSH 手动 unarchive 旧会话不会恢复回复上下文。
- **工作区被移除后自动重建**：在 DSH 里删掉该目标的工作区记录（甚至目录）后，下一条消息或下一次任务会重新 `mkdir` 并重建记录；仍在的旧会话会尽量附着，附着失败就换新会话，功能不中断。已有记录**绝不改名**。
- **审计可查**：每次归档写一条 `workspace.sessions-archived`（`actor=owner`），在「审计」页可见；归档动作没有回滚命令，需要保留历史时请先备份状态目录。
- **边界**：归档并集包含主人在该目录手动创建的会话，也包含别目标显式批准到本目录的任务会话；单个会话候选超过 500 时只处理有序前缀，面板会提示本次只处理了一批。
- **真机验活（2026-11-04）**：v0.4.0 在 Windows 真机上做了**定向**验活——面板归档 3 个会话（3 已归档 / 2 原本已归档 / 0 运行中未归档 / 0 未找到 / 0 失败），generation 1→2，下一条群聊消息创建新会话 g2 并在 13:50:21 正常回复；旧会话目录保留。只覆盖“归档 → 下一条消息”这一条链路：`stopActivity=true`、任务 worker 归档、DSH 手动移除工作区、单聊、多目标与 symlink 未真机覆盖，完整 T3/T4 未重跑，见 [WS14 真机验活报告](docs/test-reports/WS14-live.md)。

### 会话与审计

「会话」是只读视图：列表 → 详情 → 用 `before` 游标加载更早消息；不提供回复、已读或草稿操作。「审计」按时间倒序显示领域事件与操作，任务失败、投递 `unknown` 等通知也只在这里可见。

## 安全与隐私

- **以主人身份发送**：插件使用 `dws` 的个人授权，发出的消息在对方看来来自主人本人，不是机器人。它因此拥有主人账号的发消息能力——**请只在受控群与明确目标中使用**，不要把 `@我` 目标随意指向大群。
- **固定 AI 角标**：发送命令始终带 `--ai-tag`，由代码追加，模型无法移除或伪造。
- **幂等键**：每条 Outbound 有唯一 `idempotencyKey`；同一键最多产生一条钉钉消息。
- **unknown 不重发**：退出码 0 但没有明确回执、超时或无法分类时记为 `unknown`，这是终态，不自动重发，需主人核对。
- **日志脱敏**：默认日志不含消息正文、token、账号 id、clientSecret 或完整原始 payload；调试模式也只输出字段名与白名单字段的截断值。
- **单人批准**：任务执行必须由主人在面板批准；批准门在领域与执行器两侧各检查一次，没有批准就不会创建会话。
- **成果投递限制在任务工作区内**：清单里的文件必须是任务工作区内的普通文件（对解析后的真实路径做 `realpath` 校验，符号链接不能把文件带出工作区），数量与单文件大小受设置上限约束；任一文件不存在或越界就整次拒绝，不做部分发送。
- **批准即授权，但只授权清单**：任务批准同时授权清单中的收件人与文件；清单由 worker 根据任务原文生成，主人在批准时应核对任务说明。投递不绕过批准门、不扩大工作区、不读取工作区外的文件；审计只记录收件人标签、工作区相对文件名与稳定原因，不含绝对路径。
- **投递未确认不重发**：`unknown`（回执无法证明是否送达）永不重发，`failed`/`gone` 也不自动重试；投递失败不改变任务状态，避免“任务成功却被投递拖成失败”。
- **工作区共享但按会话隔离**：同一会话的回复器与该会话的任务共用目录，不同会话互不可见；`@我` 与 `open:` 单聊按会话分别创建，不复用同一路径。工作区不因停用/删除目标而删除，历史属于主人。
- **全部会话只扩大可见范围（WS22）**：`all` 行仍以个人授权账号本人身份工作；本地 `self` 过滤仍存在且全量流**不**继承自聊 `dm` 例外（是否命中取决于 `ownerUserId` 等值或 `ownerNick` 昵称兜底，见下）、`@所有人` 广播默认丢弃、发送者允许/屏蔽名单仍只按通道交付的 `senderId` 精确匹配（只填通讯录 userId 的条目不会命中 open-id-only 发送者：屏蔽不生效、允许名单 fail-closed，见下）、群 @ 要求/限流/防环/AI 角标/`unknown` 不重发/审批门不变；新行默认 `replyMode=review`、`approvalMode=manual`，自动模式与 `auto` 回复需主人显式选择。全量事件不含标题/`conversationType`/staff id，插件不调用联系人/群搜索补齐，也不把 `all` 行的备注 `label` 当作任何会话名/标题；新增策略字段 `sourceTargetId`/`senderOpenDingTalkId` 只用于选行，不进提示词与日志。

- **发送者名单按通道交付的 `senderId` 匹配，不是按通讯录 userId 跨命名空间匹配（WS22，已知限制）**：名单在设置页是纯字符串列表；事件只有 `sender_open_dingtalk_id` 时 `senderId` 就是该 open id。用通讯录 userId 填的 `blockedSenders` 不会屏蔽 open-id-only 的全量发送者，用通讯录 userId 填的 `allowedSenders` 会 fail-closed 拒绝所有这类发送者（不会误放行）；要为全量流配置名单必须先活体验证真实字段并填入事件交付的 open id（面板目前只能手工填写原始字符串，没有联系人选择器或 open-id 映射/校验；真实可用性未验证）。
- **本地自消息过滤有身份命名空间前提（WS22，未活体验证）**：`selfById` 比较 `ownerUserId` 与事件发送者 id / open id，`selfByNick` 比较 `ownerNick` 与事件 `sender` 昵称（严格相等）。`probeAuth()` 的 `ownerUserId` 若返回 staff id 而全量事件只带 open id，则 id 不命中，仅剩昵称兜底；昵称不同/缺失就不过滤。启用前须验证真实 `auth status` 的 userId/user_name 与全量事件 `sender_open_dingtalk_id`/`sender` 的对应关系并实测自己的消息被过滤；dws skill 文档称上游会做 self-loop 过滤，本插件未真机验证该保证，仍保留本地过滤作第二道。测试仅覆盖“不同命名空间无匹配昵称不过滤、匹配昵称才过滤”两种现状，不构成对真实账号过滤的保证。

- **归档只隐藏、不删除**：归档会话不删目录、文件或会话日志，也不提供 unarchive；每次归档写一条 `workspace.sessions-archived`（`actor=owner`）审计。勾选「同时停止正在运行的会话」会取消运行中的回复/任务，任务可能失败，属于明确的破坏性操作。
- **权限最小化**：worker 默认 `workspace-write`；只有显式选择 `danger-full-access` 才会放宽。工作区必须是绝对路径，`..` 越界会被拒绝。
- **单实例**：同一状态目录只允许一个实例；锁 stale 10 秒，崩溃后最多 10 秒可接管。
- **失败关闭**：模板缺失、授权缺失、状态目录不可写、数据库版本高于当前插件时，插件拒绝启动订阅或任务，而不是猜一个降级路径。
- **本地数据**：消息、决策、任务、审计与设置都在本机 SQLite；只有回复/分类/任务执行需要的文本会按 DSH 的模型路由发给模型提供方，检索查询会发给 DSH 的搜索适配器。

**v0.2.0 真机验收范围**：Windows 10/11 + DSH Desktop `0.2.1-rc.5` + `dws` `1.0.66`，T0 认证/发现、T1 目标校验、T2 单条发送、T3 群内 @ 自动回复、T4 任务批准与执行全部通过；v0.2.0 的按会话工作区另做 T3/T4 真机冒烟（工作区目录与 registry 同 path、回复与任务同一 workspace、标题修复、显示名可见）。验收后测试群目标已停用，通道回到 `idle`。单聊 o2o、`@我`/`open:` 惰性工作区、macOS/Linux 仍未真机覆盖。首次使用建议先用 `dryRun=true` 验证目标与模板，再逐级放量；任务始终需要人工批准，`unknown` 投递不重发。完整记录见 [WS8 真机报告](docs/test-reports/WS8-live.md) 与 [WS9/WS10 报告](docs/test-reports/WS9-10.md)。

更细的授权规则见 [002 授权与回复策略](docs/002-authorization.md)，发送与回执语义见 [009 DWS 协议](docs/009-dws-protocol.md)；完整的威胁模型、控制、数据保留与事件响应见 [013 安全基线](docs/013-security.md)。

## 排障

| 现象                                         | 原因 / 处理                                                                                                                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 健康检查 `dws` 不可用                        | 终端里 `dws --version` 正常但宿主找不到，通常是 Windows npm shim 不在宿主 `PATH`。先 `where.exe dws`，再把设置 `dws.binaryPath` 写成 `...\dws.cmd` 的绝对路径。                                                          |
| 授权失败 / `token_valid=false`               | 执行 `dws auth login` 续期；健康检查的 `auth` 会变红，插件不会启动订阅。                                                                                                                                                 |
| 启动日志 `state directory is already in use` | 另一个实例持有 `<stateDir>/.lock`。停掉旧实例；崩溃后等 10 秒 stale 再启动，不要在运行时手删 `.lock`。                                                                                                                   |
| 路由返回 503 `state_unavailable`             | 运行时尚未就绪或启动失败（目录不可写、迁移失败、锁冲突）。看插件启动日志与健康检查的 `stateDir`/`database`/`lock`。                                                                                                      |
| `targets/discover` 或 `validate` 返回 503    | 通道尚未装配或授权不可用；健康检查 `channel`/`auth` 会给出原因，面板不伪造候选。                                                                                                                                         |
| 健康检查 `prompts` 为 error                  | 安装包缺少 `prompts/*.md` 或文件为空。重新 `pnpm build` 并安装完整 bundle；不要指望通用提示词兜底。                                                                                                                      |
| 通道一直 `idle`                              | 没有启用的目标、监控被关闭或主人暂停。添加并启用目标，或在概览恢复监控；`idle` 本身不是故障。                                                                                                                            |
| 目标页「订阅」列显示失败                     | 该目标订阅被服务端拒绝，单元格里的原文（`GET channel` 的 `lastError`）就是原因；`subscribeUser failed` 通常表示单聊 id 不是人。改成对端 `userId`/`open:<openDingtalkId>` 保存后会自动重新订阅。                          |
| 目标页显示「订阅状态不可用」                 | `GET /whale-chan/api/channel` 失败（运行时未就绪、超时，或旧宿主没有这条路由）。它只是只读状态：编辑、发现、校验、保存与归档都不受影响，刷新或等就绪后再看。                                                             |
| 单聊订阅立即失败 / 单聊没有回复              | v0.4.0 及更早可能把会话 ID（`cid…=`）当成 open id 存进单聊行；升级后这类行会被判 `invalid-target`。用「单聊」+ 联系人姓名重新发现，保存 `userId` 或 `open:<openDingtalkId>`。                                            |
| 订阅反复重启                                 | 连续 3 次被服务端拒绝且没有 `retry_after_seconds` 时插件停止自动重启（状态 `failed`），以免退出噪音盖住真实原因；修好 id/权限后保存目标或重启插件即可重试。                                                              |
| 任务批准后没有执行                           | 检查任务是否已过期、Approval 是否仍为 `pending`、`tasks.enabled` 是否为真，以及 `launch` effect 是否进入 dead；dead 行会显示在健康检查 `effects`。                                                                       |
| 任务成功但没有收到文件                       | 先看任务详情有没有投递区块：没有区块说明任务说明未要求外发、worker 没写清单或清单被拒绝；有区块则看它的 `skipped`/`failed` 原因（`delivery_disabled`、`delivery_invalid_*`、`file_missing`、`recipient_not_found` 等）。 |
| 投递区块显示 failed / unknown                | 文件缺失/越界/超限、收件人无法唯一解析、`dws` 发送失败或回执不明确。`unknown` 永不重发，`failed`/`gone` 也不自动重试；核对 `dws`、收件人与任务工作区后按新任务处理。                                                     |
| 回复没有发出                                 | 目标回复模式为 `review`/`off`、静默时段、限流、防环或 `dryRun` 都会拦住发送；审计里的 `reason` 是稳定 code，可直接定位。                                                                                                 |
| 「归档会话」按钮不显示                       | 该行的 `workspace.mode` 是 `per-conversation`（`@我` 或 `open:` 单聊），没有单一工作区可归档；这是预期行为，不是权限问题。                                                                                               |
| 归档后旧会话不再回复                         | 若当前回复会话被成功归档，下一条消息落在新的回复器会话；被拒绝的运行中会话仍会继续使用。旧会话不会自动 unarchive，也不会恢复回复上下文，历史仍可在 DSH 里打开。                                                          |
| 归档结果出现「运行中未归档」                 | 该会话仍在运行。等它结束后再归档，或重新打开弹窗并勾选「同时停止正在运行的会话」——后者会取消运行中的回复/任务，任务可能失败。                                                                                            |
| 状态库版本高于插件                           | 用更新版本的插件打开，或换一个新的 `stateDir`；不要手改 `PRAGMA user_version`，插件不会降级。                                                                                                                            |

## 开发

| 命令                 | 说明                                               |
| -------------------- | -------------------------------------------------- |
| `pnpm install`       | 安装锁定依赖（DSH 包固定 `0.3.0-rc.1`）            |
| `pnpm typecheck`     | `tsc --noEmit`                                     |
| `pnpm test`          | Vitest（领域、存储、通道、brain、执行器、API、UI） |
| `pnpm build`         | tsdown 生成宿主 ESM 与客户端 CJS                   |
| `pnpm check`         | typecheck → test → build                           |
| `pnpm format:check`  | Prettier 检查                                      |
| `pnpm pack:check`    | 校验 manifest、图标、files 与打包内容（16 个产物） |
| `pnpm docs:settings` | 从字段表重新生成 `docs/011-settings-contract.md`   |

约定：

- 一个工作流一个分支 + 一个 worktree；不要在共享 checkout 里切分支，合并用 `--no-ff`。
- 分层依赖由 `tests/contract.spec.ts` 强制：`core` 不碰 I/O，`shared` 不含 Node 内置模块，`client` 不导入宿主实现。
- 改设置字段必须同步 `src/shared/settings.ts`、`fields.ts`、locale、[011 设置合约](docs/011-settings-contract.md) 与契约测试；改面板同步 [005 面板](docs/005-panel.md)；改协议同步 [009 DWS 协议](docs/009-dws-protocol.md)。
- 改宿主兼容声明（`engines.dsh` / `dsh.compatibility`）必须同步 `scripts/check-pack.mjs`、`tests/contract.spec.ts`、[兼容矩阵](docs/compatibility.md)、[006 部署](docs/006-deployment.md) §10.5 与 [WS20 设计说明](docs/pr/WS20-dsh-0.3-compat.md)。

## 文档

| 文档                                                    | 内容                                                                     |
| ------------------------------------------------------- | ------------------------------------------------------------------------ |
| [000 理念](docs/000-philosophy.md)                      | 低打扰、人的批准、可解释与可停止的产品原则                               |
| [001 领域模型](docs/001-domain.md)                      | 消息、决策、任务、批准、派工、Outbound 与状态机                          |
| [002 授权与回复策略](docs/002-authorization.md)         | 三种回复模式、判定顺序、静默/限速/防环、审批模式与自聊单                 |
| [003 执行](docs/003-execution.md)                       | 批准门、自动裁决、派工、工作区、超时、取消与重试                         |
| [004 提示词](docs/004-prompts.md)                       | 人设渲染、六份模板、分类 JSON、回复后处理                                |
| [005 面板](docs/005-panel.md)                           | 八个页签、交互、错误态、i18n 与无障碍                                    |
| [006 部署](docs/006-deployment.md)                      | `dws` 检查、目标发现、Windows shim、日志与健康                           |
| [007 架构](docs/007-architecture.md)                    | 分层、数据流、effect、outbox 与组合根                                    |
| [008 开发手册](docs/008-cookbook.md)                    | 命令、分层、扩展字段/API/页签与测试策略                                  |
| [009 DWS 协议](docs/009-dws-protocol.md)                | 事件键、NDJSON、发送回执、provisional 字段                               |
| [010 设计摘要](docs/010-design.md)                      | WS0 冻结的产品与架构决策                                                 |
| [011 设置合约](docs/011-settings-contract.md)           | 64 个字段 / 11 block、默认值、范围与错误码                               |
| [012 发布](docs/012-release.md)                         | 发布门禁、干净 profile 安装、T0–T4、tag 与回滚                           |
| [013 安全基线](docs/013-security.md)                    | 威胁模型、控制、明确不防御、数据保留与事件响应                           |
| [014 人设默认值与预设](docs/014-persona-defaults.md)    | 空人设默认、蓝白鲸鱼女仆预设、来源与升级行为                             |
| [015 本地知识库 MCP](docs/015-knowledge-mcp.md)         | 知识库用途、字段、传输范围、OntoRAG、降级与排障                          |
| [WS22 设计说明](docs/pr/WS22-all-conversations.md)      | 全部会话目标、双流规格、按来源策略、早停取舍、逐文件清单与验收矩阵       |
| [WS22 测试报告](docs/test-reports/WS22.md)              | 实现候选的自动化/假 dws 实测：逐 spec 计数、命令结果、覆盖矩阵与未验证项 |
| [WS8 真机报告](docs/test-reports/WS8-live.md)           | T0–T4 结果、真机修复、残留与未覆盖                                       |
| [WS9/WS10 真机报告](docs/test-reports/WS9-10.md)        | 按会话工作区与目标页工作区的真机复验                                     |
| [WS14 验收报告](docs/test-reports/WS14.md)              | 归档会话、轮换与工作区恢复的验收与探针证据                               |
| [WS14 真机验活报告](docs/test-reports/WS14-live.md)     | 发布后定向真机验活：归档 → 下一条消息                                    |
| [WS14 设计说明](docs/pr/WS14-archive-sessions.md)       | 需求、generation 设计、契约、破坏性边界与合并坐标                        |
| [WS15 验收报告](docs/test-reports/WS15.md)              | 目标订阅修复的单测证据、复现命令与真机未覆盖项                           |
| [WS15 设计说明](docs/pr/WS15-target-subscriptions.md)   | 缺陷清单、修复设计、契约变更与审核返工记录                               |
| [WS16 验收报告](docs/test-reports/WS16.md)              | 回复预算与单次重试的门禁实测、用例清单与覆盖缺口                         |
| [WS16 设计说明](docs/pr/WS16-reply-budget.md)           | 引用挤空正文的证据链、三条决策、实现与回退                               |
| [WS17 验收报告](docs/test-reports/WS17.md)              | 知识库门禁实测、真实 OntoRAG 验活与覆盖缺口                              |
| [WS17 设计说明](docs/pr/WS17-knowledge-mcp.md)          | 知识库需求、决策、文件级实现、证据与回退                                 |
| [WS18 验收报告](docs/test-reports/WS18.md)              | 自聊单与审批模式的门禁实测、逐 spec 数字与缺口                           |
| [WS18 设计说明](docs/pr/WS18-self-dm-approval-modes.md) | 通道例外、审批模式决策、文件级实现与回退                                 |
| [WS19 验收报告](docs/test-reports/WS19.md)              | 任务成果外发的门禁实测、逐 spec 数字、覆盖矩阵与缺口                     |
| [WS19 设计说明](docs/pr/WS19-delivery.md)               | 清单格式、投递 effect、文件级发送、安全与回退                            |
| [WS20 验收报告](docs/test-reports/WS20.md)              | DSH 0.3.0-rc.1 兼容的门禁实测、运行异常与真机装载证据                    |
| [WS20 设计说明](docs/pr/WS20-dsh-0.3-compat.md)         | 根因证据、双版本声明、路由 `auth` 取舍、安全影响与回退                   |
| [WS21 验收报告](docs/test-reports/WS21.md)              | 正文 stdin 的门禁实测、Windows `.cmd` 对照、真实 CLI dry-run 与未覆盖项  |
| [WS21 设计说明](docs/pr/WS21-dws-body-stdin.md)         | argv 截断根因、`--body-stdin` 取舍、模块边界、证据与回退                 |
| [兼容矩阵](docs/compatibility.md)                       | DSH / `dws` / OS / Node / 模型路由的验证状态                             |
| [PROGRESS](docs/PROGRESS.md)                            | 工作流进度与恢复快照                                                     |

## 状态

- **WS22 / v0.11.0（全部会话监控目标）实现候选**：分支 `feat/ws22-all-conversations`（worktree `dsh-b90ea7bd-a7df`，基线 `main` `5ad6e66` + 设计提交 `ea8e08e`/`88b9162`）已提交实现、测试、文档与版本号收口，**待 lead 独立测试/审核/合并；未合并 `main`、未创建/推送 tag、未发布 npm**。实现切片 `5f74781`（合约/通道）→ `a75b839`（策略/app）→ `7090fb3`（目标页/契约），其后为 `docs(ws22)`/`chore(release): v0.11.0` 收口提交；独立审核后新增修复提交 `fix(ws22): address independent review findings`（新 commit，不 amend 旧提交；N-3 dm 行绑定过滤、N-4 all 选项单例禁用、SF-1/SF-2 现状回归测试与文档口径修正，见下与 [WS22 报告](docs/test-reports/WS22.md)）。实际自动化证据：`pnpm typecheck` 通过；`pnpm test` **75 passed + 1 skipped（76 files）/ 1317 passed + 3 skipped**（基线 74/1219/3，新增 98 条，含新 `tests/pipeline-all-conversations.spec.ts` 19 条）；设计聚焦 16 spec 421 passed；`pnpm build`、`pnpm pack:check`（16 artifacts / icon 711 bytes）、`pnpm format:check` 通过；`pnpm docs:settings` 生成 64 字段且零差异。**未验证**：真实钉钉账号两条全量流订阅注册/权限/收发/停止/TTL 回放/真实发送与任务执行（两键仅有本机 dws 1.0.71 离线 catalog/schema/单键 dry-run 证据，[D] 级）；未在运行中的 DSH 桌面端装载/重载本分支。**第一版取舍/审核已知边界**：不做开启时间水位；单字段 `replyMode` 默认 `review`；裸 `userId` 显式 dm 行在 open-id-only 全量单聊先到时回落 `all`（稳定覆盖用 `open:<openDingTalkId>`）；早停只在治理行为启用 `all` 时生效；健康只暴露聚合逻辑目标；`review` 草稿仍无面板发送入口；**发送者名单只按通道交付的 `senderId` 匹配（名单填通讯录 userId 不会命中 open-id-only 发送者：屏蔽不生效、允许名单 fail-closed；为全量流配置需填事件交付的 open id，面板只能手填原始字符串且真实可用性未验证）；本地自消息过滤依赖 `ownerUserId` 等值或 `ownerNick` 昵称兜底（auth 返回 staff id 而事件仅 open id 时只能靠昵称，需在真实账号验证，不能当作已证实的过滤保证）**。回退 ≤0.10.1 前先停用/移除 `all` 行。详见 [WS22 测试报告](docs/test-reports/WS22.md)。
- WS0 骨架与冻结合约、WS1 领域与持久化、WS2 `dws` 通道、WS3 人设与策略、WS4 执行器、WS5a 设置/API、WS5b 组合根、WS6 面板、WS7 文档与安全基线、WS8 真机验收、WS9 按会话工作区、WS10 目标页工作区与显示名、WS11 发布收口、WS12 空默认人设与可选预设、WS13 v0.3.0 收口、WS14 会话归档与工作区自愈、WS15 目标订阅修复与订阅健康、WS16 回复预算与单次自动重试、WS17 本地知识库 MCP、WS18 自聊单与目标级审批模式、WS19 任务成果外发、WS20 DSH `0.3.0-rc.1` 兼容、WS21 钉钉回复正文经 stdin 发送：**实现完成**（WS18 已合并到 `main` `fbc0bf4`；WS19 已合并到 `main` `2383ad5`；WS20 已在分支 `feat/ws20-dsh-0.3-compat` 上完成，并以 `--no-ff` 合并到 `main` `039988a`，annotated tag `v0.10.0` 打在 `039988a`（本地、未 push）；**WS21 已通过 PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）以 merge commit `8ab09072396ac01e18016d820f800ee10c380179`（`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）合并到 `main` 并同步 `origin/main`，基线 `609f7df`，实现 `b8cd762` + `0d48439`，版本 `0.10.1`，已创建并推送 annotated tag `v0.10.1`（指向 `a895bf6`，tag 对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`），未发布 npm、未创建 GitHub Release；来源分支 `fix/ws21-dws-body-stdin` 与 worktree 目录 `dsh-dd38669f-2b5e` 仍保留未删除**）。
- **v0.10.1 已合并到 `main`（PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2），merge commit `8ab09072396ac01e18016d820f800ee10c380179`，`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）并打 annotated tag `v0.10.1`（指向 `a895bf6`；tag 对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，已推送 `origin`），未发布 npm、未创建 GitHub Release**：来源分支 `fix/ws21-dws-body-stdin`（worktree 目录 `dsh-dd38669f-2b5e`，基线 `609f7df`，仍保留未删除），S1 `b8cd762`（`fix(channel): support stdin for one-shot commands`，3 文件）→ S2 `0d48439`（`fix(channel): send text bodies through stdin`，8 文件），生产仅改 `src/channel/{index,process,sender,types}.ts`。全量门禁 `pnpm check` **75 files（74 passed + 1 skipped）/ 1219 passed / 3 skipped**（v0.10.0 基线为 74 files / 1180 passed / 3 skipped；跳过的是默认不跑的真机知识库用例），`format:check` 通过，`pack:check` 16 artifacts / icon 711 bytes（版本断言 `0.10.1`），`docs/011` 生成 64 字段且零 diff。自动化证据覆盖 Windows `.cmd` 包装对照（旧 argv 多行只到首行；新 stdin 大正文逐字节相等）与 EPIPE/超时/`unknown` 不重发/缺 `runWithInput` 失败关闭。独立 verifier 以生产 `stdin` 接缝对真实 `dws` **v1.0.71**（`.exe`）与 **v1.0.72**（npm shim）执行了 4 次带 `--dry-run` 的非发送运行：`executed:false`、`preview_kind:"plan"`，98-byte 合成正文与计划回显逐字节相等。**真实钉钉送达/渲染、真实文件发送、真实 profile+stdin、旧版 `dws` 1.0.66 的 stdin 支持与 macOS/Linux 均未验证**；无 schema/API/设置/locale/面板变化。提交后最终独立复核（a3a8f63，合并前最终树）`pnpm check` 25.14s / 75 files（74 passed + 1 skipped）/ 1219 passed + 3 skipped、聚焦 7 files / 108 passed（6.19s），`format:check`、`pack:check`、`docs/011` 零 diff、工作树干净；合并坐标回填提交见 git log，合入后主检出已由 `main-rebuilder` 独立重建/验证（`pnpm check` 25.34s / 75 files（74 passed + 1 skipped）/ 1219 passed + 3 skipped、`pack:check` 16 artifacts / icon 711 bytes / `0.10.1`、`docs/011` 零 diff、重建产物静态核验通过；官方 `pnpm format:check` 因被忽略的嵌套 worktree 副本 exit 1，如实记录，见 WS21 报告 §4.5）。2026-12-15 用户已人工重启 DSH；重启后 09:20Z 只读 HTTP 核验运行实例 `GET state` 返回 `version:"0.10.1"`（`startedAt` `2026-12-15T09:17:57.002Z`，晚于重建产物 mtime），`GET health` 为 `ok:true,status:"ok"`、各项检查 ok（channel `idle: no enabled targets`）；磁盘/元数据/运行实例三者已对齐 `0.10.1`。真实钉钉多行送达/服务端渲染与真实文件发送仍未验证，未真实发送/订阅；未发布 npm、未创建 GitHub Release。tag 保持指向 `a895bf6` 固定（后续文档/坐标回填提交见 git log/PR）。见 WS21 报告 §4.6、[WS21 设计](docs/pr/WS21-dws-body-stdin.md) 与 [WS21 测试报告](docs/test-reports/WS21.md)。
- **v0.10.0 已发布（本地）**：分支 `feat/ws20-dsh-0.3-compat`（worktree `dsh-d1e7174a-2032`，基线 `0ff96ba`，实现 `4585f15` / `3f49059` / `3e67cb4` / `62495ab`）已 `--no-ff` 合并到 `main` `039988a`（`chore(merge): ws20 dsh 0.3 compatibility`，parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头），20 files / +2125 −1480），annotated tag `v0.10.0` 打在 `039988a`（本地、未 push）；合并后主检出重建并复验通过（16 artifacts / icon 711 bytes、`set_bundle` → `applied`、`/whale-chan/api/health` 200）。`engines.dsh` 首次改为 `^0.2.1-rc.5 || ^0.3.0-rc.1`，`dsh.compatibility` 同时标记两个宿主版本；管理 API 仍 24 条、设置仍 64 / 11、schema 仍 2、面板仍 8 页签，**没有任何行为变化**。真机（2026-12-14，DSH `0.3.0-rc.1`，Windows）：`list_bundles` → `0.10.0` 无 `incompatible-version`、`set_bundle(enabled=true)` → `applied`、8 页签渲染、`overview`/`tasks`/`audit`/`health` 全 200；**真实钉钉收发/任务执行未验证，`0.2.1-rc.5` 本轮未重跑**。见 [WS20 验收报告](docs/test-reports/WS20.md)。
- **v0.9.0 已发布（本地）**：已以 `--no-ff` 合并到 `main` `2383ad5`（`chore(merge): ws19 task result delivery`，parents `147cf50` + `b67ff18`，62 files / +5756 −393），annotated tag `v0.9.0` 打在 `2383ad5` 上（本地、未 push）；`main` 领先 `origin/main` 8 个提交（6 个 WS19 实现/文档 + 1 个收尾 docs + 1 个 merge）。实现/文档提交：`7a684db`/`b42d13e`、`d1e6529`/`30d4030`、`847434a`、`88ed1d2`、`b67ff18`。
- `main` 上当前已合并并打 tag 的版本是 `v0.10.1`（2026-12-15，annotated tag `v0.10.1` @ `a895bf6`）；本 WS22 分支候选为 `0.11.0`（未合并/未打 tag）。管理 API **24 条**、设置 **64 字段 / 11 block**、面板 **8 个页签**；v0.2.0 工作区、v0.3.0 人设默认/预设、v0.4.0 归档会话、v0.5.0 订阅修复、v0.6.0 回复预算/重试、v0.7.0 本地知识库、v0.8.0 自聊单/审批模式、v0.9.0 任务成果外发、v0.10.0 宿主兼容与 v0.10.1 stdin 正文传输均在 Windows 上开发并由自动化测试覆盖（**75 files（74 passed + 1 skipped）/ 1219 passed / 3 skipped**，跳过的是默认不跑的真机知识库用例；v0.10.0 门禁的运行期并行超时与复跑作为历史见 WS20 报告 §6）。**v0.5.0 的订阅/收发链路、v0.6.0 的回复预算/重试、v0.8.0 的自聊单/自动审批与 v0.9.0 的文件投递都没有真机验收**（只有单测与假 `dws` 夹具）；`v0.5.0` 已本地打 tag（annotated，指向 `3a8c788`）、**未 push**，`v0.8.0` 已以 `--no-ff` 合并到 `main` `fbc0bf4`，annotated tag `v0.8.0` 打在 `fbc0bf4` 上（本地、**未 push**）。
- **v0.9.0 的任务成果外发只有自动化证据**：清单解析、投递 effect、文件校验、收件人解析、面板投递区块与 i18n 由 `delivery-manifest` / `effects-delivery` / `channel-file-send` / `executor-task` / `client-tasks` 等 spec 覆盖，`dws` 侧走 `tests/fixtures/fake-dws.mjs`。**没有用真实账号发送过文件，也没有在运行中的 DSH 桌面端里复核投递区块**；`dws` 的 `--msg-type file` 命令形状来自 help 与既有发送契约，回执分类沿用文本发送的规则，见 [WS19 验收报告](docs/test-reports/WS19.md)。
- **v0.8.0 的活体重载与面板保存路径已人工验证**（2026-12-03 由用户手动重启 DSH 并重载插件）：`GET state` 返回 `0.8.0`，健康检查全 ok，自聊单订阅 `ready`，`GET targets` 四行都带 `approvalMode`（自聊单行 `auto-approve` 被 0.8.0 的 strict 行 schema 接受）。**真实账号的消息往返（自聊单收发与回声）与自动任务派工仍未验证**，面板下拉与警示文案也没有现场点击观察；见 [WS18 验收报告](docs/test-reports/WS18.md)。
- **v0.7.0 的知识库做过一次定向真机验活**（2026-11-30，真实本地 OntoRAG MCP，HTTP 路径）：`WHALE_KNOWLEDGE_LIVE=1` 下 3 条通过，`tools=14`、`toolFound=true`、探测 54 ms、检索 416 ms、面板 338 ms；错误 key → 每台 `{ ok:false, error:'unauthorized' }`，任何输出都不含 key。**未在运行中的 DSH 桌面端里复核「知识库」页签**（重启会杀掉会话），面板由组件测试、路由由 HTTP 测试覆盖；只验证了 OntoRAG + HTTP JSON-RPC（无 stdio/OAuth/resources；严格有状态服务器与不关闭的 SSE 流是已知限制，见 015）。见 [WS17 验收报告](docs/test-reports/WS17.md)。
- 真机范围：Windows 10/11、DSH Desktop `0.2.1-rc.5`（历史）/ `0.3.0-rc.1`（v0.10.0 装载、启用、面板与四条只读路由）、`dws` `1.0.66`（历史）；单聊 o2o、`@我`/`open:` 惰性工作区、macOS/Linux 未真机覆盖，见 [WS8 真机报告](docs/test-reports/WS8-live.md)、[WS9/WS10 报告](docs/test-reports/WS9-10.md)、[WS12 人设报告](docs/test-reports/WS12-persona.md) 与 [兼容矩阵](docs/compatibility.md)。**v0.4.0 已做发布后定向真机验活**（2026-11-04，Windows，归档 → 下一条消息）：归档 3 / 原本已归档 2、0 拒绝/0 失败，generation 1→2，下一条群消息新建 g2 并正常回复；`stopActivity`、worker 归档、DSH 手动移除工作区、单聊与多目标未真机覆盖，完整 T3/T4 未重跑，见 [WS14 真机验活报告](docs/test-reports/WS14-live.md)。**v0.5.0 的 `at-me` 订阅在真实 `dws` 上曾以 `--ephemeral` 探测到 ready，但 `at-me`+`group` 同群去重、单聊订阅与单聊出站回复仍未真机确认**，见 [WS15 验收报告](docs/test-reports/WS15.md)。**v0.6.0 的引用预算与自动重试同样只有单测证据**，未在真实账号上触发“长引用 + 失败重试”，见 [WS16 验收报告](docs/test-reports/WS16.md)。**v0.8.0 的自聊单与自动审批仍未做真实账号验收**（插件已于 2026-12-03 手动重载并通过运行时只读检查），见 [WS18 验收报告](docs/test-reports/WS18.md)。**v0.10.0 已在 DSH `0.3.0-rc.1` 上完成装载/启用/面板/只读路由验活，但真实钉钉订阅、收发与任务执行未验证、`0.2.1-rc.5` 本轮未重跑**，见 [WS20 验收报告](docs/test-reports/WS20.md)。**v0.10.1 只完成自动化测试、Windows `.cmd` 包装对照与真实 `dws` v1.0.71/v1.0.72 的非发送 dry-run；未真实发送，旧版 v1.0.66、真实 profile 组合与 macOS/Linux 未验证**，见 [WS21 验收报告](docs/test-reports/WS21.md)。
- 历史验收后测试群目标为 `enabled=false`（保留该行与工作区）；2026-11-04 的 v0.4.0 真机补验后测试目标已清空（`targets=[]`），通道为 `idle: no enabled targets`。重新启用前请先核对目标、`dryRun` 与回复模式。

## 许可证

MIT，见 [LICENSE](LICENSE)。
