# 012 发布

> 当前状态：**v0.8.0 已收口完成**——已以 `--no-ff` 合并到 `main` `fbc0bf4`（`chore(merge): ws18 self dm and approval modes`），annotated tag `v0.8.0` 打在 `fbc0bf4` 上（本地、未 push）。WS18 已完成（自聊单通道例外、目标级审批模式、目标页面板列三个分支，集成链 `9187fb0` → `e4f3fe4` → `36b6a19` → `04a1874`）。管理 API 仍 **24 条**，schema 仍 **2**，设置仍 **60 字段 / 10 block**（`approvalMode` 是 `targets.rows` 的行内字段，不是新的叶子字段），locale 中英各 **649** 个顶层 key（较 v0.7.0 的 643 增加 6 个），`npm pack` 仍 **16 个 artifacts**，全量 **70 files（69 passed + 1 skipped）/ 1048 passed / 3 skipped**（较 v0.7.0 的 1021 passed 增加 27）。
>
> 合并坐标：`fbc0bf4`（`--no-ff` 合并 `dsh-409ab061-a28b` 到 `main`，parents `51e67d5` + `04a1874`，43 files / +1488 −361）；tag `v0.8.0`（annotated，打在 `fbc0bf4`，本地、未 push）。
>
> 版本 `0.8.0`，日期 `2026-12-03`。`private: true`，不发布到 npm。
>
> 真机：**本版未做真实账号验收**（没有真实消息往返，也没有真实任务的自动批准/拒绝）。**发布后已由用户于 2026-12-03 手动重启 DSH 桌面端并重载插件**：宿主与客户端均为 `0.8.0`，`state`/`health`/`channel` 接口通过，健康检查全 ok，自聊单订阅 `ready`，`GET targets` 四行都带 `approvalMode`，自聊单行的 `auto-approve` 被 0.8.0 的 strict 行 schema 接受（说明面板保存路径含新字段可用；未现场点击、未截图）。**真实账号的消息往返与自动任务执行仍未验证。** v0.5.0 的订阅/单聊与 v0.6.0 的回复预算/重试仍未真机验收，v0.7.0 的知识库面板页签仍未在 DSH 内复核，见 [WS18 验收报告](test-reports/WS18.md)。
>
> 历史（v0.7.0，2026-11-30）：已以 `--no-ff` 合并到 `main` `d3fc481`（`chore(merge): ws17 local knowledge mcp`），annotated tag `v0.7.0` 打在 `d3fc481` 上（本地、未 push）；管理 API 24 条，schema 2，设置 60 / 10，测试 1021 / 70（+3 skipped），16 artifacts；知识库 HTTP 路径做过定向验活（真实 OntoRAG，3 条通过），in-DSH 面板未复核。v0.6.0（2026-11-05）实现提交 `18ac297` / `c0d4b39`，未合并、未打 tag。v0.5.0（2026-11-04）已合并到 `main` `858f6fd`，tag `v0.5.0` 已本地打（annotated，指向 `3a8c788`，本地、未 push）。更早坐标：v0.4.0 已合并到 `main` `d0ed2e6`，tag `v0.4.0` 指向 `c82027a`（本地、未 push）；归档链路的定向真机验活见 [WS14-live](test-reports/WS14-live.md)。

## 1. 发布决策

| 项         | 规则                                                                                                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 版本       | `0.8.0`；`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处一致                                                                                                        |
| 版本真源   | `tests/contract.spec.ts` 断言 manifest 版本等于 `PLUGIN_VERSION`；`check-pack` 再断言一次                                                                                                                     |
| 合约       | 管理 API 仍 **24 条**（本版不加路由）；设置仍 **60 字段 / 10 block**（`targets.rows[].approvalMode` 是行内字段，不新增叶子字段）；schema 仍 2；`engines` 与 `dsh.compatibility` 不变（仍只标记 `0.2.1-rc.5`） |
| 发布渠道   | `private: true`，**不发 npm**；以本地目录或归档 bundle 安装到 DSH                                                                                                                                             |
| 产物       | `pnpm build` 生成 `lib/`；`npm pack --dry-run` 为 **16 个 artifacts**（与 v0.7.0 相同），icon 711 bytes                                                                                                       |
| 文档       | `docs/` 与 `CHANGELOG.md` **只在仓库/发行页**；npm 包只含 `README.md` 与运行产物，README 里的 docs 链接包内不可达                                                                                             |
| 合并与发布 | 本版已由 `lead` 于 2026-12-03 完成 `--no-ff` 合并（`main` `fbc0bf4`）与本地 annotated tag `v0.8.0`（均未 push）；profile 安装仍未执行                                                                         |

## 2. 发布门禁

在干净工作区（`git status --porcelain` 为空）按顺序执行：

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm format:check
pnpm build
node scripts/check-pack.mjs
pnpm docs:settings
git diff --exit-code docs/011-settings-contract.md
git status --porcelain
```

