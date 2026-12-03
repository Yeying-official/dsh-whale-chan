# 012 发布

> 当前状态：**v0.9.0 已合并到 `main` 并打 annotated tag**——合并提交 `2383ad5`（`chore(merge): ws19 task result delivery`，parents `147cf50` + `b67ff18`，62 files / +5756 −393），annotated tag `v0.9.0` 打在 `2383ad5` 上（本地、未 push）。WS19 的实现提交为 `7a684db` + `b42d13e`（A：设置块、清单解析、worker 提示词、执行器剥离清单）、`d1e6529` + `30d4030`（B：`sendFile`、`deliver` effect、`DeliveryStore`、任务详情 `delivery` 视图、失败语义与队列回收）、`847434a`（C：设置页与任务详情面板、i18n），文档/版本收口提交 `88ed1d2`，收尾 `b67ff18`。分支 `feat/ws19-task-delivery` 已合入，实际基点为 `147cf50`（`main` 上 `fbc0bf4` 是 v0.8.0 合并提交，其后还有 `647255b` / `ce7350b` / `147cf50` 三个纯文档提交）。管理 API 仍 **24 条**（不新增路由，`GET tasks/:id` 增加只读 `delivery` 字段），schema 仍 **2**、无迁移，设置 **64 字段 / 11 block**（新增 `delivery` block 的 4 个叶子字段），locale 中英各 **705** 个顶层 key（较 v0.8.0 的 649 增加 56），`npm pack` 仍 **16 个 artifacts**（icon 711 bytes），全量 **73 files（72 passed + 1 skipped）/ 1178 passed / 3 skipped**（较 v0.8.0 的 70 files / 1048 passed 增加 3 files / 130 passed）。
>
> 合并坐标：`2383ad5`（`--no-ff` 合并 `feat/ws19-task-delivery` 到 `main`，parents `147cf50` + `b67ff18`，62 files / +5756 −393）；tag `v0.9.0`（annotated，打在 `2383ad5`，message `v0.9.0: task result delivery through dws file sends`，本地、未 push）；`main` 领先 `origin/main` 8 个提交（6 个 WS19 实现/文档 + 1 个收尾 docs + 1 个 merge）。分支内坐标：基线 `147cf50`，实现到 `847434a`，文档/版本 `88ed1d2`，收尾 `b67ff18`。
>
> 版本 `0.9.0`，日期 `2026-12-03`。`private: true`，不发布到 npm。
>
> 真机：**本版未做真实账号验收**（没有真实消息往返，也没有真实文件经由 `dws` 发出）。WS19 的任务成果外发只有单元/集成测试与 fake `dws` 夹具证据：清单解析、`deliver` effect、文件校验、收件人解析、面板投递区块与 i18n 都由测试覆盖；**真实 `dws chat +messages-send --msg-type file` 的上传、大小限制与回执字段未验证**。v0.5.0 的订阅/单聊、v0.6.0 的回复预算/重试、v0.7.0 的知识库面板、v0.8.0 的自聊单/审批模式仍未真机验收，见 [WS19 验收报告](test-reports/WS19.md)。
>
> 历史（v0.8.0，2026-12-03）：已以 `--no-ff` 合并到 `main` `fbc0bf4`（`chore(merge): ws18 self dm and approval modes`），annotated tag `v0.8.0` 打在 `fbc0bf4` 上（本地、未 push）；管理 API 24 条，schema 2，设置 60 / 10，测试 1048 / 70（+3 skipped），16 artifacts；发布后由用户手动重启 DSH 并重载插件（0.8.0 接口、健康检查全 ok、自聊单订阅 ready、`GET targets` 带 `approvalMode`），但自聊单与自动审批仍无真实账号消息/任务证据。历史（v0.7.0，2026-11-30）：已以 `--no-ff` 合并到 `main` `d3fc481`（`chore(merge): ws17 local knowledge mcp`），annotated tag `v0.7.0` 打在 `d3fc481` 上（本地、未 push）；管理 API 24 条，schema 2，设置 60 / 10，测试 1021 / 70（+3 skipped），16 artifacts；知识库 HTTP 路径做过定向验活（真实 OntoRAG，3 条通过），in-DSH 面板未复核。v0.6.0（2026-11-05）实现提交 `18ac297` / `c0d4b39`，未合并、未打 tag。v0.5.0（2026-11-04）已合并到 `main` `858f6fd`，tag `v0.5.0` 已本地打（annotated，指向 `3a8c788`，本地、未 push）。更早坐标：v0.4.0 已合并到 `main` `d0ed2e6`，tag `v0.4.0` 指向 `c82027a`（本地、未 push）；归档链路的定向真机验活见 [WS14-live](test-reports/WS14-live.md)。

