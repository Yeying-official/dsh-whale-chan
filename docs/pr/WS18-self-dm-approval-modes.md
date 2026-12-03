# WS18 · 自聊单与目标级审批模式

- 分支：`docs/ws18`（worktree `ws18-docs`，文档与版本收口）；实现分布在 WS18-A/B/C 三个分支
- 基线与集成：`36b6a19`（`chore(merge): ws18 targets approval mode panel`，已含三个功能的合并）
- 提交：WS18-A `9810cca`（通道自聊单）、`80d6477`（分类前回声短路）、`07dba8e`（协议文档），集成合并 `9187fb0`；WS18-B `c53b715`（合约/wire）、`75054fb`（策略解析）、`392c5f6`（`ApprovalActor`）、`305f66b`（`decide` effect），集成合并 `e4f3fe4`；WS18-C `409f6b6`（面板列）、`936486f`（组件测试）、`e954d80`（按模式警示修复），集成合并 `36b6a19`
- 状态：实现与自动化验收完成（**70 files（69 passed + 1 skipped）/ 1048 passed / 3 skipped**）；已以 `--no-ff` 合并到 `main` `fbc0bf4`，annotated tag `v0.8.0`（本地、未 push）；**已于 2026-12-03 由用户手动重载插件并通过运行时只读检查；未做真实账号消息往返验收**
- 关联：[002 授权与回复策略](../002-authorization.md)、[003 执行](../003-execution.md)、[005 面板](../005-panel.md)、[006 部署](../006-deployment.md)、[007 架构](../007-architecture.md)、[011 设置合约](../011-settings-contract.md)、[012 发布](../012-release.md)、[013 安全](../013-security.md)、[兼容矩阵](../compatibility.md)、[WS18 验收报告](../test-reports/WS18.md)

## 1. 需求

两个需求都来自“主人本人在用这个助理”的实际场景，要求不改变既有的发送策略与任务状态机：

1. **自聊单**：主人可能用自己的钉钉账号给“自己”发消息来使用助理。当前通道把“发送者 = owner”的一切事件判 `self` 丢弃，导致自聊单永远收不到回复。需要只放开“主人自己的单聊”这一种形态，其它目标继续防回环。
2. **自聊产生的回声**：放开后，助手自己的回复会作为一条入站事件回来。它不应该花一次分类模型调用，更不应该被分类成任务。
3. **目标级审批模式**：有些目标（低风险专用群、只聊天的群）希望捕获任务后立即批准或立即拒绝，而不是每次都等人在面板里点。授权按目标配置，默认仍必须是人工。
4. **可追溯**：自动裁决必须能与人工裁决区分（机器可读），但不能破坏既有审计、schema 与 API 兼容性。
5. **面板闭环**：主人要能在目标页看到并编辑模式，且清楚每个自动模式的后果；旧宿主/旧数据不能因为缺少字段而意外打开自动裁决。

## 2. 决策与取舍

| #   | 决策                                                                    | 理由与代价                                                                                                                                                                            |
| --- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **自聊单只放行“`dm` 行 id == ownerUserId”这一种形态**，不放宽“任意 dm”  | 只有裸 `userId` 能证明“这是主人自己的账号”；通道不掌握主人的 open id，`open:` 形态无法证明。代价：`open:` 自聊不可用，主人必须改用裸 `userId` 建行。                                  |
| 2   | **self 例外放在通道 normalize，`isSelf` 本身不放宽**                    | 通道同时持有 `target` 与 `ownerUserId`，是唯一能判断“目标是不是主人自己”的层；brain 不应该依赖目标 id。群、@我、其它单聊因此完全不受影响。                                            |
| 3   | **回声在分类前丢弃，`compose` 保留兜底**                                | 省掉一次模型调用，并确保回声不会进入任务分类；代价是每个回合留下一条 `defer(reason=echo)` 决策记录（这是“它确实是回声”的证据）。                                                      |
| 4   | **审批模式是目标行字段（`targets.rows[].approvalMode`），不是全局开关** | 授权按目标收敛；默认 `manual`，升级不会自动打开任何自动裁决。代价：每行要显式选择，不能“一处开关全站自动”。                                                                           |
| 5   | **模式在捕获时解析，并写进 `decide` effect 的 payload**                 | 崩溃重试与并发都按捕获时的意图裁决，不受之后改设置影响；`decide` 幂等。代价：改设置不追溯已捕获任务（明确的已知限制）。                                                               |
| 6   | **复用 `approveTask` / `rejectTask` 与 `launch`，不新增执行路径**       | 自动批准仍先写 `pending` Approval，再走与 HTTP 批准完全相同的命令、派工、工作区与权限检查；执行侧只有一条入口。代价：`ApprovalActor` 需要从 `'owner'` 放宽为联合类型（schema 不变）。 |
| 7   | **捕获后 enqueue `decide`，不在 `classify` 里同步批准**                 | 遵守“命令提交后入队”的既有事务规则，崩溃后可恢复；代价是多一次队列往返（可接受，任务本来就要等待）。                                                                                  |
| 8   | **自动裁决只写 `decided_by`，不新增状态、不改审计 actor**               | schema 仍 2、API 仍 24 条、审计口径不变；机器可读信号足够。代价：面板审计里自动与人工不可区分（已知限制）。                                                                           |
| 9   | **面板把缺失/未知值收敛为 `manual`，保存时每行显式带字段**              | strict schema 要求字段存在；未知值收敛而不是回写，避免服务端 400 或误开自动模式；新行/发现行都从 `manual` 起步。                                                                      |