本次收口在 WS18 工作树（`docs/ws18`，基线 `36b6a19`）用等价的 Node 入口执行：`node <vitest>/vitest.mjs run`、`node <typescript>/bin/tsc --noEmit`、`node <prettier>/bin/prettier.cjs --check .`、`node <tsdown>/dist/run.mjs`、`node scripts/generate-settings-docs.mjs`、`node scripts/check-pack.mjs`；数字与 `pnpm check` / `pnpm format:check` 相同。期望（**数字为本分支实测，2026-12-03**）：

- `pnpm check`：typecheck 0 错误、**1048 passed / 3 skipped / 70 files（69 passed + 1 skipped）** 全通过、build 成功（宿主 ESM + 客户端 CJS）；
- `pnpm format:check`：`All matched files use Prettier code style!`；
- `check-pack`：`pack check passed: 16 artifacts, icon 711 bytes`，版本断言 `0.8.0`；
- `pnpm docs:settings`：`wrote docs/011-settings-contract.md with 60 fields`；
- `git diff --exit-code docs/011-settings-contract.md`：无输出（生成模板与已提交的 011 同步；任何差异都说明生成器模板落后于正文，必须先把模板改对再提交，不能靠手工改 011）；
- `git status --porcelain`：为空。

测试数相对 v0.7.0（**1021 / 70**）增加 **27 passed**，文件数仍 70（没有新增 spec 文件）：`channel-normalize` 22 → 28（+6，自聊单例外与边界）、`brain-policy` 27 → 34（+7，`findTargetRow` / `approvalModeFor` 优先级与默认值）、`settings` 23 → 26（+3，旧行读成 `manual`、三值枚举、拒绝未知值）、`pipeline-chat` 29 → 30（+1，分类前回声短路）、`pipeline-task` 9 → 14（+5，自动批准/拒绝、过期通知、已决定静默、幂等）、`client-targets` 25 → 30（+5，列、两档警示、缺失字段按 `manual`、保存携带字段）。`api-routes` 仍 40 条，但目标夹具改为断言 `GET targets` 输出 `approvalMode`。

## 3. 版本与变更日志