## 1. 发布决策

| 项         | 规则                                                                                                                                                                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 版本       | `0.9.0`；`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处一致                                                                                                                                 |
| 版本真源   | `tests/contract.spec.ts` 断言 manifest 版本等于 `PLUGIN_VERSION`；`check-pack` 再断言一次                                                                                                                                              |
| 合约       | 管理 API 仍 **24 条**（本版不加路由，`GET tasks/:id` 只多一个只读 `delivery` 字段）；设置 **64 字段 / 11 block**（新增 `delivery` block 的 4 个叶子字段）；schema 仍 2；`engines` 与 `dsh.compatibility` 不变（仍只标记 `0.2.1-rc.5`） |
| 发布渠道   | `private: true`，**不发 npm**；以本地目录或归档 bundle 安装到 DSH                                                                                                                                                                      |
| 产物       | `pnpm build` 生成 `lib/`；`npm pack --dry-run` 为 **16 个 artifacts**（与 v0.8.0 相同），icon 711 bytes                                                                                                                                |
| 文档       | `docs/` 与 `CHANGELOG.md` **只在仓库/发行页**；npm 包只含 `README.md` 与运行产物，README 里的 docs 链接包内不可达                                                                                                                      |
| 合并与发布 | **已完成**：`--no-ff` 合并到 `main` `2383ad5`（`chore(merge): ws19 task result delivery`，parents `147cf50` + `b67ff18`，62 files / +5756 −393）；annotated tag `v0.9.0` 打在 `2383ad5`（本地、未 push）；profile 安装仍未执行         |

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

本次收口在 WS19 工作树（`dsh-60606bdd-c634`，分支 `feat/ws19-task-delivery`，基线 `147cf50`，实现到 `847434a`，文档/版本 `88ed1d2`）实跑：`pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm pack:check`、`pnpm format:check`、`pnpm docs:settings`；数字如下（**本分支实测，2026-12-03**）：

- `pnpm typecheck`：0 错误；
- `pnpm test`：**73 files（72 passed + 1 skipped）/ 1178 passed / 3 skipped** 全通过（跳过的是 `tests/knowledge-live.spec.ts` 的 3 条真机用例）；
- `pnpm build`：成功（宿主 ESM + 客户端 CJS）；
- `pnpm format:check`：`All matched files use Prettier code style!`；
- `pnpm pack:check`：`pack check passed: 16 artifacts, icon 711 bytes`，版本断言 `0.9.0`；
- `pnpm docs:settings`：`wrote docs/011-settings-contract.md with 64 fields`；
- `git diff --exit-code docs/011-settings-contract.md`：在已提交 011 的工作区里无输出（生成模板与已提交的 011 同步；任何差异都说明生成器模板落后于正文，必须先把模板改对再提交，不能靠手工改 011）；本工作树尚未提交，因此用“再次生成后哈希不变 + 与生成器输出逐字节一致”证明稳定性，协调者提交后按原命令复核；
- `git diff --check`：无空白错误；`git status --porcelain` 在协调者提交前不为空，这是预期的收口状态。

测试数相对 v0.8.0（**70 files / 1048 passed**）增加 **130 passed、3 files**：新增 `delivery-manifest`（36）、`effects-delivery`（41）、`channel-file-send`（16）三个 spec；`executor-task` 45 → 54、`settings` 26 → 30、`effects` 10 → 14、`api-routes` 40 → 45、`pipeline-task` 14 → 18、`client-tasks` 12 → 20、`client-settings` 10 → 11、`client-i18n` 7 → 8、`channel-facade` 8 → 9。逐项清单见 [WS19 报告](test-reports/WS19.md)。

## 3. 版本与变更日志

- [x] `package.json` → `"version": "0.9.0"`
- [x] `src/shared/limits.ts` → `PLUGIN_VERSION = '0.9.0'`（同时新增 `LIMITS.delivery` 的接收人/文件/字节边界）
- [x] `scripts/check-pack.mjs` → 版本断言 `0.9.0`
- [x] `CHANGELOG.md` → `## [0.9.0] - 2026-12-03`，含摘要、Added / Changed / Security / Migration / Known limitations；`0.8.0` 及更早段落保留
- [x] `docs/compatibility.md` → 适用版本 `0.9.0`、最后核对 2026-12-03、§5.9 任务成果外发（行为、默认/触发、回退到 0.8.0 的后果）、回退说明
- [x] `docs/PROGRESS.md` → 标题/快照时间 2026-12-03、状态段（WS19 完成、合并坐标 `2383ad5`）、§1 新增 WS19 行、§2 发布门禁数字（73 / 1178 + 3、64 字段 / 24 路由、16 artifacts）
- [x] `README.md` → v0.9.0 状态、功能表「任务成果外发」、架构图 `deliver` / `DeliveryStore` / `channel.sendFile` / `TaskDetail.delivery`、安装验证版本 `0.9.0`、011 索引 64 字段、WS19 PR/报告索引、文末当前版本
- [x] `docs/003-execution.md` → §4.1 `ExecutorResult.delivery/deliveryError`、§4.3 清单解析、§8.2 链路图、新增 §8.3「任务成果投递」
- [x] `docs/005-panel.md` → 设置页 delivery block、任务详情投递区块（§3.8）、i18n 增量与总数、已知限制
- [x] `docs/006-deployment.md` → §10.5 升级到 0.9.0：无迁移、需重载、回退注意、先开 dryRun 的建议
- [x] `docs/007-architecture.md` → §5.1 effect 表新增 `deliver`、§6.11「任务成果投递」、KV 键、分层与依赖、测试索引与 v1 限制
- [x] `docs/009-dws-protocol.md` → §5.3「文件发送」：命令形状、basename + `cwd`、不得 `--wait-delivery`、回执分类、180 s、幂等键、证据标记与未验证清单
- [x] `docs/010-design.md` → §7.1 投递原则（批准即授权、工作区、失败可见、无清单零动作）、§8 最小权限、§10 版本 `0.9.0`
- [x] `docs/013-security.md` → §1.3 风险表、§2 控制表、新增 §13 任务成果投递威胁模型与防护
- [x] `docs/008-cookbook.md` → 门禁数字、测试策略、16 artifacts、新增 block 的步骤与生成器历史句注意事项
- [x] `docs/011-settings-contract.md` → 由 `scripts/generate-settings-docs.mjs` 重新生成（64 字段）；生成器头部叙述修复为 WS17/WS18 的 60/10 与 WS19 的 64/11，**未手改 011**
- [x] `docs/pr/WS19-delivery.md` → 需求（用户确认两点）、决策、清单格式、文件级实现、数据/合约、失败语义、安全、测试证据、三轮评审修复、兼容/回退、已知限制、合并坐标（`2383ad5` / `v0.9.0`）
- [x] `docs/test-reports/WS19.md` → 实际命令、逐 spec 数字、全量结果、tsc/build/prettier/check-pack/docs 稳定性、覆盖矩阵、未覆盖项
- [x] 合并坐标：`--no-ff` 合并到 `main` `2383ad5`（`chore(merge): ws19 task result delivery`，parents `147cf50` + `b67ff18`，62 files / +5756 −393）
- [x] 发布 tag：`v0.9.0`（annotated，打在 `2383ad5`，message `v0.9.0: task result delivery through dws file sends`；本地、未 push）
- [ ] 真机复核：真实账号跑一次任务成果投递（清单 → 文件发送 → 回执），以及面板投递区块的现场观察（本版未做）
- [ ] 发布后活体复核：重启 DSH 并重载 0.9.0 插件，确认设置页 block 与 `GET tasks/:id` 的 `delivery` 字段（本版未做）