## 3. 文件级实现

| 提交      | 文件                                                                                                                                                                                                                      | 改动                                                                                                                                                                                                                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `9810cca` | `src/channel/normalize.ts`、`tests/channel-normalize.spec.ts`                                                                                                                                                             | 计算 `selfConversation = kind==='dm' && ownerUserId.trim()!=='' && target.id.trim()===ownerUserId.trim()`；只在 `!selfConversation` 时应用 `selfById` / `selfByNick`。新增 6 条测试覆盖放行与四种仍过滤形态、空 owner。                                                                |
| `80d6477` | `src/app/effects-chat.ts`、`tests/pipeline-chat.spec.ts`                                                                                                                                                                  | `classify` 在读取设置与调用模型之前先 `isEcho(message.text, recentOutboundTexts(store, thread.key))` → `defer('echo')`；`compose` 的 echo 检查保留。新增 1 条测试断言分类器没有被调用。                                                                                                |
| `07dba8e` | `docs/009-dws-protocol.md`                                                                                                                                                                                                | 记录 `self` 的唯一例外、`open:` 限制与分类前回声短路。                                                                                                                                                                                                                                 |
| `c53b715` | `src/shared/limits.ts`、`src/shared/settings.ts`、`src/shared/models.ts`、`src/app/views.ts`、`scripts/generate-settings-docs.mjs`、`docs/011-settings-contract.md`、`tests/settings.spec.ts`、`tests/api-routes.spec.ts` | 新增 `ApprovalMode`/`APPROVAL_MODES`；`TargetRowSchema` 增加 `approvalMode`（默认 `manual`，strict）；`Target.approvalMode?` 为可选 wire 字段，`targetsView` 投影；生成器行结构说明补该字段；测试覆盖旧行默认、三值、拒绝未知值，以及 `GET targets` 输出。                             |
| `75054fb` | `src/brain/policy.ts`、`tests/brain-policy.spec.ts`                                                                                                                                                                       | 私有 `findTarget` 改为导出的 `findTargetRow(settings, lookup)`（at-me 行 → `group:<cid>` 行 → 创建线程的行），新增 `TargetLookup` 与 `approvalModeFor`（缺行回退 `manual`）；`gateReply` 改用同一函数。新增 7 条测试覆盖优先级与默认。                                                 |
| `392c5f6` | `src/core/model.ts`、`src/core/engine.ts`                                                                                                                                                                                 | 新增 `ApprovalActor = 'owner' \| 'approval-mode'`；`Approval.decidedBy` 与 `ApproveOptions.by`/`RejectOptions.by` 使用它。HTTP 路由仍固定 `owner`。                                                                                                                                    |
| `305f66b` | `src/app/effects-chat.ts`、`src/app/effects-task.ts`、`src/app/pipeline.ts`、`src/app/runtime.ts`、`tests/fixtures/pipeline.ts`、`tests/pipeline-task.spec.ts`                                                            | 捕获后解析模式并 enqueue `decide`；`TaskEffectDeps.workspaceFor` 注入（`Runtime.taskWorkspace`）；`TaskEffects.decide` 处理 auto-approve/auto-reject、只接受 `awaiting-approval`、过期等 `UserError` → `task_decision_refused` 通知、自动批准后 enqueue 同一 `launch`。新增 5 条测试。 |
| `409f6b6` | `src/client/fields.tsx`、`src/client/pages/targets.tsx`、`locale/{zh,en}.json`                                                                                                                                            | 目标行新增审批模式下拉；`toRows` 缺失字段读 `manual`，`rowsFromValue` 白名单三值；保存每行携带字段；新行/发现行默认 `manual`；新增 5 个文案 key（第 6 个在修复提交补上）。                                                                                                             |
| `936486f` | `tests/client-targets.spec.tsx`                                                                                                                                                                                           | 5 条组件测试：列存在、两种警示、缺失字段按 `manual`、保存体每行携带字段。                                                                                                                                                                                                              |
| `e954d80` | `src/client/fields.tsx`、`locale/{zh,en}.json`、`tests/client-targets.spec.tsx`                                                                                                                                           | 评审修复：原先两个自动模式共用“自动批准会直接执行”一条文案，自动拒绝也显示批准警示；改为 `APPROVAL_WARNINGS` 按模式映射 `approvalModeApproveWarning` / `approvalModeRejectWarning`，并断言切到自动拒绝后批准警示消失。                                                                 |

## 4. 测试与证据

