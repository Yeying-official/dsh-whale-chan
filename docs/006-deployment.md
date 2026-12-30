# 006 部署

> **v0.14.0 当前快照（2026-12-30，WS25 DSH 0.4.0-rc.2 兼容；已通过 [PR #8](https://github.com/Yeying-official/dsh-whale-chan/pull/8)（state MERGED，mergedAt `2026-12-30T05:53:01Z`）合并到 `main`，远程 merge commit `93480b67b6d9f47676883c441807e7020dfaede9`；PR head `a8c14cc`；文档回填 PR #9（head `44500d7`，state MERGED，mergedAt `2026-12-30T06:11:31Z`，远程 merge commit `7ead6d75fe5f27d5d7928ef6f53501947b72d992`）已合并到 `main`；本机主检出已同步 `origin/main` `7ead6d7`；未打 tag、未发布）**：`engines.dsh` 扩为 `^0.2.1-rc.5 || ^0.3.0-rc.1 || ^0.4.0-rc.2`，所有 DSH peer 同步、`dshReleases` 新增 `0.4.0-rc.2: compatible`；devDeps 对齐 `0.4.0-rc.2`（cordis `4.3.0`、schemastery `3.21.0`），新增 `pnpm-workspace.yaml`（77 条 `minimumReleaseAgeExclude`）。新增纯模块 `src/executor/workspace-registry.ts` 适配 0.4 工作区环境（`defaultEnvironmentId` + `environments.mainDirectory`），同目录多工作区时预建/恢复/执行器绝不误改名；归档按环境目录与显式 `sessionIds` 归属并对 header `cwd` 回退做属主过滤；`MessageSourceMap` 增强迁到 `@deepseek-ai/dsh-llm/types`；`check-pack` 兼容 npm 12 对象形状并 fail-closed。管理 API 27 条、设置 64 字段 / 11 block、面板 9 页签、`state.db` schema v3 均不变；无设置/API/DB/schema 变更，前端设置界面无需变更。自动化实跑：typecheck exit 0、聚焦 7 文件 155 passed、全量 83 passed + 1 skipped 文件 / 1491 passed + 3 skipped 用例、build exit 0、`pack:check` exit 0（npm 12.2.3，16 artifacts）、`format:check` exit 0；独立规格审核 PASS、质量审核 Ready to merge Yes。**真实 DSH `0.4.0-rc.2` 上已完成装载/启用、只读 HTTP 与浏览器面板验收（`0.14.0`、无 `incompatible-version`、`/state` 200、`/health` ok、面板 9 页签/设置 8 block/人设两个预设渲染正常、控制台仅 info）；真实钉钉收发/任务执行/模型调用未验收，实际会话归档操作未在本次运行态证据中执行（仅自动化覆盖）；`0.2.1-rc.5`/`0.3.0-rc.1` 本轮未重跑（历史验证）；其它 `0.4.x` 未验证。** 详见 §9.4、§10.10 与 [WS25 测试报告](test-reports/WS25.md)。
>
> **v0.12.1 合并快照（2026-12-17，WS23 审核历史目标会话纠正；已合并 `main` `c2ca023`；未打 tag、未发布）**：已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；提交链 `83271d4`（代码修复）→`70e3ff0`（文档/版本）→`c2ca023`（合并）。合并前独立 verifier 在 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 在主检出 `E:\DSHWork\dsh-Whale-chan-Assistant` 于 `main` `c2ca023` 实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**，Duration **41.97s**；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN。版本 `0.12.1`（`package.json`、`PLUGIN_VERSION`、`check-pack` 三处）；合约不变：管理 API 仍 27 条、面板仍 9 页签、设置仍 64 字段/11 block、`state.db` 仍 schema v3（`engines.dsh`/`dsh.compatibility`/依赖/`cordis.patch.yml` 未改）。审核历史改为目标会话的 DWS 只读最近 5 条可读文本（群 `--group <conversationId>`；单聊按 peer `--open-dingtalk-id`/`--user`；时间升序、同秒按 raw desc 反转；合法空文本/媒体/系统消息跳过；不读本地 `messages`/`outbound`、无本地回退、不缓存/不落库）；失败/超时/畸形只降级该目标卡为 unavailable 并禁用批准（保留驳回），其余卡仍工作。`outbound.thread_key` 只保留 schema 兼容、不再是历史读源。**当前无 schema/配置迁移**：从 v0.12.0 切到 v0.12.1 只需重建/重载 bundle，版本应报告 `0.12.1`；仍为 schema v3，升级前备份/旧程序不能打开/回退恢复备份的规则不变。完整证据/未验证项见 [WS23-fix1 测试报告](test-reports/WS23-fix1.md) 与 [历史会话纠正设计](pr/WS23-history-conversation-fix.md)；本次仅文档合并坐标回填提交见 `git log`；v0.12.0 的历史快照（含当时本地 thread 历史口径）已作为历史记录保留在此。
> 历史版本快照（v0.12.0，审核历史口径已被 v0.12.1 替代）：**v0.12.0（WS23 消息审核收件箱）已通过 PR #3（https://github.com/Yeying-official/dsh-whale-chan/pull/3，审核结论通过可合并）合并到 `main`，merge commit `c05a880`（parents `1d2702b` + `6d972c1`；提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`），已构建/验证；未打 tag、未发布 npm/GitHub Release。合并后 lead 在主检出 `main` `c05a880` 实跑 `pnpm check` exit 0：typecheck 0 错误、Vitest 80 passed + 1 skipped 文件（81）/ 1424 passed + 3 skipped tests（1427）、Duration 47.69s；构建 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 537.30 kB（gzip 152.29 kB）、`lib/index.d.ts` 0.90 kB（gzip 0.43 kB）；stderr 仅 tsdown ESM 建议 WARN 与 vitest forks worker 清理告警（`passes.spec.ts`、`reply-review.spec.ts`，均 passed、整体 exit 0）；`git status` 干净；详见 [WS23 验收报告](test-reports/WS23.md) §11**。本版新增面板「审核」页签（9 页签）、审核 3 条管理 API（合计 27 条）、`state.db` schema v2 → **v3**（`outbound.thread_key` 可空列 + 索引 + 仅按可证明归属回填）；设置仍 64 字段 / 11 block；`engines.dsh`/`dsh.compatibility`/依赖/`cordis.patch.yml` 未改。**升级前必须停写并备份 `state.db`；schema v3 为单向迁移，旧程序不能打开 v3，回退只能恢复升级前备份**（§9.4/§10.8）。`main` 上最近合并的是 v0.11.1（merge `1d2702b`，annotated tag `v0.11.1`）；下文 v0.10.x/v0.11.x“当前/候选”记录为当时历史快照，保留不改写（v0.11.1 原“修复候选/未合并”文字见 §10.7 注记）。

## 1. 前置条件

- DSH Desktop `0.2.1-rc.5`、`0.3.0-rc.1` 或 `0.4.0-rc.2`（`engines.dsh` 声明这三个版本；`0.4.0-rc.2` 为 v0.14.0 本轮目标，已完成类型/依赖/自动化验证，并在本机 DSH Desktop `0.4.0-rc.2` 完成装载/启用、只读 HTTP 与浏览器面板验收（真实钉钉/模型/任务执行未验收，实际会话归档操作未执行）；`0.2.1-rc.5`/`0.3.0-rc.1` 为历史验证、本轮未重跑；`0.2.2`–`0.2.9`、其它 `0.3.x`、其它 `0.4.x` 与 `0.5.x` 及以后未验证，见 [兼容矩阵](compatibility.md) §2）。`0.13.0` 及更早的插件在 `0.4.0-rc.2` 上会被 `incompatible-version` 拒绝。
- 本机安装 `dws`（个人授权 CLI）。通道的历史契约来自 **v1.0.66 的 help/实测**；v0.10.1 的真实非发送 dry-run 在 `dws` **v1.0.71**（`.exe`）与 **v1.0.72**（npm shim）上完成，help 称 stdin 正文 ≤256 KiB，但真实送达、真实上限与旧版 v1.0.66 是否支持 `--body-stdin` **未验证**。其它版本先按 [009 协议](009-dws-protocol.md) §9 与 [兼容矩阵](compatibility.md) §3 核对事件键与参数。
- 个人授权已完成（`dws auth login`），且授权账号就是希望DSH助理代为读取/发言的本人账号。
- 插件运行在 DSH 宿主进程中。Windows 下通道会自动解析 npm 全局 shim（见 §2.2），也可以把设置 `dws.binaryPath` 写成可执行文件的绝对路径来显式覆盖。

## 2. 版本与登录检查

```bash
dws --version
dws auth status --format json
```

`auth status` 只需看布尔与时间字段：

| 字段                         | 含义                                     |
| ---------------------------- | ---------------------------------------- |
| `authenticated`              | 是否已登录                               |
| `token_valid` / `tokenValid` | 访问令牌当前是否有效                     |
| `refresh_token_valid`        | 是否还能用 refresh token 续期            |
| `expires_at` / `expiresAt`   | 令牌过期时间（epoch 秒/毫秒或 ISO 时间） |

**不要把 `auth status` 的原始输出贴进 issue 或日志**：其中可能包含账号标识。插件的 `probeAuth` 只保留版本、三个布尔与过期时间，并丢弃其余字段。

重新登录：

```bash
dws auth login
```

常见故障：

| 现象                                        | 处理                                                             |
| ------------------------------------------- | ---------------------------------------------------------------- |
| `dws: command not found`                    | 确认 `PATH`，或把 `dws.binaryPath` 设为绝对路径                  |
| `auth status` 退出非 0                      | 先手动执行看错误；插件会降级为 `available:false`，不重试、不猜测 |
| `authenticated:true` 但 `token_valid:false` | 执行 `dws auth login` 续期                                       |
| `event consume` 立即退出                    | 按第 3 节用 `--dry-run` 复现，检查事件键、目标 ID 与登录态       |

插件的健康检查（`GET health`，WS5 接线）会报告 `available` / `version` / `authenticated` / `tokenValid` / `expiresAt`，不包含 token 或账号 id。

### 2.1 owner 身份

插件启动订阅前必须知道“本人”的账号 id：宿主调用 `probeAuth()`，把返回的 `userId` 作为 `ownerUserId` 注入通道。没有该值时 `start` 抛 `owner-unknown` 并拒绝订阅——通道不会用群目标 id 回退猜测，否则助手可能把自己的回复当成新消息形成回环。该 id 只用于过滤自己发出的消息，不写日志、不持久化。排障时先确认 `dws auth status --format json` 能返回账号 id 字段（`user_id`/`userId`/`staff_id` 等别名）与显示名 `user_name`/`userName`。群事件没有 `atUsers`，@ 只出现在正文里，通道用 `user_name` 作为 `ownerNick` 判断是否 @ 了本人；auth 不返回显示名时，群消息不会被判为 addressed，需要先补齐该字段。

### 2.2 Windows：npm shim 与 `binaryPath` 覆盖

Windows 上 `npm i -g @dingtalk/dws` 留下的可执行入口是 `%APPDATA%\npm\dws.cmd`，而 DSH 宿主进程的 `PATH` 不一定包含该目录。插件按以下顺序自动解析裸命令 `dws`：

1. `PATH`（兼容 `Path`）中的 `<command>.cmd`、`.exe`、`.bat`、无扩展名原文件；
2. `%APPDATA%\npm`；
3. `%ProgramFiles%\nodejs`；
4. `%LOCALAPPDATA%\Programs\nodejs`（目录存在时）。

命中后使用绝对路径 spawn，并把解析结果写进通道日志与 health（只有路径，没有账号/token）。若非 win32、命令本身含路径分隔符或已带 `.exe|.cmd|.bat|.ps1`，则原样使用。找不到时保留原命令，让错误信息指向配置值。

仍然启动失败时，用绝对路径覆盖：

```text
设置 → dws.binaryPath = C:\Users\<user>\AppData\Roaming\npm\dws.cmd
```

先用 `where.exe dws` 确认 shim 的真实位置；若使用非 npm 安装（例如自解压目录），同样把 `binaryPath` 指向那个 `.cmd`/`.exe`。解析失败不会猜测其他候选，也不会读取账号信息。

**`.cmd` 与正文 argv（WS21 起）**：`dws.cmd` 是批处理包装，含换行的 argv 参数会被它截到首行，且 `dws` 仍以 0 退出并返回成功回执。因此 v0.10.1 起文本回复的正文只经 stdin 下发（argv 固定 `--body-stdin --markdown -`，不含正文）；`binaryPath` 配成 `.cmd` 或 `.exe` 均走同一 stdin 形状。订阅/发现/校验等无正文命令仍走参数数组。实际证据与未验证边界见 [WS21 测试报告](test-reports/WS21.md)。

## 3. 目标发现与 `--dry-run` 验证

按名称找群：

```bash
dws chat +chat-search --query "AI工程师孵化中心" --limit 20 --format json
```

从返回的 `chats[].openConversationId` 取**显式 ID**，写进设置的群目标。名称只用于搜索，订阅与发送都只接受 ID。

单聊候选（**响应结构 provisional，需真机确认**）：

```bash
dws chat +chat-list --types p2p --page-size 50 --format json
```

不创建订阅地验证一个目标：

```bash
# 群
dws event consume user_im_message_receive_group --flatten -f ndjson --ttl 24h \
  --group <openConversationId> --dry-run

# 单聊（userId）
dws event consume user_im_message_receive_o2o --flatten -f ndjson --ttl 24h \
  --user <userId> --dry-run

# 单聊（只有 openDingTalkId 时）
dws event consume user_im_message_receive_o2o --flatten -f ndjson --ttl 24h \
  --open-dingtalk-id <openDingTalkId> --dry-run
```

`--dry-run` 只打印计划并退出 0，不创建订阅、不等待事件。插件的 `validateTarget` 走同一条命令；退出非 0、超时或出现 `not logged in`/`未登录` 时返回 `{valid:false, error}`，面板只显示脱敏后的错误摘要。

## 4. 启停与订阅清理

插件（WS2 supervisor）停止一个订阅的顺序：

1. 关闭子进程 stdin；
2. 等待宽限期（默认 5 s）；
3. 仍未退出 → `SIGTERM`；
4. 再等待 3 s；
5. 仍未退出 → 标记 `orphaned`，并 best-effort 执行 `dws event stop <subscribe_id> --yes`。

**任何路径都不会 `kill -9`。** Windows 上 Node 的 `SIGTERM` 等价于强制结束进程、无法被 `dws` 捕获，所以第 1 步才是 Windows 的主要优雅停止路径；真机 T1 必须确认关闭 stdin 后订阅自行退出。

排障命令：

```bash
dws event status                 # 查看当前仍在运行的订阅
dws event stop <subscribe_id> --yes   # 手动清理遗留订阅
```

`subscribe_id` 来自就绪行：

```text
[event] ready event_key=<key> bus_pid=<n> subscribe_id=<id>
```

面板的健康视图会显示每个目标的 `starting|ready|stopped|failed|orphaned`、`subscribe_id`、重启次数与最近错误（已脱敏）。

## 5. 两套 agent preset、工作区与权限

bundle 在 `cordis.patch.yml` 里声明两个 `@deepseek-ai/dsh-agent-preset` 行，除此之外什么也不注册。它们由执行器按 id 选择，**不出现在手动选择器里**：preset 行没有「隐藏」开关，所以两行的 `description` 都写明「不供手动选择」，顺序（`order` 90/91）只决定名单内的排列。

| preset id                | 谁创建                        | 用途                                                | 工具集                                                                                                                     |
| ------------------------ | ----------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `dsh-whale-chan-replier` | `SessionModel`（回复路径）    | 每个线程一个可见 DSH 会话；交互与工具调用留在会话里 | persona、agent-instructions、time-context、tool-web（`fetch:false`）、compaction                                           |
| `dsh-whale-chan-worker`  | `DshTaskExecutor`（任务路径） | 执行一项已批准任务                                  | 上表 + shell（bash/pwsh 按平台二选一）、tool-fs、tool-fs-search、tool-jobs（5 s）、skill-filesystem、tool-skill、tool-todo |

- **回复器没有 shell、文件、作业、skill 与 todo**。提示词注入最多让模型写一段文字，无法让它执行命令或改文件。
- **执行器前台命令最多等 5 秒**，之后由 shell 工具转入后台作业；`job_output` 的等待同样 5 秒。这样一条慢命令不会长期占住一次回合。
- 两套 preset 都不含 `tool-web` 的 `fetch`，也不含子智能体、计划模式、插件管理、定时与目标：任务要么在工作区内完成，要么汇报需要人介入。
- **worker 的汇报面向任务发起人**：prompt 里明确禁止 `Route:`/`Aegis`、会话 id、工作区路径、工具名与推理旁白（也不要 emoji）——汇报会原样进群，模板层脱敏只是第二道防线。

### 5.1 目录

| 路径                                               | 内容                                                                                   |
| -------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `~/.dsh-whale-chan/state.db`                       | 领域状态、审计事件、effect 队列                                                        |
| 批准人选择的目录                                   | 任务工作区（`Assignment.workspace`，**优先**，人工逃生口）                             |
| `<root>/conversation-<sha256(threadKey) 前 16 位>` | 会话工作区：该会话的回复器与任务共用；`<root>` 默认 `~/.dsh-whale-chan/workspaces`     |
| `~/.dsh-whale-chan/workspaces`                     | `tasks.workspaceRoot` 留空时的会话工作区根                                             |
| `~/.dsh-whale-chan/tasks/<taskId>`                 | 旧回退（只在组合根没有注入工作区解析器时使用）                                         |
| `~/.dsh-whale-chan/workspace`                      | 旧回复器共用工作区（仅 `SessionModel` 没有 `workspaceFor` 时使用，当前运行时不会走到） |

- **会话工作区按 threadKey 命名**：目录名是 `conversation-<sha256(threadKey) 前 16 位>`，不是标题、不是 domain id，所以路径段永远安全（Windows 与 POSIX 都不会出现分隔符、保留名或 `..`）。同一个会话的回复器与任务因此落在同一个目录，任务写下的文件后续回复能直接看到；不同会话即使标题相同也互不干扰。
- **工作区仍以批准为准**：批准任务时主人显式选的目录就是 worker 的目录，优先于会话工作区；没选目录时，HTTP 在批准/重试时就把该任务会话的工作区路径写进 `Assignment.workspace`，执行器记录并运行在这个实际路径上。相对路径会被拒绝（领域错误 `invalidWorkspace`，属用户可纠正的 `refused` 组），因为 DSH 会按宿主工作目录解析它，主人无法预测文件落在哪里。
- **`tasks.workspaceRoot` 是回复与任务共用的根**：它不再表示「每个任务一个子目录的根」，而是会话工作区的根；相对路径会被记录 warning 并回退到 `<stateDir>/workspaces`。修改它之后只影响新解析出的路径，旧目录与注册记录保留。面板同步这一规则：设置页的「工作区根目录」提示写明共用根、每会话子目录与相对路径回退；目标页的只读「工作区」区块显示每个目标已创建的具体目录（或「按会话创建」），批准弹窗则说明留空即使用该会话的共用工作区。
- **启用目标时预建**：`group` 与普通 `dm` 目标在启动及设置热应用时创建目录并在 `workspaceRegistry` 注册（标题 `钉钉 · <目标 label>`）；`at-me` 是全局订阅、`open:` 单聊只有发送用 id，两者都在首条消息时惰性创建。重复目标按会话去重；禁用/删除目标**不删除**目录或注册记录，因为同一会话可能仍经其他目标到达，历史也属于主人。
- 工作区目录在会话创建**之前**用 `mkdir -p` 建好：DSH 的 `workspaceRegistry.create` 只接受已存在的目录，不存在的路径会被拒绝。`ensureSession` 对已注册的目录是幂等的，且**只有显式传入 `workspaceTitle` 时才调用 `setTitle`**：会话标题只是新记录的名字，任务进入已有会话工作区时不会用「任务 · …」覆盖「钉钉 · …」。目标预建与回复器的显式标题负责改名。
- 旧回退路径里的 `taskId` 必须是单一安全路径段；含 `/`、`\` 或 `..` 的 id 会被执行器拒绝，不会写到根目录之外。
- 任务会话 id 是 `whale-task-<taskId>-<派工后缀>`（同一任务的每次派工都是一个新会话），标题 `任务 · <标题>`。**回复器也建会话**：每个线程一个 `whale-reply-<threadDigest 前 12 位>`，标题 `钉钉 · <thread 标题>`，工作区就是该会话的 `conversation-<digest>`；因此 DSH 会话列表里会同时出现任务会话与回复器会话，交互过程可查看。会话 id 的哈希输入从 v2 起包含布局版本（`<threadKey>\0v2`），所以升级后第一次回复会新建会话，旧会话与历史原样保留。
- **会话代（generation）用于归档自愈**：v0.4.0 起回复器与 worker 会话 id 会带一个持久“代”，`g0` 与历史 id 逐字节一致，只有归档或被宿主闸门拒绝后才前进到 `g<n>`（worker 为 `<base>-g<n>`）。代只增不减，存在 KV（`session.reply-generation:<threadKey>` / `session.worker-generation:<base>`）；重启、升级、回到 v0.3.0 都不会丢库，旧版本按 `g0` 解析、忽略这些行。
- 模型来自设置：worker 用 `models.worker`，回复器用 `models.reply`；两者都为空时用部署默认模型，且**不会**修改 DSH 的全局默认模型。
- 单回合上限 **90 秒**（`MODEL_TURN_TIMEOUT_MS`）：本机模型首 token 可能 15–30 秒，这是为了让慢但健康的回合不被误判超时；任务总预算仍是 `tasks.timeoutMinutes`，只是不会低于这个值。

### 5.2 权限

- worker 会话的权限预设取 `tasks.permissionPreset`（默认 `workspace-write`）。只有 `danger-full-access` 会被原样使用，其它值一律按 `workspace-write` 处理——设置写坏了也不会把执行器放宽。
- 回复路径不触碰文件系统，只调用模型服务，因此没有权限预设可设。
- 执行器通过 `ctx.permissionPresets.set(session, name)` 在会话创建后立即设置；权限预设名写错会在这个调用上抛错，而不是在模型调用时才失败。

### 5.3 会话创建失败怎么排查

先看插件日志里的 `dsh-whale-chan:` 前缀，再按下面的顺序定位：

| 现象                                                        | 可能原因                                                 | 处理                                                                                                                            |
| ----------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 日志出现 `agent-preset/not-found` 或 `agent-preset/invalid` | preset 行没随 bundle 生效，或 `id` 拼错                  | `plugin_manager` `list_plugins` 里确认 `dsh-whale-chan-*-preset` 行的 `fiberPhase` 是 `active`；比较 `config.id` 与代码里的常量 |
| `workspaceRegistry.create` 抛「不存在/不是目录」            | `tasks.workspaceRoot` 写成了文件、盘符不存在，或权限不足 | 手动确认该路径存在且可写；留空 `workspaceRoot` 用默认目录                                                                       |
| 会话建好但没有回合结束，任务最终 `timeout`                  | worker 卡在一条前台命令，或模型侧长时间无响应            | 单回合上限是 **90 秒**；任务总预算 `tasks.timeoutMinutes` 更长时按它算。先在 DSH 里打开该会话看最后一步                         |
| 结果 `failed: aborted by hook`                              | 有人在 DSH 里停止了这个回合（不是本插件的取消）          | 这是外部操作，按 `failed` 上报；重新派工即可                                                                                    |
| 结果 `cancelled`                                            | 主人在面板取消，或插件在停机时清理运行中的任务           | 正常路径；`error` 里带取消原因                                                                                                  |
| `permissionPresets.set` 抛「unknown preset」                | 部署的 preset 名单里没有 `workspace-write`               | 检查 DSH 的权限 preset 配置；本插件只使用这两个名字                                                                             |

回复路径的失败对 brain 表现为「模型错误」，不是任务失败：`SessionModel` 会抛 `ModelFailedError` / `ModelAbortedError` / `ModelTimeoutError`，由调用方决定降级为「不回复」还是「回复但说明」。

### 5.4 真机会话冒烟（WS8 执行）

单元测试用 fake host 覆盖执行器逻辑，`DshSessionHost` 的真实行为需要一次真机冒烟。它**不发模型请求**，因此不消耗模型配额，只消耗宿主的会话与文件资源：

1. 在面板批准一个测试任务（标题与说明写清「冒烟，不要改文件」），确认工作区目录已创建。
2. 在 DSH 会话列表里确认出现 `whale-task-<taskId>-<后缀>`，标题为 `任务 · <标题>`；打开它检查系统提示里有主人的人设段落与安全规则。
3. 观察任务消息是否只出现一次；不要让它跑到模型调用（若已开始，直接执行第 4 步）。
4. 在面板取消该任务。预期：任务进入 `cancelled`，执行器调用 `agent.cancel(..., { keepInbox: false })`，会话的当前回合作废，队列被清空。
5. 在 DSH 日志里确认取消后该会话没有新的 `turn/end`（除取消自身产生的那一次），也没有第二条 `user/message`。

会消耗模型配额的变体（可选）：批准一个「只读一次工作区并列目录」的小任务，让它跑完一个回合，确认 `assignmentEnded` 收到 `succeeded` 且 `result.summary` 是 worker 自己的话。

## 6. 退出码与进程状态

插件把一次 `dws` 调用分为三类结果，部署排障时按此判断：

| 退出码/状态                           | 插件语义                                                       |
| ------------------------------------- | -------------------------------------------------------------- |
| `0` + 明确回执                        | 成功；`send` 记 `sent`，订阅进入 `ready`                       |
| `0` + 无回执                          | `unknown`：结果不可证明，**禁止重发**                          |
| 非 0 + 明确目标不存在                 | `gone`：目标失效，停止向该目标发送                             |
| 非 0 + 明确拒绝                       | `failed`：记录错误，不自动重试                                 |
| 非 0 + `confirmation_required`        | `failed`：非交互发送缺少 `--yes`；插件固定追加，手动复现时要补 |
| 非 0 + 无法分类                       | `unknown`：**禁止重发**，等待对账                              |
| 非 0 + 重复幂等键（`CONFLICT_ERROR`） | `unknown`：首次请求已受理，禁止重发，按 key 对账               |
| 超时 / 无输出                         | `unknown`；订阅会按退避重启                                    |
| 可执行文件无法启动                    | `failed` / `available:false`：检查 `binaryPath` 与 `PATH`      |

订阅进程意外退出按 1 s → 2 s → 4 s … 退避重启，上限 `dws.restartBackoffMaxSeconds`（默认 60 s）。目标 ID 非法属于配置错误，直接 `failed` 且不重启。

发送发生在主人已配置/已批准的流程里，非交互环境必须显式确认：插件在 `+messages-send` 上固定追加 `--yes`。手动复现发送命令时若看到 `confirmation_required`（exit 3），补上 `--yes` 再试；重复 key 返回的 `CONFLICT_ERROR` 表示第一次已受理，不应重发。

演练模式（`advanced.dryRun`）下发送返回 `skipped`：不 spawn、不改变 Outbound 状态，也不是失败；不要按失败重试。

## 7. 日志与隐私

- 默认日志不包含消息正文、token、clientSecret、账号 id 或完整原始 payload。
- `dws.debug` 或 `advanced.debugPayloads` 打开后，也只输出字段名与白名单结构字段的截断值（见 [009 DWS 协议](009-dws-protocol.md) §4.4）。
- 审计与状态目录、备份策略见 §9；profile 隔离与安装见 [012 发布](012-release.md)。

## 8. 已知限制与尚未覆盖

已知限制（WS4 实现方式决定，不是缺陷）：

- **没有关闭会话的公开 API**：DSH 的 `ctx.agents` 只有 `get/list/roots/create/resume/register`，没有销毁入口。回复器「重建」因此是：取消旧会话当前回合 → 不再引用它 → 用同一身份再 `create`，由 DSH 另发一个 sessionId（执行器采纳返回值）。旧会话作为历史留在 DSH 里，不会消失。
- 任务重试是**新会话**（会话 id 带派工后缀），上一次的结论只通过任务消息里的「上一轮结果（供参考）」传给 worker。
- **任务结果回复只面向发起人**：群消息只含任务标题与摘要，按行剔除 `Route:`、`Aegis Reason Note:`、`会话：`、`Session:` 等内部行；会话 id 只留在任务结果、审计与面板，不进入 outbound 文本。
- 模型路由只在会话首次创建时写入；之后主人在面板里改的模型优先，插件不会覆盖。
- 执行器没有全局并发上限；`tasks.maxConcurrent` 由 WS5b 的 `launch` effect handler 执行（达到上限时该 effect 延迟 1 秒重试，不会启动第二个运行）。

发布、安装、升级/卸载、profile 隔离与兼容矩阵见 [012 发布](012-release.md)、[兼容矩阵](compatibility.md) 和根 README。

## 9. 状态目录、数据库与锁（WS5a）

WS5a 起设置与领域状态一起持久化在 SQLite；WS5a 只打开数据库、设置服务、领域引擎与 effect 队列，不启动通道/执行器（WS5b）。

### 9.1 文件

| 路径                                          | 内容                                                               |
| --------------------------------------------- | ------------------------------------------------------------------ |
| `<stateDir>/state.db`                         | 领域状态、设置、设置历史、审计事件、effect 队列                    |
| `<stateDir>/state.db-wal`                     | WAL 日志；运行时存在，正常关闭后合并                               |
| `<stateDir>/state.db-shm`                     | WAL 共享内存索引                                                   |
| `<stateDir>/.lock`                            | 状态目录锁（目录，不是文件）；运行时存在                           |
| `<stateDir>/workspaces/<conversation-digest>` | 会话工作区的默认根（`tasks.workspaceRoot` 可覆盖；回复与任务共用） |

`stateDir` 默认 `~/.dsh-whale-chan`，由部署配置 `stateDir` 覆盖；相对路径会被拒绝，`~` 会展开。

### 9.2 schema v3（WS23 / v0.12.0）

- `PRAGMA user_version = 3`（当前 `SCHEMA_VERSION = 3`）。打开更低版本时**前向、事务内**逐级迁移：v1→v2 新增设置三张表（`settings`、`settings_history`、`settings_meta`，`CREATE TABLE IF NOT EXISTS` + `INSERT OR IGNORE` 可重复执行）；**v2→v3（WS23）只做增量**：给 `outbound` 增加可空列 `thread_key`，建立 `outbound_thread_sent(thread_key, status, sent_at)` 与额外实现索引 `decisions_status_updated(status, updated_at, id)`，并按精确证据回填旧 Outbound 的线程归属（只按 `decisions.outbound_id` 指向的决策 `thread_key` 一致非空，或唯一 `task-finish:<taskId>:` 前缀对应的 `tasks.thread_key`；歧义/无证据保持 NULL，不按正文/联系人/时间猜测）。
- **旧数据保留、重开幂等**：v3 保留全部 v2 表/行/设置/草稿/任务/Outbox/回执与设置历史；新库直接以 v3 建立最终形状，已是 v3 的库重开不重复迁移、不重复回填、不改写时间戳/状态；迁移中途失败整体 `ROLLBACK`，不留下半迁移结构。v3 只加 `outbound.thread_key` 与索引，不改设置三表形状，**不需要重新保存设置**。v0.12.1 不改 schema：`outbound.thread_key` 列、`outbound_thread_sent` 索引与回填保留仅作 schema 兼容，自 v0.12.1 起不再是审核历史读源（旧本地 thread 历史投影已退役）。
- **旧程序不能打开 v3**：数据库版本高于本插件支持时拒绝打开、不降级；重启旧版会报 `Store schema N is newer than this build supports`。**升级前必须备份**（§9.4）；**回退旧版（含 0.11.1 及更早）不能直接指向 v3 库**——停新版、保留 v3 文件用于排查、恢复升级前备份的 `state.db`（一致备份/含对应 WAL/SHM）后再以旧版启动。不支持原地删列、降 `user_version` 或忽略版本读写；仅替换程序文件不能撤销 schema 或回填。
- 设置行损坏或不再匹配 schema 时**不会**阻止启动：该 block 回退默认值并在 `GET health` 的 `settings` 检查里显示降级；用 `GET settings` 确认当前值后重新保存即可。

### 9.3 锁与单实例

- 启动顺序：创建目录 → 获取 `<stateDir>/.lock` → 打开 `state.db` 并迁移 → 构造设置/引擎/effect 队列 → 预载模板 → 探测授权 → 装配执行器/流水线 → 启动通道。任一步失败都会释放已获取的资源；授权或模板失败只让 health 变红，不启动订阅。
- 锁的 stale 阈值是 10 秒：进程崩溃后，最多 10 秒内新的实例可以接管。锁被占用时启动直接失败，日志写明 `state directory is already in use`，HTTP 返回 503；**不会**循环重启。
- 不要在插件运行时手动删除 `.lock`：那会让第二个实例与第一个实例同时写库。确认进程已退出且等待 10 秒后再处理。
- `stop()` 会释放锁并关闭数据库；`ready` 与 `stop()` 都可重复调用。

### 9.4 备份与恢复

- **停机备份**：停止插件，等 `state.db-wal` 消失（或已合并），再复制整个 `stateDir`。
- **在线备份**：WAL 模式下不能只复制 `state.db`。使用 `sqlite3 <stateDir>/state.db ".backup '<backup>.db'"`，或同时复制 `state.db`、`state.db-wal`、`state.db-shm` 三个文件。
- **WS23 schema v3 升级前备份（必须）**：先停插件（或确认无写入）再按上两条做一致备份；记录备份文件路径与时间。升级后若需回退旧版，用该备份替换 `state.db`（并移除/匹配旧 WAL/SHM，避免混用），不要在 v3 文件上删列或手改 `user_version`。正常升级不需要用户导出/重写设置。
- **DSH 0.4 宿主 workspace 存储升级前备份（WS25 / v0.14.0，重要）**：DSH 0.4 自身把 workspace 存储域升到 v3，与插件 `state.db` 无关。**首次启动 0.4 前**请备份 `<DSH_HOME>/storages/workspace.json` 与 `<DSH_HOME>/storages/schedule.json`（若可能回退旧 DSH）；旧 DSH 无法读取 v3，且含 `environment/change` 的会话日志会被旧版拒绝。回退旧 DSH 时需同时恢复这些宿主存储备份并使用旧插件（旧插件在 0.4 上会被 `incompatible-version` 拒绝）。插件 `state.db` 仍 schema v3、无迁移；不要用插件备份代替 DSH 宿主存储备份。
- 恢复时把备份放回一个**没有** `.lock` 的目录；若备份里残留 `.lock`，确认没有进程占用后删除它。
- `settings_history` 与 `events` 只增不减；`advanced.auditRetentionDays` 的清理由后续工作流实现。

### 9.5 故障排查

| 现象                                               | 原因 / 处理                                                                               |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 启动日志 `state directory is already in use`       | 另一个实例仍持有锁；停掉它，或把本实例的 `stateDir` 指到别处                              |
| `GET health` 的 `settings` 检查为 `degraded`       | 某个设置行损坏或不再匹配 schema，已回退默认值；查看 `detail` 里的 block，重新保存该 block |
| `Store schema N is newer than this build supports` | 数据库来自更新版本的插件；升级插件，或换新目录，不要手改 `user_version`                   |
| `database is locked` / 写入超时                    | 有第二个进程打开了同一个 `state.db`；检查锁与残留进程，`busy_timeout` 为 5 秒             |
| 重启后设置回到默认值                               | 确认 `stateDir` 没变、`state.db` 没有被替换；`GET settings` 的 revision 是否从 0 开始     |
| `GET state` / 其它路由返回 503 `state_unavailable` | 启动失败（目录不可写、锁被占用、迁移失败）；看插件启动日志里的 `failed to start`          |

## 10. 启动、暂停与健康（WS5b）

### 10.1 启动顺序与前置

插件启动时按固定顺序检查，任何一步失败都不会启动订阅：

1. 创建 `stateDir`、获取 `.lock`、打开并迁移 `state.db`；
2. 加载 `SettingsService`、`Engine`、`Effects` 与持久计数器；
3. `PromptStore.preload()` 读取 `prompts/*.md` **六份**模板（`safety` / `persona` / `classifier` / `reply` / `research` / `knowledge`）。**缺失或空白属于包完整性问题：health `prompts: error`，通道、流水线与 effect 队列都不装配**（不会回落到通用提示词，也不会半运行制造无效重试）；
4. `probeAuth()`：`available`、`authenticated`、`token_valid`、**账号 id**（`user_id`/`userId` 等别名）缺一不可。缺账号 id 时 health 的 `auth` 检查为 error，通道不订阅；
5. 装配 `DshSessionHost`（同时服务 worker 与回复器）、`SessionModelPool`（每线程一个可见 `whale-reply-*` 会话，工作区为该会话的 `conversation-<digest>`）、`DshResearch`、`DshTaskExecutor`（批准未选目录时使用同一会话工作区）与知识库网关（WS17；构造时不连接任何服务器），按当前目标预建启用群/单聊的工作区，注册全部 effect handler；
6. `Effects.start` → `Passes.start`（过期扫描 60 s、授权探测 5 min）→ `channel.start`；
7. 通道启动后立即把 `pending` 的 Outbound 重新入队（崩溃恢复）。

发布产物必须包含 `prompts/`；从源码树运行时会读取仓库根的 `prompts/`。`GET health` 的 `prompts` 检查直接反映这一步。

### 10.2 暂停与恢复

- 面板 `POST /whale-chan/api/monitor/pause`（`{paused:true}`）写 `monitor.paused`；组合根立即 `channel.stop()`，不再接收新消息。
- `{paused:false}` 立即重新 `channel.start()` 并把 `pending` Outbound 重新入队。暂停期间收到/已入队的 Outbound 不会丢。
- **暂停只停订阅，不取消正在运行的任务**；任务取消仍走面板的任务取消，或停止插件（停机时执行器会中止运行中的回合）。
- 修改 `targets` 或 `dws` 会在 500 ms 防抖后重启订阅；修改 `persona` 会重建回复器会话，修改 `models` 会更新路由并重建 `SessionModel`。

### 10.2.1 T3 超时的排查（TurnTracker）

如果日志显示模型 7–12 秒已经完成、插件却等到 90 秒超时，先检查 TurnTracker：DSH 会先写 inbox 的 `user/message`，再由 driver 发 `turn/start`。未认领的消息只能由**下一个** `turn/start` 认领，不能用上一轮的 `turn/end` 结算。该修复在 `05762fa`，与回复器会话是否带工具无关；不要为了“减 schema”再把回复改成无会话直连。

### 10.3 健康排查顺序

`GET health` 的 `status` 只由宿主拥有的检查决定；按下面顺序看：

| check      | 看到什么                                | 先做什么                                                                  |
| ---------- | --------------------------------------- | ------------------------------------------------------------------------- |
| `stateDir` | `not writable`                          | 检查目录权限、磁盘满、路径是否为文件                                      |
| `database` | 非 `ok`                                 | 看启动日志的迁移/锁错误；不要手改 `user_version`                          |
| `lock`     | `degraded`                              | 确认没有第二个实例；等待 10 s stale 后重试                                |
| `settings` | `degraded`                              | 按 `detail` 里的 block 重新保存；损坏行已回退默认值                       |
| `prompts`  | `error`                                 | 确认包内有 `prompts/*.md` 且非空；重新 `pnpm build`/安装 bundle           |
| `auth`     | `error`                                 | `dws --version`、`dws auth status --format json`；重新登录                |
| `channel`  | `error` / `degraded` / `ok`（idle）     | `ok` 的 disabled/paused/idle 是正常状态；`degraded` 才看通道日志与目标 ID |
| `effects`  | `degraded`（有 dead 行）                | 查 `effects` 行的 `last_error`；修复后重新触发对应动作                    |
| `executor` | `degraded`（unknown，仅 API-only 模式） | 正常插件运行时应为 `ok`；检查两套 preset 是否生效                         |

`dws.available`/`dws.authenticated` 是顶层汇总；`monitor.running` 是真实通道状态。日志不包含消息正文、账号 id 或 token。

Windows 上 `auth` 为 `error` 但终端里 `dws --version` 正常时，先看通道日志里打印的解析后 `dws command`：若它仍是 `dws` 而不是绝对路径，说明宿主 `PATH` 与 npm 目录都没命中，按 §2.2 检查 `where.exe dws` 或直接设置 `dws.binaryPath`。

### 10.4 单实例与已知限制

- 同一 `stateDir` 只能有一个实例；第二个实例启动失败（`already in use`），不会排队重试。这是有意的：两个进程同时消费同一账号的事件会重复回复。
- v1 **没有历史补拉**：只处理启动后 `dws` 能消费到的消息，不补拉过去对话。
- v1 的本地通知只写 `notice` 审计事件，**不创建 DSH 收件箱会话**；投递 unknown/failed 需在审计里核对后人工处理，插件不会自动重发。
- **审核草稿（v0.12.0 起）**：`review` 草稿由面板「审核」页处理——只读查看草稿原文、目标与最近 5 条历史（v0.12.1 起为目标会话的 DWS 只读最近可读文本；不读本地 `messages`/`outbound`），只能**原样批准**经 `ReplyReviewService → Engine.queueReply → Outbound → send effect` 入队或**驳回**（终态 `rejected`，零 Outbound/零 send）。不提供编辑、换目标、批量、驳回理由、撤回或重发；无实时推送（手动刷新+分页）；历史不可用/目标缺失时禁用批准、保留驳回；批准不重查设置、不撤销已入队发送，成功只到 `sending` 入队、`sent` 才表示通道确认、`unknown` 不重发。管理与命令见 §10.8 与 [005 面板](005-panel.md) §3.9。
- **归档会话不删数据，也不可回滚**：目标页「归档会话」只把工作区里的会话从可见面隐藏，不删目录/文件/日志，不提供 unarchive；当前回复会话被归档后，下一条消息换新回复器会话（被拒绝的运行中会话继续使用），在 DSH 手动移除工作区后下一次回复/任务会重建记录。勾选 `stopActivity` 会取消运行中的回复与任务（任务可能失败）。详见 [013 安全基线](013-security.md) §10 与 [005 面板](005-panel.md) §3.4。
- **模板缺失 = 插件不可用**：这是包完整性问题，不是运行时配置；health 的 `prompts` 为 error，通道与任务都不工作。修复方式是重新安装完整 bundle，而不是改设置。
- 通道健康把「禁用监控 / 主人暂停 / 没有 enabled target」都视为正常 idle（`ok`）；只有「应有订阅却 stopped」才是 `degraded`。启用 targets 为 0 时 `monitor.running` 仍为 `false`，这是事实而非故障。

### 10.5 升级到 0.10.0

0.10.0 是**宿主契约适配版本**（WS20）：它让同一个 bundle 同时被 DSH `0.2.1-rc.5` 与 `0.3.0-rc.1` 接受，不改变任何产品行为。

- **宿主要求**：DSH Desktop `0.2.1-rc.5` 或 `0.3.0-rc.1`（`engines.dsh = "^0.2.1-rc.5 || ^0.3.0-rc.1"`）。`0.2.2`–`0.2.9`、其它 `0.3.x` 与 `0.4.x` 及以后**未验证**，不要自行假定可用。**升级顺序很重要**：v0.9.0 的 `engines.dsh` 只接受 `^0.2.1-rc.5`，所以先升 DSH 到 `0.3.0-rc.1` 再升插件，中间会有一段插件被 `incompatible-version` 停用的窗口；反过来（先升插件到 0.10.0）则可以无窗口过渡。
- **生效方式**：先 `pnpm install --frozen-lockfile && pnpm build`，再让宿主重新求值 bundle。在 `0.3.0-rc.1` 上实测：`plugin_manager set_bundle(enabled=true)` 返回 `application: applied`，**不需要重启 DSH**；如果是直接替换 profile 里 `lib/` 下的产物，仍应停用→启用一次 bundle（宿主与客户端包都在 `lib/`，运行中的进程不会热替换已加载的模块）。重载后侧栏出现「DSH助理」，设置页仍是 8 个子块，面板仍是 8 个页签。
- **无需迁移**：`SCHEMA_VERSION` 仍为 2，没有新表、新列或迁移脚本；设置仍 **64 字段 / 11 block**、管理 API 仍 **24 条**、面板仍 **8 个页签**、`cordis.patch.yml` 未改。`delivery`（v0.9.0 引入）等既有设置行的解析方式不变，**不需要重新保存设置**，历史任务、审批、审计与会话 generation 都不受影响。
- **管理路由的 `auth` 语义（本版唯一涉及安全的改动）**：DSH `0.3.0` 把 `webServer.register` 的 `auth` 默认值改成 `'required'`，`/whale-chan` prefix 路由现在显式声明 `auth: 'anonymous'`。**这不是新增匿名暴露**：宿主 `webserver/authorize` 的 Host/Origin 信任栅栏仍在最前面，`anonymous` 只跳过凭据认证，插件自己的 `x-whale-chan-request: 1` 守卫仍是 handler 内的准入判断（不发 CORS 头、不处理 preflight），因此可达集合与 v0.9.0 相同。`0.2.1-rc.5` 的 `register` 会忽略这个键，运行时行为不变。详见 [013 安全基线](013-security.md) §14。
- **回退注意（重要）**：回到 v0.9.0 在 `0.3.0-rc.1` 上会**重新被拒绝装载**（它的 `engines.dsh` 只有 `^0.2.1-rc.5`），bundle 再次被停用——也就是说 0.3.0 宿主上只能停留在 0.10.0 或更新版本，回退前必须同时把 DSH 降回 `0.2.1-rc.5`。数据层没有障碍：schema 仍是 2，`state.db`、工作区与会话都能被 0.9.0 打开；`0.2.1-rc.5` 宿主上的回退不受本版影响。完整回滚步骤见 [012 发布](012-release.md) §8。
- **本版证据**：`pnpm typecheck` 0 错误；`pnpm test` **74 files（73 passed + 1 skipped）/ 1180 passed / 3 skipped**；`pnpm build` 成功；`pnpm pack:check` 16 artifacts / icon 711 bytes；`docs/011` 生成无差异。真机侧在 `0.3.0-rc.1` 上完成装载、启用、8 页签渲染与四条只读路由 200 的观察，**但真实钉钉订阅/收发/任务执行未验证，`0.2.1-rc.5` 本轮也没有重跑**。见 [WS20 测试报告](test-reports/WS20.md)。

> 历史（v0.9.0）：升级到 0.9.0 时无迁移、需重载，新增 `delivery` block 与只读投递视图。它的文件发送只有 fake `dws` 夹具与单元/集成测试证据，真实文件发送与收件未验证；相关建议（先开 `advanced.dryRun` 观察一次投递记录，注意 dryRun 的 `skipped` 是终态、同一任务不会补发）仍然适用，见 [WS19 测试报告](test-reports/WS19.md)。

### 10.6 升级到 0.10.1（已合并到 main 并打 annotated tag v0.10.1，未发布 npm）

0.10.1（WS21）修复 **Windows npm `dws.cmd` 把多行回复正文静默截到首行、却仍返回成功回执** 的缺陷：文本正文（普通回复与任务完成回帖共用发送层）不再作为 `--markdown <正文>` 的 argv 值，而是经子进程 stdin 以 UTF-8 原文传给 `dws`，argv 固定为 `… --yes <target> --body-stdin --markdown - [--profile <name>]`。没有单行特例、自动回退或配置开关；文件发送与无正文路径未改。

- **版本状态**：`0.10.1` 已通过 PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）以 merge commit `8ab09072396ac01e18016d820f800ee10c380179`（`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）合并到 `main` 并同步 `origin/main`，**annotated tag `v0.10.1` 已创建并推送 `origin`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800）；未发布 npm、未创建 GitHub Release**；来源分支 `fix/ws21-dws-body-stdin` 与 worktree 目录 `dsh-dd38669f-2b5e` 仍保留未删除（实现 `b8cd762` + `0d48439`）。合入后主检出的重建/独立验证已由 `main-rebuilder` 实跑（见 [WS21 报告](test-reports/WS21.md) §4.5；官方 `pnpm format:check` 在主检出因被忽略的嵌套 worktree 副本 exit 1，属环境性非绿项）；用户已于 2026-12-15 人工重启 DSH；重启后 09:20Z 只读 HTTP 核验运行实例报告 `0.10.1`、健康检查全绿（channel `idle: no enabled targets`；`startedAt` `2026-12-15T09:17:57.002Z` 晚于重建产物 mtime），磁盘/元数据/运行实例三者已对齐 `0.10.1`（详见 [WS21 报告](test-reports/WS21.md) §4.6）；真实钉钉送达/渲染与真实文件发送仍未验证，未真实发送/订阅；合并坐标回填提交见 git log。
- **宿主要求与生效方式**：与 0.10.0 相同（DSH `0.2.1-rc.5` / `0.3.0-rc.1`，`engines.dsh` 未改）。`pnpm install --frozen-lockfile && pnpm build` 后让宿主重载 bundle；本次未改设置、前端或依赖。
- **无需迁移**：schema 仍 2，无新表/列；设置仍 64 字段 / 11 block，管理 API 仍 24 条，面板仍 8 页签，`cordis.patch.yml` 未改；`docs/011` 由 `pnpm docs:settings` 重生成且零 diff。不需要重新保存设置或重启迁移。
- **`dws` 版本与证据**：自动化测试与 Windows `.cmd` 包装对照只驱动 fake `dws`（旧 argv 多行只到首行；新 stdin 大正文逐字节相等）。真实 CLI 仅做**非发送** `--dry-run`：v1.0.71 `.exe` 与 v1.0.72 `.cmd` 均接受该形状（`executed:false`、`preview_kind:"plan"`，计划正文与 stdin 逐字节相等）；**真实送达/渲染、真实超限、旧版 v1.0.66 的 stdin 支持、真实 profile+stdin、macOS/Linux 未验证**。正式放量前仍需按 [012 发布](012-release.md) 的 T2 在授权的测试目标补验。
- **回退到 0.10.0**：无数据障碍（schema 仍 2）；但会重新带回 Windows shim 截断多行正文且回执成功的缺陷，回退期间不要经 `.cmd` 发送多行正文。详见 [WS21 设计](pr/WS21-dws-body-stdin.md) 与 [WS21 测试报告](test-reports/WS21.md)。

## 11. 本地知识库 MCP（v0.7.0）

v0.7.0 增加一个可选的本地知识库通道：面板「知识库」页配置本地 MCP 服务器（最多 3 台，0 台即 no-op；HTTP JSON-RPC），问题类消息的检索会同时查询网页与这些服务器。**不配置就是 no-op**，不影响安装、启动与回复；六份提示词模板在所有安装里都会于启动时全部预载，只有回复渲染时是否出现知识库段是条件性的。它没有独立的健康检查项，也没有后台常驻进程。

### 11.1 配置

1. 确认 MCP 服务已在本机运行（示例为 OntoRAG：`http://127.0.0.1:51154/mcp`）。
2. 面板「知识库」→ 启用总开关 →「添加服务器」，填地址、认证方式与认证头、API Key、查询工具、查询参数名与可选附加参数（如 `{"mode":"mix"}`）。
3. 保存 →「测试连接」应显示延迟与「已找到查询工具」→ 用「检索测试」验证一次真实查询。
4. 想让回复用上它，不需要再改其它设置：问题类消息在需要检索时会自动并行查询；总开关或该行 `enabled=false` 时跳过。

字段、协议范围、降级矩阵与 OntoRAG 细节见 [015 本地知识库 MCP](015-knowledge-mcp.md)；安全边界（密钥存放、只读工具、响应与超时上限）见 [013 安全基线](013-security.md) §12。

### 11.2 排障

| 现象                   | 处理                                                                           |
| ---------------------- | ------------------------------------------------------------------------------ |
| `unauthorized`         | key/认证方式与该服务器不匹配；核对 `auth`、`authHeader` 并在服务端轮换后重填。 |
| 连接被拒 / `network`   | 服务未启动、端口不对（示例 51154）、或路径漏了 `/mcp`。                        |
| 服务器返回 422         | 服务器侧 provider 未配置（常见于 OntoRAG 的 embedding/LLM），先在服务端修好。  |
| `timeout`              | 该行 `timeoutMs` 调大（上限 30000）；仍超时看服务端日志。                      |
| `未找到查询工具`       | `tool` 与服务器实际工具名不一致；测试结果会列出可用工具名。                    |
| 测试/检索按钮变灰      | 草稿有未保存修改（先保存），或总开关关闭。                                     |
| 重启后状态显示「未知」 | 状态是进程内缓存；点一次「测试连接」或等后台预热。                             |

> 知识库不对 `GET health` 贡献检查项：它是否可用只影响检索结果，不影响插件启动、通道或任务。真实 key 只存在于本机 `state.db` 与面板输入框，不要写进日志、截图或工单。

### 10.7 升级到 0.11.x（WS22 全部会话；v0.11.0 已合并 `main` 6d7c3f8，v0.11.1 已合并 main `1d2702b` 并带 annotated tag `v0.11.1`）

> **状态校正（2026-12-16）**：v0.11.1（WS22-fix1）已合并到 `main` `1d2702b`（`chore(merge): ws22 all-conversations self-chat fix`，parents `6d7c3f8` + `8d5a32b`）并有 annotated tag `v0.11.1`；下方“修复候选/未合并 main/未打 tag”等文字是合并前分支快照，保留不改写。测试/兼容历史事实保留；当前版本状态见文首、§10.9（v0.12.1）与 §10.10（v0.14.0）；v0.12.0 历史记录见 §10.8。

- **状态**：v0.11.0 已合并 `main`（merge `6d7c3f8`，`chore(merge): ws22 all conversations monitoring`，parents `5ad6e66` + `715f006`；提交链见 [012 发布](012-release.md) §0；未观察到 annotated tag `v0.11.0`，未发布 npm）。运行实例报告 `0.11.0`；真实运行只读到：通道 `@all` 两全量流 ready、`dws event status` `o2o_all received=2 dropped=0`、state.db 仅一条 group-all 未 @ 消息且正确 `deferred/not_addressed`，无 DM 消息/决策（见下运行缺陷）。**当前修复候选 v0.11.1（WS22-fix1）**：分支 `fix/ws22-all-self-chat`（worktree `ws22-self-chat-fix`，基线 `main` `6d7c3f8`），修复提交 `99711b4`，文档/版本提交在其后；**未合并 `main`、未写主工作区、未打 tag、未发布 npm**。`engines.dsh` 与 `dsh.compatibility` 仍为 DSH `0.2.1-rc.5` / `0.3.0-rc.1`，依赖与 `cordis.patch.yml` 不变；修复未改用户运行态 state.db/设置。
- **生效方式**：安装/更新对应分支后 `pnpm install --frozen-lockfile && pnpm build`，再让宿主重新求值 bundle（桌面端安装/重载步骤同 §1/发布文档；直接替换 profile 的 `lib/` 时停用→启用一次）。宿主重新装载后 `GET state` 应报告对应版本（v0.11.0 已由运行实例报告 `0.11.0`；v0.11.1 尚未在运行中的 DSH 重载验活，预期报告 `0.11.1`）。修复后的真实自聊回复尚待 lead 真机验收。
- **新增什么（v0.11.0）**：目标页可「添加全部会话」（`kind='all'`、固定 id `@all`、至多一条，新行默认 `replyMode='review'`、`mentionOnly=true`、`approvalMode='manual'`）。启用后 `DingTalkChannel` 启动两条独立的物理单键订阅（`user_im_message_receive_group_all` 与 `user_im_message_receive_o2o_all`，各一个子进程、独立 ready/重启/清理），`health()` 把两流聚合为一个逻辑目标 `@all` 的 `TargetHealth`。目标页可关闭/删除该行，订阅随之停止；历史消息、会话、任务、审批、工作区与注册表**不删除**。目标发现/校验/保存/设置字段（64 字段 / 11 block）、API 路由（24 条）、schema（v2）与面板页签（8 个）数量均不变。
- **行为要点（v0.11.1 修订后的最终语义）**：无 enabled 的 at-me/显式群行/显式 dm 行覆盖时，`all` 行的群 @ 与单聊按 `all.replyMode` 处理（默认 `review` 草稿；显式 `auto` 自动回复）。**覆盖优先级（v0.11.1）**：`all` 启用时只有 **enabled** 的显式行能覆盖 `all`；disabled 的显式 `at-me`/`group`/`dm` 行被忽略（不返回、不报 `target_disabled`），由 enabled `all` 行接管。具体：群 @（所有来源）优先取 enabled 的 `at-me` 行；否则取同会话 enabled 的显式 `group` 行（即使 `replyMode='off'`）；否则 `all`。单聊全量上下文中，线程绑定的显式 `dm` 行仅 enabled 时生效；身份匹配只取 enabled 的 `dm` 行（`open:<openDingTalkId>` 可精确命中，裸 `userId` 行在 open-id-only 全量单聊首条先到时无法证明身份，回落 enabled `all` 行策略，第一版已知限制）；否则 enabled `all`。**`all` 被禁用或删除时完全保留旧规则**：显式 group/dm 行不管 enabled 都优先，disabled 显式行仍治理并报 `target_disabled`（`fromAll` 历史消息旧 fallback 不变）。**分类前早停**：只有在治理行是 enabled `all` 且未 @ 的群消息且 `(all.mentionOnly || reply.requireMentionInGroups)` 为真时于模型前 `defer(not_addressed)`（消息/线程/决策仍落库，零分类调用）；enabled 显式 `group` 行（含 `replyMode='off'`）、enabled at-me 覆盖、已 @ 消息、单聊、普通 at-me 与 `all` 禁用/删除时不早停（仍走原分类/任务捕获/闸门）。**v0.11.1 起 `all` 启用时 disabled 显式群行不再挡早停**，未 @ 消息由 enabled `all` 治理并可早停；`all` 未启用时 disabled 群行仍不早停。消息仍归一化为具体 `group`/`dm`，`targetId='@all'`。**自聊输入（v0.11.1）**：全量单聊流（`o2o_all`）中被 `ownerUserId` 等值或 `ownerNick` 严格相等识别为主人的消息继承显式自聊放行，作为自聊输入继续（按 `all`/enabled 显式行策略回复或草稿；回帖回流由 `isEcho` 判 `deferred/echo`，模型不调用）；全量群流（`group_all`）主人自己的消息仍过滤 `self`；普通显式目标与显式自聊 dm 旧路径不变。识别不出主人时 all-dm 不会过滤，而按普通 DM 进入（SF-2 边界，见 [002](002-authorization.md) §11.6）。无标题全量群线程标题为 `@全部`，工作区仍按会话语义“一个会话一个目录”惰性创建（`conversation-<digest>`，标题 `钉钉 · @全部 · <8 位线程摘要>`），`all` 行不预建、不归档（`per_conversation_workspace`），任务/回复/HTTP 批准共用目录，`all` 行备注不当作会话名。
- **运行反馈的缺陷与修复（v0.11.1）**：用户启用全部会话后，通过会话 `owner-staff-id`（等于 `dws auth status` 的 `user_id`，主人自己的账号；既有自聊线程 `dm:owner-open-id`，title 测试主人，`thread.targetId=owner-staff-id`）发消息无回复。v0.11.0 运行态 `o2o_all received=2 dropped=0` 但 state.db 无 DM 消息/决策：全量单聊事件 sender open id 与 owner staff id 不同，靠 `ownerNick` 命中 `selfByNick` 被旧 `skip:'self'` 丢弃；且旧线程绑定的已 disabled 显式 dm 行不看 enabled 被 `findTargetRow` 返回 → `target_disabled`。v0.11.1 修复后：保持原设置（旧显式 dm 行 disabled + `all` enabled）时旧线程由 enabled `all` 治理（默认 `review` 草稿不发送；`all.replyMode='auto'` 则自动回复到 `open:<owner open id>`）；若显式测试主人 dm 行保持 enabled（`auto` + `auto-approve`）则仍优先于 `all` 自动回复/审批。合成与集成测试覆盖该场景；真实账号修复后验收由 lead 之后执行。
- **升级/配置建议**：`all` 行默认不自动存在，需用户在目标页显式「添加全部会话」并保存；首次开启前确认 `advanced.dryRun`、`all.replyMode`（默认 `review`）、`approvalMode`（默认 `manual`）与测试目标，避免把 TTL 内补收的旧消息当实时新消息。第一版**不做开启时间水位**：关闭只停订阅；重开可能补收 `dws.eventTtlHours`（默认 24，范围 1–720）内从未记录过的新消息，受当前策略约束，靠 `message_id` 去重；要严格“只处理开启之后”需后续独立契约。**v0.11.1 运营提示**：`all` 启用时停用单条旧显式行不会排除该会话（由 `all` 接管）；要停止全量监控请停用/删除 `all`，要对个别会话关闭自动外发可保留 enabled 显式行并设 `replyMode='off'` 或合适 `mentionOnly`/`approvalMode`。自聊输入放行不绕过发送者名单/广播/限流/防环/审批；名单仍只按交付 `senderId` 精确匹配（只填通讯录 userId 对 open-id-only 发送者不命中）。
- **回退注意（重要）**：`state.db` schema 仍 2，无须迁移，历史数据可被 0.10.1 打开。但 v0.10.1 及更早版本的 strict 目标行 schema 不识别 `kind='all'`：带 `all` 行回退时旧版读 `settings` 会把整个 `targets` 块回读为默认 `rows=[]` 并记录 warning（未重新保存时库中原始行保留，重新升级可恢复；回退期间不要保存目标块）。**建议先停用/移除 `all` 行再回退**；升级本身无数据迁移，单聊/群/@我 旧行缺省 `replyMode` 仍为 `auto`，默认设置快照不变。**从 v0.11.1 回退到 v0.11.0 无数据/设置变化但会恢复两个缺陷（all-dm 自聊输入被丢、disabled 显式行压住 all）**，不建议作为绕过。
- **验证摘要（自动化/假 `dws` + 真实 normalizeEvent/Runtime/SQLite/effects，不是活体验收）**：v0.11.0 经独立审核后最终为 75 passed + 1 skipped（76 files）/ 1317 passed + 3 skipped、聚焦 16 spec 421 passed（完整见 [WS22 报告](test-reports/WS22.md)）。**v0.11.1 修复候选（本次）**：`pnpm typecheck` 通过；`pnpm test` **75 passed + 1 skipped（76 files）/ 1326 passed + 3 skipped（1329）**（较 v0.11.0 净增 9 条：`brain-policy` 53→57、`pipeline-all-conversations` 19→24；`channel-normalize` 41 条但修订 2 条旧断言并扩充自聊矩阵；旧 disabled-group 期望另改写 2 条、pipeline 1 条）；原 16-spec 聚焦组 **430 passed**（v0.11.0 421+9；另扩展 17 spec 含 brain-classifier/core-engine 447 passed）；`pnpm build` 成功；`pnpm pack:check` 16 artifacts / icon 711 bytes（版本断言 `0.11.1`）；`pnpm format:check` 全绿；`pnpm docs:settings` 后 `docs/011-settings-contract.md` 无差异（生成 64 字段）；管理 API 24、设置 64 字段/11 block、schema v2、8 页签。完整逐条实际输出、失败/改写旧期望理由与未验证项见 [WS22-fix1 报告](test-reports/WS22-fix1.md)。**v0.11.1 的真实账号验证（自聊事件入库、真实回复送达、真实回声、群流 self 过滤、任务/审批等）尚未进行，由 lead 之后执行；修复尚未在运行中的 DSH 重载/人工点验。**

### 10.8 历史升级记录：0.12.0（WS23 消息审核收件箱；已通过 PR #3 合并到 `main` `c05a880`，已构建/验证；未打 tag、未发布）

- **状态与坐标**：v0.12.0 已通过 PR #3（https://github.com/Yeying-official/dsh-whale-chan/pull/3，审核结论通过可合并）合并到 `main`，merge commit `c05a880`（parents `1d2702b` + `6d972c1`；提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`）；目标版本 `0.12.0`（`package.json`、`PLUGIN_VERSION`、`check-pack` 三处）；已构建/验证；未打 tag、未发布 npm。合并后 lead 在主检出 `main` `c05a880` 实跑 `pnpm check` exit 0（80 passed + 1 skipped 文件 / 1424 passed + 3 skipped tests，Duration 47.69s；`git status` 干净）；后续仅文档坐标回填提交见 `git log`。未在运行中的 DSH 重载本分支 bundle；未修改用户运行态 `state.db`/设置。
- **新增/变更**：面板新增「审核」页签（第 3 个，位于会话之后，hash `#reviews`）：只读展示 `drafted` 草稿原文、目标与同线程最近 5 条历史；批准/驳回均需只读确认弹窗，单请求防重，pending/焦点圈定/Esc 禁用，live region 常驻；超时/网络失败不自动重发 POST，先重载并只读跨页完整核对。管理 API 24 → **27 条**（`GET reviews`、`POST reviews/:id/approve`、`POST reviews/:id/reject`）；领域新增终态 `rejected`、`Engine.rejectDraftReply`、`Engine.queueReply` 可选人工来源（追加 `reply.approved`，保留 `reply.queued`）、`Outbound.threadKey`；`ReplyReviewService` 为审核唯一服务入口，批准不重跑模型/闸门、只取库内原文与持久目标，窄口径 fail-closed；设置仍 **64 字段 / 11 block**，`cordis.patch.yml`、依赖、`engines.dsh`、`dsh.compatibility` 未改。
- **迁移与回退（重要）**：`state.db` schema v2 → **v3**（`outbound.thread_key` 可空列、`outbound_thread_sent(thread_key,status,sent_at)`、额外 `decisions_status_updated(status,updated_at,id)`；只按精确证据回填，歧义/无证据 NULL；迁移失败回滚，v3 重开幂等）。升级前必须按 §9.4 做一致备份；旧版程序（≤0.11.1）拒绝打开 v3。**回退方法**：停 v3 插件并保留当前 v3 文件用于排查，恢复升级前备份的 `state.db`（含一致 WAL/SHM 或停机整目录备份），再用旧版启动；不支持删列/降 schema/手改 `user_version`。
- **生效方式**：`pnpm install --frozen-lockfile && pnpm build` 后由宿主重新求值/重载 bundle（直接替换 profile `lib/` 时应停用→启用一次）；当前未在运行中的 DSH 做本分支装载/重载验证。运行后 `GET state` 应报告 `0.12.0`，健康检查 `database` 应为 schema v3。
- **验证摘要**：实际自动化/构建/打包/格式/docs:settings 结果及 final-verifier 于 HEAD `b1cd704` 的最终独立实跑证据（首次 `pnpm check` exit 0，80 passed + 1 skipped 文件 / 1424 passed + 3 skipped tests，38.28s；`format:check`/`pack:check`/`docs:settings`+`docs/011` 无 diff 均 exit 0；完成后工作树干净；仅 `tests/state.spec.ts` forks worker 清理告警，16/16 passed、整体 exit 0，无断言失败）见 [WS23 测试报告](test-reports/WS23.md) §10（合入前 final-verifier）与 §11（合并后 lead 在 `main` `c05a880` 主检出实跑 `pnpm check` exit 0，Duration 47.69s；stderr 仅 tsdown ESM 建议 WARN 与 vitest forks worker 清理告警 `passes.spec.ts`/`reply-review.spec.ts`，均 passed、整体 exit 0；`git status` 干净） 与 `CHANGELOG.md [0.12.0]`；**未验证**：真实钉钉账号发送/回执、真实浏览器/真机面板 E2E、真实读屏软件；历史无归属 Outbound 不进审核历史，仅 `sent` 入历史、每线程最多 5 条；损坏行接口映射有既有非阻断 Minor。

### 10.9 升级到 0.12.1（WS23 审核历史目标会话纠正 · 已合并 `main` `c2ca023`；已构建/验证；未打 tag、未发布）

- **状态与坐标**：**v0.12.1 已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；未打 tag、未发布 npm/GitHub Release**。分支 `fix/ws23-review-history-conversation`（worktree `dsh-4a7cc911-900c`），基线 `main` `b68627d`，代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`；独立规格/质量复审通过；合并前独立 verifier 于 `70e3ff0` 全门禁通过；合并后 lead 于 `main` `c2ca023` 主检出实跑 `pnpm check` exit 0（typecheck 0 错误，Vitest 81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests，Duration 41.97s；build 成功 `lib/client.js` 377.46 kB/gzip 78.36 kB、`lib/index.js` 550.53 kB/gzip 155.85 kB、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN）。本次仅文档合并坐标回填提交见 `git log`。
- **版本/变更**：`0.12.0 → 0.12.1` 三处（`package.json`、`PLUGIN_VERSION`、`check-pack`）；审核历史不再由本地 `messages`/`outbound` 按 `thread_key` 拼，改由 `src/channel/chat-history.ts` 只读调用 `dws chat +chat-messages` 读取目标会话最近 5 条可读文本（群 `--group <conversationId>`；单聊按 peer `--open-dingtalk-id`/`--user`；`--limit min(100,max(50,wanted*10)) --order desc --no-reactions --format json` + profile；无写命令/发送）。同秒以 raw desc ordinal 为权威（时间升序旧→新、不按 messageId）；合法空文本/媒体/系统消息跳过；partial/truncated/failures/非 JSON/非零退出/超时/spawn error/跨群 cid/混合 DM cid/坏 id·时间/非 string text 整段 fail→该目标 unavailable。`review-read.ts` DB 只读 decisions/messages/threads（无本地回退）；每页目标并发上限 8、单目标 4s、整页 12s，失败只降级该目标卡并保留已完成结果；`ReplyReviewService.list` 异步、GET await，wire shape/错误码不变（历史不可用仍 200），POST approve/reject 同步边界不变；客户端/UI 文案不变。真实根因与全部细节见 [WS23-fix1 测试报告](test-reports/WS23-fix1.md)。
- **兼容与升级**：无 schema/API/设置/客户端变更；管理 API 27、9 页签、64/11、schema v3、`engines.dsh`/`dsh.compatibility`/依赖/`cordis.patch.yml` 不变。合并后从 v0.12.0 切到 v0.12.1 只需 `pnpm install --frozen-lockfile && pnpm build` 并重载 bundle；运行后 `GET state` 应报告 `0.12.1`，健康 `database` 仍 schema v3。**`outbound.thread_key` 列、`outbound_thread_sent` 索引与回填保留仅 schema 兼容，自 v0.12.1 起不再是审核历史读源**。升级前备份与回退规则沿用 §9.4（v3 单向，旧程序不能打开）。
- **验证证据（修复分支；自动化 + 文档/版本 + 合并后主检出）**：聚焦 `channel-chat-history` 16、`review-read` 25、`reply-review` 36、`pipeline-review` 13、`api-routes` 47、`contract` 15 相关 6 文件 152 passed；`client-reviews` 25 通过（客户端未改）；修复分支全量 `pnpm test` 独立复跑多次 **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**（唯一 skip 既有 `knowledge-live`）；高负载偶发既有 5s timeout / vitest worker 清理提示，重跑全绿（如实记录）。真实 DWS 只读冒烟：群 `cidRWVQA+…` 最新 5 条真实同秒顺序与 raw desc 反转一致；DM 两类（open-id/user）成功，其中实际 cid 与存储 cid 不同仍成功；无真实发送/写入。独立审核两轮修复与 PASS 记录见报告 §4。文档/版本提交 `70e3ff0` 后实跑 `pnpm docs:settings`（exit 0，64 fields）、`pnpm format:check`（exit 0）、`pnpm pack:check`（exit 0，16 artifacts, icon 711 bytes，版本断言 0.12.1）、`pnpm typecheck` 与全量 `pnpm test`（exit 0，Duration 33.87s）见 [WS23-fix1 报告](test-reports/WS23-fix1.md) §5；**合并前独立 verifier 于 HEAD `70e3ff0` 全门禁通过（check exit 0、1450+3、format/pack/docs:settings 零差异）；合并后 lead 于 `main` `c2ca023` 实跑 `pnpm check` exit 0（81/1450+3、Duration 41.97s、build 成功、无 worker 清理告警、仅 tsdown ESM 建议 WARN）**。未打 tag、未发布；后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行）。
- **未验证/限制**：真实浏览器/DSH 桌面面板 E2E、真实钉钉发送/回执 E2E、读屏均未做；未改用户运行时 `state.db`；已合并 `main` `c2ca023`，未打 tag、未发布。历史每次仅一页 DWS `desc` 窗口（50–100 行；wanted=5 时 50），一页可读不足 5 条返回已有、未做第二页续读；历史不缓存不落库；服务端批准 API 仍仅依持久 target/context 校验、不因历史不可用拒绝，UI 保留 unavailable 禁用批准并提示、仍可驳回。

### 10.10 升级到 0.14.0（WS25 DSH 0.4.0-rc.2 兼容；已通过 PR #8 合并 `main` `93480b67`）

- **状态与坐标**：版本 `0.14.0`（`package.json`、`src/shared/limits.ts#PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处）；已通过 [PR #8](https://github.com/Yeying-official/dsh-whale-chan/pull/8)（state MERGED，mergedAt `2026-12-30T05:53:01Z`）合并到 `main`，远程 merge commit `93480b67b6d9f47676883c441807e7020dfaede9`（base `main` 之前为 `9273d21`，PR head 为 `a8c14cc`）；文档回填 PR #9（head `44500d7`，state MERGED，mergedAt `2026-12-30T06:11:31Z`，远程 merge commit `7ead6d75fe5f27d5d7928ef6f53501947b72d992`）已合并 `main`，本机主检出已同步 `origin/main` `7ead6d7`。已构建/验证并完成真实 DSH `0.4.0-rc.2` 装载/启用、只读 HTTP 与浏览器面板验收；未打 tag、未发布。本次仅文档回填，回填提交见 `git log`。
- **宿主要求**：DSH Desktop `0.4.0-rc.2` 为本次目标（Windows x64；`engines.dsh = "^0.2.1-rc.5 || ^0.3.0-rc.1 || ^0.4.0-rc.2"`，所有 DSH peer 同步，`dshReleases` 三条）。`0.2.1-rc.5`/`0.3.0-rc.1` 保留为历史验证区间、本轮未重跑；其它 `0.4.x` 未验证。**`0.13.0` 及更早的插件不接受 `0.4.0-rc.2`**，会被宿主以 `incompatible-version` 停用整个 bundle。
- **升级顺序**：推荐先在当前可用宿主（`0.3.0-rc.1`/`0.2.1-rc.5`）上把插件升到 `0.14.0`（它同时接受旧宿主），再升级 DSH 到 `0.4.0-rc.2`，避免中间窗口；若先升 DSH，插件会先被 `incompatible-version` 拒绝，直到安装 `0.14.0` 并重载才恢复。升级 DSH 前先按 §9.4 备份宿主 `workspace.json`/`schedule.json`（若可能回退旧 DSH）。不要把未验证的其它 `0.4.x` 直接用于生产。
- **生效方式（profile link / 重建 `lib/`）**：合并后已在 `main` 主检出执行 `pnpm install --frozen-lockfile --store-dir 'E:\.pnpm-store\v11'`（exit 0）与 `pnpm build`（exit 0，`lib/index.js` 561.56 kB / gzip 160.61 kB、`lib/index.d.ts` 0.90 kB、`lib/client.js` 378.02 kB / gzip 78.46 kB）；由 Lead 通过 `plugin_manager install_bundle` 从主检出路径安装/启用，当前 profile 的 `dsh-whale-chan-assistant` 为 `link:E:\DSHWork\dsh-Whale-chan-Assistant`、enabled true（不再指向旧 worktree `dsh-3f0bea02-9384`）。**只改源码或只切链接而不重建 `lib/` 不会生效**；更新时停用→启用或重启使宿主重新求值 bundle。
- **兼容声明与无合约变更**：管理 API 仍 **27 条**、设置仍 **64 字段 / 11 block**、面板仍 **9 页签**、`state.db` 仍 **schema v3**（无迁移）；`cordis.patch.yml` 未改，无设置字段/DB/schema 变更，前端设置界面无需变更（WS24 人设页行为保持）。DSH 0.4 `webServer.register` 默认仍 `required`，插件继续显式 `auth: 'anonymous'` + 自有 `x-whale-chan-request: 1` 守卫，不新增匿名面/数据面/权限。`scripts/check-pack.mjs` 兼容 npm 12 的 `npm pack --json` 对象形状并 fail-closed；`pnpm pack:check` 在 npm 12.2.3 下为 16 artifacts / icon 711 bytes。
- **0.4 workspace 存储 v3 备份/回退注意**：DSH 0.4 自身把 workspace 存储域升到 v3，不是插件 `state.db`。首次启动 0.4 前备份 `<DSH_HOME>/storages/workspace.json` 与 `schedule.json`；旧 DSH 无法读 v3，且含 `environment/change` 的会话日志会被旧版拒绝。回退旧 DSH 时需同时恢复这两份宿主存储备份并使用旧插件（旧插件在 0.4 上会被拒绝装载）。插件 `state.db` 仍 schema v3、无迁移，回退到 `0.13.0` 等旧插件在旧宿主上无需改库；不要用插件备份代替宿主存储备份。
- **验证摘要**：`pnpm typecheck` exit 0；聚焦 7 文件 **155 passed**（`workspace-registry` 12、`compat-types` 1、`executor-session` 28、`contract` 15、`workspaces` 35、`session-recovery` 30、`session-archive` 34）；全量 `pnpm test` **83 passed + 1 skipped 文件 / 1491 passed + 3 skipped 用例**（唯一 skip `knowledge-live`）；`pnpm build` exit 0（`lib/index.js` 561.56 kB / gzip 160.61 kB、`lib/index.d.ts` 0.90 kB、`lib/client.js` 378.02 kB / gzip 78.46 kB）；`pnpm pack:check` exit 0（npm 12.2.3，16 artifacts）；`pnpm format:check` exit 0。独立规格审核 PASS；质量审核 Ready to merge Yes（`check-pack` fail-closed 与 `ensureWorkspace` 多工作区误改名两项 Important 已修复并复审）。最终独立 verifier 于 `a8c14cc` 全门禁通过：`pnpm install --frozen-lockfile` 无改动、typecheck 0、全量 83+1 文件 / 1491+3 用例、聚焦 7 文件 155 passed、build、pack:check 16 artifacts、format:check、docs:settings 64 fields 且 SHA-256 一致、`git status` 干净。文档子任务实跑见 [WS25 测试报告](test-reports/WS25.md)。
- **未验证/已知限制**：真实钉钉收发/发送、任务执行与真实模型链路未验收；实际会话归档操作未在本次运行态验收中执行（仅自动化覆盖）；`0.2.1-rc.5`/`0.3.0-rc.1` 真实宿主本轮未重跑；其它 `0.4.x` 未验证；未做干净环境从零删除 `node_modules` 重装（`pnpm install --frozen-lockfile` 为增量、无改动）；worker 恢复后的 Workspace 成员重挂边角未处理；`snapshotEvents()`/`requestHeader()` 在 0.4 已 deprecated 但当前仍工作。
- **真实运行态（2026-12-30，已完成装载/启用/HTTP/面板）**：`plugin_manager install_bundle` 从主检出安装/启用 `0.14.0`（source `link:E:\DSHWork\dsh-Whale-chan-Assistant`，enabled true；rows 为 host + `dsh-whale-chan-replier-preset` + `dsh-whale-chan-worker-preset`，无 `incompatible-version`；`list_plugins` 三行 enabled true / fiberPhase active）；`GET /whale-chan/api/state` 200 返回 `{"ok":true,"name":"dsh-whale-chan-assistant","version":"0.14.0","stateDir":"C:\\Users\\admin\\.dsh-whale-chan","startedAt":"2026-12-30T05:57:42.053Z"}`；`GET /whale-chan/api/health` 200 `ok:true,status:"ok"`，checks 全 ok（state/stateDir/database schema v3/lock/settings/prompts/effects 0 pending 0 dead/channel ready 1 target/auth dws valid/executor idle），`dws` `binaryPath:"dws"`、`available:true`、`authenticated:true`；浏览器面板侧栏出现「DSH助理」，`#overview` 9 页签渲染、健康检查正常、通道运行中、1 个启用目标、18 个会话，设置页 8 个 block 按钮与字段，人设页显示「载入预设：蓝白鲸鱼女仆」「载入预设：产品售后技术支持工程师」，控制台仅 info、无 error/warning。真实钉钉/模型/任务执行与实际会话归档操作未覆盖（归档仅自动化）。

## 相关文档

- [009 DWS 协议](009-dws-protocol.md)
- [WS25 测试报告](test-reports/WS25.md)
- [WS25 设计](pr/WS25-dsh-0.4-compat.md)
- [WS23-fix1 测试报告](test-reports/WS23-fix1.md)
- [WS23 历史会话纠正设计](pr/WS23-history-conversation-fix.md)
- [010 设计摘要](010-design.md)
- [012 发布](012-release.md)
- [013 安全基线](013-security.md)
- [015 本地知识库 MCP](015-knowledge-mcp.md)