- [x] `package.json` → `"version": "0.8.0"`
- [x] `src/shared/limits.ts` → `PLUGIN_VERSION = '0.8.0'`（同一常量也导出 `ApprovalMode` / `APPROVAL_MODES`）
- [x] `scripts/check-pack.mjs` → 版本断言 `0.8.0`
- [x] `CHANGELOG.md` → `## [0.8.0] - 2026-12-03`，含摘要、Added / Changed / Security / Migration / Known limitations；`0.7.0` 及更早段落保留
- [x] `docs/compatibility.md` → 适用版本 `0.8.0`、最后核对 2026-12-03、§5.7 审批模式与 §5.8 自聊单（行为、默认、回退）、回退到 0.7.0 的 strict schema 后果
- [x] `docs/PROGRESS.md` → 标题/快照时间 2026-12-03、状态段（WS18 完成、合并坐标 `fbc0bf4` 与 tag `v0.8.0`）、§1 新增 WS18 行、§2 发布门禁数字（70 / 1048 + 3、60 字段 / 24 路由、16 artifacts）
- [x] `README.md` → v0.8.0 状态、功能表「目标级审批模式」与「自聊单」、架构计数仍 8 页签 / 24 路由 / 60 字段、安装验证版本 `0.8.0`、011 索引 60 字段、WS18 PR/报告索引、文末当前版本
- [x] `docs/002-authorization.md` → §5.1 自聊单通道例外及边界、§7 审批模式小节、§8 设置映射
- [x] `docs/003-execution.md` → §2 批准门：三值模式、`decide` 效果、捕获时解析、过期/已决定语义、与 HTTP 批准共用 launch
- [x] `docs/005-panel.md` → §3.4 审批模式列、三条文案、两条按模式警示、保存语义、老宿主缺字段按 `manual`
- [x] `docs/006-deployment.md` → §10.5 升级到 0.8.0：无需迁移、需重载插件/重启 DSH、回退注意
- [x] `docs/007-architecture.md` → §5.1 effect 表新增 `decide`、§6.2 `findTargetRow` / `approvalModeFor`、§6.6 `TaskEffectDeps.workspaceFor`、`ApprovalActor`
- [x] `docs/010-design.md` → §7 批准语义（默认人工、目标级自动模式是显式选择）、§10 版本 `0.8.0`
- [x] `docs/013-security.md` → §2 人工批准控制的口径与 §7 风险表述（自动模式是显式豁免）
- [x] `docs/011-settings-contract.md` → 由 `scripts/generate-settings-docs.mjs` 重新生成（60 字段）；生成器头部叙述更新到 WS18/v0.8.0，**未手改 011**
- [x] `docs/pr/WS18-self-dm-approval-modes.md` → 需求、决策、文件级实现、测试证据、评审修复、兼容/回退、已知限制、合并坐标（`fbc0bf4` / `v0.8.0`）
- [x] `docs/test-reports/WS18.md` → 实际命令、逐 spec 数字、全量结果、tsc/build/prettier/check-pack/docs-diff、覆盖矩阵、未覆盖项
- [x] 合并坐标：`--no-ff` 合并到 `main` `fbc0bf4`（`chore(merge): ws18 self dm and approval modes`，parents `51e67d5` + `04a1874`，43 files / +1488 −361）
- [x] 发布 tag：`v0.8.0`（annotated，打在 `fbc0bf4`，本地、未 push）
- [x] 活体重载（发布后）：2026-12-03 由用户手动重启 DSH 桌面端并重载插件；宿主与客户端均为 `0.8.0`，`GET state` / `GET health` / `GET channel` 通过，健康检查全 ok，自聊单订阅 `ready`
- [x] 面板保存路径（发布后）：`GET targets` 四行都带 `approvalMode`，自聊单行 `auto-approve` 被 0.8.0 的 strict 行 schema 接受（未现场点击、未截图）
- [ ] 真机复核：真实账号自聊单一次（消息往返 + `defer(reason=echo)`）、自动批准/自动拒绝各一次（本版仍未做）
- [ ] 发布复核人确认“真实账号的消息往返与自动任务执行仍未验证”的表述与 [WS18 报告](test-reports/WS18.md) 一致（CHANGELOG 的“未做活体验收”是 tag 时的快照，不随发布后复核回改）

## 4. 安装与卸载

命令与 v0.7.0 相同，本版**没有**安装方式变化（不新增 profile 步骤，不改 bundle 结构，不改依赖）。自聊单与审批模式都是安装后的**可选**配置：不添加“目标 id = 自己 userId”的单聊行、不给目标选自动模式时，行为与 v0.7.0 一致。

### 4.1 桌面端（推荐）

1. 启动 DSH Desktop `0.2.1-rc.5`，打开侧栏「插件」→「添加插件」。
2. 选择「安装第三方插件」，在「包名或地址」填本仓库的绝对路径（本地目录会以 `link:` 依赖写入 `desktop` profile）。
3. 安装完成后按提示重启 DSH；侧栏出现「DSH助理」，面板显示 `0.8.0`。
4. 卸载/停用：「插件」→「已安装」→ 停用或卸载，重启 DSH。状态目录与工作区目录**不会**自动删除。

### 4.2 自建 profile（CLI）

```bash
# 安装本地目录；CLI 把参数转发给 profile 内的 pnpm
dsh plugin --profile <name> add <repo-path>

# 卸载
dsh plugin --profile <name> remove dsh-whale-chan-assistant
```

`desktop` profile 由桌面端保留，不走这个入口；不要在桌面端运行时手动改 profile 的 `package.json`。