自动化（详见 [WS18 验收报告](../test-reports/WS18.md)）：

- 全量 **70 files（69 passed + 1 skipped）/ 1048 passed / 3 skipped**（基线 v0.7.0 为 1021 passed；本版 +27 passed、文件数不变）。
- 逐 spec：`channel-normalize` 22 → 28（+6）、`brain-policy` 27 → 34（+7）、`settings` 23 → 26（+3）、`pipeline-chat` 29 → 30（+1）、`pipeline-task` 9 → 14（+5）、`client-targets` 25 → 30（+5）；`api-routes` 仍 40 条，目标夹具改为断言 `approvalMode`。
- 门禁：`tsc --noEmit` 0 错误；build 成功；Prettier 通过；`check-pack` → 16 artifacts / icon 711 bytes / 版本断言 `0.8.0`；`docs:settings` → 60 fields，重新生成后 `git diff --exit-code docs/011-settings-contract.md` 无输出。
- 配置契约：管理 API 仍 24 条，设置仍 60 字段 / 10 block（`approvalMode` 是行内字段），schema 仍 2；locale 中英各 649 个顶层 key（+6）。

## 4.1 评审修复（review fixes）

| 级别 | 问题                                                                                                       | 修复                                                                                                                    |
| ---- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 中   | `409f6b6` 只有一条“自动批准会直接执行”的警示文案，`auto-reject` 行也显示它，误导主人以为自动拒绝会执行任务 | `e954d80` 按模式拆成两条 key，`APPROVAL_WARNINGS` 映射两个自动值；`manual` 不显示；组件测试断言切换模式后只出现对应文案 |

回声短路（`80d6477`）本身也是评审中提出的加固：如果只在 `compose` 丢弃，回声仍会消耗一次分类调用，并可能被分类成任务。

## 5. 兼容与回退

- **无 schema 变化**：`SCHEMA_VERSION` 仍 2，`approvals.decided_by` 仍是 TEXT（多一个合法取值 `approval-mode`），没有新表、新列或迁移。
- **旧数据**：没有 `approvalMode` 的目标行解析为 `manual`，升级不会自动裁决任何任务；管理 API 仍 24 条，旧面板读取时忽略新字段（不显示列；它保存目标块时不带该字段，所有行会按 `manual` 重新解析——方向安全，但已配置的自动模式会丢失）。
- **旧宿主 / 新面板**：宿主省略 `approvalMode` 时面板按 `manual` 显示与保存，不会误开自动模式。
- **回退到 v0.7.0**：v0.7.0 的目标行 schema 是 strict，会把 `approvalMode` 当未知字段，**整个 `targets` block 在内存中回退默认值（`rows=[]`）并记 warning**；回退前先记录目标行，回退期间不要重新保存目标块。库里的行不会删除，重新升级即恢复。回退后自聊单重新被 self 过滤、分类前回声短路消失、面板少一列。
- **未执行的回声/裁决**：回退期间排队中的 `decide` 因无处理器停在 `waiting`；重新升级后仍按捕获时的模式执行，但只接受 `awaiting-approval` 任务。

## 6. 已知限制

- **审计 actor 仍显示 `owner`**：自动批准/拒绝与人工操作在审计视图里不可区分；机器可读信号只有 `approvals.decided_by`。
- **模式在捕获时解析，改设置不回溯**：已经 `awaiting-approval` 的任务不会被自动处理；effect payload 固化模式是刻意的（崩溃重试保持同一决定）。
- **`open:` 自聊目标仍被 self 过滤**：只有裸 `userId` 形态能识别，通道拿不到主人的 open id。
- **每个回合留下一条回声决策**：回声在分类前被丢弃、不花分类调用，但 `defer(reason=echo)` 会写进决策/审计。
- **未做真实账号验收**：自聊单的消息往返、自动批准/拒绝的真实任务与 `decide` effect 仍只有单元/集成测试证据；发布后（2026-12-03）已由用户手动重载插件并完成运行时只读检查（`state` 为 `0.8.0`、健康检查全 ok、自聊单订阅 `ready`、`GET targets` 四行带 `approvalMode`），但没有现场点击面板下拉或截图。

## 7. 合并坐标

- 基线：`36b6a19`（集成提交，含 WS18-A/B/C 三次合并）
- 实现提交：`9810cca`、`80d6477`、`07dba8e`（合并 `9187fb0`）；`c53b715`、`75054fb`、`392c5f6`、`305f66b`（合并 `e4f3fe4`）；`409f6b6`、`936486f`、`e954d80`（合并 `36b6a19`）
- 文档与版本收口：`04a1874`（`docs/ws18` 上的文档与版本提交，已并入合并提交）
- **合并坐标：`--no-ff` 合并到 `main` `fbc0bf4`（`chore(merge): ws18 self dm and approval modes`，parents `51e67d5` + `04a1874`，43 files / +1488 −361）。**
- **tag：`v0.8.0`（annotated，打在 `fbc0bf4`，本地、未 push）。**