## 4. 安装与卸载

命令与 v0.8.0 相同，本版**没有**安装方式变化（不新增 profile 步骤，不改 bundle 结构，不改依赖）。任务成果外发是安装后的**默认可用但不会自动触发**的能力：只有任务说明要求外发且 worker 输出清单时才会发送；不想要时把设置页「任务成果投递」的总开关关掉即可。

### 4.1 桌面端（推荐）

1. 启动 DSH Desktop `0.2.1-rc.5`，打开侧栏「插件」→「添加插件」。
2. 选择「安装第三方插件」，在「包名或地址」填本仓库的绝对路径（本地目录会以 `link:` 依赖写入 `desktop` profile）。
3. 安装完成后按提示重启 DSH；侧栏出现「DSH助理」，面板显示 `0.9.0`。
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

- `GET /whale-chan/api/state` 返回 200，版本 `0.9.0`；管理请求带 `x-whale-chan-request: 1`。
- `GET /whale-chan/api/settings` 的 `delivery` block 为 `{ enabled: true, maxRecipients: 5, maxFiles: 5, maxFileBytes: 20971520 }`（若从未保存过）；设置页出现「任务成果投递」block，可保存并回读 revision。
- `GET /whale-chan/api/tasks/:id` 的 `delivery` 在没有投递记录时为 `null`；有记录时返回 `{ state, counts, recipients, files, items, startedAt?, finishedAt?, reason? }`，`files` 只含工作区相对路径。
- `GET /whale-chan/api/channel` 返回 `{ state, running, targets }`；未配置目标时 `state` 为 `stopped`、`targets` 为空数组。运行时未就绪时该路由返回 `503 state_unavailable`，这是正常启动窗口。
- `GET /whale-chan/api/targets` 的每一行带 `approvalMode`（`manual` / `auto-approve` / `auto-reject`）；未配置过目标的安装里 `targets` 为空数组，跳过这一条。
- `GET /whale-chan/api/knowledge` 返回 `{ enabled, servers, checkedAt }`：默认 `enabled=true`、`servers=[]`、`checkedAt=null`；`GET knowledge` 的任何响应都**不含** `apiKey`。
- `GET /whale-chan/api/persona` 返回 `{ persona, revision, defaults, presets }`：从未保存过人设的安装中 `persona` 与 `defaults` 均为空人设（仅 `name=鲸鱼酱`），`presets` 含 `whale-maid`。
- 概览健康检查：`stateDir`、`database`、`lock`、`settings`、`prompts` 正常；`channel` 在没有启用目标时为 `idle`，这是正常状态；知识库没有独立检查项，未配置时不出现异常。
- 面板有**八个页签**，顺序为概览、会话、任务、目标、人设、知识库、设置、审计；「知识库」页可添加/删除服务器（最多 3 台）、保存、测试连接与检索。
- 「设置 → 回复」块末尾出现 **「失败时自动重试一次」**（`reply.autoRetry`，默认开）；「设置 → 人设」的字数上限 hint 为“单条回复正文的最大字符数；末尾的引用链接不计入该上限”。
- 「目标」页：表格右侧有只读「订阅」列（`GET channel` 不可用时只出提示条）；`dm` 行提示 `userId` 或 `open:<openDingtalkId>`，「仅 @」开关在非 `group` 行禁用。
- 「设置 → 任务成果投递」块出现四个字段：总开关（默认开）、接收人上限（默认 5）、文件上限（默认 5）、单文件上限（默认 20 MiB）；保存后再次打开仍是同一组值。
- 「任务」页的详情在有投递记录时出现只读投递区块（状态徽标、计数、接收人、相对路径文件、逐项结果），没有记录时**完全不出现**；该区块没有任何发送/重试按钮。
- 「目标」页新增 **「审批模式」** 列：每行下拉为 人工审批 / 自动批准 / 自动拒绝，默认「人工审批」；选自动批准或自动拒绝时，该单元格下方出现对应警示（自动批准会在任务捕获后直接执行、自动拒绝会在捕获后直接拒绝，都不再人工确认）。
- 「目标」页的「工作区」区块显示已启用目标的具体目录（`ready`）或「按会话创建」（`per-conversation`）；`ready` 行右侧有「归档会话」按钮，`per-conversation` 行没有。
- 归档一次后 `GET /whale-chan/api/targets` 的 `workspace` 仍可用；「审计」页出现 `workspace.sessions-archived`（`actor=owner`）。
- 「人设」页两个动作可用且**不会自动保存**：恢复默认只清草稿，载入预设只填草稿；写入仍需点保存。
- `cordis.patch.yml` 已生效：面板出现，两套 preset 行 active（日志无 `agent-preset/not-found`）。