### 4.3 安装后验证

- `GET /whale-chan/api/state` 返回 200，版本 `0.8.0`；管理请求带 `x-whale-chan-request: 1`。
- `GET /whale-chan/api/channel` 返回 `{ state, running, targets }`；未配置目标时 `state` 为 `stopped`、`targets` 为空数组。运行时未就绪时该路由返回 `503 state_unavailable`，这是正常启动窗口。
- `GET /whale-chan/api/targets` 的每一行带 `approvalMode`（`manual` / `auto-approve` / `auto-reject`）；未配置过目标的安装里 `targets` 为空数组，跳过这一条。
- `GET /whale-chan/api/knowledge` 返回 `{ enabled, servers, checkedAt }`：默认 `enabled=true`、`servers=[]`、`checkedAt=null`；`GET knowledge` 的任何响应都**不含** `apiKey`。
- `GET /whale-chan/api/persona` 返回 `{ persona, revision, defaults, presets }`：从未保存过人设的安装中 `persona` 与 `defaults` 均为空人设（仅 `name=鲸鱼酱`），`presets` 含 `whale-maid`。
- 概览健康检查：`stateDir`、`database`、`lock`、`settings`、`prompts` 正常；`channel` 在没有启用目标时为 `idle`，这是正常状态；知识库没有独立检查项，未配置时不出现异常。
- 面板有**八个页签**，顺序为概览、会话、任务、目标、人设、知识库、设置、审计；「知识库」页可添加/删除服务器（最多 3 台）、保存、测试连接与检索。
- 「设置 → 回复」块末尾出现 **「失败时自动重试一次」**（`reply.autoRetry`，默认开）；「设置 → 人设」的字数上限 hint 为“单条回复正文的最大字符数；末尾的引用链接不计入该上限”。
- 「目标」页：表格右侧有只读「订阅」列（`GET channel` 不可用时只出提示条）；`dm` 行提示 `userId` 或 `open:<openDingtalkId>`，「仅 @」开关在非 `group` 行禁用。
- 「目标」页新增 **「审批模式」** 列：每行下拉为 人工审批 / 自动批准 / 自动拒绝，默认「人工审批」；选自动批准或自动拒绝时，该单元格下方出现对应警示（自动批准会在任务捕获后直接执行、自动拒绝会在捕获后直接拒绝，都不再人工确认）。
- 「目标」页的「工作区」区块显示已启用目标的具体目录（`ready`）或「按会话创建」（`per-conversation`）；`ready` 行右侧有「归档会话」按钮，`per-conversation` 行没有。
- 归档一次后 `GET /whale-chan/api/targets` 的 `workspace` 仍可用；「审计」页出现 `workspace.sessions-archived`（`actor=owner`）。
- 「人设」页两个动作可用且**不会自动保存**：恢复默认只清草稿，载入预设只填草稿；写入仍需点保存。
- `cordis.patch.yml` 已生效：面板出现，两套 preset 行 active（日志无 `agent-preset/not-found`）。

> v0.8.0 的自聊单与自动审批**没有真实账号证据**：它们只由单元/集成测试覆盖（`channel-normalize`、`pipeline-chat`、`pipeline-task`、`client-targets`）。**发布后（2026-12-03）已由用户手动重启 DSH 并重载插件**：`GET state` 返回 `0.8.0`、健康检查全 ok、自聊单订阅 `ready`，`GET targets` 的 `approvalMode` 证明面板保存路径可用；上面列的是安装后**应当看到**的形态，面板下拉与警示文案本身仍未现场点击观察。真实账号的消息往返与自动任务派工仍未验证，详见 [WS18 验收报告](test-reports/WS18.md)。
>
> v0.7.0 的知识库验活走的是 `McpKnowledgeReader` / `KnowledgeService` 与 HTTP 路由（真实 OntoRAG，3 条通过），**没有在运行中的 DSH 桌面端里打开「知识库」页签复核**。面板显示页签只证明 bundle 安装成功，页签本身由 `tests/client-knowledge.spec.tsx` 覆盖。
>
> v0.6.0 的回复预算与重试、v0.5.0 的订阅/单聊仍无真机证据；它们与本版改动无关，但同样没有被补验。

