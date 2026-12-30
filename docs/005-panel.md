# 005 面板

> 状态：WS6 已实现管理面板（`feat/ws6-panel`）；WS14 在目标页工作区卡片上增加「归档会话」；WS15 在目标表增加只读「订阅」列与按类型的行内提示；WS17 新增「知识库」页签（当时为第 8 个页签、管理 API 24 条）；WS18 在目标表增加「审批模式」列与按模式的警示文案；WS19 在设置页增加「任务成果投递」block，并在任务详情增加只读投递区块；WS22（v0.11.0）在目标页增加「全部会话」行（添加按钮、类型下拉第四项 `all`、只读固定 ID、按类型提示、工作区显示「按会话创建」），v0.11.1（已合并 `main` `1d2702b`）修订其覆盖规则/自聊输入但不改面板。**历史版本快照：WS23（v0.12.0，已通过 PR #3 合并到 `main`，merge commit `c05a880`（parents `1d2702b` + `6d972c1`；提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`）；已构建/验证；未打 tag、未发布 npm/GitHub Release；合并后主检出 `main` `c05a880` 实跑 `pnpm check` exit 0，1424 passed + 3 skipped tests，Duration 47.69s）新增第 3 个页签「审核」（`#reviews`，位于会话之后）：9 页签、27 条管理 API；草稿可在审核页只读查看、原样批准入队或驳回。**入口 `src/client/index.tsx`；视图在 `src/client/pages/*`；数据层在 `src/client/api.ts`；文案在 `locale/{zh,en}.json`（命名空间 `dshWhaleChan`）。面板只调用 `/whale-chan/api/*` 的 **27 条**冻结路由，不导入宿主实现层。
>
> **v0.12.1 注记（2026-12-17，审核历史目标会话纠正；已合并 `main`）**：当前版本 **v0.12.1** 已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；未打 tag、未发布；本次仅文档合并坐标回填提交见 `git log`。本版不改客户端代码、9 页签、27 条路由、64/11 设置或 schema v3；只纠正「审核」页历史来源：不再按本地 `thread_key` 从 `messages`/`outbound` 拼历史，而是由服务端只读查询**目标会话的 DWS 最近 5 条可读文本消息**（群聊 `--group <conversationId>`；单聊按目标 peer 走 `--open-dingtalk-id`/`--user`；时间升序，同秒按 DWS raw desc 反转；合法空文本/媒体/系统消息跳过；不缓存、不落库、无本地回退）。历史不可用/畸形/超时（服务端每目标并发上限 8、单会话 4s、整页 12s < 客户端 15s）只降级该卡并禁用批准、仍可驳回；`target=null` 同样禁用批准、保留驳回。UI 行为与文案与 v0.12.0 相同。`outbound.thread_key` 列/索引/回填仍保留于 schema v3 仅作兼容，自 v0.12.1 起不再是审核历史读源。下文 §3.9 中以「同线程/本地 `thread_key` 投影」描述历史的 v0.12.0 原文口径已被本节纠正；WS23 原始实现/验收快照保留在 [WS23 设计](pr/WS23-review-inbox.md) 与 [WS23 测试报告](test-reports/WS23.md)。

面板是DSH助理**唯一的人工入口**：查看运行状态、浏览只读会话、在「审核」页只读检查草稿原文/目标/历史并原样批准或驳回、批准/拒绝/取消/重试任务、维护目标与人设、配置本地知识库 MCP、按块修改设置、核对审计记录。面板不直接调用发送层，也不直接写数据库；审核批准只提交决策 id，由宿主 `ReplyReviewService` 经既有 `Engine.queueReply → Outbound → send effect` 入队后交给发送层。

## 1. 结构

```text
sidebar.panellist  ──  DSH助理图标
main(whale-chan)
└─ wc-panel                    固定高度、内部滚动
   ├─ wc-shell-head            标题「DSH助理」+ 健康徽标 + 刷新
   ├─ wc-tabs                  role=tablist，九个页签
   └─ wc-tabpanel              role=tabpanel，独立滚动区域
      └─ 当前页签视图
```

- 页签顺序固定：概览、会话、**审核**、任务、目标、人设、知识库、设置、审计（v0.12.0 起；`#reviews`）。
- 当前页签写入 `localStorage["whale-chan.tab"]`，同时镜像到 URL hash（`#tasks`）；启动时 **hash 优先**，其次持久化值，最后概览。页签切换用 `history.replaceState`，不产生额外历史记录。
- 刷新按钮重建当前页签轮询并重新拉取健康；切换页签会卸载旧页签，未保存草稿随组件卸载丢弃（同一页签内切换设置 block 不丢）。
- 响应式：≥900px 时概览/人设/目标使用两栏或表单+预览栅格，窄屏单列；表格容器横向滚动；`.wc-tabpanel` 独立 `overflow:auto`，不撑破侧栏。
- 页签条使用不透明面板底色（`--dsw-alias-bg-base`）而不是透明叠加，隐藏滚动条但保留 `overflow-x:auto`，窄屏可横向滚动；焦点/激活态用内嵌描边，不会被滚动容器裁切。桌面壁纸/装饰浮层可能悬浮在页面最上层（例如拉绳挂饰盖住最右侧页签），此时可拖动装饰、用键盘 ←/→ 或概览的快捷入口进入被遮挡的页签。

## 2. 九个页签与数据来源

