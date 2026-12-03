# 项目进度（v0.8.0 待合并）

> 快照时间：2026-12-03 11:30（Asia/Shanghai）。
> 状态：**WS0–WS18 完成**；WS18 的实现已进入集成提交 `36b6a19`（WS18-A `9187fb0`、WS18-B `e4f3fe4`、WS18-C `36b6a19`），文档与版本收口在本分支 `docs/ws18`（基线 `36b6a19`）；**尚未合并到 `main`、未打 tag**。历史：`0.7.0` 已以 `--no-ff` 合并到 `main` `d3fc481`，annotated tag `v0.7.0` 打在 `d3fc481` 上（本地、未 push）；`0.6.0` 未合并/未打 tag（实现 `18ac297`/`c0d4b39`）；`0.5.0` 已合并到 `main` `858f6fd`，tag `v0.5.0` 已打（annotated，指向 `3a8c788`，本地、未 push）；profile 安装未执行。
>
> 合并坐标：待回填（lead 合并并打 tag 后更新本节）。
>
> 真机：Windows + DSH Desktop `0.2.1-rc.5` + `dws` `1.0.66` 上 T0–T4 全过（v0.1.0）；v0.2.0 的工作区改造做了 T3/T4 冒烟；v0.3.0 的人设默认/预设做了重载后接口与面板核对；v0.4.0 于 2026-11-04 发布后做了定向真机验活并通过（归档 → 下一条消息）；v0.7.0 的本地知识库做了定向验活（真实 OntoRAG，HTTP 路径 3 条通过），但**未在运行中的 DSH 桌面端里复核面板页签**；**v0.8.0 的自聊单与目标级审批模式未真机验收，也没有在运行中的 DSH 桌面端重载插件复核**；v0.5.0 的订阅/收发链路与 v0.6.0 的回复预算/重试仍未在真实账号上验收（只有单测与假 `dws` 夹具）。见 [WS18 报告](test-reports/WS18.md)、[WS17 报告](test-reports/WS17.md)、[WS16 报告](test-reports/WS16.md) 与 [WS15 报告](test-reports/WS15.md)。

---

## 1. 总体完成度