## 5. 打包与产物

```bash
pnpm build
npm pack --dry-run --json --ignore-scripts
```

16 个 artifacts（与 v0.7.0 相同；列表自 v0.7.0 新增 `prompts/knowledge.md` 后未变）：

```text
package.json
README.md
LICENSE
cordis.patch.yml
assets/icon.svg
lib/index.js
lib/index.d.ts
lib/client.js
prompts/safety.md
prompts/persona.md
prompts/classifier.md
prompts/reply.md
prompts/research.md
prompts/knowledge.md
locale/zh.json
locale/en.json
```

- `src/`、`tests/`、`docs/`、`CHANGELOG.md` 不在包内；不要为了 README 的 docs 链接把 docs 加进 `files`，否则会改变 16 artifacts 的约定。
- `npm pack` 产物只用于归档/内部分发；仓库 `private: true`，不执行 `npm publish`。

## 6. 真机验收

真机只允许在测试群进行，按级别放行；每级失败都停在该级，不跳级。

**v0.8.0 不重跑 T0–T4；本版新增的自聊单与审批模式都还缺真实账号证据（消息往返、自动派工/拒绝）。** 运行中的插件已于 2026-12-03 由用户手动重启并重载，接口与健康检查通过（见 §9），但还没有真实消息经过它；自动化证据见 [WS18 报告](test-reports/WS18.md)；v0.7.0 的知识库定向验活与 v0.4.0 的归档验活是历史结论，本版没有复跑。

| 级别           | 目标                                   | 本版处理                                                                                                                                                                                        | 证据/通过标准                                                                                      |
| -------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| T0–T2          | 认证/发现、目标校验、单条发送          | 不重跑（通道发送逻辑未改；只改了入站 self 过滤）                                                                                                                                                | [WS8 报告](test-reports/WS8-live.md)；v0.5.0 的订阅/单聊待补验见 [WS15 报告](test-reports/WS15.md) |
| T3             | 群内 @ 自动回复                        | 不重跑分类/策略（本版未改）                                                                                                                                                                     | [WS8 报告](test-reports/WS8-live.md)                                                               |
| T4             | 任务批准与执行                         | 不重跑（执行器未改；自动模式复用同一条批准/派工链路）                                                                                                                                           | 同 v0.5.0；批准备注与 `decided_by` 由自动化测试覆盖                                                |
| 自聊单         | 主人本人账号给自己发消息，能收到回复   | **未做**：插件已重载（2026-12-03），但没有真实账号给本人单聊发消息，回声 `defer(reason=echo)` 未在真实事件上观察；由 `channel-normalize` / `pipeline-chat` 覆盖                                 | [WS18 报告](test-reports/WS18.md) §5                                                               |
| 审批模式       | 自动批准派工、自动拒绝、过期通知       | **未做**：插件已重载，但没有真实任务触发 `decide`，自动批准派工、自动拒绝与 `approvals.decided_by` 落库均未在真实库确认；由 `pipeline-task` / `brain-policy` 覆盖                               | [WS18 报告](test-reports/WS18.md) §5                                                               |
| 知识库（HTTP） | 真实 MCP：探测、检索、错误 key、不泄漏 | 历史（v0.7.0，2026-11-30）：`tools=14`、`toolFound=true`、探测 54 ms、检索 416 ms、面板 338 ms、`facts` 非空、`documents=0`、`degraded=false`；错误 key → 每台 `unauthorized`；任何输出不含 key | [WS17 报告](test-reports/WS17.md)                                                                  |
| 知识库（面板） | in-DSH 打开「知识库」页签并保存/测试   | 历史遗留，仍未做（重启会终止运行中的会话）                                                                                                                                                      | [WS17 报告](test-reports/WS17.md) §4                                                               |
| 回复预算/重试  | v0.6.0 遗留项                          | 未验收（沿用 v0.6.0 的待办）                                                                                                                                                                    | [WS16 报告](test-reports/WS16.md)                                                                  |
| 订阅/单聊      | v0.5.0 遗留项                          | 未验收（沿用 v0.5.0 的待办）                                                                                                                                                                    | [WS15 报告](test-reports/WS15.md)                                                                  |
| 归档/恢复      | 归档当前回复器后下一条消息换会话       | 沿用 v0.4.0 的定向真机验活                                                                                                                                                                      | [WS14-live](test-reports/WS14-live.md)                                                             |
| 人设默认/预设  | 空默认、`whale-maid` 预设、面板        | 沿用 v0.3.0 的重载核对                                                                                                                                                                          | [WS12 报告](test-reports/WS12-persona.md)                                                          |

