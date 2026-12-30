# 011 设置合约

> 状态：WS0 冻结字段，WS5a 起持久化（schema v2）；WS14（v0.4.0）把管理 API 增至 20 条，WS15（v0.5.0）增至 21 条，WS16（v0.6.0）新增 `reply.autoRetry`；WS17（v0.7.0）新增 `knowledge` block 与 3 条知识库路由，管理 API 增至 **24 条**，设置字段增至 **60 / 10**；WS18（v0.8.0）新增目标行 `targets.rows[].approvalMode`（`manual` / `auto-approve` / `auto-reject`，默认 `manual`），它是行内字段、不计入叶子字段，因此设置仍为 **60 / 10**、管理 API 仍 **24 条**；WS19（v0.9.0）新增 `delivery` block（4 个字段：enabled / maxRecipients / maxFiles / maxFileBytes），设置增至 **64 / 11**，管理 API 仍 **24 条**，schema 仍 2、无迁移；WS22（v0.11.0）让目标行 `kind` 增加第四个允许值 `all`（全部会话逻辑目标，固定 id `@all`、`rows` 中至多一条；缺省 `replyMode` 仅对 `all` 行默认 `review`，旧行仍 `auto`），它同样是行内字段值、不增加叶子字段，因此设置仍为 **64 / 11**、管理 API 仍 **24 条**、schema 仍 2、无迁移。**WS23（v0.12.0，已合并 `main` `c05a880`）新增消息审核收件箱：管理 API 由 24 → 27 条（`GET reviews`、`POST reviews/:id/approve`、`POST reviews/:id/reject`）；不新增设置字段/block，设置仍为 64 叶子字段 / 11 block；`state.db` schema 由 v2 → v3（单向迁移：`outbound.thread_key` 可空列、`outbound_thread_sent(thread_key,status,sent_at)` 与额外实现索引 `decisions_status_updated(status,updated_at,id)`，只按可证明归属回填旧 Outbound），设置表与设置行格式不变，升级前须备份 `state.db`，旧程序不能打开 v3。** **上一已合并版本 v0.13.0（2026-12-30，WS24 产品售后技术支持工程师预设；已通过 [PR #7](https://github.com/Yeying-official/dsh-whale-chan/pull/7) 合并到 `main` `9273d21`，已构建/验证；未打 tag、未发布 npm/GitHub Release）**：原独立分支 `dsh-3f0bea02-9384`（基线 `e06e1b2`）已合并；新增第三个并列的可选预设「产品售后技术支持工程师」（`after-sales-support-engineer`），`GET persona.presets` 依次返回 `whale-maid` 与 `after-sales-support-engineer`；人设页遍历全部预设并显示描述，所有载入动作仍只改草稿，只有 `PUT settings/persona` 会保存。设置仍 64 字段 / 11 block，管理 API 仍 27 条，面板仍 9 页签，`state.db` 仍 schema v3；无新字段、路由、表或迁移。详见 [014 人设默认值与预设](014-persona-defaults.md)、[WS24 设计](pr/WS24-support-engineer-persona.md) 与 [WS24 测试报告](test-reports/WS24.md)。** **更早的已合并版本 v0.12.1（2026-12-17，WS23 审核历史目标会话纠正；已通过 PR #5 合并到 `main` `c2ca023`，已构建/验证；未打 tag、未发布 npm/GitHub Release）**：已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；未打 tag、未发布 npm/GitHub Release；本次仅文档合并坐标回填提交见 `git log`。合并前独立 verifier 于 HEAD `70e3ff0` 全门禁通过（check exit 0、1450+3、format/pack/docs:settings 零差异）；合并后 lead 于 `main` `c2ca023` 主检出实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**，Duration 41.97s；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN。管理 API 仍 **27 条**、设置仍 **64 叶子字段 / 11 block**、面板仍 **9 页签**、`state.db` 仍 **schema v3**，无字段/路由/表结构/Schema 变更，`engines.dsh`、`dsh.compatibility`、依赖与 `cordis.patch.yml` 未改。审核历史改为目标会话的 DWS 只读历史：群聊按 `--group <conversationId>`，单聊按目标 peer（`open:<openDingtalkId>` 走 `--open-dingtalk-id`，userId 走 `--user`），每卡最近 5 条可读文本消息（时间升序；同秒按 DWS raw desc 顺序反转），合法空文本/媒体/系统消息跳过；本地 `messages`/`outbound` 不再拼历史、无本地回退。`outbound.thread_key`、`outbound_thread_sent` 索引与回填为 schema 兼容保留，自 v0.12.1 起不再是审核历史读源。后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行）。**生成来源：`src/shared/fields.ts`；默认值来源：`src/shared/settings.ts`（persona 的默认值与预设定义在 `src/shared/persona-defaults.ts`）；持久化实现：`src/app/settings.ts`。

> **当前版本 v0.14.0（2026-12-30，WS25 DSH 0.4.0-rc.2 兼容；已通过 [PR #8](https://github.com/Yeying-official/dsh-whale-chan/pull/8)（state MERGED，mergedAt `2026-12-30T05:53:01Z`）合并到 `main`，远程 merge commit `93480b67b6d9f47676883c441807e7020dfaede9`；文档回填 PR #9（head `44500d7`，state MERGED，mergedAt `2026-12-30T06:11:31Z`，远程 merge commit `7ead6d75fe5f27d5d7928ef6f53501947b72d992`）已合并 `main`；本机主检出已同步 `origin/main` `7ead6d7`；PR head `a8c14cc`；未打 tag、未发布）**：本次只做宿主兼容适配（`engines.dsh` 三区间、所有 DSH peer 同步、devDeps 对齐 `0.4.0-rc.2`、新增纯模块 `src/executor/workspace-registry.ts`、同目录多工作区不误改名、归档按显式 `sessionIds` 归属并对 header `cwd` 回退做属主过滤、`MessageSourceMap` 增强迁到 `@deepseek-ai/dsh-llm/types`、`check-pack` 兼容 npm 12 对象形状并 fail-closed）。**设置仍 64 字段 / 11 block，管理 API 仍 27 条，面板仍 9 页签，`state.db` 仍 schema v3；无新字段、路由、表或迁移，前端设置界面无需变更**；`GET persona` 的 v0.13.0 预设说明保持有效（`whale-maid` 与 `after-sales-support-engineer`）。自动化实跑：typecheck exit 0、聚焦 7 文件 155 passed、全量 83 passed + 1 skipped 文件 / 1491 passed + 3 skipped 用例、build/pack:check/format:check 通过；最终独立 verifier 于 `a8c14cc` 全门禁通过（`pnpm install --frozen-lockfile` 无改动、typecheck 0、全量 83+1 文件 / 1491+3 用例、聚焦 7 文件 155 passed、build、pack:check 16 artifacts、format:check、docs:settings 64 fields 且 SHA-256 一致、`git status` 干净）；真实 DSH `0.4.0-rc.2` 上已完成装载/启用、只读 HTTP 与浏览器面板验收（`0.14.0`、无 `incompatible-version`、`/state` 200、`/health` ok、面板 9 页签/设置 8 block/人设两个预设渲染正常、控制台仅 info）；真实钉钉/模型/任务执行未验收，实际会话归档操作未在本次运行态证据中执行（仅自动化覆盖）；0.2.1-rc.5/0.3.0-rc.1 本轮未重跑；其它 0.4.x 未验证。详见 [WS25 设计](pr/WS25-dsh-0.4-compat.md)、[WS25 测试报告](test-reports/WS25.md) 与 [014 人设默认值与预设](014-persona-defaults.md)。

本文件是设置字段的唯一人读表格，由 `scripts/generate-settings-docs.mjs` 生成。机器可读的唯一真源是：

- `src/shared/settings.ts`：Zod schema、默认值、边界与未知字段拒绝；
- `src/shared/fields.ts`：字段路径、类型、默认值、范围与 i18n key；
- `locale/zh.json`、`locale/en.json`：字段 label/hint 文案。

修改任一文件后重新运行：

```bash
pnpm docs:settings
```

## 字段表

按设置 block 的冻结顺序排列，共 64 个叶子字段，覆盖 11 个 block。

| Key | 类型 | 默认值 | 范围 / 选项 |
| --- | --- | --- | --- |
| `monitor.enabled` | boolean | `true` | — |
| `monitor.intervalSeconds` | number | `45` | 15–300 seconds |
| `monitor.catchUpMinutes` | number | `10` | 0–120 minutes |
| `monitor.quietHours.enabled` | boolean | `true` | — |
| `monitor.quietHours.start` | string | `22:00` | — |
| `monitor.quietHours.end` | string | `08:00` | — |
| `monitor.replyDuringQuiet` | boolean | `false` | — |
| `monitor.paused` | boolean | `false` | — |
| `monitor.maxTargets` | number | `10` | 1–20 count |
| `targets.rows` | rows | `[]` | 数组（行结构见下） |
| `persona.name` | string | `鲸鱼酱` | — |
| `persona.identity` | string | `""` | — |
| `persona.tone` | string | `""` | — |
| `persona.language` | enum | `auto` | `auto` / `zh-CN` / `en` |
| `persona.signature` | string | `""` | — |
| `persona.rules` | string-list | `[]` | 字符串数组 |
| `persona.knowledge` | string | `""` | — |
| `persona.samples` | string-list | `[]` | 字符串数组 |
| `persona.allowEmoji` | boolean | `true` | — |
| `persona.maxReplyChars` | number | `300` | 1–800 characters |
| `reply.autoReply` | boolean | `true` | — |
| `reply.allowedSenders` | string-list | `[]` | 字符串数组 |
| `reply.blockedSenders` | string-list | `[]` | 字符串数组 |
| `reply.maxPerConversationPerHour` | number | `20` | 1–60 count |
| `reply.minGapSeconds` | number | `8` | 3–120 seconds |
| `reply.ignoreBroadcast` | boolean | `true` | — |
| `reply.requireMentionInGroups` | boolean | `true` | — |
| `reply.ackOnTaskCapture` | boolean | `true` | — |
| `reply.declineOnReject` | boolean | `false` | — |
| `reply.autoRetry` | boolean | `true` | — |
| `research.enabled` | boolean | `true` | — |
| `research.onQuestionsOnly` | boolean | `true` | — |
| `research.maxResults` | number | `5` | 1–8 count |
| `research.timeoutMs` | number | `8000` | 1000–20000 milliseconds |
| `research.includeCitations` | boolean | `true` | — |
| `research.cacheMinutes` | number | `30` | 0–1440 minutes |
| `knowledge.enabled` | boolean | `true` | — |
| `knowledge.servers` | rows | `[]` | 数组（行结构见下） |
| `tasks.enabled` | boolean | `true` | — |
| `tasks.approvalTtlHours` | number | `24` | 1–168 hours |
| `tasks.maxOpen` | number | `10` | 1–50 count |
| `tasks.workspaceRoot` | string | `""` | — |
| `tasks.permissionPreset` | enum | `workspace-write` | `workspace-write` / `danger-full-access` |
| `tasks.timeoutMinutes` | number | `20` | 1–120 minutes |
| `tasks.maxConcurrent` | number | `2` | 1–4 count |
| `delivery.enabled` | boolean | `true` | — |
| `delivery.maxRecipients` | number | `5` | 1–10 count |
| `delivery.maxFiles` | number | `5` | 1–10 count |
| `delivery.maxFileBytes` | number | `20971520` | 1048576–104857600 bytes |
| `models.reply.provider` | string | `""` | — |
| `models.reply.model` | string | `""` | — |
| `models.reply.effort` | string | `""` | — |
| `models.worker.provider` | string | `""` | — |
| `models.worker.model` | string | `""` | — |
| `models.worker.effort` | string | `""` | — |
| `dws.binaryPath` | string | `dws` | — |
| `dws.profile` | string | `""` | — |
| `dws.eventTtlHours` | number | `24` | 1–720 hours |
| `dws.restartBackoffMaxSeconds` | number | `60` | 10–300 seconds |
| `dws.debug` | boolean | `false` | — |
| `advanced.logLevel` | enum | `info` | `info` / `debug` / `warn` / `error` |
| `advanced.auditRetentionDays` | number | `30` | 1–365 days |
| `advanced.dryRun` | boolean | `false` | — |
| `advanced.debugPayloads` | boolean | `false` | — |

## 结构补充

- `targets.rows` 的每个元素包含 `kind`（`at-me` / `group` / `dm` / `all`）、非空 `id`、`label`、`mentionOnly`、`replyMode`（`auto` / `review` / `off`）、`approvalMode`（`manual` / `auto-approve` / `auto-reject`，默认 `manual`，按目标在捕获后自动裁决任务）与 `enabled`；行对象同样拒绝未知字段。
- `targets.rows[].id` 按 `kind` 取不同形态：`group` 用 `openConversationId`；`dm` 用对端 `userId`，或 `open:<openDingtalkId>` 表示 open id（订阅走 `--open-dingtalk-id`）；`at-me` 的 `id` 只是消息标记，不参与订阅参数；`all` 的 `id` 固定为保留标记 `@all`（面板只读，不参与订阅 argv，消息来源与健康聚合以它匹配）。
- `replyMode` 的缺省值按 `kind` 区分：只有 `kind==="all"` 的行缺省为 `review`（先进草稿），旧的三类行缺省仍为 `auto`；显式写入的 `auto` / `review` / `off` 一律原样保留。`all` 新行其余字段沿用既有默认：`mentionOnly=true`、`approvalMode="manual"`、`enabled=true`、`label=""`；默认设置不含 `all` 行，旧默认快照不变。
- `kind==="all"` 是 WS22 的**全部会话**逻辑目标（v0.11.0）：一个 `all` 目标在通道内展开为两条独立的物理单键订阅（`user_im_message_receive_group_all` 与 `user_im_message_receive_o2o_all`，各一个进程），而不是 dws 的目标参数；收到的消息仍归一化为具体的 `group` / `dm` 类型，只是 `targetId` 标记为 `@all`。`rows` 中至多允许一条 `kind==="all"` 的行（数组字段上的 refine，重复时 issue 指向第二条），且 `all` 行的 `id` 必须恰好是保留值 `@all`（空 id、别的 id、带别的字符都拒绝）。
- `dm` 的 `id` 若形如 `cid…=`（会话 ID，含 `open:cid…=`）会被通道在本地拒绝为 `invalid-target`：会话 ID 指向聊天而不是人，服务端订阅会失败；请改填对端 `userId` 或 `open:<openDingtalkId>`。
- `mentionOnly` 在 `group` 与 `all` 目标上可编辑：群消息在 `targets.rows[].mentionOnly` **或** `reply.requireMentionInGroups` 任一为真时要求已 @ 助理，否则判 `not_addressed`；对 `all` 行它只约束全量群聊流（单聊仍恒视为已定向）；`at-me` 与 `dm` 恒视为已定向，该开关对它们无效（面板对 `at-me`/`dm` 行禁用开关并给出提示，对 `group`/`all` 可切换）。
- WS22 分类前早停（只读、不改设置形状）：仅当未 @ 的群消息经 `findTargetRow` 解析到的**治理行**是已启用的 `all` 行且 `(all.mentionOnly || reply.requireMentionInGroups)` 为真时，`earlyGateForGroup` 在模型调用前以 `deferred / not_addressed` 早停；治理行是显式 `group` 行（含禁用行）、`all` 行被禁用或不存在、群 @ 消息、单聊与普通 `at-me` 事件都不早停，仍走既有分类/捕获/闸门语义。全量生效且存在**已启用**的 `at-me` 行时，群 @ 消息（不论来自哪条流）统一取该 `at-me` 行；禁用的 `at-me` 行不覆盖，回落显式群行 → `all` 行。详见 `docs/002-authorization.md` 与 `docs/pr/WS22-all-conversations.md`。
- 回退到 v0.10.1 或更早版本前先停用/移除 `all` 行：旧 strict schema 不识别 `kind="all"`，会把整个 `targets` 块回读为默认 `rows=[]` 并记录 warning；未重新保存时旧库行不丢，重新升级可恢复，回退期间不要保存目标块。
- `tasks.workspaceRoot` 是**回复器与任务共用的会话工作区根**：非空时使用它（`~` 展开，必须是绝对路径），为空时使用 `<stateDir>/workspaces`；每个会话在其下拥有 `conversation-<sha256(threadKey) 前 16 位>`。它不再表示「每个任务一个子目录」，字段名与默认值保持不变；相对路径会被记录 warning 并回退默认根。
- `delivery` 是任务成果外发（WS19）的 4 字段开关：`enabled`（默认 `true`）、`maxRecipients`（1–10，默认 5）、`maxFiles`（1–10，默认 5）与 `maxFileBytes`（1 MiB–100 MiB，默认 20 MiB，即 `20971520`）。只有 worker 在最终汇报末尾输出 `whale-delivery` fenced JSON 清单时才生效：无清单的任务**零动作**，任务成功也不会向任何人发送。清单中的文件必须在任务工作区内，数量与单文件大小受上述上限约束；任务批准即视为对清单收件人与文件的授权，执行成功后由 `deliver` effect 自动经 dws 发送。发送失败、结果未确认或文件已不存在都会在任务详情里可见，但**不改变任务状态**；`unknown` 永不重发。WS19 不新增管理路由，`GET tasks/:id` 的 `delivery` 只是既有路由的响应字段。详见 `docs/003-execution.md` 与 `docs/009-dws-protocol.md`。
- `models.reply` 与 `models.worker` 的 `provider`、`model`、`effort` 为空字符串时表示使用 DSH 默认值。
- `knowledge.servers` 的每个元素是一台本地知识库 MCP 服务器，最多 **3** 台（`LIMITS.knowledge.maxServers`；0 台即 no-op）。行结构（**12 个字段**）：`id`（1–32 位 `A-Za-z0-9_-`，行内唯一，重复由 schema 层拒绝为 `400 invalid_settings`）、`name`（1–80）、`enabled`（默认 `true`）、`url`（http(s)，≤2048，空串表示尚未配置）、`auth`（`none` / `header` / `bearer`，默认 `header`）、`authHeader`（1–64，默认 `X-API-Key`）、`apiKey`（≤512，**从不 trim 或改写**）、`tool`（1–80，默认 `query_knowledge`）、`queryArgument`（1–80，默认 `query`）、`extraArguments`（JSON 对象字符串，≤4096，默认 `{}`）、`timeoutMs`（1000–30000，默认 8000）与 `maxFacts`（1–8，默认 5）。行对象同样 strict。
- `knowledge.enabled` 是总开关：关闭时不查询任何知识库服务器，也不发起连接；`knowledge.servers` 为空时该功能是 no-op。`apiKey` 只随 `GET settings` 返回给本地面板，`GET knowledge` 的状态视图、日志、错误与审计都**不含**它；每次保存还会把含 key 的完整值追加进 `settings_history`（明文 `state.db`），插件没有读取设置历史的 HTTP 路由。详见 `docs/015-knowledge-mcp.md` 与 `docs/013-security.md` §12。
- `knowledge.servers[].url`、`tool`、`queryArgument` 任一为空只表示该行“尚未配置”，不算错误；非空但非 http(s) 的 URL、非对象的 `extraArguments` 会被 strict 校验拒绝。
- 所有对象块均为 strict：未知键会被拒绝，而不是静默保留。

## 管理 API 变更（Review round 1–2）

- `GET settings` 返回 `SettingsView`（blocks + revision），不再是裸 `Settings`。
- `PUT settings/:block` 必须带非负整数 `revision`；缺失为 400 `revision_required`，过期 revision 为 409 `settings_conflict`。
- 块内 patch 采用递归深合并（仅当两侧都是普通对象）；数组、标量和 `null` 整体替换；未知键仍由 strict 拒绝。
- 人设唯一写入口是 `PUT settings/persona`；`GET persona` 只读；原 `PUT persona` 已删除。
- `GET persona` 还返回只读的 `defaults`（空人设）与 `presets`（v0.13.0 起依次含 `whale-maid` 蓝白鲸鱼女仆与 `after-sales-support-engineer` 产品售后技术支持工程师）；两者都是深拷贝，不参与持久化，详见 `docs/014-persona-defaults.md`。
- `POST targets/:id/archive-sessions`（WS14，第 20 条路由）：body 可选 `{ stopActivity?: boolean }`，非布尔为 400 `invalid_body`；返回 `ArchiveTargetSessionsResult`（`targetId`、`threadKey`、`workspace`、`archived`/`alreadyArchived`/`refused`/`missing`/`failed`、`replySessionRotated`、`nextReplySessionId`、`stopActivity`、`truncated`、`candidateCount`）。它**不读写设置**，只按 `targets.rows` 解析目标工作区；目标不存在为 `404 unknown_target`，`@我`/`all`/`open:` 目标为 `400 per_conversation_workspace`，registry 未装配为 `503 state_unavailable`。
- `GET channel`（WS15，第 21 条路由）：返回 `ChannelHealthView`（`state` / `running` / `targets[]`）。每个目标带 `targetId`、`kind`、可选 `label`、`state`（`starting`/`ready`/`stopped`/`failed`/`orphaned`）、`restarts` 与可选的 `readyAt`、`lastError`（单行、已脱敏）。它**不读写设置**，只读运行时的订阅状态；运行时尚未就绪为 `503 state_unavailable`。目标页订阅列的编辑不依赖它——该路由失败时面板只显示「订阅状态不可用」。
- `GET knowledge`（WS17，第 22 条路由）：返回 `KnowledgeView`（`enabled`、`servers[]`、`checkedAt`）。每台服务器带 `id`、`name`、`enabled`、`url`、`auth`、`tool`、`state`（`unknown`/`ready`/`error`/`unconfigured`/`disabled`）与可选的 `latencyMs`、`checkedAt`、`tools[]`、`lastError`（单行、≤300 字符；可能是稳定失败词，也可能含服务器返回的脱敏 RPC 消息，但不含 API key、请求/响应体、请求头或 URL）。它**永远不含 `apiKey`**，不发起探测（探测只由 test/search 或启动时的后台预热触发）；知识库网关未装配为 `503 knowledge_unavailable`。
- `POST knowledge/test`（WS17，第 23 条路由）：body 可选 `{ serverId?: string }`；给定时只探测该服务器（即使它是 `enabled=false`），未给定时探测所有启用且已配置的服务器。返回 `KnowledgeTestResult`（`results[]`，每项含 `id`、`ok`、`latencyMs`、`tools[]`、`toolFound`、`checkedAt` 与可选脱敏 `error`）；`serverId` 不在设置里为 `404 unknown_server`。
- `POST knowledge/search`（WS17，第 24 条路由）：body `{ query: string }`，去空白后长度必须为 1–2000，否则 `400 invalid_body`；返回 `KnowledgeSearchResult`（`query`、`degraded`、可选 `reason`、`facts[]`、`documents[]`、`servers[]`）。它使用**已保存的**配置，不读请求里的服务器参数；知识库网关未装配为 `503 knowledge_unavailable`。
- `GET reviews`（WS23，第 25 条路由；v0.12.1 起历史读源纠正）：可选查询 `cursor`（不透明键集游标）与 `limit`（默认 20，整数 1..100），按 `updatedAt DESC, id DESC` 返回 `ReviewPage { items, nextCursor }`；只列 `status='drafted'` 且草稿可读的项。每项只读投影草稿原文（`text`/`researched`/`sources`）、由持久化原消息与线程按发送同源 `threadTarget(thread, message)` 推导的目标（缺失为 `null`）及**目标会话的 DWS 最近 5 条可读历史**（群聊 `--group <conversationId>`；单聊按 peer 走 `--open-dingtalk-id` 或 `--user`，不以存储 cid 当群查询；时间升序、同秒按 DWS raw desc 反转；合法空文本/媒体/系统行跳过；不读本地 `messages`/`outbound` 拼历史、无本地回退；不可用为 `{status:'unavailable', items:[]}`）。非法/越界 `limit` 或损坏/伪造/版本不符的游标为 `400 invalid_query`；列表为只读，不改变任何状态、不入队发送；历史不可用仍返回 200（仅该目标卡降级）。服务未装配为 `503 reviews_unavailable`。
- `POST reviews/:id/approve`（WS23，第 26 条路由）：路径中的决策 id 是唯一输入，请求体（含 `text`/`target`/`threadKey`/`status`/`outboundId` 等）不被读取。`ReplyReviewService` 同步校验决策仍为 `drafted`、草稿可读、原消息与线程存在且归属该线程，并由既有 `threadTarget(thread,message)` 推导目标；只取库内 `decision.draft.text` 原文调用 `Engine.queueReply`（可选人工审核来源，追加 `reply.approved` 并保留 `reply.queued`），随后在同一个同步片段内 `effects.enqueue('send', outboundId, …)`，中间无 `await`。成功返回 `ReviewAction { decisionId, action:'approved', status:'sending', outboundId }`，仅表示已入队，不表示送达；不重跑模型、不重查目标政策、不撤回已入队的发送。未知 id 为 `404 unknownDecision`；非 `drafted`、重复/并发失败方或已有 Outbound 状态/归属不一致（fail-closed）为 `409 notReviewable`；上下文/目标不足以为批准证明目标为 `409 reviewContextMissing`（不推进状态，仍可驳回）。
- `POST reviews/:id/reject`（WS23，第 27 条路由）：路径 id 是唯一输入；`Engine.rejectDraftReply` 只允许 `drafted → rejected`，追加 `reply.rejected { decisionId }`，不创建 Outbound、不 enqueue 发送；不需要可发送目标（上下文缺失仍可驳回）。成功返回 `ReviewAction { decisionId, action:'rejected', status:'rejected', outboundId:null }`；未知 id 为 `404 unknownDecision`，非 `drafted` 为 `409 notReviewable`。
- **v0.12.1 审核历史纠正（WS23-fix1，不新增路由）**：`src/channel/chat-history.ts` 只读调用 `dws chat +chat-messages`（参数数组、无 shell；群 `--group <conversationId>`；单聊按目标 peer 经 `parsePeerAddress` 得到 `--open-dingtalk-id <openId>` 或 `--user <userId>`；另带 `--limit min(100,max(50,wanted*10))`、`--order desc`、`--no-reactions`、`--format json` 与可选 profile；没有写命令/发送）；单次超时 4 s、stdout 上限 1 MiB。响应 `messages[]` 最新在前，同秒顺序以 raw desc ordinal 为权威（升序时间、同秒旧→新，不按 messageId 排序），切片最新 wanted；合法空文本/媒体/系统消息跳过；partial/truncated/failedCount≠0/failures 非空/非 JSON/非零退出/超时/spawn error/跨群 cid/混合 DM cid/坏 id/坏时间/非 string-non-null text 整段失败→该目标 `unavailable`。`ChannelHistoryPort.recentMessages?(target, limit?)` 为可选兼容方法；Runtime 懒注入，app 不直接 import channel；`review-read.ts` 的 DB 只读 `decisions`/`messages`/`threads`（不再查本地历史），每页不同目标并发上限 8、单目标超时 4 s、整页 deadline 12 s（小于客户端 15 s），失败/超时/畸形只影响该目标卡，已完成结果保留、迟到 resolve/reject 不覆盖，同目标多卡 items 独立克隆；`ReplyReviewService.list` 变 async、HTTP GET await，wire shape/错误码不变（仍 200 即使历史不可用）；POST approve/reject 同步边界不变。历史不落库、不缓存、不触发发送或状态变更；服务端批准仍仅校验 target/context、不因历史不可用拒绝（既有语义），UI 保留历史不可用禁用批准并提示、仍可驳回。审核批准文案/API/schema/settings 均未变。版本在 `package.json`、`PLUGIN_VERSION`、`check-pack` 三处 `0.12.0 → 0.12.1`。
- 所有管理请求要求 `x-whale-chan-request: 1`，缺失为 403 且不回传 `stateDir`。

## 持久化、revision 与 history（WS5a）

设置自 schema v2 起持久化在 `<stateDir>/state.db`，不再是内存 canary（WS23 起当前 `SCHEMA_VERSION = 3`；v2→v3 只给 `outbound` 增可空列 `thread_key`、建立索引并做有证据的回填，不改设置三表的数据形状；v0.12.1 不改变 schema，旧 `outbound.thread_key` 列/索引/回填仍保留兼容，但自 v0.12.1 起不再是审核历史读源，历史只读目标会话 DWS）。设置表结构：

| 表                | 列                                                                          | 说明                                        |
| ----------------- | --------------------------------------------------------------------------- | ------------------------------------------- |
| `settings`        | `block` PK、`value_json`、`revision`、`updated_at`                          | 每个 block 一行，JSON 是该 block 的唯一真源 |
| `settings_history` | `id` 自增 PK、`block`、`value_json`、`revision`、`source`、`saved_at`        | 每次成功写入追加一行，永不改写              |
| `settings_meta`    | `id`（固定 1）、`revision`、`updated_at`                                     | 全局 revision；迁移时插入初始行             |

语义：

- **启动加载**：每个 block 从表读取 JSON 并用 `SettingsSchema` 校验。缺失的 block 用默认值；损坏、不可读或不再匹配 schema 的行回退默认值并记录健康警告（`SettingsService.warnings()`），启动不失败。`SettingsView.blocks` 永远包含全部 11 个 block。
- **单事务写入**：`SettingsService.update(block, patch, expectedRevision)` 在 `BEGIN IMMEDIATE` 中同时 upsert `settings`、追加 `settings_history`、把 `settings_meta.revision` 加一；任一步失败整体回滚，内存状态不变。
- **block revision**：每个 block 独立递增，是 `PUT settings/:block` 的乐观并发令牌。`expectedRevision` 与当前值不同即 409 `settings_conflict`，并回传 `actualRevision`。
- **全局 revision**：`settings_meta.revision` 每次成功写入加一；缺失或低于任一 block revision 时启动会向上修复（健康视图记为 `meta` 警告），不会回退。
- **history**：`SettingsService.history(block?)` 按写入顺序倒序返回 `{ block, value, revision, source, savedAt }`；`source` 为 `panel`（面板写入）或 `internal`（宿主系统写入，如 `POST monitor/pause`）。
- **系统写入**：`patchInternal(block, patch, source = 'internal')` 不要求 expected revision，但仍做 strict 校验、仍递增 revision、仍写 history。
- **变更通知**：`onChange(listener)` 在每次成功写入后同步通知；监听器抛错不会回滚已提交的写入。
- **任务状态映射**：领域 `approved` 在 wire 上是 `queued`（面板语义：已批准、等待执行）；`GET tasks?status=queued` 反向过滤 `approved`。

## 错误码

| HTTP | code                          | 触发                                                                    |
| ---- | ----------------------------- | ----------------------------------------------------------------------- |
| 400  | `invalid_settings`            | 合并后的 block 不满足 `SettingsSchema`；响应带 `issues[]`                 |
| 400  | `revision_required`           | `PUT settings/:block` 缺少非负整数 `revision`                             |
| 409  | `settings_conflict`           | block revision 已变化；响应带 `actualRevision`                             |
| 404  | `unknown_block`               | 路径中的 block 不在 11 个冻结 block 内                                     |
| 404  | `unknown_task` / `unknown_thread` | 记录不存在                                                              |
| 404  | `missing` 类（如 `unknownTask`） | 记录不存在；响应带 `code` / `values`                                      |
| 400  | `invalid` 类（如 `invalidWorkspace`、`missingWorkspace`、`invalidTime`） | 调用方可纠正的输入；响应带 `code` / `values` |
| 400  | `per_conversation_workspace`  | 归档目标没有单一工作区（`@我`、`all`（全部会话）或 `open:` 单聊）                          |
| 400  | `invalid_body`                | `archive-sessions` 的 `stopActivity` 出现但不是布尔值；或 `knowledge/search` 的 `query` 去空白后为空、超过 2000 字符或不是字符串 |
| 409  | `refused` 类（如 `notFailed`、`notAwaitingApproval`、`alreadyDecided`） | 记录存在但当前状态不允许；响应带 `code` / `values` |
| 400  | `channel_error`               | 通道一次性调用失败（消息已脱敏）                                          |
| 404  | `unknown_target`              | 归档目标在 `targets.rows` 中不存在（按首行匹配）                          |
| 404  | `unknown_server`              | `knowledge/test` 的 `serverId` 不在 `knowledge.servers` 中               |
| 400  | `invalid_query`               | `GET reviews` 的 `limit` 越界/非整数，或 `cursor` 无法解码、校验失败或排序版本不符（WS23） |
| 404  | `unknownDecision`             | `POST reviews/:id/approve` 或 `reject` 的决策 id 不存在（WS23） |
| 409  | `notReviewable`               | 审核决策非 `drafted`、重复/并发失败方，或批准时已有 Outbound 的状态/归属不一致而 fail-closed（WS23） |
| 409  | `reviewContextMissing`        | 批准缺少可证明的原消息/线程/可发送目标；不推进状态、不建 Outbound，仍可驳回（WS23） |
| 503  | `reviews_unavailable`         | 审核服务 `ReplyReviewService` 未装配（手工构造的测试路由器）；三条审核路由统一返回（WS23） |
| 503  | `knowledge_unavailable`       | 知识库网关未装配（手工构造的测试路由器）；三条知识库路由统一返回            |
| 503  | `channel_unavailable`         | WS5a 未接入通道时的 `targets/discover` / `targets/validate`               |
| 503  | `state_unavailable`           | 运行时尚未就绪或启动失败                                                  |
| 403  | `forbidden`                   | 缺少 `x-whale-chan-request: 1`                                          |

`UserError.category` 决定状态：`missing` → 404、`invalid` → 400、`refused` → 409。分类表由 `tests/core-invariants.spec.ts` 钉住，HTTP 映射由 `tests/api-routes.spec.ts` 钉住。

## 契约测试

`tests/contract.spec.ts` 证明：

1. schema 的全部叶子路径与 field registry 一一对应，没有遗漏或多余字段；
2. 每个字段声明的默认值与 `SettingsSchema.parse({})` 的结果一致；
3. 每个 block 至少有一个字段，且不存在未知 block；
4. 27 个管理 API 端点唯一，方法/路径符合冻结前缀，URL 编码和必填路径参数正确；
5. 所有 labelKey/hintKey 在中文和英文字典中都存在且非空，两个字典 key 集合一致；
6. package 版本、engines、manifest、files 白名单与共享常量一致；
7. 本文档包含每一个字段路径；
8. 分层不变量：core 无 import，shared 无 Node 内置模块，client 不导入宿主实现层，knowledge 只依赖 Node 内置、`./` 与本层和 `../brain`/`../shared`。

`tests/settings.spec.ts` 证明：

1. 默认值快照；
2. 根级和 block 内未知字段被拒绝；
3. 每个数值字段的 min/max 可解析、越界与小数被拒绝；
4. 枚举只接受声明值，错误标量类型和非法时间格式被拒绝；
5. 目标行缺少 ID、未知字段或非法枚举被拒绝；WS22 另钉住 `all` 行缺省 `replyMode=review`、旧三类行缺省仍 `auto`、显式模式保留、`all` 固定 id `@all`、重复 `all` 行被拒，以及 `SETTINGS_DEFAULTS` 默认快照不变。

`tests/settings-service.spec.ts` 证明持久化语义：默认值、重开数据库后不丢、block/全局 revision、409 冲突、深合并与数组替换、损坏行降级、v1→v2 迁移幂等、history 与变更通知。

`tests/api-routes.spec.ts` 与 `tests/task-actions.spec.ts` 证明 27 条路由、分页边界、错误码、审批/拒绝/取消/重试与 launch effect；其中归档路由的 200/400/404/405/403/503、`stopActivity` 透传、分区与轮换由同一 spec 的归档用例覆盖，`GET channel` 的 200/503 由同一 spec 的通道用例覆盖，`GET knowledge` 的状态视图与「永不序列化 API key」、`POST knowledge/test` 的全量/单台探测与 `404 unknown_server`、`POST knowledge/search` 的 200/400 与查询长度边界由同一 spec 的知识库用例覆盖。WS23 的三条审核路由（列表 200/400/503、批准/驳回 200/403/404/409/503 等，正文与目标语义）由 `tests/reply-review.spec.ts`、`tests/review-read.spec.ts`、`tests/pipeline-review.spec.ts`、`tests/review-migration.spec.ts` 与 `tests/client-reviews.spec.tsx` 覆盖，详见 [WS23 测试报告](test-reports/WS23.md)。**v0.12.1（WS23-fix1）**新增 `tests/channel-chat-history.spec.ts`（16 条）并改写 `tests/review-read.spec.ts`（25 条）、`tests/reply-review.spec.ts`（36 条）、`tests/pipeline-review.spec.ts`（13 条）、`tests/api-routes.spec.ts`（47 条）、`tests/contract.spec.ts`（15 条）等目标会话历史/异步列表覆盖，相关 6 文件 152 项通过；全量 `pnpm test` 为 81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests，详见 [WS23-fix1 测试报告](test-reports/WS23-fix1.md)；合并前独立 verifier 于 HEAD 70e3ff0 全门禁通过（check exit 0、1450+3、format/pack/docs:settings 零差异）；合并后 lead 于 main c2ca023 主检出实跑 pnpm check exit 0（81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests，Duration 41.97s；build 成功；无 worker 清理告警、仅 tsdown ESM 建议 WARN）。**v0.13.0（WS24，已通过 PR #7 合并 main 9273d21）** 扩充 `tests/settings.spec.ts`、`tests/api-routes.spec.ts`、`tests/settings-service.spec.ts`、`tests/client-persona.spec.tsx`、`tests/brain-persona.spec.ts` 的两预设/人设渲染覆盖，聚焦 5 文件 123 passed；全量 `pnpm check` 为 81 passed + 1 skipped 文件 / 1454 passed + 3 skipped 用例。**v0.14.0（WS25，已通过 PR #8 合并 `main` `93480b67`；文档回填 PR #9（head `44500d7`，state MERGED，mergedAt `2026-12-30T06:11:31Z`，远程 merge commit `7ead6d75fe5f27d5d7928ef6f53501947b72d992`）已合并 `main`；本机主检出已同步 `origin/main` `7ead6d7`）** 不新增字段/路由/表，仍 64 字段 / 11 block / 27 条 API / 9 页签 / schema v3；新增 `tests/workspace-registry.spec.ts`（12）、`tests/compat-types.spec.ts`（1）并扩充 `tests/workspaces.spec.ts`（35）、`tests/session-recovery.spec.ts`（30）、`tests/session-archive.spec.ts`（34）、`tests/executor-session.spec.ts`（28）、`tests/contract.spec.ts`（15）；聚焦 7 文件 155 passed，全量 `pnpm test` 为 83 passed + 1 skipped 文件 / 1491 passed + 3 skipped 用例，详见 [WS25 测试报告](test-reports/WS25.md)。`scripts/check-pack.mjs` 兼容 npm 12 `npm pack --json` 对象形状并 fail-closed（`pnpm pack:check` 16 artifacts / icon 711 bytes）。

`tests/knowledge-*.spec.ts` 与 `tests/client-knowledge.spec.tsx` 证明知识库通道：`knowledge-mcp-client`（JSON-RPC/SSE 解码、仅 `-32002` 触发一次 initialize 回退、拒绝 3xx 重定向、超时/中止/401/too_large/HTTP 错误/非法响应映射、密钥脱敏）、`knowledge-normalize`（三种返回形状、裸字符串标题、嵌套解包上限、事实/文档名清洗与去重）、`knowledge-reader`（URL 校验、auth 头、`extraArguments`、合并与降级、缓存键含 `authHeader`）、`knowledge-service`（状态缓存与签名失效、`cacheKey` 委托实时配置、单台/全量探测、面板检索、dispose）、`knowledge-research`（与 web 检索并行、失败互不牵连、空配置 no-op、80% 软预算）与面板知识库页（保存/revision/409、3 台上限、密码字段、探测与检索）。`tests/knowledge-live.spec.ts` 是默认跳过的真机验收用例（`WHALE_KNOWLEDGE_LIVE=1`）。

## 相关文档

- [009 DWS 协议](009-dws-protocol.md)
- [010 设计摘要](010-design.md)
- [013 安全](013-security.md)
