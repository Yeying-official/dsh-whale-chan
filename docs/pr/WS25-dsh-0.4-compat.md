# WS25 DSH 0.4.0-rc.2 兼容（v0.14.0）

> 状态：**已实现并通过独立规格/质量审核；已通过 [PR #8](https://github.com/Yeying-official/dsh-whale-chan/pull/8)（state MERGED，mergedAt `2026-12-30T05:53:01Z`）合并到 `main`（远程 merge commit `93480b67b6d9f47676883c441807e7020dfaede9`；文档回填 PR #9（head `44500d7`，state MERGED，mergedAt `2026-12-30T06:11:31Z`，远程 merge commit `7ead6d75fe5f27d5d7928ef6f53501947b72d992`）已合并 `main`；本机主检出已同步 `origin/main` `7ead6d7`）；已构建/验证，并完成真实 DSH `0.4.0-rc.2` 装载/启用/HTTP/面板验收；未打 tag、未发布 npm/GitHub Release。**
> 分支 `feat/ws25-dsh-0.4-compat`（基线 `de0bf63`；本地实现提交 `529db80`，远端 PR 分支同树 `de6a389`）；目标版本 `0.14.0`。
> 验证证据见 [WS25 测试报告](../test-reports/WS25.md)；兼容矩阵见 [compatibility](../compatibility.md) §5.15。

## 1. 背景与目标

DSH Desktop `0.4.0-rc.2` 升级后，`dsh-whale-chan-assistant` `0.13.0` 在插件管理器里被 `incompatible-version` 拒绝，插件代码不会执行。进一步核对 0.4 Host 源码与升级指南后发现，除了清单门禁，还有工作区记录形状、归档运行时、LLM 类型增强入口与打包门禁等问题；同时 0.4 引入“同一目录可有多个工作区、成员由显式 `sessionIds` 记录”的语义，旧插件按目录/header cwd 直接操作可能误改名或误归档。

本次目标：

- 让插件被 DSH `0.4.0-rc.2` 接受并可加载（已在本机主检出装载/启用并完成 HTTP/面板验收，见 §6）；
- 适配 0.4 Host 工作区环境模型，同时保留 `0.2.1-rc.5`/`0.3.0-rc.1` 历史兼容声明与旧行为；
- 在多工作区/显式成员语义下不误改名、不误归档；
- 不新增设置字段/block、管理 API、表结构/迁移或前端设置界面变更；
- 恢复真实可用的打包门禁（npm 12 `npm pack --json` 对象形状 + fail-closed）。

## 2. 根因证据

| #   | 阻断/风险                    | 证据                                                                                                                                                                                         | 影响                                                                                       |
| --- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 1   | `engines.dsh` 门禁           | `package.json` 原为 `^0.2.1-rc.5 \|\| ^0.3.0-rc.1`；0.4 `plugin-compatibility` 在加载代码前只按 `engines.dsh` 判定，`dsh.compatibility.dshReleases` 不参与                                   | 0.4 直接以 `incompatible-version` 停用整个 bundle                                          |
| 2   | Host `Workspace` 移除 `path` | 0.4 `Workspace` 改为 `defaultEnvironmentId` + `workspaceRegistry.environments.mainDirectory(id)`；插件 `WorkspaceRecord`/`SessionWorkspaceRecord`/`ArchiveWorkspaceRecord` 仍要求必填 `path` | 临时编译探针在 `src/app/runtime.ts:633/639/645` 报 3 个 TS2345                             |
| 3   | 归档直接读 `record.path`     | `src/app/session-archive.ts` 用 `record.path` 匹配目录                                                                                                                                       | 0.4 形状下 `undefined` 进入 `matches()`，`candidate.trim()` 抛 `TypeError`（临时测试复现） |
| 4   | LLM 类型增强入口             | `src/executor/session-host.ts` 原 `declare module '@deepseek-ai/dsh-llm'`；0.4 alpha.3 升级指南要求 `@deepseek-ai/dsh-llm/types`                                                             | 根入口在本机未复现丢组，但属加载顺序相关风险；需按指南迁移                                 |
| 5   | npm 12 打包门禁              | 本机 npm `12.2.3` 的 `npm pack --dry-run --json` 返回以包名为键的对象，旧脚本只认数组                                                                                                        | `pnpm pack:check` 在 main 上即失败；若静默忽略会掩盖缺产物                                 |
| 6   | 同目录多工作区/显式成员      | 0.4 允许同一目录多个 Workspace，成员由 `sessionIds` 记录；旧逻辑按 `path`/header `cwd` 枚举并可能 `setTitle`                                                                                 | 可能把无关工作区改名，或把属主为其它工作区的会话顺带归档                                   |

其余已核对表面在 `0.4.0-rc.2` 仍兼容：`sessionController.create/resolveAgent/rename`、`Agent.followup/steer/cancel`、`systemPrompt.section`、`session/event` 主要事件、`webServer.register` 的 `auth:'anonymous'` 语义（默认仍 `required`）、`settings.configure({auto:false}, ctx.fiber)`、`cordis.patch.yml` 引用的 preset 包/字段、客户端 `uiWorkspace.openSession(SessionId)` 与 `sessions.list` 形状。`snapshotEvents()`/`requestHeader()` 在 0.4 已 deprecated 但当前仍工作。

## 3. 决策

1. **三区间兼容声明**：`engines.dsh = "^0.2.1-rc.5 || ^0.3.0-rc.1 || ^0.4.0-rc.2"`，保留旧区间；所有 `@deepseek-ai/dsh-*` peer 追加 `|| ^0.4.0-rc.2`；`dsh.compatibility.dshReleases` 保留旧两项并新增 `0.4.0-rc.2: compatible`；devDeps 对齐 `0.4.0-rc.2`、cordis `4.3.0`、schemastery `3.21.0`。只适配并实测 `0.4.0-rc.2`，不宣称其它 `0.4.x`。
2. **单一工作区适配模块**：新增 `src/executor/workspace-registry.ts`（无任何 import）。放在 executor 以避免 `executor → app` 反向依赖；app 按既有纯命名模块例外复用（`workspaces.ts`/`session-recovery.ts`/`session-archive.ts`），`session-host.ts` 同层复用。集中提供 `workspaceDirectory`、`workspaceRecordsAt`、`selectWorkspaceRecord`，版本形状判断不散落。
3. **0.4 多工作区不改名**：`workspaces.ts` 预建 0 条 create、1 条且不同则 setTitle、多条仅精确标题视为 unchanged，否则不改名并记 debug；`session-recovery.ts` 的 `ensureRecord` 多条精确标题优先否则首个、不改名；`session-host.ts` 的 `ensureWorkspace` 多条按 `workspaceTitle ?? sessionTitle` 精确优先否则首个、绝不改名，仅单条且显式 `workspaceTitle` 时保留旧改名；`ensureSession` 使用选中记录的 `workspace.id`。
4. **归档属主过滤**：`session-archive.ts` 遍历 `registry.list()`，用 `workspaceDirectory` 解析目录；缺目录记录 warn 跳过；目录匹配时纳入该工作区全部 `sessionIds`（非数组按空处理）；保留 header `cwd` 回退，但若 `resolveBySession` 可用且属主为其它工作区（主目录不匹配目标）则跳过；无属主、属主匹配目标、属主目录不可解析或查询抛错时回退旧行为（抛错记 warn）；错误分类、当前 replier 保留、500 上限与审计不变。
5. **LLM 类型增强迁移**：`MessageSourceMap` 只声明在 `@deepseek-ai/dsh-llm/types`（`session-host.ts`），不同时保留根入口。
6. **打包门禁 fail-closed**：`scripts/check-pack.mjs` 兼容数组与 npm 12 对象形状（`parsed[0]` 或按 `manifest.name`/首值取包对象），对 `null`/非对象/无 `files` 数组/空或异常输出记 problems 并 exit 1；`files` 白名单与 16 artifacts 预期不变。
7. **版本 0.14.0**：在 `package.json`、`src/shared/limits.ts#PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处同步。沿用 WS20 宿主兼容面扩展的次版本先例，与 v0.13.0 的 WS24 人设内容分开。
8. **明确不做**：不改 `cordis.patch.yml`、`webServer.register` 的 `auth:'anonymous'`、`settings.configure`、`sessionController` 调用形状、`client.inject`、`locale` 类型增强路径、客户端 `openSession`/设置页；不处理 worker 恢复后的 Workspace 成员重挂（记为已知限制）；不改历史 PR/测试报告数字、不改 WS24 人设行为、不改 profile/安装链接。

## 4. 文件级改动

实现提交 `529db80`（`fix(ws25): support DSH 0.4 workspace environments`），18 个文件，+2194/−1114：

| 文件                                   | 改动                                                                                                                                                                                                      |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`                         | 版本 `0.14.0`；`engines.dsh` 三区间；全部 DSH peer 追加 `\|\| ^0.4.0-rc.2`；`dshReleases` 新增 `0.4.0-rc.2`；devDeps 对齐 `0.4.0-rc.2`/cordis `4.3.0`/schemastery `3.21.0`                                |
| `pnpm-lock.yaml`                       | 随 devDeps 更新（DSH 相关包解析变化）                                                                                                                                                                     |
| `pnpm-workspace.yaml`                  | 新增；pnpm 11 自动生成的 77 条 `minimumReleaseAgeExclude`（均为 `@deepseek-ai/dsh-*@0.4.0-rc.2`），保留以复现安装                                                                                         |
| `src/shared/limits.ts`                 | `PLUGIN_VERSION` → `0.14.0`                                                                                                                                                                               |
| `src/executor/workspace-registry.ts`   | 新增纯模块（无 import）：`WorkspaceDirectoryRecord`/`WorkspaceEnvironmentLookup`/`WorkspaceRecordsQuery`、`workspaceDirectory`、`workspaceRecordsAt`、`selectWorkspaceRecord`                             |
| `src/app/workspaces.ts`                | 使用共享类型；`provision` 走 `workspaceRecordsAt`，多条不误改名（精确标题 unchanged，否则 debug + unchanged）                                                                                             |
| `src/app/session-recovery.ts`          | 使用共享类型；`ensureRecord` 走 `workspaceRecordsAt` + `selectWorkspaceRecord`，不改名                                                                                                                    |
| `src/app/session-archive.ts`           | 端口增加可选 `environments`/`resolveBySession`；`workspaceDirectory` 解析目录；缺目录 warn 跳过；纳入 `sessionIds`；header cwd 回退经 `ownerAllowsCwd` 属主过滤                                           |
| `src/executor/session-host.ts`         | `MessageSourceMap` 声明迁到 `@deepseek-ai/dsh-llm/types`；`ensureWorkspace` 复用共享适配层（多条绝不改名、单条显式标题可改名、无匹配 create 保留显式标题修正）；`ensureSession` 传选中记录 `workspace.id` |
| `scripts/check-pack.mjs`               | 版本/engines/compatibility 断言更新；兼容 npm 12 对象形状并 fail-closed                                                                                                                                   |
| `tests/workspace-registry.spec.ts`     | 新增 12 例：旧 `path`、0.4 环境形状、缺失/抛错/空串、`findByMainDirectory`/`resolveByPath` 分派、空结果不回落、`selectWorkspaceRecord`                                                                    |
| `tests/compat-types.spec.ts`           | 新增 1 例：从 `@deepseek-ai/dsh-llm/types` 读 `MessageSource` 并接受 `{kind:'dsh-whale-chan'}`（由 typecheck 验证）                                                                                       |
| `tests/fixtures/workspace-registry.ts` | 支持 0.4 环境形状、`findByMainDirectory`、`resolveBySession` 属主查询与无 lookup 变体                                                                                                                     |
| `tests/workspaces.spec.ts`             | 35 例：旧行为保持、0.4 多工作区不误改名、精确标题 unchanged                                                                                                                                               |
| `tests/session-recovery.spec.ts`       | 30 例：旧行为保持、0.4 多匹配精确标题优先、无 path 记录                                                                                                                                                   |
| `tests/session-archive.spec.ts`        | 34 例：0.4 环境目录 + `sessionIds` 归档、目录不匹配不归档、缺目录 warn 跳过且不阻断 header、属主为其它工作区跳过、无属主/属主匹配/属主目录不可解析/查询抛错回退、同目录多记录同时归档                     |
| `tests/executor-session.spec.ts`       | 28 例：`ensureWorkspace` 多条不误改名、精确标题命中、单条显式标题改写、单条无标题保持                                                                                                                     |
| `tests/contract.spec.ts`               | 15 例：版本 `0.14.0` 字面量、`engines.dsh` 三区间、三条 compatibility、旧版本字符串保留                                                                                                                   |

文档同步（本提交之后、仅文档/生成脚本）：`README.md`、`CHANGELOG.md`、`docs/compatibility.md`、`docs/006-deployment.md`、`docs/007-architecture.md`、`docs/008-cookbook.md`、`docs/012-release.md`、`docs/013-security.md`、`docs/PROGRESS.md`、`scripts/generate-settings-docs.mjs` → 重生成 `docs/011-settings-contract.md`、WS24 设计/测试报告的合并注记，以及本文件与 [WS25 测试报告](../test-reports/WS25.md)。无设置字段/block、API、DB/schema、前端界面变更。

## 5. 测试与审核证据

- **自动化（最终提交 `529db80`，2026-12-30）**：`pnpm typecheck` exit 0；聚焦 7 文件 **155 passed**（`workspace-registry` 12、`compat-types` 1、`executor-session` 28、`contract` 15、`workspaces` 35、`session-recovery` 30、`session-archive` 34）；全量 `pnpm test` **83 passed + 1 skipped 文件 / 1491 passed + 3 skipped 用例**（唯一 skip `knowledge-live`）；`pnpm build` exit 0（`lib/index.js` 561.56 kB/gzip 160.61 kB、`lib/index.d.ts` 0.90 kB、`lib/client.js` 378.02 kB/gzip 78.46 kB）；`pnpm pack:check` exit 0（npm 12.2.3，`16 artifacts, icon 711 bytes`）；`pnpm format:check` exit 0。
- **独立规格审核**：PASS（冻结方案 §2.1–§2.5 全部满足；无 Critical/Important；仅 2 项 Minor 测试观察）。
- **独立质量审核**：Ready to merge Yes（无 Critical/Important；`check-pack` fail-closed 与 `ensureWorkspace` 多工作区误改名两项 Important 已修复并复审）。审核时点（工作树阶段）计数为聚焦 153/全量 1489；最终提交 `529db80` 补入新增测试后为 155/1491，以最终计数为准。
- **已修复的审核问题**：① `check-pack` 曾对 `null`/非对象/无 `files` 数组静默通过 → 现 fail-closed（临时假 npm shim 5 种畸形输出全部 exit 1）；② `ensureWorkspace` 曾可能重命名同目录多条工作区 → 现多条绝不改名、按 `workspaceTitle ?? sessionTitle` 精确优先否则首个，新增 4 条测试。
- **剩余 Minor（不阻塞）**：`sessionIds` malformed 兜底有代码守卫但无对应测试；`check-pack` 解析分支无仓库内单测（临时 shim 实测）；`ensureRecord` 白盒测试依赖私有方法；`ensureWorkspace` 与 `ensureRecord` 在 `workspaceTitle` 缺省且 `sessionTitle` 恰等于第二条标题时有极窄选择差异（不改名、不丢数据）；端口仍要求 `resolveByPath`（真实 0.3/0.4 registry 都有）。
- 详细逐 spec 计数、命令与文档子任务实跑结果见 [WS25 测试报告](../test-reports/WS25.md)。

## 6. 真实运行态（已完成：DSH `0.4.0-rc.2` 装载/启用/HTTP/面板）

**真实 DSH Desktop `0.4.0-rc.2`（Windows x64）上的装载、启用、只读 HTTP 与浏览器面板验收已完成**（2026-12-30；GUI `http://127.0.0.1:51443`）。真实钉钉收发/任务执行/模型调用未验收；实际会话归档操作未在本次运行态证据中执行（归档逻辑由自动化 fake registry 覆盖）。

- **主检出与安装**：本机主检出 `E:\DSHWork\dsh-Whale-chan-Assistant` 已同步 `origin/main` `7ead6d7`（PR #8 远程 merge `93480b67`；文档回填 PR #9，head `44500d7`，mergedAt `2026-12-30T06:11:31Z`，远程 merge `7ead6d75fe5f27d5d7928ef6f53501947b72d992`）；已运行 `pnpm install --frozen-lockfile --store-dir 'E:\.pnpm-store\v11'`（exit 0）与 `pnpm build`（exit 0，`lib/index.js` 561.56 kB / gzip 160.61 kB、`lib/index.d.ts` 0.90 kB、`lib/client.js` 378.02 kB / gzip 78.46 kB）。
- **插件管理器**：通过 `plugin_manager install_bundle` 从主检出路径安装/启用：`dsh-whale-chan-assistant` `0.14.0`，source `link:E:\DSHWork\dsh-Whale-chan-Assistant`，enabled true；rows 为 host + `dsh-whale-chan-replier-preset` + `dsh-whale-chan-worker-preset`，**无 `incompatible-version`**。`plugin_manager list_plugins` 显示这三行 enabled true / fiberPhase active。
- **只读 HTTP**：`GET /whale-chan/api/state` → 200，`{"ok":true,"name":"dsh-whale-chan-assistant","version":"0.14.0","stateDir":"C:\\Users\\admin\\.dsh-whale-chan","startedAt":"2026-12-30T05:57:42.053Z"}`；`GET /whale-chan/api/health` → 200，`ok:true,status:"ok"`，checks 全 ok（state/stateDir/database schema v3/lock/settings/prompts/effects 0 pending 0 dead/channel ready 1 target/auth dws valid/executor idle），`dws` `binaryPath:"dws"`、`available:true`、`authenticated:true`。
- **浏览器真实面板（DSH GUI）**：侧栏出现「DSH助理」；打开后 `#overview` 渲染 **9 个页签**（概览/会话/审核/任务/目标/人设/知识库/设置/审计），健康检查正常、通道运行中、1 个启用目标、18 个会话；切到「设置」页渲染 **8 个 block 按钮**（监控/回复/检索/任务/任务成果投递/模型/DWS 通道/高级）与字段；切到「人设」页看到「载入预设：蓝白鲸鱼女仆」与「载入预设：产品售后技术支持工程师」两项；控制台仅 info，无 error/warning。
- **未在本次运行态验收中执行/未验证**：真实钉钉发送/接收/任务执行/模型调用；实际会话归档操作（仅自动化覆盖）；`0.2.1-rc.5`/`0.3.0-rc.1` 真实宿主本轮未重跑；其它 `0.4.x` 未验证。

| 验收项                                           | 结果                                                                                                        |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `plugin_manager install_bundle` / `list_bundles` | 已从主检出安装/启用 `0.14.0`；rows 含 host + replier/worker preset；无 `incompatible-version`               |
| `plugin_manager list_plugins`                    | 三行 enabled true / fiberPhase active                                                                       |
| 两套自定义 preset                                | rows/plugins 中存在且 active；面板人设页显示两个预设；未做真实对话回合验证                                  |
| 面板                                             | 侧栏「DSH助理」可打开；`#overview` 9 页签渲染；健康正常、通道运行中、1 个启用目标、18 个会话；控制台仅 info |
| `GET /whale-chan/api/state`                      | 200，`version:"0.14.0"`，`startedAt:"2026-12-30T05:57:42.053Z"`                                             |
| `GET /whale-chan/api/health`                     | 200，`ok:true,status:"ok"`，checks 全 ok（database schema v3、channel ready 1 target、effects 0/0 等）      |
| 真实会话归档                                     | 本次运行态证据未执行实际归档操作；归档逻辑由 `tests/session-archive.spec.ts` 自动化覆盖                     |
| 真实钉钉/模型/任务链路                           | 未验收（收发、任务执行、模型调用均未执行）                                                                  |

## 7. 已知限制、回退与合并坐标

- **已知限制/未验证**：真实钉钉收发/发送、任务执行与模型调用未验收；实际会话归档操作未在本次运行态验收中执行（仅自动化覆盖）；`0.2.1-rc.5`/`0.3.0-rc.1` 真实宿主本轮未重跑（历史验证）；其它 `0.4.x` 未验证；未做干净环境从零删除 `node_modules` 重装（`pnpm install --frozen-lockfile` 为增量、无改动）；worker 恢复后的 Workspace 成员重挂边角未处理；`snapshotEvents()`/`requestHeader()` 在 0.4 已 deprecated 但当前仍工作。
- **回退/宿主存储**：插件 `state.db` 仍 schema v3、无迁移，回退旧插件在旧宿主上无需改库；旧插件（≤0.13.0）在 DSH 0.4 上会被 `incompatible-version` 拒绝。DSH 0.4 自身把 workspace 存储域升到 v3：首次启动 0.4 前备份 `<DSH_HOME>/storages/workspace.json` 与 `schedule.json`（若可能回退旧 DSH）；旧 DSH 读不了 v3，含 `environment/change` 的会话日志会被旧版拒绝。回退旧 DSH 时需同时恢复这两份宿主存储备份并使用旧插件；不要用插件备份代替宿主存储备份。
- **合并坐标**：**PR [#8](https://github.com/Yeying-official/dsh-whale-chan/pull/8) 已 MERGED**（mergedAt `2026-12-30T05:53:01Z`），base `main` 之前为 `9273d21`，PR head 为 `a8c14cc`；远程 merge commit `93480b67b6d9f47676883c441807e7020dfaede9`。文档回填 PR #9（head `44500d7`，state MERGED，mergedAt `2026-12-30T06:11:31Z`，远程 merge commit `7ead6d75fe5f27d5d7928ef6f53501947b72d992`）已合并 `main`，本机主检出已同步 `origin/main` `7ead6d7`。主检出已安装/构建并完成插件安装启用、只读 HTTP 与浏览器面板验收（见 §6）；本次仅文档回填，合并坐标/运行态回填提交见 `git log`。未打 tag、未发布 npm/GitHub Release。
- **最终独立 verifier（`a8c14cc`）**：`pnpm install --frozen-lockfile` 无改动；`pnpm typecheck` 0 错误；全量 `pnpm test` **83 passed + 1 skipped 文件 / 1491 passed + 3 skipped 用例**；聚焦 7 文件 155 passed；`pnpm build`、`pnpm pack:check`（16 artifacts）、`pnpm format:check`、`pnpm docs:settings`（64 fields 且 SHA-256 一致）通过；`git status` 干净。主检出在 `7ead6d7` 收尾实跑 `pnpm check` 通过（83+1 文件 / 1491+3 用例，build 成功）、`pnpm pack:check` 通过（16 artifacts）、`pnpm docs:settings` 64 fields 且 SHA-256 幂等；主检出 `pnpm format:check` 因 `.agents/worktrees` 下 15 个被忽略旧副本失败，受跟踪且可解析的源码/文档/配置过滤后 Prettier 通过（工作树内全仓通过）。

## 8. 相关文档

- [WS25 测试报告](../test-reports/WS25.md)
- [兼容矩阵](../compatibility.md) §2/§5.15
- [006 部署](../006-deployment.md) §9.4/§10.10
- [007 架构](../007-architecture.md) §6.17
- [008 开发手册](../008-cookbook.md) §6.0.2
- [013 安全基线](../013-security.md) §18
- [WS20 DSH 0.3 兼容](WS20-dsh-0.3-compat.md)
- [WS24 产品售后技术支持工程师预设](WS24-support-engineer-persona.md)