v0.8.0 下次真机窗口建议按这个顺序补验（不要把结果提前写成既成事实）：

1. **自聊单**：在目标页新增 `dm` 行，id 填主人的 `userId`（不要用 `open:` 形态），启用；用主人账号给这个单聊发一条普通消息，确认收到回复，并确认助手自己的回复回到会话后只留下 `defer(reason=echo)` 的决策、没有分类调用。
2. **审批模式**：把测试群目标行改为 `auto-approve` 保存，发一条可执行任务，确认任务从 `awaiting-approval` 直接进入执行，`approvals.decided_by = 'approval-mode'`、审计 actor 仍是 `owner`；再改为 `auto-reject`，确认新任务被立即拒绝。验完把目标行改回 `manual`。
3. 其它级别沿用历史结论；补验前先备份 `stateDir`，只在测试群执行。

历史：v0.7.0 知识库验活的命令形状（**本版不重跑**，**不含密钥**；`WHALE_KNOWLEDGE_KEY_FILE` 指向部署机上的 key 文件，文件内容形如 `{"keys":[{"key":"…"}]}`，两者都不要提交或写进报告）：

```bash
# bash
WHALE_KNOWLEDGE_LIVE=1 \
WHALE_KNOWLEDGE_URL=http://127.0.0.1:51154/mcp \
WHALE_KNOWLEDGE_KEY_FILE=<key-file-path> \
node_modules/.bin/vitest run tests/knowledge-live.spec.ts

# PowerShell
$env:WHALE_KNOWLEDGE_LIVE='1'
$env:WHALE_KNOWLEDGE_URL='http://127.0.0.1:51154/mcp'
$env:WHALE_KNOWLEDGE_KEY_FILE='<key-file-path>'
node node_modules/vitest/vitest.mjs run tests/knowledge-live.spec.ts
```

不带 `WHALE_KNOWLEDGE_LIVE=1` 时同一文件是 3 条 skipped，`pnpm test` 不访问网络。

记录要求：

- 证据写入 `docs/test-reports/WS18.md`；真机验收完成后在**同一文件**追加“真机结论”小节（不要改写成既成事实）。日期、DSH 版本、`dws` 版本、OS、Node、目标类型（不要写真实群名/账号）、命令、脱敏输出与结论齐全；自聊单证据不要贴主人的 `userId`，用占位符代替。
- 知识库证据（历史 v0.7.0）只记录延迟、事实数、文档数与 ≤120 字符的预览；错误 key 用伪造值；key 文件路径与真实 key 都不进入输出。
- 截图必须裁掉真实群名、成员昵称、账号 id 与消息正文；本版未新增浏览器截图，页面行为由组件测试覆盖。
- 验收后把测试群目标设为 `enabled=false`（保留该行与工作区），让通道回到 `idle: no enabled targets`；审批模式目标改回 `manual`；知识库若只用于验活，验完把总开关或该行 `enabled` 关掉即可（配置与 key 保留在 `state.db`）。
- v0.5.0/v0.6.0 需要补的历史真机清单不变：① 单聊订阅与单聊出站回复；② 长引用正文完整、脚注最多 3 条且没有被截半；③ 可重试失败只重试一次后 `defer`，`decisions.attempts` +1；④ 关掉 `reply.autoRetry` 后同样的失败直接 `defer`。补验前先备份 `stateDir`，只在测试群执行。

## 7. 打 tag（已执行）

`v0.8.0` 的合并与 tag 已由发布负责人（`lead`）于 2026-12-03 执行：`--no-ff` 合并到 `main` `fbc0bf4`，annotated tag `v0.8.0` 打在该提交上（本地、未 push）。