| 工作流                                           | 状态               | 收口坐标                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WS0 骨架 + rc.5 spike + 两轮契约修复             | **完成并合并**     | `main` `f1312c6`                                                                                                                                                                                                                                                                                                                                  |
| WS1 core 领域 + SQLite store + effects + passes  | **完成并合并**     | `main` `e700ad8`                                                                                                                                                                                                                                                                                                                                  |
| WS2 `dws` 个人通道                               | **完成并合并**     | `main` `e5742d3`，后续真机修复已入 main                                                                                                                                                                                                                                                                                                           |
| WS3 人设/提示/分类/检索/策略                     | **完成并合并**     | `main` `5da9601`                                                                                                                                                                                                                                                                                                                                  |
| WS4 任务执行器 + agent preset                    | **完成并合并**     | `main` `226847e`，后续 LLM/回合修复已入 main                                                                                                                                                                                                                                                                                                      |
| WS5a 设置持久化 + 初始 19 条 API + 视图/任务动作 | **完成并合并**     | `main` `8dc9b93`（WS14 起为 20 条，WS15 起为 21 条）                                                                                                                                                                                                                                                                                              |
| WS5b 组合根 + 流水线 + 健康                      | **完成并合并**     | `main` `4ebb2ca`                                                                                                                                                                                                                                                                                                                                  |
| WS6 面板 UI 全页签                               | **完成并合并**     | `main` `28d5645`                                                                                                                                                                                                                                                                                                                                  |
| WS7 README/安装/兼容矩阵/CHANGELOG/013 安全基线  | **完成并合并**     | `b0891fc`（`docs: write the security baseline`）                                                                                                                                                                                                                                                                                                  |
| WS8 端到端 + 真机 T0–T4 验收                     | **完成并合并**     | [WS8-live](test-reports/WS8-live.md)，`main` `3ac88bb`                                                                                                                                                                                                                                                                                            |
| WS9 按会话共享工作区                             | **完成并合并**     | `main` `5c713f7`（合并），实现 `e823136`…`06bc9ed`                                                                                                                                                                                                                                                                                                |
| WS10 目标页只读工作区 + 显示名 DSH助理           | **完成并合并**     | `main` `1ffb919`（合并），实现 `9d98251`…`fbf8d21`                                                                                                                                                                                                                                                                                                |
| WS11 版本/文档/验收报告收口                      | **完成并合并**     | `main` `5e01938`（v0.2.0 发布合并），tag `v0.2.0`                                                                                                                                                                                                                                                                                                 |
| WS12 空默认人设 + 可选鲸鱼女仆预设               | **完成并合并**     | `main` `a733193`（合并），实现 `be013d7`，[WS12 报告](test-reports/WS12-persona.md)                                                                                                                                                                                                                                                               |
| WS13 v0.3.0 版本/文档/验收报告收口               | **完成并合并**     | 发布提交 `chore(release): v0.3.0`；合并 `main` `da51b48`                                                                                                                                                                                                                                                                                          |
| WS14 会话归档 + 工作区自愈                       | **完成并合并**     | `main` `d0ed2e6`（`--no-ff` 合并）：`7bdf048`/`9b8a423`（后端）、`5ad5a0a`（fixture 修复）、`0771c1a`/`fe2cf92`（面板）、`3e7c97d`（[WS14 报告](test-reports/WS14.md)）、`ceb13a7`/`0650fb0`/`872a9a0`（文档与发布）、`77810e7`（QA 回填）、`ee6bb97`（[真机验活](test-reports/WS14-live.md)）                                                    |
| WS15 目标订阅 + 订阅健康 + 单聊修复              | **完成并合并**     | `main` `858f6fd`（`--no-ff` 合并 `chore(merge): ws15 target subscription fixes`）：`1ecea26`（open id 出站）、`320fbe8`（联系人发现）、`488cf0a`（目标行策略）、`a80f6b3`（服务端拒绝）、`a0ec771`（`GET channel`）、`aebc663`（订阅列与提示）、`dbab720`（v0.5.0 发布）、`829e9f6`（文档）；验收见 [WS15 报告](test-reports/WS15.md)             |
| WS16 回复预算 + 单次自动重试                     | **完成（待合并）** | 分支 `fix/ws16-reply-budget`（worktree `wt-ws16`）：`18ac297`（引用预算与正文分离、`sanitized_empty`）、`c0d4b39`（`reply.autoRetry` 单次重试、`notRetryable`）；验收见 [WS16 报告](test-reports/WS16.md)，设计见 [WS16 PR](pr/WS16-reply-budget.md)；**尚未合并、未打 tag**                                                                      |
| WS17 本地知识库 MCP                              | **完成并合并**     | `main` `d3fc481`（`--no-ff` 合并 `chore(merge): ws17 local knowledge mcp`），tag `v0.7.0` 指向该提交（本地、未 push）；合约 `d5dff3a`、面板 `1b5056d`、后端 `d743d63`、门控真机用例 `a4bc132`、评审修复 `c6f40fb`/`4095740`、文档与版本 `b1c29f5`/`bc68416`；验收见 [WS17 报告](test-reports/WS17.md)，设计见 [WS17 PR](pr/WS17-knowledge-mcp.md) |
| WS18 自聊单 + 目标级审批模式                     | **完成（待合并）** | 集成提交 `36b6a19`（WS18-A 合并 `9187fb0`：`9810cca`/`80d6477`/`07dba8e`；WS18-B 合并 `e4f3fe4`：`c53b715`/`75054fb`/`392c5f6`/`305f66b`；WS18-C 合并 `36b6a19`：`409f6b6`/`936486f`/`e954d80`）；文档与版本在 `docs/ws18`；验收见 [WS18 报告](test-reports/WS18.md)，设计见 [WS18 PR](pr/WS18-self-dm-approval-modes.md)；**未合并、未 tag**     |

## 2. 发布坐标与门禁