| 页签   | 视图                                                                                                                                                                                   | 路由（全部经 `apiUrl`）                                                                                                                                                                                 |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 概览   | 监控开关、通道状态、待批准/运行中/会话/启用目标计数、健康检查、最近 5 条审计、快捷入口                                                                                                 | `GET overview`（5s）、`GET health`（壳层 5s）、`GET tasks?status=running&limit=100`、`GET audit?limit=5`、`POST monitor/pause`                                                                          |
| 会话   | 只读会话列表 → 消息详情；加载更早消息                                                                                                                                                  | `GET threads?offset&limit=20`、`GET threads/:key?before&limit=50`                                                                                                                                       |
| 审核   | 待审核草稿只读卡（原文/目标/**目标会话的 DWS 最近 5 条可读文本历史**）、批准/驳回确认弹窗、刷新与加载更多；无自动轮询（WS23；v0.12.1 起历史只读 DWS、按 peer 查单聊、空文本/媒体跳过） | `GET reviews?cursor&limit`（默认 20、1..100）、`POST reviews/:id/approve`、`POST reviews/:id/reject`（仅路径 id，不提交正文/目标；GET 服务端异步读目标会话历史，仍 200 即使历史不可用）                 |
| 任务   | 状态筛选、任务详情、审批与动作弹窗、结果投递区块                                                                                                                                       | `GET tasks?status&offset&limit=20`、`GET tasks/:id`、`POST tasks/:id/{approve,reject,cancel,retry}`、`GET settings`（仅取 `tasks.workspaceRoot` 提示）                                                  |
| 目标   | 目标表编辑、发现、校验、逐块保存、归档会话、订阅状态、审批模式                                                                                                                         | `GET targets`、`GET settings`（取 `targets` 的 revision）、`POST targets/discover`、`POST targets/validate`、`POST targets/:id/archive-sessions`、`PUT settings/targets`、`GET channel`（只读订阅状态） |
| 人设   | 注册表驱动的表单 + 本地实时预览                                                                                                                                                        | `GET persona`、`PUT settings/persona`                                                                                                                                                                   |
| 知识库 | 知识库总开关、最多 3 台 MCP 服务器、连接探测、检索测试、只读状态                                                                                                                       | `GET settings`、`GET knowledge`、`POST knowledge/test`、`POST knowledge/search`、`PUT settings/knowledge`                                                                                               |
| 设置   | monitor/reply/research/tasks/delivery/models/dws/advanced 八个 block 的注册表表单                                                                                                      | `GET settings`、`PUT settings/:block`                                                                                                                                                                   |
| 审计   | 时间/类型/摘要表格，加载更多                                                                                                                                                           | `GET audit?offset&limit=50`                                                                                                                                                                             |

轮询只在概览与壳层健康徽标上启用（5s）；其余页签首次加载后手动刷新。所有请求都有 `AbortController`、15s 超时与卸载取消，卸载后不会再有状态写入。

`targets`、`persona` 与 `knowledge` 有独立页签，所以设置页只渲染其余**八个** block；字段顺序、类型、范围与 label/hint 全部来自 `src/shared/fields.ts` 的 `FIELDS`，没有第二份表单定义。WS19 新增的「任务成果投递」（`delivery`）就是这八个之一：`enabled`、`maxRecipients`、`maxFiles` 与 `maxFileBytes` 四个字段全部由字段表渲染，没有手写表单；总开关默认开，但只有 worker 输出清单才会发送。回复 block（WS16 起）含 `autoRetry`（失败时自动重试一次，默认开）；它和其它布尔字段一样由字段表渲染，不额外写表单。知识库 block 是唯一**手写表单**的 block：服务器行是 `rows` 之外的结构化数组，字段表只能描述整块，因此行编辑器在 `src/client/pages/knowledge.tsx` 中按 `LIMITS` 与 schema 的同一组边界实现；保存仍发 `PUT settings/knowledge`，不是第二条写路径。

## 3. 交互规则

### 3.1 暂停监控与通道状态

概览的通道状态从 `GET overview.health.checks` 的 `channel` 项推导，不直接使用 `monitor.running`：`detail` 含 `idle` → 「空闲（未启用目标）」；含 `paused by the owner` → 「已暂停」；含 `ready` → 「运行中」；`status=error` → 「异常」并附 detail；`monitoring is disabled in settings` → 「监控已关闭」；`degraded` → 「未就绪」并附 detail；没有 channel 检查项 → 「未接入」。顶部健康徽标仍以 `health.status` 为准。

概览的开关调用 `POST monitor/pause { paused }`。点击后先乐观更新，成功提示并按 `GET overview` 重新校准；失败回滚开关并显示错误。`monitor.enabled=false` 时开关禁用并说明原因。暂停会立即停止新的监控与回复，不改其他配置。

### 3.2 任务审批与动作

| 任务状态（wire）    | 批准                          | 拒绝 | 取消 | 重试 |
| ------------------- | ----------------------------- | ---- | ---- | ---- |
| `awaiting-approval` | ✅（审批 `pending` 且未过期） | ✅   | ✅   | —    |
| `queued`            | —                             | —    | ✅   | —    |
| `running`           | —                             | —    | ✅   | —    |
| `failed`            | —                             | —    | —    | ✅   |
| 其他                | —                             | —    | —    | —    |

- **批准**弹窗：工作区（可选）+ 备注（可选）。工作区留空时任务使用该会话的共用工作区（见 3.4）；非空必须是绝对路径（`C:\…`、`/…`、`\\…` 或 `~/…`），否则本地拦截。填写会覆盖并脱离共用工作区，属人工例外。提交体为 `{ approvalId?, workspace?, note? }`。
- **重试**仅失败任务可用，提交 `{ workspace? }`；**拒绝/取消**可填理由。审批已过期时显示只读提示，批准/拒绝保持禁用。
- 动作成功后关闭弹窗、提示、重拉详情与列表；`409`（如 `alreadyDecided`、`notAwaitingApproval`）或 `404` 会立即重拉详情纠正状态。`400 invalidWorkspace` 等错误定位到弹窗字段。
- 详情接口返回任务、批准、最近消息与只读 `delivery`（WS19；没有投递记录时为 `null`），但不返回派工/结果/会话 ID；若响应中出现 `assignment.sessionId`（或顶层 `sessionId`），面板显示「打开执行会话」并调用 `uiWorkspace.openSession`，会话目录未就绪/未列出时给出本地化错误；否则明确显示「宿主未提供执行会话 ID」。

### 3.3 设置与 revision 冲突

- 每个 block 独立草稿、独立 revision；保存发送 `{ value, revision }`。`400 invalid_settings` 的 `issues[].path` 映射到对应字段（去掉可选的 `block.` 前缀），字段标红并聚焦，消息同时提示。
- 每个 `PUT settings/:block` 成功后使用响应里的 value/revision 刷新草稿，并重拉 `GET settings`。
- `409 settings_conflict`：提示「配置已在别处更新」，**保留当前草稿**，用响应里的 `actualRevision` 刷新本地 revision，并自动重拉最新配置；用户可直接重试保存（用新 revision），或点「重新载入」丢弃草稿。目标页使用同一策略，重试保存即用新 revision。
- 设置页的「撤销修改」把当前 block 恢复为最近一次服务端值；目标页的「撤销修改/重新载入」丢弃整份目标草稿并重拉。

### 3.4 目标

- 行编辑：类型、目标 ID、名称、仅 @、回复模式、**审批模式**、启用；新增/删除仅在草稿中生效，保存时才 `PUT settings/targets`。
- **「审批模式」列（WS18）**：每行一个下拉，取值为 **人工审批**（`manual`，默认）/ **自动批准**（`auto-approve`）/ **自动拒绝**（`auto-reject`），label 来自 `targets.approvalMode.*`。选「自动批准」时单元格下方显示“自动批准会在任务捕获后直接执行，不再人工确认。”；选「自动拒绝」时显示“自动拒绝会在任务捕获后直接拒绝，不再人工确认。”；`manual` 不显示警示（`APPROVAL_WARNINGS` 只映射两个自动值）。
- **保存语义**：`toRows` 把宿主缺失的 `approvalMode` 读成 `manual`；`rowsFromValue` 只接受三个声明值，其它值收敛为 `manual`（避免把未知值回写给 strict schema）；「添加」与发现加入的新行都从 `manual` 起步；保存时**每一行都显式带上 `approvalMode`**。下拉本身只提供三个值；服务端 schema 也会以 `400 invalid_settings` 拒绝未知值。
- **老宿主**：`GET targets` 不返回 `approvalMode` 时，列显示「人工审批」，保存会把它写成 `manual`；这不会改变既有任务的裁决。
- **按类型的行内提示（WS15 / WS22）**：`at-me` 行的 ID 输入框提示「仅作标记，不参与订阅」；`dm` 行提示「userId 或 `open:<openDingtalkId>`」，并说明会话 ID（`cid…`）会被拒绝；`all` 行的 ID 输入框**禁用（只读）**并显示固定标记 `@all` 的提示；「仅 @」开关在 `group` 与 `all` 行可用，`at-me`/`dm` 行禁用并显示原因（恒视为已定向）。
- **全部会话行（WS22 / v0.11.0）**：类型下拉选项为 `at-me` / `group` / `dm` / `all`（`targets.kind.all`）。行编辑器底部新增「添加全部会话」按钮（`settings.rows.addAll`），插入一行 `{kind:'all', id:'@all', replyMode:'review', approvalMode:'manual', mentionOnly:true, enabled:true}`；草稿中已有一条 `all` 行时按钮禁用，且其它行的类型下拉中 `all` 选项也被禁用（现有 `all` 行自身的 `all` 选项保持可用，仍可切到别的类型；切走/删除后其它行 `all` 选项与添加按钮恢复可用——前端单例 guard，服务端 schema 也拒绝重复）。把任意行的类型改成 `all` 时，面板立即把该行 `id` 设为 `@all` 并回落安全默认 `mentionOnly=true` / `replyMode='review'` / `approvalMode='manual'`（保留描述备注与 `enabled`）；从 `all` 改回其它类型时若 `id` 仍是 `@all` 则清空为可编辑输入框，必须重新填真实 ID 才能保存。提示文案：`all` 的 ID 只读说明、`all` 的「仅 @」提示（只约束全量群聊流）、工作区与归档说明都同步包含全部会话。
- **v0.11.1 修复不改变面板（WS22-fix1）**：`all` 启用时被禁用的旧显式目标行由 enabled `all` 接管、不再压住 `all`；行上的「启用」只控制该显式行本身是否订阅/是否可覆盖 `all`，在 `all` 仍启用时停用它不等于排除该会话（要停止全量监控请在 `all` 行关闭「启用」或删除该行；要排除个别会话的自动外发可保留该会话的 enabled 显式行并设 `replyMode=off` 等）。全量单聊流识别到主人发送者时作为自聊输入按上述策略处理（回帖回流仍显示为 echo 决策），全量群流仍过滤 self；面板无新增/改动控件、字段或文案。详见 [002 授权](002-authorization.md) §11.2/§11.6 与 [WS22-fix1 报告](test-reports/WS22-fix1.md)。
- **全部会话的默认与校验（WS22）**：保存时每行仍显式发送所有字段；`rowsFromValue` 接受 `all`，把其 `id` 规范为 `@all`，并在 `replyMode` 缺失时对 `all` 回落到 `review`（旧三类行缺失仍回落 `auto`、`approvalMode` 缺失仍回落 `manual`）。对 `all` 行点「校验」会走宿主的两条 `--dry-run`（`group_all` / `o2o_all`），全部通过才显示有效，失败原因带子流前缀原样展示；发现 API `POST targets/discover` 传 `kind:'all'` 返回空候选（与 `@我` 一致）；面板的发现入口仍只提供群/单聊/@我。
- **全部会话的只读工作区与订阅列（WS22）**：`GET targets` 的 `workspace` 对 `all` 是 `{path:null, mode:'per-conversation'}`，目标页「工作区」区块只显示「按会话创建」、**不渲染归档按钮**（对 `all` 的归档请求被宿主以 `per_conversation_workspace` 拒绝）；「订阅」列仍按 `targetId` 匹配，`all` 的两条物理子流在宿主被聚合为一条逻辑健康记录（`targetId:'@all', kind:'all'`，不暴露代表性 `subscribeId`，`readyAt` 仅在聚合 ready 时取最晚子流时间，错误带 `group_all:` / `o2o_all:` 前缀），所以每个目标行仍只有一个徽标。新行的默认 `review` 意味着群 @ 与单聊先落草稿、任务先等人批准，WS23（v0.12.0）起 `review` 草稿由审核页处理（见 §3.9）。
- **只读「订阅」列（WS15）**：`GET channel` 成功时表格多一列，每行显示该目标订阅状态的徽标（就绪/启动中/已停止/失败/残留/未知）、`N 次重启`（`restarts > 0` 时）与 `lastError` 原文；原因过长时视觉截断，`title` 保留全文。徽标按 `targetId` 匹配——同一个 id 出现多行时它们共享同一个状态，这是数据本身的边界而不是渲染取舍。列**只读**：点不动、不写入 `PUT settings/targets`，也不会因为状态是 `failed` 而阻止保存或校验。
- 目标行编辑器下方是**只读工作区**区块：遍历 `GET targets` 的 `targets[].workspace`，显示目标名称/类型与 `path`（等宽字体，可复制到剪贴板）；`mode: 'ready'` 显示「已创建」，`mode: 'per-conversation'`（`at-me` 与 `open:` 单聊）显示「按会话创建」。该投影由宿主派生，不是可编辑字段，也从不写入 `PUT settings/targets`；响应中没有 `workspace` 时整个区块隐藏。`tasks.workspaceRoot` 是回复与任务的共用根，每个会话在根下拥有独立子目录；相对路径会被宿主忽略并回退到 `<stateDir>/workspaces`，设置页与目标页的提示文案同步说明这一点。
- 发现：选择类型 + 关键词，`POST targets/discover` 返回候选；重复目标提示，加入草稿后需保存。单聊类型要求输入**联系人姓名**（placeholder 与群聊不同），候选优先带 `userId`，只有 open id 时给出 `open:<openDingtalkId>`。通道未接入时宿主返回 `503 channel_unavailable`，面板显示「通道尚未接入」。
- 校验：`POST targets/validate` 校验当前草稿行，显示有效/无效计数与逐行原因；同样处理 503。`--dry-run` 只证明参数被 dws 解析，**不证明服务端能注册**；因此 `cid…=` 形态的 `dm` id 由宿主在本地先拒绝，面板按普通无效行展示原因。

**归档会话（WS14）**

- 工作区块表格多一列「操作」。只有 `mode: 'ready'` 的行有「归档会话」按钮（`aria-label` 含目标名）；`per-conversation` 行只保留「按会话创建」徽标，**不渲染按钮**，也不可能发出请求——这类目标没有单一工作区可归档。
- 点按钮打开确认弹窗，不直接发请求。弹窗内容：目标名与 `workspace.path`、归档范围说明（该目录下全部会话，包括主人在 DSH 里手动建在此目录的会话与任务会话）、破坏性警告（只隐藏、不删目录/文件/日志，不提供 unarchive；被归档的旧会话不会再回复），以及「同时停止正在运行的会话」开关（`stopActivity`，默认关）。开关说明写明打开后会取消运行中的回复与任务，任务可能因此失败。
- 确认后 `POST targets/:id/archive-sessions`，body 为 `{ stopActivity }`（始终显式发送布尔值）。请求期间两个按钮都禁用，确认按钮文案变为「正在归档…」，取消按钮保持「取消」；重复点击不会发第二个请求；Esc 在非 pending 时关闭弹窗并复位开关与结果。
- 结果留在同一个弹窗内（`role=status`、`aria-live=polite`），关闭后不保留：
  - 五个分区计数：已归档 / 原本已归档 / 运行中未归档 / 未找到 / 失败；
  - `refused` 逐条列出 session id 与 activity 家族（`kind` 与 `items[].label (id)`，`kind` 是数据不翻译）；
  - `failed` 逐条列出 session id 与稳定错误码；
  - `truncated` 时显示警示条「本次只处理了一批（共 N 个候选）」；
  - 末尾说明回复器是否轮换：轮换则「下一条消息会使用新会话」，否则「回复器未轮换」。
- 成功后重拉 `GET targets`（工作区块的标题/路径可能与新记录不同），但结果摘要仍留在弹窗里，直到主人点「关闭」。
- 错误：`per_conversation_workspace`、`unknown_target`、`state_unavailable` 各有专用文案；其余（离线、超时、`409`、`500`、`invalid_body`）复用 §4 的通用映射。错误显示在弹窗内且弹窗保持打开，可直接重试。

### 3.5 人设

表单编辑 name/identity/tone/language/signature/rules/knowledge/samples/allowEmoji/maxReplyChars；右侧预览完全在本地渲染（示例回复、签名、字数上限、emoji 状态），不调用后端。保存 `PUT settings/persona`，冲突恢复同 3.3。

表单底部 `FormActions` 上方是只改草稿的默认动作与预设列表：

- **「恢复默认（空人设）」**：用 `GET persona` 的 `defaults`（只有 `name = 鲸鱼酱`，其余为空）替换草稿；清空字段错误、置 `dirty`，提示“已填入默认空人设，保存后生效”。**不会自动保存**。
- **「可选人设预设」组（v0.13.0 / WS24）**：遍历 `GET persona` 的 `presets`，每项显示一个「载入预设：{name}」按钮和该预设的 `description`；当前为「蓝白鲸鱼女仆」与「产品售后技术支持工程师」并列。点击后只把对应 `preset.persona` 的深拷贝填入草稿、置 `dirty`、清字段错误并提示保存后生效，**不自动保存**；列表下方统一提示“载入预设只会替换当前草稿，不会自动保存”。默认不启用任何预设。

所有这些动作都不改变已有保存语义：真正的写入仍由 `PUT settings/persona` 完成，「撤销修改」仍恢复为服务端当前值。旧 host 的 `GET persona` 没有 `defaults` / `presets` 时，对应按钮整块隐藏，页面保持升级前的行为；只有第一项预设的旧 panel 仍只显示 `whale-maid`。默认值、预设来源与升级行为见 [014 人设默认值与预设](014-persona-defaults.md)。

### 3.6 审计与会话

审计按 `events` 倒序分页，展示时间、事件类型、摘要（操作者 + 对象 + detail）、结果徽标。会话视图只读：列表显示标题/类型/最后消息/未读数；详情显示发送者、方向、时间、正文，并支持用 `before` 游标加载更早消息。

### 3.7 知识库（WS17）

知识库页把 `knowledge` block 与三条只读/一次性路由拼成一个“先保存、再验证”的界面。它不改变任何发送策略，只让主人能配置并验证本地 MCP 服务器。

- **总开关**：`settings.knowledge.enabled`（「启用本地知识库」）。关闭后保存，回复不再查询任何知识库服务器，也不发起连接；状态视图对每台服务器显示「已停用」。关闭不会删除服务器行。
- **最多 3 台服务器**：`LIMITS.knowledge.maxServers`。「添加服务器」在达到上限时禁用并提示先删除一台；新行自动取第一个空闲的 `mcp-N` id。新增/删除/编辑都只改本地草稿，必须点「保存知识库」才写入。
- **行编辑器**：**ID 由面板生成且只读**（新增时取第一个空闲的 `mcp-N`，显示在卡片标题区，不参与编辑；唯一性与 `1–32` 位 `A-Z a-z 0-9 _ -` 的格式由本地校验兜底，服务端 schema 也会显式拒绝重复 id 并返回 `400 invalid_settings`，issue 指向后一行）。可编辑字段：名称、启用、MCP 地址（HTTP(S) JSON-RPC 端点）、认证方式（无/请求头/Bearer）、认证头名称、API Key、查询工具、查询参数名、附加参数（JSON 对象）、超时（1–30 s）与最大事实数（1–8）。`auth=none` 时不显示认证头与 API Key；`auth=bearer` 时只显示 API Key。API Key 是 `type=password` 输入框，值来自 `GET settings`（草稿需要它来原样回写），但 `GET knowledge` 的状态视图永远不含它。
- **保存与冲突**：提交体为 `{ value: { enabled, servers }, revision }`，走 `PUT settings/knowledge`。`400 invalid_settings` 的 `issues[].path` 映射到具体行与字段（`knowledge.servers.N.field` → 第 N+1 张卡片的字段）；本地先做同一组校验（id 形状与重复、URL、认证头、工具、参数名、JSON 对象、超时/事实数范围），不合法时不发请求。`409 settings_conflict` 与设置页同策略：保留草稿、用响应里的 `actualRevision` 刷新本地 revision、自动重拉最新配置，并提示「配置已在别处更新」；可直接重试保存或点「放弃草稿并重新载入」。
- **测试与检索只针对已保存的配置**：草稿有未保存修改时「测试连接」禁用，检索区提示「草稿有未保存的修改；先保存，检索才会使用新配置」；总开关关闭时检索禁用并提示原因。「测试连接」发 `POST knowledge/test { serverId }`，结果就地显示连接状态、延迟、`toolFound`、服务器返回的工具名与检查时间；失败显示稳定原因（如 `unauthorized`），不显示响应体。测试成功/失败也会刷新 `GET knowledge` 的状态缓存，因此状态区与测试结果不会互相矛盾。
- **检索测试**：`POST knowledge/search { query }`，结果按「事实 / 文档 / 服务器」三组显示；顶部徽标区分「检索完成」与「结果不完整：{原因}」（reason 覆盖 disabled/unconfigured/empty/timeout/aborted/error/partial），并给出事实数、文档数与每台服务器的成功/失败；列表最多渲染 20 条、单条截断到 400 字符，超出时提示「仅显示前 20 条」。空结果走本地化空态，不伪造内容。
- **状态语义**：`GET knowledge` 的每台服务器是 `unknown`（尚未探测，或配置已改导致缓存失效）/ `ready` / `error` / `unconfigured`（URL 或工具没填全）/ `disabled`（总开关或该行关闭）。`checkedAt` 取最近一次探测时间；`lastError` 是单行、≤300 字符的脱敏原因。该路由失败时状态区只显示「无法读取知识库状态；配置仍可编辑和保存」，行编辑器与保存不受影响。
- **帮助卡片**：页面底部只读说明传输方式（HTTP(S) JSON-RPC，MCP）、密钥存放位置、只配置只读工具与一个 OntoRAG 示例；它不是表单，也不触发请求。

详细的协议范围、OntoRAG 接入步骤、降级矩阵与安全边界见 [015 本地知识库 MCP](015-knowledge-mcp.md)。

### 3.8 任务成果投递（WS19）

任务详情在「结果」卡片下方增加一个**只读**的投递区块，数据来自 `GET tasks/:id` 的 `delivery` 字段。它只展示宿主已经写下的记录，不提供重发、删除或编辑入口。

- **没有记录就完全不渲染**：任务没写清单、没成功或投递尚未入队时，`delivery` 为 `null`，页面与 v0.8.0 完全一样（不显示空区块，也不暗示“应该有一次投递”）。
- **状态徽标**：整体状态 `done`（已完成，绿色）/ `skipped`（已跳过，中性）/ `failed`（失败，红色）。`failed` 与 `skipped` 额外显示一条说明（`role=alert` / `role=status`）：文件没有送达，或这次根本没有尝试。
- **计数与清单**：只显示大于 0 的计数桶（已发送/未确认/失败/已失效/已跳过）；「接收人」按 `user`/`group` 徽标加名字列出，「文件」列出工作区**相对路径**；整次原因（如 `delivery_disabled`、`delivery_invalid_json`、`workspace_missing`）显示在「原因」一行。
- **逐项表格**：每行是 (收件人, 文件, 状态, 错误)。收件人解析失败的文件列显示 `*`；错误列把稳定码翻译成中文/英文文案，未知码原样显示（来自更新宿主的码不会被吞掉）。
- **状态语义**：`unknown` 表示通道无法证明是否送达，**不会重发**；`gone` 表示目标会话已失效，同样是失败；`skipped` 不是成功也不是失败，通常来自 `delivery.enabled=false`、清单被拒绝或 `dryRun`。
- **错误码覆盖**：`delivery_disabled`、7 个 `delivery_*` 解析/上限码、`file_outside_workspace`、`file_missing`、`file_not_regular`、`file_too_large`、`workspace_missing`、`recipient_not_found`、`recipient_ambiguous`、`recipient_unresolved`、`send_failed`、`delivery_unproven` 都有本地化文案；`delivery_refused` 兜底未知/防御性原因。

设置页的「任务成果投递」block 与这个区块是两条独立路径：前者保存 `delivery` 设置（走 `PUT settings/delivery` 与 revision），后者只读任务记录；两者都不改任务状态。

### 3.9 消息审核（WS23 / v0.12.0；v0.12.1 历史读源纠正）

- **页签与数据**：TABS 顺序 `overview, threads, reviews, tasks, targets, persona, knowledge, settings, audit`；审核页组件 `src/client/pages/reviews.tsx`，hash `#reviews`，沿用现有页签持久化/深链/刷新与卸载语义。进入页签拉取 `GET reviews { limit: 20 }`；「加载更多」带响应返回的不透明 `nextCursor` 追加下一页，末页 `nextCursor=null` 不显示可点加载入口；手动刷新是重新拉第一页。没有 WebSocket/SSE/后台轮询，也不保留卸载后的可操作旧卡片。
- **只读卡片**：每卡以决策 id 标识，只读展示——完整草稿原文（`<p>` 只读文本，不截断、不改空白/换行/emoji、不是输入框）；目标（标题、群聊/单聊徽标、`threadKey`、`targetId`、`conversationId`，单聊且有 `peer` 时显示对端；`target=null` 显示「目标会话或上下文缺失，无法批准发送；仍可驳回此草稿。」）；**目标会话的 DWS 最近 5 条可读文本历史**（v0.12.1 起；升序，逐条显示入站/出站徽标、作者名/标识、原文与时间；`history.status='unavailable'` 显示「历史消息暂不可用，无法显示最近消息。」并附批准禁用理由；`status='ok'` 且空显示「该会话暂无历史消息。」）。历史由服务端只读调用 `dws chat +chat-messages`（群 `--group <conversationId>`；单聊按目标 peer 走 `--open-dingtalk-id`/`--user`；每卡 wanted=5、`--order desc` 窗口 50–100 行、`--no-reactions --format json` + profile；无写命令/发送）：`messages[]` 最新在前，同秒顺序以 raw desc ordinal 为权威（时间升序、同秒旧→新，不按 messageId），切片最新 wanted、不按正文去重；合法空文本/媒体/系统消息跳过；partial/truncated/failedCount≠0/failures 非空/非 JSON/非零退出/超时/spawn error/跨群 cid/混合 DM cid/坏 id/坏时间/非 string-non-null text 整段失败→该目标 `unavailable`。不读本地 `messages`/`outbound` 拼历史、无本地回退、历史不缓存不落库；目标须由持久 message+thread 且 `threadKey` 一致、DM 能证明 peer 才查询，否则 `unavailable`（不猜、不调 reader）。去重 key `group:cid`/`dm:peer`，同 peer 多卡只读一次、不同 peer/cid 隔离；每页不同目标并发上限 8、单会话超时 4s、整页 deadline 12s（< 客户端 15s），失败只降级该目标卡、已完成结果保留、迟到 resolve/reject 不覆盖、同目标多卡 items 独立克隆。`outgoing` 由 DWS `messageAiSendFlag` 明确真值判定并投影为 `assistant`（UI 本地化显示助手），incoming 保留 DWS sender id/name。卡片元信息展示决策 id、创建时间、更新时间与「待审核」徽标；无选择目标、编辑正文、重新生成等控件。
- **确认弹窗**：批准与驳回都先打开既有 `Modal`（`role=dialog`/`aria-modal`/`aria-labelledby`），标题分别为「确认批准发送」/「确认驳回草稿」，再次只读展示**同一份**草稿原文和目标及后果说明（批准文案明确进入发送队列且提交后不可撤回，不声称立即送达；驳回明确不会发送）。弹窗内无输入框；底部「取消」+「确认批准」/「确认驳回」。初始焦点落在取消按钮；Dialog 把 Tab/Shift+Tab 圈定在弹窗焦点链内（`controls.tsx#Modal` 新增 `initialFocusRef`、`closeDisabled` 与 Tab trap），关闭后恢复触发按钮焦点。
- **pending 与防重**：确认后 `useMutation` 只发一个 `POST`（`approve` 或 `reject`，只含路径 id，不发送正文/目标/状态）；`inflightRef` + `mutation.pending` 挡住重复提交、重复打开及卡片操作。等待期间确认/取消/关闭按钮、卡片批准/驳回与刷新/加载更多禁用，`closeDisabled=true` 使 Esc、遮罩点击、关闭按钮均无效；成功后关闭弹窗并按当前语言播报结果、重载列表（已处理项离开列表）。失败时不宣告成功、不自动重试 POST。
- **常驻 live region**：状态区 `<div role="status" aria-live="polite" aria-atomic="true" tabIndex={-1}>` 始终挂载在页面，空时用 `.wc-review-live:empty` 的视觉隐藏（`position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); clip-path:inset(50%)`），**不是 `display:none`**；每条提示带递增 `seq` 作为子节点 key，重复同一文案（例如两次相同成功/失败提示）也会更新 live region 重新播报。成功提示后焦点移到状态区。
- **精确成功文案**：批准成功「已批准并进入发送队列」；驳回成功「已驳回且不会发送」。两者都随后重载列表，不把批准说成已发送/已送达/对方已收到。
- **可用性规则**：首次加载/刷新中（`loading`）、加载更多中（`loadingMore`）、列表处于错误态、卡片批准/驳回 pending、未确认项等期间按钮禁用，标题/提示说明原因。`approve` 在 `target===null`、`history.status==='unavailable'`、未确认、`loadingMore` 或 `mutation.pending` 时禁用；`reject` 仅需草稿可读且不处于 loading/错误/未确认/mutation pending（`loadingMore` 期间仍可驳回）。disabled 按钮带本地化 `title`，且 `aria-describedby` 指向目标缺失/历史不可用说明节点；批准/驳回按钮 `aria-label` 含目标名与决策 id，避免同名按钮歧义。
- **加载/空/错误/加载更多**：首次加载且无数据时显示 `Skeleton`（`role=status`）；空列表显示本地化空态；首屏请求失败显示错误横幅与重试按钮，清空旧错误后重新加载；「加载更多」失败保留已加载卡片，只在下方显示错误与「重试加载更多」，仅重试下一页，不清空已有卡片、不跳回第一页。
- **409 / 404 / contextMissing**：动作错误先映射稳定错误码（不匹配服务端人类文案）：`404 unknownDecision` 或 `409 notReviewable` → 关闭弹窗、播报「正在刷新列表…」并重载；重载成功后播报 `processedResolved`「该项已被处理或不存在，已刷新列表。」。`409 reviewContextMissing` → 关闭弹窗、播报正在刷新、重载成功后播报 `contextMissingResolved`「批准缺少原消息、会话或目标上下文，当前无法发送；已刷新列表，仍可驳回该草稿。」。两者都不再次提交 POST。
- **503 与其它服务端错误**：保留确认弹窗并显示弹窗内错误 Alert（`role=alert`），`reviews_unavailable` 显示「审核服务暂不可用，请稍后刷新后重试。」；pending 结束，用户可手动再次点确认重试（由人触发，非自动重试），或点弹窗内「刷新列表」关闭弹窗并重载，刷新同时清除旧 `mutationError`。未列出的失败不推断为成功。
- **超时 / 网络失败（status 0）的未确认核对**：不做乐观成功，不自动重发 POST。失败后把该决策 id 加入 `unconfirmed` 并禁用该项（显示「请求结果尚未确认，刷新列表前无法操作该项。」），播报「请求结果未确认，正在重载并核对完整待审核列表…」，关闭弹窗并先重载第一页（`limit=20`）；随后以只读 `GET reviews` 用 **`limit=100`** 跟随 `nextCursor` 逐页扫描直到找齐全部未确认 id、`nextCursor===null` 或请求失败。扫描只读、绝不 POST。结果分三种文案与状态：① 核对完成且全部已不在待审核列表 → 播报「已核对完整列表，该项已不在待审核列表中，可能已被处理。」并解除未确认；② 仍在列表（全部仍在 / 部分仍在部分已移除）→ 分别播报「已刷新列表，该项仍在待审核中；请核对后再操作。」或混合计数文案，并按核对结果解除未确认标记（由用户核对后再操作）；③ 核对请求失败（包括首屏重载失败或扫描失败）→ 播报「请求结果未确认，且核对列表失败；请手动刷新后再操作。」，**保留禁用状态**，不自动重发。首屏重载加载期间该项仍禁用，未确认项不因第一页未出现就被误判为已处理。
- **降级与边界**：历史不可用只降级该卡历史区并禁用批准，不影响其他卡、页面与驳回；目标/上下文缺失时保留草稿与驳回并禁用批准（API 同样以 `reviewContextMissing` 拒绝）。空历史但 `status=ok` 正常可批准。无实时推送（另一窗口已处理时由 409/404 纠正并重载）。不提供编辑、换目标、批量、撤回、重发或驳回理由。
- **i18n / 响应式 / 主题**：新增文案全部进入 `locale/zh.json` 与 `locale/en.json`（各新增 69 个 `tabs.reviews`/`reviews.*` key，两边 key 集合一致）；`src/client/**` 无新增中文硬编码；卡片在窄屏纵向堆叠，长原文/历史自然换行不撑破容器，操作区不遮挡；沿用 `--dsw-alias-*` token、`focus-visible`、reduced-motion 与 44px 触控目标。

## 4. 错误、加载与空态

| 情况                             | 表现                                                                                                                                |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 无数据且首次加载                 | 骨架屏（`role=status`，label 本地化）                                                                                               |
| 离线 / 超时                      | 错误横幅 + 重试；离线文案「无法连接…」，超时单独提示                                                                                |
| `400`                            | 有 `issues` 时显示字段问题数并逐字段标注；否则显示输入不合法                                                                        |
| `400 per_conversation_workspace` | 归档弹窗内专用文案：该目标按会话创建工作区，没有单一工作区可归档                                                                    |
| `403`                            | 提示缺少同源校验头                                                                                                                  |
| `404`                            | 记录不存在或被删除；任务动作后自动重拉                                                                                              |
| `404 unknown_target`             | 归档弹窗内专用文案：目标已被删除或不在当前设置里；弹窗保持打开可重试（不自动重拉 targets）                                          |
| `409 settings_conflict`          | 「配置已在别处更新」+ 保留草稿 + 自动重拉 + 可重试                                                                                  |
| `409` 其他（状态冲突）           | 按 `code` 显示当前状态不允许，并重拉详情                                                                                            |
| `503 channel_unavailable`        | 「钉钉通道尚未接入」                                                                                                                |
| `GET channel` 失败（任意原因）   | 目标表只显示「订阅状态不可用」的提示条，**不**替换表格、不清空草稿、不拦编辑/保存/发现/校验/归档；刷新或等运行时就绪后再看          |
| `503` 其他 / `state_unavailable` | 「宿主尚未就绪，请稍后重试」（归档弹窗内为归档专用文案）                                                                            |
| `400 invalid_query`              | 审核列表的分页参数非法/游标损坏或排序版本不匹配；面板不自行拼造游标，提示输入不合法/加载失败，不清空已有可恢复信息                  |
| `404 unknownDecision`            | 审核动作目标不存在：先提示正在刷新，重载成功后提示该项已被处理或不存在，不自动重试                                                  |
| `409 notReviewable`              | 审核项非 `drafted`、重复/并发失败方或批准时已有 Outbound 冲突（fail-closed）：按已处理刷新列表；不自动重试 POST，不把失败显示成成功 |
| `409 reviewContextMissing`       | 批准缺少可证明的原消息/线程/可发送目标：提示上下文缺失并刷新，草稿保留可驳回，批准不推进                                            |
| `503 reviews_unavailable`        | 审核服务未装配：提示审核服务暂不可用，确认弹窗内保留错误可手动重试或点「刷新列表」清旧错；不自动重试                                |
| 审核动作超时/网络失败            | 先标为未确认并禁用该卡、重载并只读跨页核对完整列表（`limit=100` + `nextCursor`），核对结束或失败分别提示；绝不自动重发 POST         |
| 空列表                           | 本地化空态（会话/任务筛选/目标/审计/消息/最近活动）                                                                                 |

所有失败都只显示稳定错误码与本地化文案，不回显宿主内部路径或堆栈。

## 5. i18n

- 全部 UI 文案来自 `ctx.locale` 的 `dshWhaleChan` 命名空间；`locale/zh.json` 与 `locale/en.json` 各 **778 个顶层 key**（含 `meta`；按「`meta` 除外」口径为 **777**；WS23 新增 69 个 `reviews.*` 键），key 集合由测试强制一致。WS14 新增 25 个 key（21 个 `targets.archive.*`、`targets.workspace.actions`、3 个 `errors.archive*`）；WS15 再新增 17 个（9 个 `targets.health.*`、`targets.discover.queryPlaceholderDm`、`settings.rows.idPlaceholder.*` 2 个、`settings.rows.idHint.*` 2 个、`settings.rows.mentionOnly.*` 3 个）；WS16 再新增 2 个（`settings.reply.autoRetry.label` / `.hint`），并把 `settings.persona.maxReplyChars.hint` 从“超过后截断或重新生成”改为“只约束正文，末尾引用链接不计入”；WS17 再新增 **117 个**：111 个 `knowledge.*`（服务器卡片、状态徽标、错误文案、检索结果、帮助卡片）、`settings.block.knowledge.label`、`settings.knowledge.enabled.label/hint`、`settings.knowledge.servers.label/hint` 与 `tabs.knowledge`；WS18 再新增 **6 个**：`targets.approvalMode.manual` / `.auto-approve` / `.auto-reject`、`settings.rows.approvalMode`、`settings.rows.approvalModeApproveWarning`、`settings.rows.approvalModeRejectWarning`；WS19 再新增 **56 个**：`settings.block.delivery.label`、4 个 `settings.delivery.*` 字段的 label/hint（8 个）、`settings.unit.bytes`，以及 46 个 `tasks.delivery.*`（投递区块标题/状态/提示/计数/表头/逐项状态与 19 个稳定原因文案）。
- 覆盖页签、按钮、字段 label/hint、空态、错误、确认、成功/失败提示、危险项说明、无障碍标签；`src/client/**` 不含中文字面量（测试扫描），英文词典不含中文。
- 插值沿用 DSH locale 的 `{name}` 语法（如 `{status}`、`{count}`、`{block}`、`{root}`）。
- 宿主返回的检查详情、事件类型、目标 ID 是数据而非文案，按原样显示；事件类型使用等宽字体，避免伪装成翻译。

## 6. 无障碍与键盘

- 页签：`role=tablist` / `role=tab` / `role=tabpanel`，`aria-selected`、`aria-controls`、roving `tabIndex`；←/→/Home/End 移动并聚焦。
- 焦点环统一使用 `:focus-visible` 描边（按钮、页签、输入、开关、目标行按钮）。
- 开关是 `role=switch` + `aria-checked`；刷新、暂停、打开会话、加载更多均有 `aria-label`；健康徽标 `aria-live=polite`。
- 弹窗：`role=dialog`、`aria-modal`、标题 `aria-labelledby`；打开后优先聚焦 `initialFocusRef`（审核确认弹窗为「取消」）或首个可用输入/按钮，Tab/Shift+Tab 焦点圈定在弹窗内；Esc/遮罩/关闭按钮在非 pending 时关闭，关闭后焦点回到触发按钮；`closeDisabled` 为真（审核 pending）时 Esc、遮罩、关闭按钮均无效。归档等其它弹窗沿用原有语义。
- 键盘可完成批准/保存/取消/页签切换：Tab 可达全部控件，Enter/Space 激活按钮；审批弹窗内可从工作区输入 Tab 到「确认批准」回车提交（测试覆盖）。
- 字段错误 `role=alert`，控件带 `aria-invalid`；骨架动画尊重 `prefers-reduced-motion`。
- 归档弹窗沿用同一套 `role=dialog` 语义；结果区 `role=status aria-live=polite`，读屏会播报分区计数、截断提示与是否轮换；「归档会话」按钮的 `aria-label` 含目标名；pending 时 Esc 不关闭，避免误关掉正在进行的请求。
- **审核页可达性（WS23）**：live region 常驻（空时视觉隐藏而非 `display:none`）、`seq` key 支持重复同文案播报、错误用 `role=alert`；批准/驳回按钮带含目标与决策 id 的 `aria-label` 与禁用原因 `title`/`aria-describedby`；确认弹窗标题清晰、只读原文/目标可读、pending 时 Esc/遮罩/关闭与按钮全部禁用；状态区可程序性聚焦。上述仅由 jsdom 组件/查询/静态 CSS 断言覆盖，**未做真实浏览器、真机或读屏软件验证**。
- 主题只使用 `--dsw-alias-*` token 与 `color-mix`，无新增图标库；页面在深色主题下使用层级背景 + 语义色，对比度满足正文可读。

## 7. 已知限制（v1）

1. **无收件箱会话**：会话页是只读视图，不能新建/回复/标记已读；宿主 `ThreadsPage` 的 `unreadCount` 目前恒为 0。任务失败或投递结果 `unknown` 只写审计通知，不创建 DSH 收件箱会话，因此这类事件在审计/概览中查看。
2. **审核页是有界的二元人工审核入口（v0.12.0 / WS23；v0.12.1 审核历史读源纠正），不是草稿编辑器**：只能在「审核」页对 `drafted` 草稿原样批准进入既有发送队列或驳回；不提供编辑/改写正文、换目标、重新生成、批量处理、驳回理由、撤回已入队发送或重发，也没有实时推送（手动刷新 + `nextCursor` 加载更多）。每张卡只展示目标会话的 DWS 最近 5 条可读文本历史（v0.12.1 起；时间升序、同秒按 DWS raw desc 反转；合法空文本/媒体/系统消息跳过；每次只读一页 DWS `desc` 窗口，最多 50/100 行，若可读不足 5 条返回已有、不做第二页续读；外部历史不缓存/不落库、无本地回退；不读本地 `thread_key` 或 `sent` 出站，旧 `outbound.thread_key`/索引/回填仅 schema 兼容）。历史不可用时批准禁用（驳回仍可），目标/上下文缺失时批准禁用（驳回仍可）；服务端批准仍只依持久 target/context 校验、不因历史不可用拒绝，历史降级仅由 UI 既有门禁提示。批准成功只承诺 `sending` 已入队，不承诺送达；`sent` 才表示通道确认，`unknown` 不自动重发；批准后不撤销已入队发送。schema v3 为单向迁移，回退旧版须恢复升级前 `state.db` 备份。**v0.12.1 仅做真实 DWS 只读查询冒烟（群 + 两类单聊，无发送/写入）；没有真实钉钉账号发送、真实浏览器/真机面板 E2E 或真实读屏软件验证**；极少数损坏/不可解码草稿行的接口映射不一致（如不可解码 draft 的驳回 500）为既有非阻断 Minor，正常数据不可达。完整 v0.12.1 记录见 [WS23-fix1 测试报告](test-reports/WS23-fix1.md)。
3. **无实时推送**：概览与健康每 5s 轮询，其余页签手动刷新；没有 WebSocket 或 SSE。轮询在卸载时取消，不泄漏。
4. **会话详情字段有限**：`MessageView` 没有「是否 @」与决策/草稿状态，v1 只展示发送者、方向、时间、正文；接口扩展后才能补齐。
5. **任务详情字段有限**：`TaskDetail` 有 task/approval/messages 与只读 `delivery`（WS19），仍没有派工、结果与会话 ID；面板对可选的 `assignment`/`sessionId` 做前向兼容读取，缺失时明确提示。
6. **运行中任务计数**：`GET overview.counts` 没有 running 字段，面板用 `GET tasks?status=running&limit=100` 统计；达到 100 时显示「100+」，不是精确总数。
7. **目标发现/校验依赖通道**：WS5a 未接入通道时返回 503，面板只解释不可用，不伪造结果。
8. **草稿生命周期**：切换主页签会卸载页面并丢弃未保存草稿；同一设置页内切换 block 保留草稿。
9. **健康检查详情**：`checks[].detail` 与 `health.dws` 是宿主技术数据，保持英文原样，不参与翻译。
10. **知识库页只调用已保存的配置**：草稿有未保存修改时不能测试或检索（按钮禁用并说明原因），不做“先用草稿试一下”的隐式写入；服务器 **ID 由面板生成且只读**（新增时建议 `mcp-N`），主人不能改名，重复 id 只可能来自载入的旧值并由校验拦下。检索结果在面板里最多 20 条，事实与文档名都按宿主上限截断；面板不展示原始 JSON 响应或服务器错误体。
11. **知识库状态是进程内缓存**：`GET knowledge` 只显示最近一次探测/检索留下的状态，`unconfigured` 与 `disabled` 由配置推导；插件重启后状态回到 `unknown`，打开页面不会自动探测（后台预热与手动「测试连接」会）。
12. **审批模式看不到“自动还是人工”**：目标页只负责编辑 `approvalMode`；任务详情与审计页的 `decidedBy`/actor 仍按既有映射显示 `owner`，自动批准与人工批准在 UI 上不可区分。机器可读信号只在 `approvals.decided_by`，面板尚未展示它。
13. **投递区块只能看、不能操作**：没有逐文件重发、删除记录或“标记已处理”的入口；`unknown`/`failed`/`gone` 都不会自动重试，投递失败后需要重新发起任务。记录没有 TTL，旧任务的区块会一直保留。
14. **投递状态不能证明送达**：`unknown` 只表示通道无法证明，面板不会把它显示成成功或失败；收件人只给名字时，只有唯一精确匹配才发送，同名/昵称差异会显示为解析失败。
15. **全部会话只显示一条聚合健康（WS22）**：`GET channel` 的 wire 形状未改，`all` 行的两个物理子流（`group_all` / `o2o_all`）在宿主聚合为一个 `TargetHealth`；面板不分开显示各子流的重启次数/订阅 id，排障需看 `lastError` 的流前缀与 supervisor 日志中的流名/event key。`all` 行只是备注的 `label` 不会被当作会话标题，也不是草稿的发送入口——v0.12.0 起 `review` 草稿由「审核」页原样批准或驳回（见 §3.9）。

## 8. 相关文档

- [007 架构](007-architecture.md)
- [011 设置合约](011-settings-contract.md)
- [013 安全](013-security.md)
- [015 本地知识库 MCP](015-knowledge-mcp.md)
- [WS23 设计](pr/WS23-review-inbox.md)
- [WS23 测试报告](test-reports/WS23.md)
- [WS23-fix1 测试报告](test-reports/WS23-fix1.md)
- [WS23 历史会话纠正设计](pr/WS23-history-conversation-fix.md)
- [WS6 PR](pr/WS6-panel.md)
- [WS6 测试报告](test-reports/WS6.md)
- [WS14 PR](pr/WS14-archive-sessions.md)
- [WS14 测试报告](test-reports/WS14.md)
- [WS15 PR](pr/WS15-target-subscriptions.md)
- [WS15 测试报告](test-reports/WS15.md)
- [WS17 PR](pr/WS17-knowledge-mcp.md)
- [WS17 测试报告](test-reports/WS17.md)
- [WS18 PR](pr/WS18-self-dm-approval-modes.md)
- [WS18 测试报告](test-reports/WS18.md)
- [WS19 PR](pr/WS19-delivery.md)
- [WS19 测试报告](test-reports/WS19.md)