```bash
# 最终门禁（干净工作区）
pnpm check
pnpm format:check
node scripts/check-pack.mjs
git status --porcelain

# annotated tag（合并提交产生后执行）
git tag -a v0.8.0 -m "v0.8.0: self dm channel exception and per-target approval modes"
git show --stat v0.8.0
```

本版实际执行的就是这条命令；tag 对象为 annotated，tagger 2026-12-03 +0800，本地未 push。

- **`v0.8.0` 已打 annotated tag**（本地、未 push）：合并提交与 tag 坐标均为 `fbc0bf4`（见文首与 §3）。
- 实现提交：WS18-A（自聊单通道例外与回声短路）`9810cca`、`80d6477`、`07dba8e`，集成合并 `9187fb0`；WS18-B（审批模式后端）`c53b715`、`75054fb`、`392c5f6`、`305f66b`，集成合并 `e4f3fe4`；WS18-C（面板列）`409f6b6`、`936486f`、`e954d80`，集成合并 `36b6a19`。
- tag 指向的提交包含版本 bump、CHANGELOG、compatibility、PROGRESS、README、002/003/005/006/007/010/013、011 生成结果与 WS18 报告/PR。
- 打 tag 后如需归档，再执行 `npm pack --ignore-scripts`；产物不入库（`.gitignore` 已忽略 `*.tgz`）。

## 8. 回滚

发布出问题时按“先停、再保数据、最后换版本”的顺序：

1. **停用/卸载 bundle**：DSH 桌面端「插件」→ 已安装 → 停用或卸载，重启 DSH；侧栏入口消失，面板路由不再挂载。
2. **保留状态目录**：不要卸载时顺手删 `~/.dsh-whale-chan`。其中是消息、任务、批准、审计与设置历史，删除不可恢复；会话工作区默认也在其下的 `workspaces/`。
3. **备份**：停机后等 `state.db-wal` 消失（或已合并），复制整个 `stateDir`（含 `workspaces/`）；在线备份用 `sqlite3 state.db ".backup '<backup>.db'"`。
4. **回退版本（回到 v0.7.0）**：重新安装上一个已知可用版本。0.8.0 **没有 schema 变更**（仍是 2），v0.7.0 可以打开同一个库；但 v0.7.0 的目标行 schema 是 strict，会把 `approvalMode` 当成未知字段，于是**整个 `targets` block 在内存中回退默认值（`rows=[]`）**，`SettingsService` 记一条“存储值不再匹配 schema，默认值生效”的 warning（健康检查的 `settings` 可能因此显示 degraded）。**回退前先记录目标行；回退期间不要重新保存目标块**——那会用空行覆盖数据库里的真实配置。库里的行不会被删除，重新升级到 0.8.0 即可恢复。
5. **回退后的行为差异**：自聊单重新被 self 过滤（主人自己账号发的消息全部丢弃）；分类前的回声短路消失（回声仍会在 `compose` 被兜底丢弃，但每个回合会多花一次分类调用）；面板少「审批模式」一列，且 v0.7.0 的 strict schema 不接受该字段。回退期间尚未执行的 `decide` effect 因为没有处理器而停在 `waiting`——重新升级后仍会按**捕获时**的模式裁决，但 handler 只接受 `awaiting-approval`，主人已在面板决定过的任务会被静默跳过；不想让它执行就在回退前先处理该任务。消息、任务、批准、审计、归档与会话 generation 都不受影响。
6. **回退到更早版本**：v0.6.0 及更早同样能打开同一个库（schema 仍 2），但 `targets` block 同样会因 strict schema 回退默认值，规则同第 4 条；回到 v0.6.0 还会把 `knowledge` block 视为未知 block（该行保留、API key 不清除，见 [兼容矩阵](compatibility.md) §5.6）；回到 v0.3.0 时 `session.*-generation` 行不被识别，会按 `g0` 解析会话，已被 v0.4.0+ 归档的 `g0` 会话会被归档闸门挡住。优先只在未归档过的工作区继续使用。
7. **恢复**：把备份放回一个没有 `.lock` 的目录；确认没有进程占用后再启动。
8. **通知**：在发布记录与 CHANGELOG 中写明回滚原因、影响版本与数据处置（尤其是“回退到 v0.7.0 会让 `targets` 在内存中回退默认值、回退期间不要重新保存目标块”这一点，避免误以为目标配置已经丢失）。