| 项          | 值                                                                                                                                                                                                                |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main` HEAD | `d3fc481`（v0.7.0 `--no-ff` 合并提交，`chore(merge): ws17 local knowledge mcp`）；WS18 集成提交 `36b6a19` 尚未合并，`main` 未前进                                                                                 |
| 发布分支    | `docs/ws18`（基线 `36b6a19`，记录最终文档与发布坐标）；WS18-A/B/C 集成提交 `9187fb0`/`e4f3fe4`/`36b6a19`；合并坐标待回填                                                                                          |
| 版本        | `0.8.0`（`package.json`、`PLUGIN_VERSION`、`check-pack` 三处一致）                                                                                                                                                |
| 管理 API    | **24 条**（本版不加路由）；设置 **60 字段 / 10 block**（`targets.rows[].approvalMode` 是行内字段，不新增叶子字段）；schema 仍 2                                                                                   |
| 全量测试    | **70 files（69 passed + 1 skipped）/ 1048 passed / 3 skipped**（本分支门禁实跑；基线 v0.7.0 为 70 files / 1021 passed / 3 skipped，本版 +27 passed、文件数不变）                                                  |
| 打包        | `16 artifacts`，icon 711 bytes（与 v0.7.0 相同）                                                                                                                                                                  |
| 真机        | **v0.8.0 未做真机验收**：自聊单与自动审批都没有真实账号证据，也没有在运行中的 DSH 桌面端重载插件复核；v0.7.0 知识库已定向验活（真实 OntoRAG）、in-DSH 面板未复核；v0.5.0 订阅/单聊与 v0.6.0 回复预算/重试仍未验收 |
| tag         | `v0.8.0` 尚未打（待发布负责人合并后执行，坐标待回填）；历史：`v0.7.0` 指向 `d3fc481`、`v0.5.0` 指向 `3a8c788`（均本地、未 push），`v0.6.0` 未打，`v0.4.0` 指向 `c82027a`                                          |
| 安装        | 未执行 profile 安装/升级；本版没有安装方式变化（升级后需重载插件或重启 DSH；无 schema 迁移）                                                                                                                      |

## 3. WS18 与 v0.8.0 结论

WS18 增加两件事：① **自聊单**——通道只对“`dm` 目标 id 等于主人 `userId`”放行主人自己账号的事件，回复链在分类前丢弃助手自己的回声；② **目标级审批模式**——目标行新增 `approvalMode`（默认 `manual`），`auto-approve` / `auto-reject` 在任务捕获后立即裁决，记录 `decided_by='approval-mode'`。它不改变回复策略、执行器、发送通道与任务状态机。自动化验收见 [WS18 报告](test-reports/WS18.md)，设计与文件级实现见 [WS18 PR](pr/WS18-self-dm-approval-modes.md)。历史结论（WS17 与更早）仍有效：见 [WS17 报告](test-reports/WS17.md)、[WS16 报告](test-reports/WS16.md)、[WS15 报告](test-reports/WS15.md)、[WS14 报告](test-reports/WS14.md)、[WS14-live](test-reports/WS14-live.md)、[WS12 报告](test-reports/WS12-persona.md)、[WS9/WS10 报告](test-reports/WS9-10.md)、[WS8 报告](test-reports/WS8-live.md)。

| 项                   | 结论              | 关键证据                                                                                                                                  |
| -------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 自聊单通道例外       | 通过（测试）      | `channel-normalize` 22 → 28（+6）：`dm` 目标 id = 本人 `userId` 放行；`group`/`at-me`/其它 `dm`/`open:` 仍判 `self`；空 owner id 绝不放行 |
| 分类前回声短路       | 通过（测试）      | `pipeline-chat` 29 → 30（+1）：回声在分类前 `defer(reason=echo)`，不调用模型、不会被判成任务；`compose` 保留兜底                          |
| 审批模式 schema/wire | 通过（测试/生成） | `settings` 23 → 26（+3）：旧行读 `manual`、三值枚举、拒绝未知值；`api-routes` 40 条断言 `GET targets` 输出 `approvalMode`                 |
| 模式解析             | 通过（测试）      | `brain-policy` 27 → 34（+7）：`findTargetRow` 与回复闸门同优先级、`approvalModeFor` 缺行回退 `manual`                                     |
| 自动裁决 effect      | 通过（测试）      | `pipeline-task` 9 → 14（+5）：自动批准后派工、自动拒绝、过期 → `task_decision_refused`、已决定静默跳过、重复 `decide` 幂等                |
| 面板审批模式列       | 通过（测试）      | `client-targets` 21 → 26（+5）：三条文案、按模式两条警示、缺失字段按 `manual`、保存每行携带字段                                           |
| 真机 / 活体          | **未做**          | 没有真实账号自聊单，没有真实任务的自动派工/拒绝，也没有在运行中的 DSH 桌面端重载插件观察面板列与新 effect                                 |
| 文档随版本更新       | 完成（本快照）    | README / CHANGELOG / 002 / 003 / 005 / 006 / 007 / 010 / 011 / 012 / 013 / 兼容矩阵 / PR / WS18 报告 / 本文件                             |

> v0.8.0 的对外口径统一是“自聊单与审批模式只有自动化测试证据、未做真机验收、未做活体重载”。不要把面板列或自动派工写成“已验证”。

## 4. 已验证的证据

- `node <typescript>/bin/tsc --noEmit`（等价 `pnpm typecheck`）：0 错误。
- `node <vitest>/vitest.mjs run`（等价 `pnpm test`）：**70 files（69 passed + 1 skipped）/ 1048 passed / 3 skipped**（`docs/ws18`，基线 `36b6a19`）。
- `node <tsdown>/dist/run.mjs`（等价 `pnpm build`）：成功（宿主 ESM + 客户端 CJS）。
- `node <prettier>/bin/prettier.cjs --check .`（等价 `pnpm format:check`）通过；`node scripts/check-pack.mjs` → `16 artifacts`，icon 711 bytes，版本断言 `0.8.0`。
- `node scripts/generate-settings-docs.mjs` → `wrote docs/011-settings-contract.md with 60 fields`；重新生成后 `git diff --exit-code docs/011-settings-contract.md` 无输出。
- 单测证据（见 [WS18 报告](test-reports/WS18.md)）：`channel-normalize` 28、`brain-policy` 34、`settings` 26、`pipeline-chat` 30、`pipeline-task` 14、`client-targets` 30（26 条声明，含参数化）、`api-routes` 40。
- 增量相对 v0.7.0：**+27 passed、文件数不变（70）**——`channel-normalize` +6、`brain-policy` +7、`settings` +3、`pipeline-chat` +1、`pipeline-task` +5、`client-targets` +5；没有新增 spec 文件。
- **没有真机证据、没有活体重载**：未在真实账号上跑过自聊单，未让自动批准/拒绝派过真实任务，也未在运行中的 DSH 桌面端重载插件观察目标页新列与 `decide` effect；三者都只有单元/集成测试与假 `dws` 夹具证据。
- 文档门禁：README / CHANGELOG / 002 / 003 / 005 / 006 / 007 / 010 / 011 / 012 / 013 / 兼容矩阵 / PR / 报告链接核对通过；`docs/011` 由生成器产出，未手改。
- 坐标：WS18 集成提交 `36b6a19` 尚未合并、未打 tag；`v0.8.0` 的合并与 tag 坐标待回填。历史：`v0.7.0` 已以 `--no-ff` 合并到 `main` `d3fc481`，tag `v0.7.0` 打在 `d3fc481`（本地、未 push）；`v0.5.0` 已合并到 `main` `858f6fd`，tag `v0.5.0` 已打（annotated，指向 `3a8c788`，本地、未 push）。

## 5. 已知限制与未覆盖

- **审计 actor 仍显示 `owner`**：自动批准/拒绝的事件在审计视图里与人工操作不可区分；机器可读信号只有 `approvals.decided_by`，需要在数据库或后续版本的面板里查看。
- **审批模式在捕获时解析，之后改设置不回溯**：把目标从 `manual` 改成自动模式只影响之后捕获的任务；已经 `awaiting-approval` 的任务仍需人工处理。模式随 `decide` effect 的 payload 固化，崩溃重试也不会改变决定。
- **`open:` 自聊目标仍会被 self 过滤**：只有“`dm` 目标 id 等于主人裸 `userId`”这一种形态能放行；`open:<openDingtalkId>` 若指向主人自己，事件仍按 `self` 丢弃。
- **自聊单每回合留下一条回声事件**：助手自己的回复会作为入站事件回来，在分类前被 `defer(reason=echo)` 丢弃——不花分类调用，但决策/审计里会多一条记录。
- **v0.8.0 未真机验收、未活体重载**：自聊单与自动审批只有单元/集成测试与假 `dws` 夹具证据；没有在运行中的 DSH 桌面端重载插件观察目标页新列与 `decide` effect。
- **知识库面板未在 DSH 内复核**：页签、保存、探测与检索由组件测试与 HTTP 测试覆盖，但没有在真实桌面端点过一次；重启窗口可补验，不影响“检索与路由已验活”的事实。
- **只验证了 OntoRAG 的 HTTP JSON-RPC**：不支持 stdio、OAuth、`resources/*`；其它 MCP 服务器的返回形状可能超出已识别的三种，表现是空结果/更少事实而不是错误；`query_with_citations` 等工具名需按服务器实际列表填写。
- **知识库没有独立审计、重试与熔断**：查询与失败只写 host logger 一行稳定原因；除一次 `initialize` 握手回退外不重试；一台持续失败的服务器每次检索会花掉自己的超时（≤30 s）。
- **知识库状态是进程内缓存**：重启回到 `unknown`，需要后台预热或手动探测；`lastError` 不落库。
- **key 明文落盘**：`apiKey` 存在 `state.db`（无应用层加密）；`GET knowledge`/日志/错误/审计不含它，但 `GET settings` 会返回整个 block；`GET settings` 与面板不可暴露给非本机来源。
- **v0.6.0 回复预算/重试未真机验收**：长引用正文、`sanitized_empty` 触发、重试后的第二稿差异只有单测证据。
- **v0.5.0 订阅/收发链路未真机验收**：`at-me`+`group` 同群去重、单聊订阅与单聊出站回复只有单测与假 `dws` 夹具证据。
- **历史限制仍有效**：归档只做定向真机补验（`stopActivity=true`、worker 归档、手动移除工作区、多目标、symlink 未覆盖）；归档不可撤销、候选上限 500；无历史补拉；通知只写审计；review 草稿没有发送路由；`unknown` 不自动重发；`@我` 与 `open:` 单聊的工作区只在单测中验证惰性创建。
- **Windows 已实测（v0.1.0–v0.4.0）**；v0.4.0 为发布后定向真机验活，v0.5.0/v0.6.0 无真机，v0.7.0 为知识库定向验活，v0.8.0 未做真机与活体重载；macOS/Linux 未验证，不作支持承诺。
- `dws` 其它版本、`--profile` 位置、Windows 关闭 stdin 的优雅退出仍需逐版核对。
- 没有应用层数据库加密；依赖 OS 账户与磁盘加密。
- 已保存的旧 persona 行不自动迁移成空人设；`whale-maid` 预设是非官方二创模板、只读，不点保存不会生效。

## 6. 已冻结的决策

| 决策            | 值                                                                                                                                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 插件身份        | 包名 `dsh-whale-chan-assistant` / 显示名「DSH助理」/ 默认空人设（仅 `name=鲸鱼酱`）；`whale-maid` 是可选预设                                                                                                                                                              |
| 人设默认        | `EMPTY_PERSONA` 为唯一来源：name 鲸鱼酱，identity/tone/signature/knowledge 空，rules/samples 空数组，language `auto`；预设只读、不落库                                                                                                                                    |
| 工作区归属      | 一个钉钉会话一个 `conversation-<digest>` 目录，回复器与该会话的任务共用；`<root>` 默认 `<stateDir>/workspaces`                                                                                                                                                            |
| 工作区迁移      | 不迁移、不删除旧目录；布局版本只参与回复器会话 id，换布局即换新会话                                                                                                                                                                                                       |
| 会话 generation | `session.reply-generation:<threadKey>` / `session.worker-generation:<base>` 持久、只增；`g0` 与 v0.3.0 会话 id 逐字节一致；只有归档（或被归档闸门拒绝）才前进                                                                                                             |
| 归档语义        | 归档 = 会话终结：不删目录/文件/日志，不提供 unarchive；当前回复会话被归档后，下一条消息用新会话（被拒绝的运行中会话继续使用）；DSH 手动 unarchive 不回退 generation                                                                                                       |
| 归档范围        | registry 同路径 + sessionPersistence `header.cwd` 同路径 + 当前回复器的并集；含主人手建与别目标批准到该目录的任务会话                                                                                                                                                     |
| 归档上限        | 单次最多 500 个候选，排序后截断且当前回复器不丢；>500 时重复调用不推进尾部；`truncated`/`candidateCount` 如实返回                                                                                                                                                         |
| 重复 target id  | 按 settings `targets.rows` 顺序取首行；不合并、不猜测                                                                                                                                                                                                                     |
| 标题归属        | 会话标题由目标预建与回复器负责；任务加入已有目录不改名；预检**绝不**改已有记录标题                                                                                                                                                                                        |
| 代回复披露      | 固定钉钉 AI 角标；不额外加前缀；v1 不提供关闭开关                                                                                                                                                                                                                         |
| 批准通道        | 默认仅 DSH 面板；目标行可显式选择 `auto-approve` / `auto-reject`（捕获后自动裁决，`decided_by='approval-mode'`）；钉钉 A2UI 卡片留后续版本                                                                                                                                |
| 管理 API        | 24 个端点；`GET persona` 只读并返回 `persona/revision/defaults/presets`；`PUT settings/:block` 必带 revision，块内深合并                                                                                                                                                  |
| 目标 id 形态    | `group` → `openConversationId`；`dm` → 对端 `userId` 或 `open:<openDingtalkId>`（会话 ID `cid…=` 本地拒绝）；`at-me` 的 id 只是标记，不参与订阅                                                                                                                           |
| mentionOnly     | 与全局 `reply.requireMentionInGroups` 取**或**；只对 `group` 生效，`at-me`/`dm` 恒视为已定向                                                                                                                                                                              |
| 权威目标解析    | 来源（at-me 行）→ 会话（`group:<cid>` 行）→ 回退（创建线程的行）；回复闸门与审批模式共用 `findTargetRow`，不使用 `Thread.targetId` 直接当策略行                                                                                                                           |
| 审批模式        | `targets.rows[].approvalMode`：`manual`（默认）/ `auto-approve` / `auto-reject`；捕获时解析并写入 `decide` effect，之后改设置不回溯；缺行或缺字段回退 `manual`                                                                                                            |
| 自聊单          | 通道只对“`dm` 目标 id 去空白后等于主人 `userId` 且 owner id 非空”放行 self；`group`/`at-me`/其它 `dm`/`open:` 仍过滤；分类前 `isEcho` 短路回声（每回合一次决策、零分类调用）                                                                                              |
| 自动裁决执行    | 自动批准写 `pending` Approval 后立即批准并 enqueue 与 HTTP 批准相同的 `launch`；自动拒绝只写 Approval/Task；过期等拒绝 → `task_decision_refused` 通知，不重试                                                                                                             |
| 单聊出站        | 事件只带 `sender_open_dingtalk_id` → `threadTarget` 输出 `open:<id>`，发送走 `--open-dingtalk-id`；防环 SQL 同时匹配 `userId`/裸 open id/`open:<id>`                                                                                                                      |
| 订阅失败策略    | 结构化 `{"error":{…}}` 记为服务端拒绝；退避 `max(指数, retry_after_seconds)` 且封顶；连续 3 次无 retry 提示停止重启（`failed`）                                                                                                                                           |
| 订阅健康        | `GET channel` 只读投影（`state`/`running`/`targets[]`，含 `restarts`/`readyAt`/脱敏 `lastError`）；不落库、不触发重启                                                                                                                                                     |
| 回复预算        | `persona.maxReplyChars` 只约束正文（1–800）；引用脚注独立上限 `CITATIONS_MAX_CHARS = 600` 码点，逐行取舍或整体丢弃，绝不挤占正文                                                                                                                                          |
| 回复失败语义    | `timeout` / `empty` / `sanitized_empty` / `echoes_system_prompt` / `model_error`；`defer` 是唯一失败终态                                                                                                                                                                  |
| 自动重试        | `reply.autoRetry`（默认 `true`）：`empty`/`sanitized_empty`/`model_error` 最多重试 **1 次**；`timeout`/`echoes_system_prompt` 不重试；只累加 `attempts` + 写 host 日志                                                                                                    |
| 知识库配置归属  | 服务器配置只来自主人在本地面板保存的 `settings.knowledge.servers`；插件不做发现，也不接受消息/模型给出的地址或工具名；最多 **3 台**                                                                                                                                       |
| 知识库传输范围  | 只支持 **MCP over HTTP(S) JSON-RPC（含 SSE）**；不支持 stdio、OAuth、`resources/*` 与持久连接；只调一台只读查询工具，除一次 `initialize` 回退外不重试                                                                                                                     |
| 知识库与检索    | 知识库是 `ResearchPort` 的**第二个可选来源**：与网页检索并行、互不牵连；未配置/关闭时 no-op，提示词与 v0.6.0 逐字节一致；它不改变分类、任务、批准与发送                                                                                                                   |
| 知识库密钥      | `apiKey` 存在本机 `state.db` 设置行（明文）；`GET knowledge`、日志、错误与审计都不含它；`GET settings` 仍返回完整 block，因此面板/该接口只对本机开放                                                                                                                      |
| 知识库引用口径  | 本地知识库只提供事实与文档**标题**；文档标题永远不写成 URL/引用来源，回复里的 `参考：` 只来自网页检索的 `sources`                                                                                                                                                         |
| 知识库边界      | 响应 ≤512 KiB、每台独立 1–30 s 超时、整次知识库调用 80% 软预算（最低 100 ms；到期不丢网页事实）、事实 ≤400 字符 ×8、文档名 ≤120 字符 ×5；不跟随 3xx 重定向；**降级知识结果不写入回复缓存**；无独立审计、无重试/熔断；总开关关闭即停止查询                                 |
| 设置默认        | `quietHours.enabled=true`（22:00–08:00）、`replyDuringQuiet=false`、`dryRun=false`、`reply.autoRetry=true`                                                                                                                                                                |
| 任务执行        | 无 `Approval(approve)` 不得创建 Assignment；迟到批准拒绝；取消后不可复活                                                                                                                                                                                                  |
| 发送未知        | `replyUnknown` 为终态，不自动重发，需主人核对                                                                                                                                                                                                                             |
| effects         | 保留 `UNIQUE(kind,key) WHERE state IN ('waiting','running')`；运行中 enqueue 覆盖 payload + `generation+1`，当前尝试结束后重跑                                                                                                                                            |
| 监听目标        | 运行时只用已解析的 `openConversationId`/`userId`/`open:<openDingtalkId>`；不在监听期按名字解析；单聊发现只走 `contact user search`                                                                                                                                        |
| 真机测试        | 仅测试群；T0 只读 → T1 目标校验 → T2 单条 → T3 @我 → T4 任务批准；验收后停用目标；v0.5.0 订阅/单聊与 v0.6.0 回复预算/重试待补验；v0.7.0 知识库走独立定向验活（真实 OntoRAG，HTTP 路径），in-DSH 面板待补验；v0.8.0 的自聊单与审批模式待真实账号补验（未做，也需活体重载） |

## 7. 记录规范（延续）

- 每个 WS：独立分支 + `docs/pr/WSn-*.md` + `docs/test-reports/WSn.md`；合并用 `--no-ff`。
- 改设置字段 → 同步 `docs/011-settings-contract.md`；改协议 → `docs/009-dws-protocol.md`；改面板 → `docs/005-panel.md`；改安全边界 → `docs/013-security.md`。
- 发布：SemVer + `CHANGELOG.md` + tag；兼容矩阵在 `package.json.dsh.compatibility`。