> v0.9.0 的任务成果外发**没有真实账号证据**：清单解析、投递 effect、文件校验、收件人解析与面板区块只由单元/集成测试与 fake `dws` 覆盖（`delivery-manifest`、`effects-delivery`、`channel-file-send`、`executor-task`、`pipeline-task`、`client-tasks`）。上面列的是安装后**应当看到**的形态；本版**没有**在运行中的 DSH 桌面端重载插件，也没有用真实账号发送过文件。真实 `dws` 文件上传、大小限制与回执字段都未验证，详见 [WS19 验收报告](test-reports/WS19.md)。
>
> v0.8.0 的自聊单与自动审批**没有真实账号证据**：它们只由单元/集成测试覆盖（`channel-normalize`、`pipeline-chat`、`pipeline-task`、`client-targets`）。**发布后（2026-12-03）已由用户手动重启 DSH 并重载插件**：`GET state` 返回 `0.8.0`、健康检查全 ok、自聊单订阅 `ready`，`GET targets` 的 `approvalMode` 证明面板保存路径可用；真实账号的消息往返与自动任务派工仍未验证，详见 [WS18 验收报告](test-reports/WS18.md)。
>
> v0.7.0 的知识库验活走的是 `McpKnowledgeReader` / `KnowledgeService` 与 HTTP 路由（真实 OntoRAG，3 条通过），**没有在运行中的 DSH 桌面端里打开「知识库」页签复核**。面板显示页签只证明 bundle 安装成功，页签本身由 `tests/client-knowledge.spec.tsx` 覆盖。
>
> v0.6.0 的回复预算与重试、v0.5.0 的订阅/单聊仍无真机证据；它们与本版改动无关，但同样没有被补验。