## 9. 发布后验证

- **2026-12-03 发布后活体复核（只读）**：用户手动重启 DSH 桌面端并重载插件；`GET state` → 200 `version 0.8.0`、`startedAt 2026-12-03T05:39:35.403Z`；`GET health` → 200 `status: ok`（settings 全部 block 从 `state.db` 载入、database schema v2、channel ready / 1 target、effects 0 pending / 0 dead、auth 有效、executor idle）；`GET channel` → `ready`、`running: true`，自聊单 `restarts: 0`；`GET targets` 四行都带 `approvalMode`，自聊单行 `auto-approve`。**仍未验证**：真实账号的消息往返（自聊单收发与回声）、自动批准/自动拒绝的真实任务执行，以及面板下拉/警示的现场交互。
- 面板显示版本 `0.8.0`，健康检查全绿或仅 channel idle（未配置目标）；页签为 8 个。
- `GET /whale-chan/api/state` 版本 `0.8.0`；`API_ROUTES` 仍为 24 条（本版不加路由）。
- `GET /whale-chan/api/targets` 的每一行带 `approvalMode`，默认 `manual`；PUT 一个未知模式返回 `400 invalid_settings`，issue 指向 `targets.rows.N.approvalMode`。
- 「目标」页出现「审批模式」列；切到自动批准/自动拒绝时下方出现对应警示，保存后 `GET /whale-chan/api/settings` 的 `targets.rows[]` 保留该值。
- 自聊单（真实账号）：给本人 `userId` 单聊发一条消息能收到回复；助手自己的回复回来时留下 `defer(reason=echo)`，`effects` 中没有多余的分类调用。
- 审批模式（真实任务）：`auto-approve` 下任务直接进入执行，`approvals.decided_by = 'approval-mode'`，审计 actor 仍为 `owner`；`auto-reject` 下任务立即被拒绝；模式在捕获后改设置不影响已捕获任务。
- `GET /whale-chan/api/knowledge` 返回 `{ enabled, servers, checkedAt }` 且**不含 `apiKey`**；`POST knowledge/test` 对一个未配置的 id 返回 `404 unknown_server`（v0.7.0 回归）。
- `GET /whale-chan/api/settings` 的 `knowledge` block 为 `{ enabled: true, servers: [] }`（若未配置）；`PUT settings/knowledge` 带错 revision 为 `409 settings_conflict`，未知字段为 `400 invalid_settings`（v0.7.0 回归）。
- 检查 `state.db` 的 schema 仍为 2、`effects` 无 dead 行；`approvals.decided_by` 列仍是 TEXT，允许 `approval-mode`。
- 记录发布日期、tag、安装来源与验证人；更新 `docs/PROGRESS.md` 的发布坐标。

## 相关文档

- [004 提示词](004-prompts.md)
- [005 面板](005-panel.md)
- [006 部署](006-deployment.md)
- [007 架构](007-architecture.md)
- [009 DWS 协议](009-dws-protocol.md)
- [011 设置合约](011-settings-contract.md)
- [013 安全基线](013-security.md)
- [014 人设默认值与预设](014-persona-defaults.md)
- [015 本地知识库 MCP](015-knowledge-mcp.md)
- [兼容矩阵](compatibility.md)
- [WS14 验收报告](test-reports/WS14.md)
- [WS14 PR](pr/WS14-archive-sessions.md)
- [WS15 验收报告](test-reports/WS15.md)
- [WS15 PR](pr/WS15-target-subscriptions.md)
- [WS16 验收报告](test-reports/WS16.md)
- [WS16 PR](pr/WS16-reply-budget.md)
- [WS17 验收报告](test-reports/WS17.md)
- [WS17 PR](pr/WS17-knowledge-mcp.md)
- [WS18 验收报告](test-reports/WS18.md)
- [WS18 PR](pr/WS18-self-dm-approval-modes.md)
- [WS12 人设报告](test-reports/WS12-persona.md)
- [WS9/WS10 真机报告](test-reports/WS9-10.md)
- [WS8 真机报告](test-reports/WS8-live.md)
- [WS6 测试报告](test-reports/WS6.md)