## 5. 打包与产物

```bash
pnpm build
npm pack --dry-run --json --ignore-scripts
```

16 个 artifacts（与 v0.8.0 相同；列表自 v0.7.0 新增 `prompts/knowledge.md` 后未变；WS19 没有新增打包文件，`src/shared/delivery.ts` 打进 `lib/index.js`）：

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

**v0.9.0 不重跑 T0–T4；本版新增的任务成果外发还缺真实账号的文件发送证据。** 运行中的插件**没有**在 2026-12-03 为 0.9.0 重载，自动化证据见 [WS19 报告](test-reports/WS19.md)；v0.8.0 的活体重载与 v0.7.0 的知识库定向验活是历史结论，本版没有复跑。

| 级别           | 目标                                    | 本版处理                                                                                                                                                                                        | 证据/通过标准                                                                                      |
| -------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| T0–T2          | 认证/发现、目标校验、单条文本发送       | 不重跑（文本发送逻辑未改）；文件发送是新增路径，见下一行                                                                                                                                        | [WS8 报告](test-reports/WS8-live.md)；v0.5.0 的订阅/单聊待补验见 [WS15 报告](test-reports/WS15.md) |
| T3             | 群内 @ 自动回复                         | 不重跑分类/策略（本版未改）                                                                                                                                                                     | [WS8 报告](test-reports/WS8-live.md)                                                               |
| T4             | 任务批准与执行                          | 不重跑（执行器运行逻辑未改；新增的是成功后的清单解析与投递）                                                                                                                                    | 同 v0.5.0；清单解析由 `executor-task` 覆盖                                                         |
| 任务成果外发   | 真实任务写清单 → 文件经 `dws` 发到人/群 | **未做**：没有真实账号发送过文件，`--msg-type file` 的上传、大小限制与回执字段都未在真机确认；由 `delivery-manifest` / `effects-delivery` / `channel-file-send` 与 fake `dws` 覆盖              | [WS19 报告](test-reports/WS19.md) §5                                                               |
| 投递面板区块   | 有记录时显示、无记录时不显示、失败可视  | **未做**：没有在运行中的 DSH 桌面端重载 0.9.0 观察；由 `client-tasks` / `api-routes` 覆盖                                                                                                       | [WS19 报告](test-reports/WS19.md) §5                                                               |
| 自聊单         | 主人本人账号给自己发消息，能收到回复    | 历史（v0.8.0）：未做真实账号消息往返；插件已于 2026-12-03 重载，但本版未复跑                                                                                                                    | [WS18 报告](test-reports/WS18.md) §5                                                               |
| 审批模式       | 自动批准派工、自动拒绝、过期通知        | 历史（v0.8.0）：未做真实任务触发 `decide`；由 `pipeline-task` / `brain-policy` 覆盖                                                                                                             | [WS18 报告](test-reports/WS18.md) §5                                                               |
| 知识库（HTTP） | 真实 MCP：探测、检索、错误 key、不泄漏  | 历史（v0.7.0，2026-11-30）：`tools=14`、`toolFound=true`、探测 54 ms、检索 416 ms、面板 338 ms、`facts` 非空、`documents=0`、`degraded=false`；错误 key → 每台 `unauthorized`；任何输出不含 key | [WS17 报告](test-reports/WS17.md)                                                                  |
| 知识库（面板） | in-DSH 打开「知识库」页签并保存/测试    | 历史遗留，仍未做（重启会终止运行中的会话）                                                                                                                                                      | [WS17 报告](test-reports/WS17.md) §4                                                               |
| 回复预算/重试  | v0.6.0 遗留项                           | 未验收（沿用 v0.6.0 的待办）                                                                                                                                                                    | [WS16 报告](test-reports/WS16.md)                                                                  |
| 订阅/单聊      | v0.5.0 遗留项                           | 未验收（沿用 v0.5.0 的待办）                                                                                                                                                                    | [WS15 报告](test-reports/WS15.md)                                                                  |
| 归档/恢复      | 归档当前回复器后下一条消息换会话        | 沿用 v0.4.0 的定向真机验活                                                                                                                                                                      | [WS14-live](test-reports/WS14-live.md)                                                             |
| 人设默认/预设  | 空默认、`whale-maid` 预设、面板         | 沿用 v0.3.0 的重载核对                                                                                                                                                                          | [WS12 报告](test-reports/WS12-persona.md)                                                          |

v0.9.0 下次真机窗口建议按这个顺序补验（不要把结果提前写成既成事实）：

1. **演练模式看清单**：打开 `advanced.dryRun`，发一条明确要求“把报告发给某人”的任务，确认 worker 写了 `whale-delivery` 清单、任务详情出现投递区块且状态为 `skipped`（文件发送被 dry run 跳过），群回复里**没有** JSON 块。验完关掉 dryRun。
2. **真实文件发送**：给一个测试群目标或主人自己的单聊发同样的任务，确认文件以一条消息一个文件发出、收件人正确、任务详情显示 `done`、审计有 `delivery.sent`；记录 `dws` 的真实回执字段（尤其是否仍带 `openMessageId`/`deliveryStatus`）。
3. **失败路径**：让清单指向一个不存在或超出工作区的文件，确认整次投递显示 `failed`、任务仍是 `succeeded`、群回复照常；确认没有文件被发出。
4. **无清单对照**：发一条不要求外发的任务，确认任务详情没有投递区块、没有 `deliver` effect、没有新增记录。
5. 其它级别沿用历史结论；补验前先备份 `stateDir`，只在测试群或自己的单聊执行。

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

- 证据写入 `docs/test-reports/WS19.md`；真机验收完成后在**同一文件**追加“真机结论”小节（不要改写成既成事实）。日期、DSH 版本、`dws` 版本、OS、Node、目标类型（不要写真实群名/账号）、命令、脱敏输出与结论齐全；文件投递证据不要贴真实收件人 id 或工作区绝对路径，用占位符与相对文件名代替。
- 知识库证据（历史 v0.7.0）只记录延迟、事实数、文档数与 ≤120 字符的预览；错误 key 用伪造值；key 文件路径与真实 key 都不进入输出。
- 截图必须裁掉真实群名、成员昵称、账号 id 与消息正文；本版未新增浏览器截图，页面行为由组件测试覆盖。
- 验收后把测试群目标设为 `enabled=false`（保留该行与工作区），让通道回到 `idle: no enabled targets`；审批模式目标改回 `manual`；投递验完把 `delivery.enabled` 按需关掉或保留，但不要留下指向真实工作区外的清单；知识库若只用于验活，验完把总开关或该行 `enabled` 关掉即可（配置与 key 保留在 `state.db`）。
- v0.8.0 的历史真机待办（自聊单消息往返、自动批准/拒绝）与 v0.5.0/v0.6.0 的历史待办不变：① 单聊订阅与单聊出站回复；② 长引用正文完整、脚注最多 3 条且没有被截半；③ 可重试失败只重试一次后 `defer`，`decisions.attempts` +1；④ 关掉 `reply.autoRetry` 后同样的失败直接 `defer`。补验前先备份 `stateDir`，只在测试群执行。

## 7. 打 tag（已执行）

`v0.9.0` 的合并与 tag **已由协调者完成**：`--no-ff` 合并到 `main` `2383ad5`（`chore(merge): ws19 task result delivery`，parents `147cf50` + `b67ff18`，62 files / +5756 −393），annotated tag `v0.9.0` 打在该提交上（本地、未 push）。命令形状与 v0.8.0 相同：

```bash
# 最终门禁（干净工作区）
pnpm check
pnpm format:check
node scripts/check-pack.mjs
git status --porcelain

# annotated tag（合并提交产生后执行）
git tag -a v0.9.0 -m "v0.9.0: task result delivery through dws file sends"
git show --stat v0.9.0
```

- **`v0.9.0` 已打 annotated tag**（本地、未 push）：合并提交与 tag 坐标均为 `2383ad5`；tag message `v0.9.0: task result delivery through dws file sends`（见文首）。
- 实现提交：WS19-A `7a684db`（设置块与清单合约）、`b42d13e`（CommonMark 围栏解析）；WS19-B `d1e6529`（文件发送与 `deliver` effect）、`30d4030`（恢复与可见性加固）；WS19-C `847434a`（设置页与任务详情面板、i18n）；文档/版本 `88ed1d2`；收尾 `b67ff18`。
- 分支基点：`147cf50`（v0.8.0 合并提交 `fbc0bf4` 之后还有 `647255b` / `ce7350b` / `147cf50` 三个纯文档提交）。
- tag 指向的提交包含版本 bump、CHANGELOG、compatibility、PROGRESS、README、003/005/006/007/008/009/010/012/013、011 生成结果与 WS19 报告/PR。
- 打 tag 后如需归档，再执行 `npm pack --ignore-scripts`；产物不入库（`.gitignore` 已忽略 `*.tgz`）。

## 8. 回滚

发布出问题时按“先停、再保数据、最后换版本”的顺序：

1. **停用/卸载 bundle**：DSH 桌面端「插件」→ 已安装 → 停用或卸载，重启 DSH；侧栏入口消失，面板路由不再挂载。
2. **保留状态目录**：不要卸载时顺手删 `~/.dsh-whale-chan`。其中是消息、任务、批准、审计与设置历史，删除不可恢复；会话工作区默认也在其下的 `workspaces/`。
3. **备份**：停机后等 `state.db-wal` 消失（或已合并），复制整个 `stateDir`（含 `workspaces/`）；在线备份用 `sqlite3 state.db ".backup '<backup>.db'"`。
4. **回退版本（回到 v0.8.0）**：重新安装上一个已知可用版本。0.9.0 **没有 schema 变更**（仍是 2），v0.8.0 可以打开同一个库；新增的 `delivery` 设置行对 v0.8.0 是**未知 block**，会被忽略并记一条 warning（健康检查的 `settings` 可能因此显示 degraded），但**行保留、不会被清除**；回退期间不要重新保存设置。已经发出的文件不能撤回。
5. **回退后的行为差异**：成果投递完全停止（v0.8.0 没有 `deliver` handler 与 `channel.sendFile`），任务成功后不会再发文件；已经排队的 `deliver` effect 会停在 `waiting`（v0.8.0 不认识这个 kind），重新升级到 0.9.0 后会按 KV 里的摘要与槽位幂等继续，已发送的不会重发。**清单剥离也消失**：如果 worker 仍写出了 `whale-delivery` 块（任务原文要求它输出 JSON 时可能发生），v0.8.0 的执行器不会剥离，JSON 会留在 `summary` 并可能进入群回复。v0.9.0 已经写入的任务结果在回退前已剥离，不受影响；面板也少投递区块。消息、任务、批准、审计、归档与会话 generation 都不受影响。
6. **回退到更早版本**：v0.7.0 及更早同样能打开同一个库（schema 仍 2），但 `targets` block 会因 strict schema 回退默认值（`approvalMode` 是未知字段，规则同 v0.8.0 的回退说明）；回到 v0.7.0 还会把 `knowledge` 视为可用、把 `delivery` 视为未知 block（行保留、文件投递停止，见 [兼容矩阵](compatibility.md) §5.6/§5.9）；回到 v0.3.0 时 `session.*-generation` 行不被识别，会按 `g0` 解析会话，已被 v0.4.0+ 归档的 `g0` 会话会被归档闸门挡住。优先只在未归档过的工作区继续使用。
7. **恢复**：把备份放回一个没有 `.lock` 的目录；确认没有进程占用后再启动。
8. **通知**：在发布记录与 CHANGELOG 中写明回滚原因、影响版本与数据处置（尤其是“回退到 v0.8.0 会让成果投递停止、已排队的 `deliver` 停在 `waiting`，且清单不再被剥离、JSON 可能进入群回复”这一点，避免误以为投递会继续或历史记录已丢失）。

## 9. 发布后验证

**v0.9.0 尚未做发布后活体复核**（插件没有为 0.9.0 重载）。协调者打 tag 并安装后，按下面清单核对；在完成前不要把它写成既成事实：

- 面板显示版本 `0.9.0`，健康检查全绿或仅 channel idle（未配置目标）；页签仍为 8 个。
- `GET /whale-chan/api/state` 版本 `0.9.0`；`API_ROUTES` 仍为 24 条（本版不加路由）。
- `GET /whale-chan/api/settings` 的 `delivery` block 为默认 `{ enabled: true, maxRecipients: 5, maxFiles: 5, maxFileBytes: 20971520 }`；`PUT settings/delivery` 带错 revision 为 `409 settings_conflict`，未知字段为 `400 invalid_settings`；「设置」页出现「任务成果投递」block。
- 一个没有清单的任务结束后，`GET /whale-chan/api/tasks/:id` 的 `delivery` 为 `null`、详情页没有投递区块、`effects` 中没有 `deliver` 行——这是默认路径。
- 一个带清单的任务结束后，`delivery` 返回摘要且 `files` 只有相对路径；`state.db` 的 schema 仍为 2，`kv` 表出现 `delivery.item:*` / `delivery.task:*`。
- 检查 `effects` 无 dead 行；若打开过 `dryRun`，投递应为 `skipped` 且没有 spawn `dws`。
- 记录发布日期、tag、安装来源与验证人；更新 `docs/PROGRESS.md` 的发布坐标。

历史（v0.8.0，2026-12-03 发布后活体复核，只读）：用户手动重启 DSH 桌面端并重载插件；`GET state` → 200 `version 0.8.0`；`GET health` → 200 `status: ok`（settings 全部 block 从 `state.db` 载入、database schema v2、channel ready / 1 target、effects 0 pending / 0 dead）；`GET channel` → `ready`；`GET targets` 四行都带 `approvalMode`。**仍未验证**：真实账号的消息往返（自聊单收发与回声）与自动批准/自动拒绝的真实任务执行。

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
- [WS19 验收报告](test-reports/WS19.md)
- [WS19 PR](pr/WS19-delivery.md)
- [WS12 人设报告](test-reports/WS12-persona.md)
- [WS9/WS10 真机报告](test-reports/WS9-10.md)
- [WS8 真机报告](test-reports/WS8-live.md)
- [WS6 测试报告](test-reports/WS6.md)
