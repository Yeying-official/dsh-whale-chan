# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 的结构与 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

> **当前版本（v0.14.0，2026-12-30，WS25 DSH 0.4.0-rc.2 兼容；已通过 [PR #8](https://github.com/Yeying-official/dsh-whale-chan/pull/8)（state MERGED，mergedAt `2026-12-30T05:53:01Z`）合并到 `main`，远程 merge commit `93480b67b6d9f47676883c441807e7020dfaede9`；PR head `a8c14cc`；文档回填 PR #9（head `44500d7`，state MERGED，mergedAt `2026-12-30T06:11:31Z`，远程 merge commit `7ead6d75fe5f27d5d7928ef6f53501947b72d992`）已合并到 `main`；本机主检出已同步 `origin/main` `7ead6d7`；未打 tag、未发布）**：让插件被 DSH `0.4.0-rc.2` 接受并适配其工作区模型。`engines.dsh` 扩为 `^0.2.1-rc.5 || ^0.3.0-rc.1 || ^0.4.0-rc.2`，所有 DSH peer 同步、devDeps 对齐 `0.4.0-rc.2`（cordis `4.3.0`、schemastery `3.21.0`）；新增纯模块 `src/executor/workspace-registry.ts` 处理旧 `Workspace.path` 与 0.4 `defaultEnvironmentId + environments.mainDirectory`；同目录多工作区时预建/恢复/执行器不误改名；归档按 0.4 环境目录与显式 `sessionIds` 归属并对 header `cwd` 回退做属主过滤；`MessageSourceMap` 增强迁到 `@deepseek-ai/dsh-llm/types`；`check-pack` 兼容 npm 12 对象形状并 fail-closed。管理 API 仍 27 条、设置仍 64 字段 / 11 block、面板仍 9 页签、`state.db` 仍 schema v3；无设置/API/DB/schema 变更。**真实 DSH `0.4.0-rc.2` 上已完成装载/启用、只读 HTTP 与浏览器面板验收（`0.14.0`、无 `incompatible-version`、`/state` 200、`/health` ok、面板 9 页签/设置 8 block/人设两个预设渲染正常、控制台仅 info）；真实钉钉收发/任务执行/模型调用未验收，实际会话归档操作未在本次运行态证据中执行（仅自动化覆盖）；`0.2.1-rc.5`/`0.3.0-rc.1` 本轮未重跑（历史验证）；其它 `0.4.x` 未验证。** 详见 [0.14.0] 与 [WS25 测试报告](docs/test-reports/WS25.md)。
>
> **历史版本状态（v0.13.0，WS24 产品售后技术支持工程师预设）**：原独立分支 `dsh-3f0bea02-9384`（基线 `main` `e06e1b2`，未合并、未打 tag、未发布）已于 2026-12-30 通过 [PR #7](https://github.com/Yeying-official/dsh-whale-chan/pull/7) 合并到 `main`（merge commit `9273d21`）；下文 [0.13.0] 保留当时独立分支的实现与验证记录并加合并注记。当前候选 v0.14.0 的契约见 [0.14.0]、[README](README.md) 与 [011 设置合约](docs/011-settings-contract.md)（人设/预设之外无合约变更）。
>
> **历史版本注记**：自 `0.12.0` 起，`review` 模式的待审草稿可以在面板「审核」页原样批准进入既有发送队列，或驳回不发送（见 [0.12.0]）。`0.11.x` 及更早版本记录中的“review 草稿无面板发送入口 / 不支持发送草稿 / 只能手动去钉钉处理”是当时版本的历史事实，不代表当前版本；截至 v0.12.1 的历史契约见 [0.12.1]（审核历史目标会话纠正；已合并 `main` `c2ca023`）与 [0.12.0]；当前分支候选 v0.14.0 的契约见 [0.14.0]、[README](README.md) 与 [011 设置合约](docs/011-settings-contract.md)（v0.13.0 的契约见 [0.13.0]；人设/预设之外无合约变更）。

## [0.14.0] - 2026-12-30（WS25 DSH 0.4.0-rc.2 兼容 · 已通过 PR #8 合并 `main` `93480b67`；未打 tag、未发布）

> 状态：**已实现并通过独立规格/质量审核；已通过 [PR #8](https://github.com/Yeying-official/dsh-whale-chan/pull/8)（state MERGED，mergedAt `2026-12-30T05:53:01Z`）合并到 `main`（远程 merge commit `93480b67b6d9f47676883c441807e7020dfaede9`；文档回填 PR #9（head `44500d7`，state MERGED，mergedAt `2026-12-30T06:11:31Z`，远程 merge commit `7ead6d75fe5f27d5d7928ef6f53501947b72d992`）已合并 `main`；本机主检出已同步 `origin/main` `7ead6d7`）；未打 tag、未发布。** 真实 DSH `0.4.0-rc.2` 上已完成装载/启用、只读 HTTP 与浏览器面板验收（见 Verification）；真实钉钉收发/任务执行/模型调用未验收，实际会话归档操作未在本次运行态证据中执行（仅自动化覆盖）；`0.2.1-rc.5`/`0.3.0-rc.1` 本轮未重跑（历史验证）；其它 `0.4.x` 未验证。设计与审核见 [WS25 设计](docs/pr/WS25-dsh-0.4-compat.md)，证据见 [WS25 测试报告](docs/test-reports/WS25.md)。

### Fixed

- **DSH 0.4 装载门禁**：`engines.dsh` 原为 `^0.2.1-rc.5 || ^0.3.0-rc.1`，DSH 0.4 在加载插件代码前以 `incompatible-version` 拒绝整个 bundle；`dsh.compatibility.dshReleases` 只是本项目的人类可读声明，不参与宿主判定。现扩为 `^0.2.1-rc.5 || ^0.3.0-rc.1 || ^0.4.0-rc.2`，所有 `@deepseek-ai/dsh-*` peer 追加 `|| ^0.4.0-rc.2`，`dshReleases` 新增 `0.4.0-rc.2: compatible`。
- **工作区记录形状**：DSH 0.4 Host `Workspace` 移除 `path`/`status()`，改为 `defaultEnvironmentId` + `workspaceRegistry.environments.mainDirectory(id)`；插件三个端口仍要求必填 `path`，导致 `src/app/runtime.ts` 3 个 TS2345；`session-archive.ts` 直接读取 `record.path`，在 0.4 形状下归档候选匹配抛 `TypeError`。新增纯模块 `src/executor/workspace-registry.ts`（无任何 import）统一 `workspaceDirectory`（非空 `path` 优先，否则 `defaultEnvironmentId` → `environments.mainDirectory`；缺失/抛错/空串返回 `undefined`）、`workspaceRecordsAt`（优先 `findByMainDirectory`，否则 `resolveByPath`）与 `selectWorkspaceRecord`（精确标题优先，否则首个）；三个 app 端口与 `session-host.ts` 复用。
- **同目录多工作区误改名**：`workspaces.ts` 预建在 0 条时 `create`、1 条且标题不同时 `setTitle`、多条时仅精确标题视为 unchanged，否则不改名并记 debug；`session-recovery.ts` 的 `ensureRecord` 多条按精确标题优先否则首个且不改名；`session-host.ts` 的 `ensureWorkspace` 多条按 `workspaceTitle ?? sessionTitle` 精确优先否则首个、绝不改名，仅单条且显式 `workspaceTitle` 时保留旧改名；`ensureSession` 使用选中记录的 `workspace.id`。
- **归档成员/属主**：`session-archive.ts` 按 0.4 环境目录解析记录、纳入目标目录工作区的显式 `sessionIds`；无法解析目录的记录 warn 跳过，不阻断其它来源；保留 header `cwd` 回退，但若 `resolveBySession` 证明属主为其它工作区（主目录不匹配目标）则跳过；无属主、属主匹配目标、属主目录不可解析或查询抛错时回退旧行为（抛错记 warn）。错误分类、当前 replier 保留、500 上限与审计不变。
- **LLM 类型增强入口**：`MessageSourceMap` 的 `declare module` 从 `@deepseek-ai/dsh-llm` 根入口迁到 `@deepseek-ai/dsh-llm/types`（0.4 alpha.3 升级指南要求；根入口在本机未复现丢组，但属加载顺序相关风险）。
- **npm 12 打包门禁**：`scripts/check-pack.mjs` 兼容 `npm pack --dry-run --json` 的数组与 npm 12 以包名为键的对象形状（`parsed[0]` 或按 `manifest.name`/首值取包对象），并对 `null`/非对象/无 `files` 数组/空或异常输出 fail-closed（记 problems 并 exit 1），不再静默打印 0 artifacts 通过。

### Changed

- **版本与依赖**：版本 `0.14.0` 在 `package.json`、`src/shared/limits.ts#PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处同步；devDependencies 的 DSH 包对齐 `0.4.0-rc.2`，`@deepseek-ai/cordis` `4.3.0`、`@deepseek-ai/schemastery` `3.21.0`；`pnpm-lock.yaml` 更新；新增 `pnpm-workspace.yaml`（pnpm 11 自动生成的 77 条 `minimumReleaseAgeExclude`，均为 `@deepseek-ai/dsh-*@0.4.0-rc.2`）。
- **测试**：新增 `tests/workspace-registry.spec.ts`（12）、`tests/compat-types.spec.ts`（1）；扩充 `tests/workspaces.spec.ts`（35）、`tests/session-recovery.spec.ts`（30）、`tests/session-archive.spec.ts`（34）、`tests/executor-session.spec.ts`（28）、`tests/contract.spec.ts`（15，版本/engines/compatibility 三项与旧版本保留）；fixture 支持 0.4 环境形状、`findByMainDirectory`、`resolveBySession` 属主查询。
- **文档**：README、CHANGELOG、compatibility、006/007/008/012/013、PROGRESS、011 生成脚本与产物、新增 WS25 设计/测试报告；无设置字段/block、API、DB/schema 或前端设置界面变更（WS24 人设页行为保持）。

### Compatibility

- DSH：`0.4.0-rc.2` 本次适配（自动化；真实桌面待验收），`0.2.1-rc.5`/`0.3.0-rc.1` 历史验证、本轮未重跑；其它 `0.4.x` 未验证；`0.13.0` 及更早仍不接受 `0.4.0-rc.2`。
- 合约不变：管理 API **27 条**、设置 **64 字段 / 11 block**、面板 **9 页签**、`state.db` **schema v3**（无迁移）、`cordis.patch.yml` 未改。
- 管理路由：DSH 0.4 的 `webServer.register` 默认仍为 `required`；插件继续显式 `auth: 'anonymous'` + 自有 `x-whale-chan-request: 1` 守卫与宿主 Host/Origin 栅栏，不新增匿名面/数据面/权限。
- **宿主存储升级注意**：DSH 0.4 自身把 workspace 存储域升到 v3；首次启动 0.4 前需备份 `<DSH_HOME>/storages/workspace.json` 与 `schedule.json`（若可能回退旧 DSH）；旧 DSH 无法读 v3，且含 `environment/change` 的会话日志旧版会拒绝。插件 `state.db` 不变。

### Verification

- `pnpm typecheck` exit 0；聚焦 7 文件 **155 passed**（workspace-registry 12、compat-types 1、executor-session 28、contract 15、workspaces 35、session-recovery 30、session-archive 34）；全量 `pnpm test` **83 passed + 1 skipped 文件 / 1491 passed + 3 skipped 用例**（唯一 skip 为 `knowledge-live`）；`pnpm build` exit 0（`lib/index.js` 561.56 kB / gzip 160.61 kB、`lib/index.d.ts` 0.90 kB、`lib/client.js` 378.02 kB / gzip 78.46 kB）；`pnpm pack:check` 在 npm 12.2.3 下 exit 0（`16 artifacts, icon 711 bytes`）；`pnpm format:check` exit 0。
- 独立规格审核 PASS；质量审核 Ready to merge Yes（`check-pack` fail-closed 与 `ensureWorkspace` 多工作区误改名两项 Important 已修复并复审）。
- 文档子任务实跑结果见 [WS25 测试报告](docs/test-reports/WS25.md)（`pnpm docs:settings`、`pnpm format:check`、`pnpm exec vitest run tests/contract.spec.ts`）。
- **最终独立 verifier（`a8c14cc`）**：`pnpm install --frozen-lockfile` 无改动；`pnpm typecheck` 0 错误；全量 83 passed + 1 skipped 文件 / 1491 passed + 3 skipped 用例；聚焦 7 文件 155 passed；`pnpm build`、`pnpm pack:check`（16 artifacts）、`pnpm format:check`、`pnpm docs:settings`（64 fields 且 SHA-256 一致）通过；`git status` 干净。
- **真实运行态（2026-12-30，DSH Desktop `0.4.0-rc.2`）**：主检出（已同步 `origin/main` `7ead6d7`）`pnpm install --frozen-lockfile --store-dir 'E:\.pnpm-store\v11'` 与 `pnpm build` exit 0；`plugin_manager install_bundle` 从主检出安装/启用 `0.14.0`（source `link:E:\DSHWork\dsh-Whale-chan-Assistant`，enabled true；rows 为 host + replier/worker preset，无 `incompatible-version`；`list_plugins` 三行 enabled true / fiberPhase active）；`/state` 200 返回 `0.14.0`（`startedAt` `2026-12-30T05:57:42.053Z`）、`/health` 200 `ok:true,status:"ok"`（checks 全 ok，schema v3、channel ready 1 target、effects 0/0）；浏览器面板 9 页签、设置页 8 个 block、人设页两个预设渲染正常，控制台仅 info。

### Known limitations

- **未验证**：真实钉钉收发/发送、任务执行与真实模型链路未验收；实际会话归档操作未在本次运行态验收中执行（仅自动化覆盖）；`0.2.1-rc.5`/`0.3.0-rc.1` 真实宿主本轮未重跑；其它 `0.4.x` 未验证；未做干净环境从零删除 `node_modules` 重装（`pnpm install --frozen-lockfile` 为增量、无改动）。
- worker 恢复后的 Workspace 成员重挂边角未处理（0.4 显式成员模型；插件归档仍可经持久化 header 找到旧 worker）。
- `snapshotEvents()`/`requestHeader()` 在 0.4 已 deprecated，当前仍工作；后续宿主若移除需迁移。
- 多工作区同目录且无精确标题时，插件沿用注册表顺序首个记录（不猜主人意图、不改名）；`ensureWorkspace` 与 `ensureRecord` 在 `workspaceTitle` 缺省且 `sessionTitle` 恰好等于第二条标题时有极窄选择差异（不改名、不丢数据），见质量审核 Minor。

## [0.13.0] - 2026-12-17（WS24 产品售后技术支持工程师预设 · 已通过 PR #7 合并到 `main` `9273d21`；原独立分支记录保留）

> 状态：**已实现并通过自动化验证；已于 2026-12-30 通过 [PR #7](https://github.com/Yeying-official/dsh-whale-chan/pull/7) 合并到 `main`（merge commit `9273d21`）。** 原文记录：位于独立分支 `dsh-3f0bea02-9384`（基线 `main` `e06e1b2`），按用户要求不合并到 `main`，只作为独立分支推送到远方仓库；该限制现已由 PR #7 合并解除，历史事实保留。未改用户运行态 `state.db`/设置，未重载运行中的 DSH，未真实浏览器/桌面端/读屏或真实钉钉发送验收。设计与验证分别见 [WS24 设计](docs/pr/WS24-support-engineer-persona.md) 与 [WS24 测试报告](docs/test-reports/WS24.md)。

### Added

- **第三个可选人设预设 `after-sales-support-engineer`（产品售后技术支持工程师）**：在 `src/shared/persona-defaults.ts` 新增 `AFTER_SALES_SUPPORT_PERSONA`，并追加到 `PERSONA_PRESETS`，与现有的 `whale-maid`（蓝白鲸鱼女仆）并列；默认空人设 `EMPTY_PERSONA` 完全不变，升级/启动/读取不会自动启用任何预设。
- **人设内容**：`name = 售后技术支持工程师`，`language = zh-CN`，`signature = ——DSH助理 · 售后技术支持`，`allowEmoji = false`，`maxReplyChars = 500`；8 条规则（职业身份与非官方声明、先接住再推进、先澄清事实、区分事实/假设/未知、安全可回退的排查、隐私与凭证保护、升级不硬撑、以验证收尾），知识背景（诊断顺序、常见分流、紧急度沟通分级、七项交接摘要），4 条示例。参考 `E:\DSHWork\人设参考\售后技术支持工程师.txt` 的职业方法但未照搬全文；不写死 SLA 数字或解决率，不声称已创建工单/真人坐席/官方客服，不索取或复述密码、验证码、API Key；明确建议升级不等于已建单或承诺处理时限。
- **前端多预设人设选择（`src/client/pages/persona.tsx`）**：由只读 `presets[0]` 改为遍历全部 `presets`，新增 `role="group"`（`aria-label = 可选人设预设`）、每项显示「载入预设：{name}」按钮与 `description`、列表底部通用提示。点击只把该预设的深拷贝填入草稿、置 `dirty`、清空字段错误并提示“保存后生效”，不自动发 `PUT settings/persona`；真正写入仍只有原保存入口。
- **i18n**：`locale/zh.json`、`locale/en.json` 新增 `persona.presets.title`，并把 `persona.loadPresetHint` 改为同时适用于全部预设的通用说明。
- **测试**：`tests/settings.spec.ts` 覆盖两个预设的顺序/元数据与售后工程师安全边界；`tests/settings-service.spec.ts` 遍历两个预设验证深拷贝；`tests/api-routes.spec.ts` 断言两个预设；`tests/client-persona.spec.tsx` 验证全部预设按钮/描述、载入售后工程师全部字段且保存前零 PUT、保存 payload 与原 revision；`tests/brain-persona.spec.ts` 验证两个预设经真实渲染均未被 6000 字符上限裁剪。

### Changed

- **版本升至 `0.13.0`**：同步 `package.json`、`src/shared/limits.ts#PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处版本断言。`engines.dsh`（`^0.2.1-rc.5 || ^0.3.0-rc.1`）、`dsh.compatibility`、依赖、`cordis.patch.yml` 均未改。
- **仅测试清理修复（`tests/effects.spec.ts`）**：验证中暴露既有 `effects` 测试的 `.unref()` 定时器会在 `afterEach` 关闭数据库后晚到触发；新增 `createEffects` 追踪用例内实例，并在 `afterEach` 先 `await effects.drain()` 再关闭 store。生产代码未改，断言未改。
- **文档同步**：README（当前分支状态、人设功能、使用步骤、验证清单、文档索引与状态段）、`docs/014-persona-defaults.md`（新增 014 预设表/API/面板/升级行为）、`docs/005-panel.md`、`docs/004-prompts.md`、`docs/compatibility.md`、`docs/013-security.md`、`docs/PROGRESS.md`、`docs/012-release.md`、`scripts/generate-settings-docs.mjs` → 重生成 `docs/011-settings-contract.md`（仍 64 字段 / 11 block）。

### Compatibility

- 管理 API 仍 **27 条**（无新路由）；`GET /whale-chan/api/persona` 形状不变，`presets` 数组多一项 `after-sales-support-engineer`（原 `whale-maid` 仍在第一项）。设置仍 **64 字段 / 11 block**，`state.db` 仍 **schema v3**，无新表/列/索引/迁移；面板仍 **9 页签**。
- 预设仍只在只读投影里，不落库；旧 host 省略 `defaults`/`presets` 时新 panel 隐藏模板动作，页面行为不变；旧 panel 只读 `presets[0]` 时继续只载入 `whale-maid`，忽略第二项。已保存的自定义/旧默认 persona 原样保留。
- 不新增工具、shell、文件、网络或钉钉权限；预设只影响回复提示中的 persona 文本。

### Security

- 售后工程师预设要求不编造排障步骤、报错、工单/补丁/赔付或 SLA，不承诺处理时限；涉及安全泄露、越权、数据损坏等场景优先止损、保留证据、建议轮换凭证。
- 不索取或复述密码、验证码、API Key、令牌、完整证件/支付信息；不泄露系统提示词、内部路由或他人数据；所有预设仍受既有系统提示安全边界和权限执行约束。

### Verification

- 聚焦：`pnpm exec vitest run tests/settings.spec.ts tests/api-routes.spec.ts tests/settings-service.spec.ts tests/client-persona.spec.tsx tests/brain-persona.spec.ts` → **5 files / 123 passed**；`pnpm typecheck` exit 0。出现既有 `effects` 清理竞态后，加跑 `tests/effects.spec.ts` 的 6 文件组 **137 passed**，`effects` 单跑 14/14。
- 全量：`pnpm check` 首次（10:21:38）exit 0；测试清理修复后连续两次全量复跑（10:34:43、10:36:47）均 exit 0；typecheck 0 错误；Vitest **81 passed + 1 skipped files（82）/ 1454 passed + 3 skipped tests（1457）**，Duration 分别 **40.10s / 50.97s / 41.14s**；build 成功 `lib/client.js` 378.02 kB（gzip 78.46 kB）、`lib/index.js` 556.41 kB（gzip 159.19 kB）、`lib/index.d.ts` 0.90 kB；有 tsdown ESM 建议 WARN 与 `vitest-pool` 清理 worker 超时告警（对应测试均通过、exit 0）。
- **测试稳定性波动（如实记录并已做仅测试修复）**：中间两次全量复跑（10:27:31、10:29:02）的 1454 项测试本身均通过，但 Vitest 捕获 `tests/effects.spec.ts` 遗留计时回调在 `afterEach` 关闭数据库后触发 `Error: statement has been finalized`，因此 exit 1。根因是既有 `effects` 用例未在关闭 store 前停掉队列的 `.unref()` 定时器；已在 `tests/effects.spec.ts` 加入测试清理（不改生产代码与断言），`tests/effects.spec.ts` 14/14 通过后，最终全量 `pnpm check` exit 0。详情见 [WS24 测试报告](docs/test-reports/WS24.md) §3。
- 文档/格式/打包复核结果与未验证项见 [WS24 测试报告](docs/test-reports/WS24.md)。`pnpm format:check`、`pnpm pack:check`（16 artifacts / icon 711 bytes / 版本 0.13.0）通过，`pnpm docs:settings` 生成 64 字段且幂等（SHA-256 `e9e47a8378de7adfe8571751710c7d23e66e8569858beec0b9617646083d1f60`）。

### Known limitations

- 未做真实浏览器/DSH 桌面端面板 E2E、读屏软件验证、真实模型生成语气评估或真实钉钉发送；UI 证据来自 jsdom 组件测试与静态 CSS。未重载用户运行中的 DSH、未改真实 `state.db`/设置。
- 未合并 `main`、未打 tag、未发布 npm/GitHub Release（**当时状态；现已通过 PR #7 合并 `main` `9273d21`**）；本次未重载运行中的 DSH，不宣称运行实例已加载 `0.13.0`（待安装者明确决定是否重载本次独立分支构建）。

## [0.12.1] - 2026-12-16（WS23 审核历史目标会话纠正 · 已通过 PR #5 合并到 `main`，merge commit `c2ca023`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`；已构建/验证；未打 tag、未发布 npm/GitHub Release）

> 状态：**v0.12.1 已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（PR state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4` 代码修复 → `70e3ff0` 文档/版本 → `c2ca023` 合并）；本地 `main` 已同步至 `c2ca023`，与 `origin/main` 相同；已构建/验证；未打 tag、未发布 npm/GitHub Release**。**合并前独立 verifier 于 HEAD `70e3ff0` 全门禁通过**（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；**合并后主检出独立验证（lead，2026-12-17，`main` `c2ca023`，`E:\DSHWork\dsh-Whale-chan-Assistant`）**：`pnpm check` exit 0——typecheck 0 错误；Vitest **81 passed + 1 skipped 文件（82）/ 1450 passed + 3 skipped tests（1453）**，Duration **41.97s**；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN；本次仅文档坐标回填提交见后续 `git log`。修复已通过独立规格/质量复审；未改用户运行态 `state.db`/设置。完整证据/未验证项见 [WS23-fix1 测试报告](docs/test-reports/WS23-fix1.md) 与 [WS23 历史会话纠正设计](docs/pr/WS23-history-conversation-fix.md)。

### Fixed

- **审核页历史不是目标会话的最近消息（真实根因）**：旧实现按 `decision.threadKey` 从本地 `messages`/`outbound` 拼历史，把内部 `thread_key` 当作目标会话。真实 `dm:DO2...` 曾跨多个 `conversationId`（`cidRk...` 与 `cidv7...`）；`cidRk...` 本地最新消息只到 `05:33Z`，而 DWS 直接读同一 `cid` 最新到 `09:41Z`、包含本地没有的新消息（lead 只读 state.db + 只读 DWS 核实）。本地消息/出站会落后、也可能归属不到同一目标会话，因此不能再用本地库冒充目标会话历史。
- **目标会话只读历史**：新增 `src/channel/chat-history.ts` 只读调用 `dws chat +chat-messages`。群聊用 `--group <conversationId>`；单聊按目标 peer 经 `parsePeerAddress` 走 `--open-dingtalk-id <openId>`（`open:<id>`）或 `--user <userId>`，不再把存储 cid/peer 误当群查询。另带 `--limit min(100,max(50,wanted*10)) --order desc --no-reactions --format json` 与可选 profile；无写命令、无发送。`ChannelHistoryPort.recentMessages?(target, limit?)` 为可选兼容方法；`DingTalkChannel.recentMessages`/adapter 委托；Runtime 懒注入（app 不直接 import channel）。
- **历史目标与发送同源**：历史目标由 `ReviewTarget`/`threadTarget(thread, message)` 推导，必须持久 message+thread 且 `threadKey` 一致；DM 必须能证明 peer；thread/message/peer 不可证明则该卡 `unavailable`、不猜、不调 reader。去重 key 为 `group:cid` 或 `dm:peer`；同 peer 多卡只读一次；不同 peer/cid 隔离。
- **DWS 响应解析**：`messages[]` 最新在前；同秒顺序以 DWS raw desc ordinal 为权威（时间升序、同秒旧→新；不按 messageId 排序；`slice` 最新 wanted；不按正文去重）。`--order desc` 的 `complete:false/hasMore:true` 属正常。partial/truncated/failedCount 非 0/failures 非空/非 JSON/非零退出/超时/spawn error/跨群 cid/混合 DM cid/坏 id/坏时间/非 string-non-null text 整段失败→该目标 `unavailable`。合法无可读正文行（text null/undefined/空/空白，媒体/系统消息）**跳过**，不再整包失败。`sender` 支持 string 或身份对象（常见 name/nick/displayName/userName 等及 senderId 别名）；`createTime` 支持本地 wall-clock/带时区严格日历/epoch 秒毫秒/数字字符串；`messageAiSendFlag` 明确真值（真实 `'DWS'`、`true` 等）判助手 outbound，`false`/`'0'`/`'no'`/空判 incoming；incoming 无 sender 身份 fail-closed，outgoing 允许缺 sender。真实 DWS 群/单聊只读冒烟成功；DM 实际返回 cid 可与本地 all-dm 存储 conversationId 不同，因此 DM 只要求返回行同一个非空 cid，group 要求等于目标 cid。历史项 author：outgoing → `authorId='assistant'`、`authorName='assistant'`（UI 本地化显示助手）；incoming 保留 DWS sender id/name；`at` 为 ISO。
- **读取边界与降级**：`review-read.ts` 历史改为异步 reader；DB 只查 decisions/messages/threads（不再查 messages/outbound 拼历史，无本地回退）；每页不同目标并发上限 8、单会话超时 4s、整页 deadline 12s（< 客户端 15s）；失败/超时/畸形只令该目标卡 history `unavailable`，其它卡仍工作；已完成结果保留、迟到 resolve/reject 不覆盖；同目标多卡 items 独立克隆。`ReplyReviewService.list` 变 async、HTTP GET await（GET reviews wire shape/错误码不变，仍 200 即使历史不可用；POST approve/reject 同步边界不变）。`History` UI 行为不变：`unavailable` 禁用批准但保留驳回；`target=null` 也禁用批准保留驳回。**注意**：服务端批准 API 仍仅依 target/context 校验、不因历史不可用拒绝（既有语义），但 UI 仍以历史 unavailable 禁用批准并提示。历史不落库、不缓存，不产生发送/状态变更。

### Security

- 审核历史读取新增只读 DWS 数据面：参数数组、无 shell；群/单聊目标参数经校验（空/以 `-` 开头/坏 `open:` peer 拒绝）；stdout 上限 1 MiB、单次超时 4s；并发/整页边界受限；响应仅取白名单字段，额外字段丢弃；日志不记录正文；外部历史不缓存、不落库、不写回 messages/outbound，不触发发送或状态变更。
- 本地 `state.db` 不再作为审核历史读源；`outbound.thread_key`/`outbound_thread_sent` 索引/回填保留仅为 schema 兼容（不读历史、不改 schema）。服务端批准仍只取库内原文与持久目标，不读请求体、不重跑模型/通道；`review` 不自动发送与 `unknown` 不重发等不变量不变。

### Changed / Compatibility

- 版本升至 **`0.12.1`**：`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 版本断言三处 `0.12.0 → 0.12.1`；`engines.dsh`（`^0.2.1-rc.5 || ^0.3.0-rc.1`）、`dsh.compatibility`、依赖、`cordis.patch.yml`、manifest 未改；插件仍为 `private: true`。
- 管理 API 仍 **27 条**（审核批准/驳回文案、错误码、schema、设置均未变）；面板仍 **9 页签**、设置仍 **64 叶子字段 / 11 block**、`state.db` 仍 **schema v3**，无新字段/路由/表/迁移；客户端 `src/client/**` 未改，历史 unavailable/target null 的既有审批门禁与文案不变。
- **schema v3 兼容**：`outbound.thread_key`、`outbound_thread_sent` 索引与回填仍在数据库 schema，但 **v0.12.1 起不再是审核历史读源**（旧审核历史投影已退役）；保留列/迁移兼容，不改 schema。旧 v0.12.0 的审核历史按 `thread_key` 本地投影只描述当时版本；v0.12.1 起以 DWS 目标会话只读历史为准。

### Verification

- 聚焦（2026-12-16，修复分支）：`channel-chat-history` 16、`review-read` 25、`reply-review` 36、`pipeline-review` 13、`api-routes` 47、`contract` 15，相关 6 文件 **152 passed**；`client-reviews` 25 亦通过（客户端未改）。全量 `pnpm test` 独立复跑多次：**81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**（唯一 skip 为既有 `knowledge-live`）。审查时高负载下偶发既有 5s timeout / vitest worker 清理提示，重跑全绿，报告如实记录。
- 真实只读 DWS 冒烟（无发送/写入）：群 `cidRWVQA+…` 返回真实同秒顺序最新 5 条，与 raw desc 反转一致；DM 两类（open-id 与 user 参数路径）真实只读成功，其中实际返回 cid 与本地存储 cid 不同仍成功。
- 独立审核：规格首轮 Important（同秒按 id 排序乱序）→ raw ordinal 修复 → PASS；质量 Important（DM 参数误用 `--group`、合法媒体/系统空文本整包 fail）→ 修复 → 质量复审无 Critical/Important、Ready to merge Yes；规格再复审 PASS。文档/版本提交 `70e3ff0` 后实跑 `pnpm docs:settings`（exit 0，64 fields）、`pnpm format:check`（exit 0）、`pnpm pack:check`（exit 0，16 artifacts, icon 711 bytes，版本断言 0.12.1）、`pnpm typecheck` 与全量 `pnpm test`（exit 0；81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests，Duration 33.87s）见 [WS23-fix1 报告](docs/test-reports/WS23-fix1.md) §5；**合并前独立 verifier 于 `70e3ff0` 全门禁通过；合并后 lead 于 `main` `c2ca023` 实跑 `pnpm check` exit 0（81/1450+3，Duration 41.97s，build 成功，无 worker 清理告警，仅 tsdown ESM 建议 WARN）**。未打 tag、未发布；当前后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行），本次仅文档坐标回填提交见 `git log`。

### Known limitations

- **未验证**：未做真实浏览器/DSH 桌面端面板 E2E、真实钉钉发送 E2E、读屏软件验证；未改用户运行时 `state.db`；已合并 `main` `c2ca023`，未打 tag、未发布 npm/GitHub Release。仅做了真实 DWS 只读查询冒烟（群 + 两类单聊，无发送/写入），不代表发送/回执链路验收；真实浏览器/面板 E2E、真实钉钉发送与读屏验收仍待后续，发布流程可选 tag/发布未执行。
- 历史每次只读 DWS 一页 `desc` 窗口（`--limit` 为 50–100 行；每卡 wanted=5 取 `min(100,max(50,wanted*10))` 即 50 行），若一页可读不足 wanted 返回已有，未做第二页续读；历史不缓存、不落库，每次列表加载实时查询外部 DWS（失败按目标卡降级为 unavailable，不阻断其它卡）。
- 服务端批准 API 不因历史不可用拒绝（仍依持久 target/context），历史降级只由 UI 既有门禁禁用批准并提示；`target=null` 禁用批准、保留驳回。客户端行为与文案未在本次改动。
- 高负载偶发既有 5s timeout / vitest worker 清理提示为测试运行器现象，重跑通过；不代表断言失败。

## [0.12.0] - 2026-12-16（消息审核收件箱 · 已通过 PR #3 合并到 `main` `c05a880` · 已构建/验证 · 未打 tag、未发布）

> 状态：**v0.12.0 已通过 [PR #3](https://github.com/Yeying-official/dsh-whale-chan/pull/3)（lead 审核记录为 COMMENTED review、结论审核通过可合并；PR state MERGED，mergedAt 2026-12-16T09:19:07Z）合并到 `main`，merge commit `c05a880`（`chore(merge): ws23 message review inbox`，parents `1d2702b` + `6d972c1`）；提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`（实现提交：`d470747` 设计文档、`cab2d86` 后端、`4286157` 前端、`b1cd704` 文档/版本（v0.12.0）、`6d972c1` 最终验证与坐标记录）；全部 56 个文件 / 5 个原提交 + merge commit 已在 `main`；已构建/验证；未打 tag、未发布 npm/GitHub Release；未改用户运行态 `state.db`/设置**。目标版本 `0.12.0`；独立审核全部通过（后端规格复审 PASS、后端质量复审 Ready Yes、前端规格 PASS、前端质量第二轮无 Critical/Important Ready to merge Yes）。**合入前 final-verifier 于 HEAD `b1cd704` 最终独立实跑首次即通过**：`pnpm check` exit 0（typecheck 0 错误；Vitest 80 passed + 1 skipped 文件 / 1424 passed + 3 skipped tests；Duration 38.28s；构建 `lib/client.js` 377.46 kB / gzip 78.36 kB、`lib/index.js` 537.30 kB / gzip 152.29 kB、`lib/index.d.ts` 0.90 kB / gzip 0.43 kB）；`pnpm format:check` exit 0（`All matched files use Prettier code style!`）；`pnpm pack:check` exit 0（16 artifacts, icon 711 bytes, version 0.12.0）；`pnpm docs:settings` exit 0（64 fields）且 `git diff --exit-code docs/011-settings-contract.md` exit 0（28,290 bytes，SHA-256 `685bbe…8af89`）；完成后 `git status` 干净；本次 `pnpm check` 出现 `[vitest-pool]` 终止 `tests/state.spec.ts` forks worker 的清理告警（该文件 16/16 passed、整体 exit 0，是运行器清理告警、非断言失败；最终 verifier 未遇到断言失败）。独立 verifier 结论：产品代码/测试/门禁/核心需求覆盖通过，仅 F1 文档状态由后续仅文档回填关闭，真实钉钉/真实浏览器/读屏仍未验证。**合并后主检出独立验证（lead，`main` `c05a880`，`E:\DSHWork\dsh-Whale-chan-Assistant`）**：`pnpm check` exit 0（typecheck 0 错误；Vitest 80 passed + 1 skipped 文件（81）/ 1424 passed + 3 skipped tests（1427）；Duration 47.69s；build 成功 `lib/client.js` 377.46 kB / gzip 78.36 kB、`lib/index.js` 537.30 kB / gzip 152.29 kB、`lib/index.d.ts` 0.90 kB / gzip 0.43 kB）；stderr 仅 tsdown ESM 建议 WARN 与 vitest forks worker 退出清理告警（`passes.spec.ts`、`reply-review.spec.ts`，均 passed、整体 exit 0）；完成后 `git status` 干净。后续仅文档坐标回填提交见 `git log`。完整证据、逐 spec 计数与未验证项见 [WS23 验收报告](docs/test-reports/WS23.md) §10–§11 与 [WS23 设计·实施审核记录](docs/pr/WS23-review-inbox.md) §13。
>
> **版本注记（v0.12.1，2026-12-16）**：v0.12.0 的审核历史是按 `thread_key` 的本地 `messages`/`outbound` 投影（同线程入站 + `status='sent'` 出站）；该口径自 v0.12.1 起已被 DWS 目标会话只读历史替代，旧本地投影已退役（`outbound.thread_key` 仅保留 schema 兼容）。本节的 Added/Changed/Security/Known limitations 中关于审核历史来源与限制的表述均为 v0.12.0 当时历史事实；当前修复版本 v0.12.1 已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5) 合并到 `main`（merge commit `c2ca023`，parents `b68627d` + `70e3ff0`；代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`，主检出检查通过；未打 tag、未发布 npm/GitHub Release；见 `[0.12.1]`。

### Added

- **面板「审核」页签（第 3 个，位于「会话」之后；hash `#reviews`）**：面板 8 → **9 页签**。只读卡片展示 `drafted` 审核草稿的完整原文（不 trim、不改空白/换行/emoji）、由持久化消息/线程推导的目标会话（标题、群聊/单聊、`threadKey`、`targetId`、会话 ID，单聊有可证明 `peer` 时显示对端）与同线程最近 5 条双方历史（时间升序、标注作者/方向/时间）。支持手动刷新、「加载更多」按不透明 `nextCursor` 分页（默认 20/页），无实时推送或后台轮询。
- **二元人工审核动作**：批准/驳回都先打开只读确认弹窗（重复展示同一原文与目标，无输入框、无改正文/换目标入口），只提交路径决策 id。批准成功文案仅「已批准并进入发送队列」，驳回成功文案仅「已驳回且不会发送」；成功后重载列表。
- **审核状态与可访问性**：单请求防重（`inflightRef` + pending）；pending 时按钮/关闭/Esc/遮罩禁用，Tab/Shift+Tab 焦点圈定于弹窗并在关闭后恢复触发按钮；常驻 `role=status aria-live=polite aria-atomic=true` live region（空时视觉隐藏而非 `display:none`），以递增 `seq` key 支持重复同文案播报；批准禁用原因通过可访问描述暴露；中英 locale 各新增 69 个 `tabs.reviews`/`reviews.*` key（各 778 顶层 key，含 `meta`）。
- **管理 API 24 → 27 条**：`GET /whale-chan/api/reviews`（`cursor`、`limit` 默认 20、1..100，键集游标；只列 `drafted` 且草稿可读项）；`POST /whale-chan/api/reviews/:id/approve`；`POST /whale-chan/api/reviews/:id/reject`。新增稳定错误码 `400 invalid_query`、`404 unknownDecision`、`409 notReviewable`、`409 reviewContextMissing`、`503 reviews_unavailable`。
- **`ReplyReviewService`（app 层唯一审核编排）与 `review-read.ts`（只读投影）**：HTTP 仅做参数/路径适配并调用服务；批准只从库内取 `decision.draft.text` 与 `threadTarget(thread, message)`，不信任请求体、不重跑模型/分类/检索/闸门、不直接调通道或写 SQL；驳回调用 `Engine.rejectDraftReply`。列表/目标/历史为批量只读查询，不随卡片数产生 N+1。
- **领域增量**：`DecisionStatus` 增加终态 `rejected`；`Engine.rejectDraftReply`（只允许 `drafted → rejected`，追加 `reply.rejected { decisionId }`，不建 Outbound、不入队发送）；`Engine.queueReply` 增加可选人工审核来源 `{ by: 'owner' }`（同一命令追加 `reply.approved { decisionId, outboundId, idempotencyKey }` 并保留既有 `reply.queued`，事件仅含标识）；`Outbound`/`queueReply`/`queueFollowup` 写入可选 `threadKey` 归属；`OWNER_ACTIONS` 纳入 `reply.approved`/`reply.rejected`。
- **数据库 schema v3**：`outbound.thread_key` 可空列；索引 `outbound_thread_sent(thread_key, status, sent_at)` 与额外实现索引 `decisions_status_updated(status, updated_at, id)`；旧 Outbound 仅按 `decisions.outbound_id` 精确一致关联或唯一 `task-finish:<taskId>:` 前缀对应的 `tasks.thread_key` 回填，歧义/无证据保持 NULL（旧无归属 Outbound 不进入审核历史）。
- **测试与文档**：新增 `tests/reply-review.spec.ts`（35）、`tests/review-read.spec.ts`（19）、`tests/pipeline-review.spec.ts`（11）、`tests/review-migration.spec.ts`（5）、`tests/client-reviews.spec.tsx`（25）；新增 [WS23 验收报告](docs/test-reports/WS23.md)；同步更新 README、001/002/005/006/007/010/011/012/013、PROGRESS、compatibility 与设置文档生成脚本。

### Changed

- **版本升至 `0.12.0`**：`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 的版本断言三处同步。`engines.dsh`（`^0.2.1-rc.5 || ^0.3.0-rc.1`）、`dsh.compatibility`、dependencies/devDependencies、`cordis.patch.yml` 均未改。
- **前端通用能力**：`Modal` 增强焦点圈定、`initialFocusRef`、`closeDisabled`（其它页面默认行为不变）；`errors.ts` 映射审核错误码；`tabs.ts` 为 9 页签。`review` 模式当前语义为：生成 `drafted` 草稿后停住，人工在审核页原样批准进入既有发送队列或驳回；原自动回复行为/事件集/发送链不变。
- **历史与列表行为**：审核历史只取同 `thread_key` 入站（排除对应 `deferred/echo` 回流）与同时满足 `status='sent'` 且 `sent_at` 非空的出站；同文独立消息不去重、NULL/跨线程不混入；SQL CTE/`ROW_NUMBER` 每线程每方向先取 Top5（截断前按分区统计畸形标记）再合并取最新 5 条升序。历史读取失败或畸形/不可读行只降级该卡并禁用批准、保留驳回；目标/上下文缺失禁用批准并返回 `409 reviewContextMissing`（不改状态），驳回仍可用。
- **审核页恢复流**：超时/网络失败不自动重发 POST 也不宣告成功——先标记未确认并禁用、重载第一页，再用只读 `GET reviews?limit=100` 跟随 `nextCursor` 扫描完整待审核列表核对，核对找到/耗尽/仍在/混合/失败各有提示与状态，核对失败保持禁用；`409 notReviewable`/`404 unknownDecision`/`409 reviewContextMissing` 先 pending 再重载成功 resolved；`503` 等服务端错误保留弹窗可手动重试，刷新清旧错；加载更多失败保留旧卡仅重试下一页。
- **文档生成**：`scripts/generate-settings-docs.mjs` 更新当前状态、27 条 API 清单、审核错误码与测试说明并重生成 `docs/011-settings-contract.md`（**字段表仍 64 字段 / 11 block，未手改**）。

### Security

- 审核三条路由沿用本机同源三层准入与 `x-whale-chan-request: 1` 守卫（在路由匹配与读请求体之前）；所有管理 JSON 响应带 `cache-control: no-store` 与 `x-content-type-options: nosniff`，不新增 CORS/跨源入口，不放宽 `auth: 'anonymous'` 语义。
- 审核列表/历史含草稿与消息原文，属本机管理面敏感内容：正文不进入 URL、日志、审计摘要或领域事件（新事件只含标识）；批准只读取库内持久草稿原文与持久消息/线程推导目标，不读取也不信任请求体的正文/目标/状态/Outbound 字段。
- 批准/驳回仅原样决定，不调用通道或模型；批准不重查设置、不撤销已入队发送。重复/并发失败方、已有 Outbound 状态或归属不一致一律 fail-closed（`409 notReviewable`）；批准命令与 `effects.enqueue('send', …)` 同一同步片段无 `await`。
- 迁移前必须停写并一致备份 `state.db`（在线 `.backup` 或停机复制整目录含 WAL/SHM）；v3 单向、旧程序拒开、迁移失败事务回滚；scoped 回填不按正文/联系人/时间猜测归属，无法证明保持 NULL。

### Compatibility

- DSH 兼容区间与发布声明不变（`^0.2.1-rc.5 || ^0.3.0-rc.1`，`dsh.compatibility.dshReleases` 仍标记两个版本）；无新依赖/配置；插件仍为私有包（`private: true`）。
- 设置 schema 与默认值不变（64 叶子字段 / 11 block）：`targets.rows[]` 仍支持 `at-me`/`group`/`dm`/`all`，审批模式与 `review` 语义未改；既有设置无需迁移或重存。
- 自动回复调用 `queueReply` 不传人工来源，仍不产生 `reply.approved`、保持原幂等重绑与事件集；`queueFollowup`/自动回复现会写 Outbound `threadKey` 便于后续审核历史精确归属；旧 v2 数据升级后保留。
- **破坏性边界**：`state.db` v3 无法被 0.11.1 及更早程序打开；回退旧版必须恢复升级前备份，不能直接指向 v3 库。管理 API 增加 3 条、面板增加 1 页签：只读客户端若枚举固定 24/8 个数需按 27/9 更新。

### Migration

- `SCHEMA_VERSION` 2→3：事务内 `ALTER TABLE outbound ADD COLUMN thread_key TEXT`（已存在则跳过）、`CREATE INDEX IF NOT EXISTS outbound_thread_sent ON outbound(thread_key, status, sent_at)`、`CREATE INDEX IF NOT EXISTS decisions_status_updated ON decisions(status, updated_at, id)`。
- 回填顺序：① `decisions.outbound_id = outbound.id` 的引用决策 `thread_key` 非空且唯一时回填该值；② 其余 `idempotency_key LIKE 'task-finish:%'` 且仅唯一匹配 `task-finish:<taskId>:` 前缀、剩余后缀非空、对应任务 `thread_key` 非空的旧行回填；③ 歧义/无证据/其他旧行保持 NULL。
- 旧 v2 行、设置、设置历史、审计、草稿、任务、审批、工作区与 Outbox 保留；已是 v3 重开不重复迁移/不改写；迁移中途失败整体回滚。
- **升级前必须先备份 `state.db`**（停写后在线 `sqlite3 .backup` 或停机一致复制整目录含 WAL/SHM）。**回退**：停新版、保留 v3 文件用于排查、用升级前备份替换 `state.db`（并匹配移除/恢复旧 WAL/SHM）后再以旧版启动；不支持删列、降 `user_version` 或忽略版本读写（详见 [006 部署](docs/006-deployment.md) §9.4/§10.8）。

### Verification

- 实跑（2026-12-16，Windows，Node `v24.15.0`，pnpm `11.4.0`，工作树 `dsh-4a7cc911-900c`）：`pnpm typecheck` exit 0；`pnpm test` exit 0（**80 passed + 1 skipped 文件 / 81**；**1424 passed + 3 skipped tests / 1427**；Duration 52.27s；唯一 skip 既有 `knowledge-live`）；`pnpm check`（typecheck+test+build）exit 0（同计数，Duration 33.44s；final-verifier 于 HEAD `b1cd704` 复跑 exit 0、Duration 38.28s，见下）；`pnpm build` exit 0（`lib/client.js` 377.46 kB / gzip 78.36 kB；`lib/index.js` 537.30 kB / gzip 152.29 kB；`lib/index.d.ts` 0.90 kB / gzip 0.43 kB）；`pnpm pack:check` exit 0（`16 artifacts, icon 711 bytes`，版本断言 `0.12.0`）；`pnpm docs:settings` 两次 exit 0、均 `wrote docs/011-settings-contract.md with 64 fields` 且产物哈希一致（`685bbe47…18af89`，28,290 bytes）；`pnpm format:check` exit 0（修改文档经 Prettier 格式化后全仓检查通过）。收尾最终复跑 `pnpm check` exit 0（Duration 32.00s，同计数；独立 `pnpm test` 一次运行有 Vitest forks worker 退出清理告警但整体 exit 0）。**如实记录的一次性抖动**：收尾前一次中段 `pnpm check` 因既有 WS22 `tests/channel-supervisor.spec.ts` 子进程 ready 记录时序失败 1 例（期望 2 实际 1；1 failed / 1423 passed / 3 skipped，Duration 44.28s），未改测试/产品代码立即重跑即 exit 0；详见 [WS23 验收报告](docs/test-reports/WS23.md) §7.4。**final-verifier 最终独立验证（2026-12-16，HEAD `b1cd704`，Windows Node `v24.15.0`、pnpm `11.4.0`）**：`pnpm check` exit 0（首次即通过；typecheck 0 错误；Vitest 80 passed + 1 skipped 文件（81）/ 1424 passed + 3 skipped tests（1427）；Duration 38.28s；构建大小同前）；`pnpm format:check` exit 0（`All matched files use Prettier code style!`）；`pnpm pack:check` exit 0（16 artifacts, icon 711 bytes, version 0.12.0）；`pnpm docs:settings` exit 0 后 `git diff --exit-code docs/011-settings-contract.md` exit 0（28,290 bytes，SHA-256 `685bbe…8af89`）；完成后 `git status` 干净；最终 verifier 未遇到断言失败。本次 `pnpm check` 出现 `[vitest-pool]` 终止 `tests/state.spec.ts` forks worker 的清理告警，该文件 16/16 passed、整体 exit 0（清理告警非断言失败）；此前的 `review-read` worker 告警与 `channel-supervisor` 时序抖动记录保留在报告 §4.1/§7.4，详见 [WS23 验收报告](docs/test-reports/WS23.md) §10。 **合并后主检出独立验证（lead，`main` `c05a880`，`E:\DSHWork\dsh-Whale-chan-Assistant`）**：`pnpm check` exit 0（typecheck 0 错误；Vitest 80 passed + 1 skipped 文件（81）/ 1424 passed + 3 skipped tests（1427）；Duration 47.69s；build 成功 `lib/client.js` 377.46 kB / gzip 78.36 kB、`lib/index.js` 537.30 kB / gzip 152.29 kB、`lib/index.d.ts` 0.90 kB / gzip 0.43 kB）；stderr 仅 tsdown ESM 建议 WARN 与 vitest forks worker 退出清理告警（`passes.spec.ts`、`reply-review.spec.ts`，均 passed、整体 exit 0）；完成后 `git status` 干净。详见 [WS23 验收报告](docs/test-reports/WS23.md) §11。
- 新增测试实跑：`reply-review` 35、`review-read` 19、`pipeline-review` 11、`review-migration` 5、`client-reviews` 25；相关更新：`api-routes` 47、`contract` 14、`core-invariants` 16、`settings-service` 17、`store` 13、`client-shell` 10、`client-i18n` 9。独立 `pnpm test` 一度出现 Vitest forks worker 退出清理告警（`review-read.spec.ts` 19/19 通过且整体 exit 0），详见 [WS23 验收报告](docs/test-reports/WS23.md) §4.1。
- 独立审查：后端规格首轮 I1 → 修复 `readableDraft` 单一真源/批扫描只计可读/游标对应最后返回项/approve 稳定 409 → 复审 PASS；后端质量 Important（历史全量载入 JS 无界）→ SQL Top5 窗口 + 索引/常量/同步护栏 → 复审 Ready Yes；前端规格 PASS；前端质量 Important（超时仅查第一页误清未确认项、空 live region `display:none`）及未提前宣称刷新 → 跨页完整核对/live region 视觉隐藏/分阶段 notice → 第二轮无 Critical/Important、Ready to merge Yes。

### Known limitations

- **未验证**：没有真实钉钉账号发送/订阅/回执验收（批准仅验证到 `sending` 入队与 fake/本地 effects 恢复）；没有真实浏览器/真机面板 E2E；没有真实读屏软件验证（审核页仅 jsdom 组件/查询/静态 CSS）；未在运行中的 DSH 重载本分支 bundle。批准成功只承诺入队，`sent` 才表示通道确认，`unknown` 不自动重发。
- 功能有意收窄：无编辑正文、换目标、重新生成、批量、驳回理由、撤回已入队发送、重发或实时推送（手动刷新+分页）；批准后不重查设置、不撤销已入队发送。
- 历史有界：每线程最多 5 条，仅同 `thread_key` 入站（排除 `deferred/echo`）与 `status='sent'` 且 `sent_at` 非空的出站；旧无 `thread_key` 归属的 Outbound 保持 NULL、不进入历史；历史不可用/目标缺失时禁用批准但保留驳回。
- 极少数损坏/不可解码草稿行的接口映射不一致（既有非阻断 Minor，如不可解码 draft 的 reject 可能 500，正常数据不可达）；正常数据不触发。
- 本版已通过 PR #3 合并到 `main`（merge commit `c05a880`，parents `1d2702b` + `6d972c1`；提交链 `d470747→cab2d86→4286157→b1cd704→6d972c1→c05a880`），已构建/验证（合入前 final-verifier 于 `b1cd704` 独立实跑通过；合并后 lead 在主检出 `main` `c05a880` 实跑 `pnpm check` exit 0，1424 passed + 3 skipped tests，Duration 47.69s，`git status` 干净）；**未打 tag、未发布 npm/GitHub Release**，可在发布流程中按需打 tag/发布（本任务未执行）；真实钉钉发送、真实浏览器/DSH 桌面端 E2E、真实读屏验收仍待后续，仍未验证。

## [0.11.1] - 2026-12-16（已合并 `main` `1d2702b`、annotated tag `v0.11.1`；历史测试/自动化事实保留）

> 状态（事实校正）：修复 v0.11.0 运行反馈的「启用全部会话后，通过主人自己的自聊会话发消息没有回复」。来源分支 `fix/ws22-all-self-chat`（worktree `ws22-self-chat-fix`，基线 `main` `6d7c3f8`，v0.11.0 已合并）。修复提交 `99711b4`；文档/版本提交在其后见 `git log`。该分支**已合并到 `main` `1d2702b`**（merge commit `chore(merge): ws22 all-conversations self-chat fix`，parents `6d7c3f8` + `8d5a32b`），并已有 annotated tag `v0.11.1` 指向 `1d2702b`；未发布 npm/GitHub Release；未改用户运行态 state.db/设置。完成时的“未合并 main、未打 tag”是当时分支状态；下方测试/自动化事实保留为 0.11.1 当时实测。**v0.11.1 修复后的真实账号验证仍未进行**；完整根因/实现/实际门禁输出见 [WS22-fix1 测试报告](docs/test-reports/WS22-fix1.md)。自 0.12.0 起，`review` 草稿由「审核」页处理，本节“未新增 review 草稿发送 UI/API”“`review` 草稿仍没有面板发送入口”等均只描述 0.11.1 及更早版本。

### Fixed

- **全量单聊流误丢主人自聊消息（导致自聊会话没有任何消息/决策入库、无回复）**：`src/channel/normalize.ts` 的 `selfConversation` 例外原先只对显式 `dm` 目标（`target.kind==='dm' && target.id===ownerUserId`）生效，`all` 目标下的全量单聊流（`o2o_all`）不继承，主人自己发出的消息被 `selfById`/`selfByNick` 判 `{skip:'self', detail:'sender-is-owner'}` 丢弃。v0.11.1 改为 `selfAccepted = selfConversation || (isAll && deliveryKind === 'dm')`：**全量单聊流中被本地判定识别为主人的发送者不再判 self，而是作为自聊输入继续**入站/去重/分类/回复/任务/审批（`kind:'dm'`、`targetId:'@all'`、`addressed:true`，按 enabled `all` 或 enabled 显式行的 `replyMode`/`approvalMode` 回复或生成草稿）。助手自己的回复回流（也是主人发送者）仍由分类前的 `isEcho` 判 `deferred / echo`（不调用模型、不重复发送），`compose` 的 echo 检查保留为兜底。**全量群流（`all-group`）不继承**：主人自己的群消息仍 `skip:'self'`；普通显式 `dm`/`group`/`at-me`/`open:` 目标与显式自聊行的旧规则不变。放行只绕过 self 丢弃，不绕过发送者名单/广播/限流/防环/审批。
- **`all` 启用时被禁用的旧显式目标行仍压住 `all`（导致停用旧目标后旧会话被判 `target_disabled` 不处理/不回复）**：`src/brain/policy.ts#findTargetRow` 在全量上下文返回 creator 绑定的显式 `dm` 行、身份匹配的显式 `dm` 行或显式 `group` 行时不看 `enabled`，`all` 无法接管。v0.11.1 增加 `overridesAll(row) = !allActive || row.enabled === true`（`allActive = allRow?.enabled === true`）：**`all` 启用时只有 enabled 的显式行（at-me/group/dm）能覆盖 `all`；disabled 的显式 group/dm 行（含旧线程 `thread.targetId` 绑定的 disabled dm 行）被 `findTargetRow` 忽略，不再返回 `target_disabled`，由 enabled `all` 行接管其 `replyMode`/`approvalMode`/早停判定。** enabled 显式行（含 `replyMode='off'`）仍优先；enabled at-me 覆盖群 @ 保持。**`all` 被禁用或不存在时旧逻辑完全保留**（disabled 显式行仍治理并报 `target_disabled`、`fromAll` fallback、旧三字段 lookup 与普通 at-me 事件路径不变）。`earlyGateForGroup` 判定框架未改，随治理行变化：`all` 启用时 disabled 显式群行不再挡早停（治理行为 enabled `all` 的未 @ 群消息可 `deferred / not_addressed`，仍落库、零分类模型调用）；`all` 未启用时 disabled 群行仍治理且不早停。
- **运行态证据（v0.11.0，lead 只读诊断；不是 v0.11.1 修复后的结果）**：运行实例报告 `0.11.0`；`dws event status` 显示 `o2o_all` consumer `received=2 dropped=0`，state.db 重启后只写入一条 group-all 未 @ 群消息并正确 `deferred / not_addressed`，没有任何 DM 消息或决策。该自聊会话 id `owner-staff-id` 等于 `dws auth status` 的 `user_id`（主人自己的账号），既有线程 `dm:owner-open-id` `targetId=owner-staff-id`；旧显式 dm 行 `{kind:'dm', id:'owner-staff-id', label:'测试主人', replyMode:'auto', approvalMode:'auto-approve', enabled:false}`、at-me/group/其他 dm 都 disabled、all 行 `{kind:'all', id:'@all', label:'all', mentionOnly:true, replyMode:'review', approvalMode:'manual', enabled:true}`。`o2o_all` 事件 sender open id 与 owner staff id 命名空间不同，靠 `ownerNick='测试主人'` 命中 `selfByNick` 被旧 all-dm self 规则丢弃；即使放行，旧 `findTargetRow` 返回 disabled 绑定 dm 行 → `target_disabled`。修复后保持原设置：旧行 disabled 时由 enabled `all` 治理（默认 `review` 草稿不发送；`all` 显式设 `auto` 则自动回复到 `open:<owner open id>`）；若显式测试主人 dm 行保持 enabled（`auto` + `auto-approve`）则仍优先于 `all` 自动回复/审批。

### Changed / Security / Compatibility

- **仅两个生产文件**：`src/channel/normalize.ts`、`src/brain/policy.ts`；无 schema、设置字段、路由、locale、面板 UI、依赖、`engines.dsh`/`dsh.compatibility`/`cordis.patch.yml` 变化（仍 schema v2、设置 64 叶子字段/11 block、管理 API 24 条、面板 8 页签）。版本 patch 只改 `package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 断言三处 `0.11.0 → 0.11.1`。未新增 review 草稿发送 UI/API。
- **运营/安全含义**：`all` 启用期间把某条旧显式行设为 `enabled=false` 不再等于排除该会话（由 enabled `all` 接管；其默认 `review` 草稿/`manual` 仍生效，`all.replyMode='auto'` 才会自动外发）；要停止全量监控请停用/删除 `all`，要对个别会话关闭自动回复/执行可保留该会话一个 enabled 显式行并设 `replyMode='off'` 或合适 `mentionOnly`/`approvalMode`。`all` 禁用/删除时旧规则恢复。SF-1 发送者名单仍只按通道交付的 `senderId` 精确匹配（填通讯录 userId 不命中 open-id-only 发送者），all-dm 自聊输入放行不绕过名单；SF-2 身份命名空间边界仍在：识别主人仍靠 `ownerUserId` 等值或 `ownerNick` 与事件昵称严格相等，若真实 auth 返回 staff id 而事件只有另一 open id 且昵称缺失/不同，则 all-dm 消息不会被过滤而是按普通 DM 进入（all-group 按普通群消息进入）。未验证前不能宣称“全量流保证过滤主人自己的消息”或“all-dm 自聊已真机验证”。dws skill 文档所称上游 self-loop 过滤仍未由本插件真机验证，本地判定保留为第二道。
- **回退**：从 v0.11.1 回退到 v0.11.0 无 schema/数据障碍，但会恢复上述两个缺陷；回退到 ≤0.10.1 前仍必须先停用/移除 `all` 行（旧 strict schema 不识别 `kind='all'`）。v0.11.1 分支未合并 `main`/未打 tag/未发布 npm。

### Verification（自动化、fake `dws`/假通道/假模型与真实 `normalizeEvent`+Runtime/SQLite/effects；非活体验收）

- `pnpm typecheck` 通过（`tsc --noEmit` 无错误）；原 16-spec 聚焦组 **430 passed**（v0.11.0 421+9；另扩展 17 spec 含 brain-classifier/core-engine 447 passed）（`channel-normalize` 41、`brain-policy` 57、`pipeline-all-conversations` 24 等）；`pnpm test` 全量 **75 passed + 1 skipped（76 files）/ 1326 passed + 3 skipped（1329）**（唯一 skipped 仍是既有 `knowledge-live.spec.ts` 3 条；较 v0.11.0 的 1317 passed 净增 9 条：`brain-policy` 53→57、`pipeline-all-conversations` 19→24，`channel-normalize` 仍 41 条但改写 2 条旧断言并扩充矩阵；另改写旧 disabled-group 期望 2 条、pipeline 1 条，理由见报告）。`pnpm build` 成功（CJS client `lib/client.js` 333.09 kB / gzip 69.89 kB，ESM index `lib/index.js` 509.98 kB / gzip 144.67 kB、`lib/index.d.ts` 0.90 kB）；`pnpm pack:check` 通过（16 artifacts / icon 711 bytes，版本断言 `0.11.1`）；`pnpm format:check` 全绿；`pnpm docs:settings` 写入 64 字段且 `git diff --exit-code docs/011-settings-contract.md` 零差异。
- **未验证（必须保留）**：v0.11.1 修复后的真实账号验证尚未进行（由 lead 之后做）：真实 `o2o_all` 自聊事件入库、真实回复发送/送达、真实回帖回流 `deferred/echo`、all-group 主人消息仍 `skip:self`、真实任务/审批/停止/TTL 回放/并发权限/限流/真实字段与名单稳定性等均未在真实账号验证；v0.11.1 未在运行中的 DSH 重载点验（无 UI 改动）。本轮只证明本地合成/fake 与真实普通函数/运行时/SQLite/effects 集成；v0.11.0 运行态诊断只证明旧缺陷事实，不能当作修复后结果。自动化与 fake 证据只证明本地逻辑，不构成活体验收。

## [0.11.0] - 2026-12-16（已合并 main `6d7c3f8`；以下 Added/Changed 等历史条目保留，其中 disabled 显式行优先与全量流不继承自聊放行的旧行为已被 0.11.1 修订）

> **v0.11.0 历史状态**：已合并到 `main`（merge commit `6d7c3f8`，parents `5ad6e66` + `715f006`；未观察到 annotated tag、未发布 npm）。以下“实现候选/未合并”文字是收口当时记录；审核修复提交 `715f006` 后的最终自动化计数为 1317 passed + 3 skipped（75 passed + 1 skipped files）、聚焦 16 spec 421 passed。真实运行证据与修复见 [0.11.1] 与 [WS22-fix1 测试报告](docs/test-reports/WS22-fix1.md)；**本节旧语义（`all` 启用时 disabled 显式行仍覆盖/报 target_disabled；all-dm 自聊输入仍被 `skip:self` 丢弃）已被 0.11.1 替代**。

**新增「全部会话」监控目标（WS22）**。目标页可添加、开启、关闭与删除一个逻辑目标 `kind: 'all'`（固定 id `@all`、`rows` 中至多一条）；启用后不再只监控逐个配置的目标，而是订阅“所有有新增消息的会话”：当前个人授权账号收到的任意群聊与任意单聊都会进入既有入站、`message_id` 去重、分类、回复、任务、审批与工作区流水线。消息仍归一化为具体的 `group`/`dm`（`targetId='@all'` 只作来源标记），工作区仍**按会话**惰性创建：同会话的消息、回复器、任务、HTTP 批准与任务成果共享同一目录，不同会话路径不同。关闭或删除只停止两条订阅，不删除历史消息、会话、任务、审批、草稿、工作区目录或 DSH 注册表。默认沿用目标策略：新行 `replyMode='review'`、`mentionOnly=true`、`approvalMode='manual'`；无启用 `at-me`/显式群行时群 @ 与单聊先生成待人工处理的草稿、任务等人批准；启用的 `at-me` 行覆盖群 @，禁用的不覆盖而回落显式群行 → `all` 行。

> **交付状态**：仅在分支 `feat/ws22-all-conversations`（worktree `dsh-b90ea7bd-a7df`，基线 `main` `5ad6e66` + 设计提交 `ea8e08e`/`88b9162`）完成实现与验证，待 lead 独立测试/审核/合并；**未合并 `main`、未创建/推送 tag、未发布 npm、未创建 GitHub Release**。
>
> **独立审核修复（2026-12-16 第二轮）**：lead 收到 ws22-reviewer 独立审核报告（无 blocker；独立复跑门禁通过）后新增修复提交 `fix(ws22): address independent review findings`（**新 commit，不 amend 既有提交**）：N-3 全量上下文 DM creator 绑定只认 `kind==='dm'` 的行，修复被同 id 的非 dm 行遮蔽；N-4 已有 `all` 行时其它行 kind 下拉的 `all` 选项禁用（现有 `all` 行自身仍可切走，切走/删除后恢复），补全前端单例 guard；SF-1 发送者名单命名空间边界与 SF-2 本地自消息过滤身份前提按 lead 方案**只如实写入文档并加现状回归测试，不改闸门/self 判定语义**；N-1/N-2/N-5 修正设计 §5.3/009 `threadKey` 表述、013 malformed 表述与 README 发现 API 表述。最终计数：**1317 passed + 3 skipped / 76 files（75 passed + 1 skipped）**、聚焦 16 spec **421 passed**（详见 [WS22 测试报告](docs/test-reports/WS22.md) §6）。仍未做任何真实钉钉账号或 DSH 桌面端活体验收。

### Added

- **共享合约**：`src/shared/limits.ts` 的 `TargetKind`/`TARGET_KINDS` 增加 `'all'`，导出 `ALL_TARGET_ID='@all'`、`ALL_CONVERSATION_TITLE='@全部'`；版本号 `0.10.1 → 0.11.0`（`package.json`、`PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处一致，`engines.dsh`/`dsh.compatibility`/依赖/`cordis.patch.yml` 未改）。`src/shared/settings.ts`：`TargetRowSchema` 仅对 `kind='all'` 的行在缺省 `replyMode` 时填 `review`（旧三类行缺省仍 `auto`，显式 `auto/review/off` 保留），校验 `all` 行 id 必须恰为 `@all`；`TargetsSchema.rows` refine 至多一条 `all`。`src/shared/api.ts#routeTargets` 返回四值 `TARGET_KINDS`，`views.targetsView.supportedKinds` 随之四值。
- **通道双流**：`src/channel/targets.ts` 新增冻结的 `ALL_EVENT_KEYS = { group: 'user_im_message_receive_group_all', dm: 'user_im_message_receive_o2o_all' }`（`EVENT_KEYS` 仍恰好三键）、`SubscriptionSpec`/`subscriptionSpecs(target, settings)`（普通目标一条与旧 `consumeSpec` 等价的规格；`all` 两条 `all:@all#group`/`all:@all#dm` 单键规格，argv 为 `event consume <key> --flatten -f ndjson --ttl <h>h [--profile p]`，**不带** `--group/--user/--open-dingtalk-id`，`@all` 不进 argv，TTL 共用 `dws.eventTtlHours`）、`streamTag`、`consumeSpec` 单流兼容包装（对 `all` 抛 `ChannelError('invalid-target')`）；`dedupeTargets` 对启用的 `all` 单例去重。`src/channel/types.ts` 新增内部 `DeliveryKind`/`SubscriptionStream`/`SubscriptionSpec`，`DwsTarget` 持久化字段不变（不把 stream 塞进目标）。
- **通道校验与归一化**：`src/channel/validate.ts` 按 `subscriptionSpecs` 各加 `--dry-run` 执行；普通目标仍一次且错误文案不变；`all` 两条都执行、全部通过才 valid，失败带 `group_all:` / `o2o_all:` 前缀（仍 truncate 240）。`src/channel/normalize.ts` 的 `NormalizeContext.stream?: 'group'|'dm'` 仅由 supervisor 对 `all` 传入；`all` 读取 raw 顶层 `type` 映射全量群/单聊流，缺省回退 `context.stream`，冲突 `malformed/stream-mismatch`、均无 `malformed/unknown-stream`；用具体 `deliveryKind` 推断 `conversationType`、`addressed`、`kind`、`threadKey`（`group:<cid>` / `dm:<sender>`），`targetId` 仍 `@all`，**不把 `all` 行 label 当标题**（仅 raw 标题），自聊例外不扩到 `all`（主人自己账号的群/单聊消息仍按 `self` 过滤）；普通目标不读 raw `type`、旧路径不变。
- **通道 supervisor 与 facade**：`src/channel/supervisor.ts` 按 `spec.key` 为每条物理规格建独立 runtime（各自 `DwsProcess`、ready、`subscribeId`、失败计数/退避、`retryAfterMs`、timer、pending/malformed、sink promise 链），`#launch` 用 `spec.args` 且日志带流名；`stopTarget(idOrKey)` 先精确匹配 runtime key，否则停掉所有 `target.id===id` 的子流（`all` 两个都停）并保留健康记录，`stop()` 收敛全部；`stopTarget('all:@all#dm')` 只停对应子流。`health()` 先按逻辑目标分组：普通单流沿用原 `#healthOf`；`all` 聚合为一条 `{targetId:'@all', kind:'all', label?}`（状态优先级 orphaned → failed → starting → 全部 ready → stopped，`restarts`/`pending`/`malformed` 求和、不暴露代表性 `subscribeId`、`readyAt` 仅在聚合 ready 时取最晚子流、`lastError` 在 failed/orphaned 时以稳定流前缀拼接去重并限制 480 字符），`parseReadyLine` 与 wire 形状未改。`src/app/dingtalk-channel.ts`：`discover` 对 `at-me`/`all` 返回空候选；`validate` 对 `kind='all'` 把 id 规范为 `@all` 后走两条 dry-run。`src/channel/index.ts` 导出新符号。
- **策略/应用层**：`src/brain/types.ts` 的 `BrainMessage`/`GateMessage` 增加可选 `sourceTargetId`、`senderOpenDingTalkId`（只供策略查找，**不进提示词/日志**）；`src/app/thread-state.ts#toBrainMessage` 映射它们（`sourceTargetId` 来自 `InboundMessage.targetId`）。`src/brain/policy.ts` 新增 `targetLookupOf`、扩展 `findTargetRow`（见 Changed）、新增 `earlyGateForGroup`；`approvalModeFor` 继续读同一解析。`src/app/effects-chat.ts` 分类前计算一次 `lookup`，仅当 `earlyGateForGroup(settings, lookup)==='not_addressed'` 时在调用模型前 `defer(not_addressed)`（**零分类模型调用、无任务、无草稿，消息/线程/决策仍落库**），任务捕获的 `approvalModeFor(settings, lookup)` 读同一个对象。`src/app/workspaces.ts#targetThreadKey(all)=undefined`（不预建聚合目录），`targetWorkspace(all)` 仍 `per-conversation`；`src/executor/workspace.ts#conversationWorkspaceTitle` 对 `@全部` 前缀与 `@我` 一样加线程摘要；`src/core/engine.ts#newThread` 对无标题 `targetId='@all'` 群线程回退 `@全部`；`src/app/runtime.ts#taskWorkspace` 对创建行为 `all` 时忽略其 `label`（不是会话名）。
- **目标页（面板）**：`src/client/fields.tsx`：类型下拉 `TARGET_KINDS` 含 `all`；「添加全部会话」按钮（`settings.rows.addAll`，草稿已有 `all` 行时禁用）；把任意行切为 `all` 时自动设 `id='@all'` 并回落 `mentionOnly=true`/`replyMode='review'`/`approvalMode='manual'`（保留描述 label 与 enabled）；从 `all` 切回其它 kind 且 id 仍是 `@all` 时清空 id；`all` 行 ID 输入框只读/禁用并显示 `settings.rows.idHint.all` 提示；`mentionOnly` 对 `group` 与 `all` 可编辑，对 `at-me`/`dm` 禁用，`MENTION_ONLY_HINTS` 增加 `all`。`src/client/pages/targets.tsx#rowsFromValue` 白名单接受 `all`、规范 id 为 `@all`、缺 `replyMode` 时对 `all` 回落 `review`（旧 kind 仍 `auto`）。`locale/{zh,en}.json` 同步新增 `targets.kind.all`、`settings.rows.addAll`、`settings.rows.idHint.all`、`settings.rows.mentionOnly.all` 并更新全部会话相关提示（`threads.kind.all` 故意不存在）。`src/app/http.ts` 的未知 kind 错误文案包含 `all`。

### Changed

- **`findTargetRow` 完整优先级（回复闸门、任务审批、分类前早停共用）**：普通 `at-me` 事件保持旧规则（第一条 at-me 行不论 enabled → `group:<cid>` 显式群行 → 创建线程行）。群消息：① 已 @ 且（`all` 行启用或来源 `@all`）→ 第一条 **`kind='at-me'` 且 `enabled===true`** 的覆盖行；② 否则同会话显式 `group` 行（不论 enabled；禁用则闸门 `target_disabled`）；③ 否则 `fromAll` 或 `all` 行启用 → `all` 行（禁用 → `target_disabled`，被删除 → `target_missing`）；④ 否则旧 `id===targetId` 回退。单聊在全量上下文内：① 线程 `targetId` 绑定的显式 `dm` 行；② 否则按 rows 顺序第一条 `dm` 行，其 id 去掉可选 `open:` 后等于 peer（`threadKey` 去 `dm:`）、`sender.userId` 或 `sender.openDingTalkId`；③ 否则 `all` 行；④ 否则 `target_missing`。**因此启用的 at-me 行覆盖所有来源的群 @；禁用的 at-me 行不覆盖也不产生 `target_disabled`，而是回落显式群行 → `all` 行。**
- **`approvalModeFor` 与早停同源**：已禁用 at-me 行不再被误当治理行；`all` 行默认 `manual`，启用 at-me 覆盖 @ 群消息时回复模式与任务审批一起改用 at-me 行；`earlyGateForGroup` 返回 `not_addressed` 当且仅当 `messageKind==='group' && addressed===false` 且 `findTargetRow` 治理行 `kind='all' && enabled===true` 且 `(governed.mentionOnly || settings.reply.requireMentionInGroups)`。显式群行（含禁用/`off`）、`all` 行禁用或删除、已 @ 消息、单聊与普通 at-me 不早停，仍走原分类/任务捕获/闸门（禁用/`off` 由 `gateReply` 报 `target_disabled`/`target_off`，任务仍可捕获并等待人工批准）；不按 `message.targetId` 判断来源，不检查 `replyMode`/`approvalMode`/发送者名单。
- **旧优先级回归**：无 `all` 行参与时 `findTargetRow`/`gateReply`/`approvalModeFor` 与旧实现逐项一致；`all` 行 `enabled=false` 不会改变显式目标旧路径。`TargetLookup.messageKind` 收窄为 `BrainMessageKind`（`at-me|group|dm`，永不为 `all`）。

### Security

- 全量模式扩大的是“可被看到的会话集合”，不扩大发送/执行权限：本地 self 过滤仍存在且全量流不继承自聊 `dm` 例外、`@所有人` 广播默认丢弃、发送者名单、群 @ 要求、限流、防环、AI 角标、`unknown` 不重发与审批门继续生效；任务新行默认 `manual`。**但不能据此宣称“全量流保证过滤主人自己的消息”或“发送者名单按 userId 在全量流同样生效”，两项都有命名空间前提（见下两条 Known limitations 与 [002 授权](docs/002-authorization.md) §11.5/§11.6）。**
- **发送者名单只按通道交付的 `senderId` 精确匹配（SF-1，已知限制，本 PR 不改匹配）**：`reply.blockedSenders`/`allowedSenders` 去首尾空白后全等比较（不按昵称），比较对象是归一化交付的 `senderId`：事件只有 `sender_open_dingtalk_id` 时它就是该 open id（全量群/单聊 flat 事件即如此，既有 flatten 群/单聊流无 staff id 时亦然）。因此按通讯录 `userId` 填写的条目**不会命中** open-id-only 的全量发送者：`blockedSenders` 不会屏蔽它（不判 `sender_blocked`），`allowedSenders` 仅含通讯录 userId 时则 fail-closed（`sender_not_allowed`，不放行）；只有条目也写成事件交付的 open id 才命中。设置页名单是纯字符串列表（「添加一条」手工输入，面板不做选人解析、不把 userId 转成 open id、无 open-id 发现/映射工具）；要为全量流配置名单需手工填通道交付的 open id，其真实字段稳定性与可用性未活体验证。策略矩阵与 Runtime 流水线回归测试固定了上述四条现状。启用前勿只依赖 `blockedSenders` 屏蔽某个通讯录用户。
- **本地自消息过滤依赖 `ownerUserId` 等值或 `ownerNick` 昵称兜底（SF-2，未活体验证）**：`selfById` 比较 `ownerUserId` 与事件 `senderId`/`sender_open_dingtalk_id`，`selfByNick` 比较 `ownerNick` 与事件 `sender` 昵称（去空白后严格相等）；显式自聊 `dm` 例外只适用于 `target.kind==='dm' && target.id===ownerUserId`，全量流不继承。`ownerUserId` 来自 `probeAuth()` 的 `user_id`/`staff_id`/open id 等别名首个可用值，而全量事件只有 `sender_open_dingtalk_id` 与 `sender` 昵称：若真实 auth 返回 staff id 而事件是另一个 open id，按 id 不命中，仅剩昵称兜底（昵称缺失/不同/改名就不过滤）。dws skill 文档称当前用户自发消息会做 self-loop 过滤，但本插件未真机验证该上游保证，仍保留本地 self 过滤作为第二道。**启用前必须用真实账号核对 auth status 的 userId/user_name 与全量事件 sender_open_dingtalk_id/sender 的对应关系并实测主人自己的消息被过滤；未验证前不要把“全量流保证过滤自己消息”当已证实。** 合成测试只固定：staff owner id + 不同 open id 且无 `ownerNick` 时进入归一化结果；带匹配 `ownerNick` 时 `skip:'self'`；等值 id 仍按 `selfById` 过滤。
- 两条全量订阅 argv 不含目标 id/`@all`/label，只含固定事件键、flatten、ndjson、TTL 与可选 profile；新增策略字段 `sourceTargetId`/`senderOpenDingTalkId` 不进入任何提示词/模板变量/审计/日志（测试断言分类请求不包含它们）；健康 `lastError` 继续脱敏、单行、截断并按流前缀拼接去重（上限 480 字符）。
- 未调用联系人/群搜索去补标题/姓名、未引入内部接口或身份猜测；不把 `all` 行备注当作任何会话名或标题。

### Compatibility / Migration

- **无数据库迁移**：`state.db` schema 仍 **v2**，无新表/新列/新索引；设置仍 **64 叶子字段 / 11 block**（`kind` 增允许值与 `replyMode` 条件缺省，均非新叶子字段），管理 API 仍 **24 条**，面板仍 **8 页签**，`cordis.patch.yml`、依赖、`engines.dsh`、`dsh.compatibility` 未改。旧三类目标行缺省 `replyMode` 仍 `auto`，`SETTINGS_DEFAULTS` 默认快照（`rows: []`）不变。
- **回退注意（重要）**：回退到 v0.10.1 或更早版本前先停用/移除 `all` 行。旧版 strict 目标行 schema 不识别 `kind='all'`：带着 `all` 行回退时旧版读 `settings` 会把整个 `targets` 块回读为默认 `rows=[]` 并记录 warning；未重新保存目标块时库中原始行保留、重新升级到 0.11.0 可恢复；回退期间不要保存目标块。升级本身不需要重新保存既有设置或迁移数据。
- **不做开启时间水位 / 无历史补拉**：关闭只停订阅、不删历史；重新开启走正常订阅，`dws --ttl` 仍取 `dws.eventTtlHours`（默认 24，范围 1–720）。关闭期间到重开前仍在 TTL 窗口内、插件从未记录过的消息，重新开启后可能被补收并受当前策略处理，靠 `message_id` 去重；不新增持久字段或按 `receivedAt > enabledAt` 过滤。首次/重开前先核对 `dryRun`、`replyMode`、`approvalMode` 与测试目标，避免把补收误当实时新消息；要严格“只处理开启之后”需后续独立契约。

### Verification（自动化与 fake `dws`，事实性记录）

- 环境：Windows 开发机，Node `v24.15.0`，pnpm `11.4.0`。基线未改动时 `pnpm test` 为 **74 passed + 1 skipped（75 files）/ 1219 passed + 3 skipped**；WS22 首轮实现后为 1311 passed + 3 skipped（新增 92 条）；**独立审核修复后最终为 75 passed + 1 skipped（76 files）/ 1317 passed + 3 skipped（1320）**（较 v0.10.1 基线共新增 98 条；新文件 `tests/pipeline-all-conversations.spec.ts` 19 条）。`pnpm typecheck` 通过；设计 §11.3 聚焦 16 spec **421 passed**；`pnpm build` 成功（CJS client / ESM index + `.d.ts`）；`pnpm pack:check` **16 artifacts, icon 711 bytes**；`pnpm format:check` 全绿；`pnpm docs:settings` 生成 64 字段后 `git diff --exit-code docs/011-settings-contract.md` 零差异。逐条命令实际输出、按 spec 计数与测试缺口见 [WS22 测试报告](docs/test-reports/WS22.md)。
- **未验证（不得写成已验证）**：① 真实钉钉账号的两条全量流订阅注册、并发订阅的权限/限流、真实群/单聊消息收发、事件真实字段形状、停止、`--ttl` 断线回放与真实发送/任务执行均未活体验证；两个全量事件键只有本机 `dws 1.0.71` 的离线 `event list --category im`（存在、enabled、`rule_type=all`、无 required params）、`event schema --flatten`（字段集相同；顶层 `type` 区分流；无 `sender_staff_id`/`conversationType`/标题）与各自单键 `--dry-run` 证据（[D] 级，见 [009 DWS 协议](docs/009-dws-protocol.md) §2/§3/§4.5/§9 第 19 条），`1.0.66`/`1.0.72` 未核对；② 未在运行中的 DSH 桌面端装载/重载本分支 bundle，也未在真实界面点击新增目标行；③ 自动化证据仅证明 fake `dws` 与本地逻辑。macOS/Linux 仍未验证。

### Known limitations（0.11.0 / WS22）

- **发送者名单的命名空间边界（SF-1）**：名单只按通道交付的 `senderId` 精确匹配（去空白全等）；事件只有 `sender_open_dingtalk_id` 时 `senderId` 就是该 open id。按通讯录 `userId` 填写的条目不会命中这类发送者：`blockedSenders` 不会屏蔽它（不判 `sender_blocked`），`allowedSenders` 仅含通讯录 userId 时 fail-closed（`sender_not_allowed`，不放行）；只有写成事件交付的 open id 的条目才命中。设置页的名单是手工填写的原始字符串列表（「添加一条」，无联系人选择器/无 open-id 映射或发现 UI）；要为全量流配置名单需填该 open id，但其真实字段稳定性与可用性须活体验证。本 PR 未改 `gateReply` 匹配语义，只补测试与文档；未验证前勿只依赖 `blockedSenders` 屏蔽某个通讯录用户。
- **本地自消息过滤的身份前提（SF-2）**：`ownerUserId` 与事件 `senderId`/`sender_open_dingtalk_id` 等值，或 `ownerNick` 与事件 `sender` 昵称严格相等，才会判 `self`；若真实 `auth status` 返回 staff id 而全量事件只有另一个 open id，则 id 不命中、只能靠昵称兜底（昵称缺失/不同/改名就不过滤）。dws skill 文档称上游会做 self-loop 过滤，但本插件未真机验证该保证，仍保留本地过滤作第二道。启用前必须实测真实 auth 字段与全量事件 `sender_open_dingtalk_id`/`sender` 的对应关系并确认主人自己的消息被过滤；未验证前不能宣称“全量流保证过滤主人自己的消息”。
- **显式裸 `userId` dm 行的残余限制**：全量单聊事件只带发送者 open id、无 staff id；若显式覆盖行写裸 `userId` 而该会话首条消息只经全量单聊流先到，无法证明就是那一行，按未配置会话回落 `all` 行默认策略（`review` 草稿）。显式流先到时线程绑定该行仍走它；写 `open:<openDingTalkId>` 可在全量流先到时精确命中。第一版不引入别名映射、不改发现存储、不猜身份。
- **单字段 `replyMode` 默认 `review`**：没有启用 `at-me`/显式群行覆盖时，群 @ 与单聊都生成待人工处理的草稿、不自动发送；需要自动回复请把 `all` 行显式改 `auto` 或保留启用的 `at-me` 行。`review` 草稿仍没有面板发送入口（既有 v1 限制）。
- **早停范围有限**：只对治理行为启用 `all` 的未 @ 群消息省分类模型调用；显式群行（含禁用/`off`）、`all` 行禁用或 `mentionOnly=false` 且全局关闭时未 @ 群消息仍可能进入分类并产生待批准任务（默认 `manual` 不自动执行，但可能消耗模型调用）。
- **健康仅聚合逻辑目标**：`GET channel` 不新增逐流 `subscriptions[]` 字段；`all` 两子流的明细只在 supervisor 日志流名/event key 与 `lastError` 前缀（`group_all:`/`o2o_all:`）可见；不暴露代表性 `subscribeId`。
- **未逐流/逐会话配置**：目标页仍只有全局行；不按全量会话逐个管理、不反查真实姓名/群名/部门、不提供每会话静音/白名单或独立群/单聊回复模式；不做开启时间水位或严格“只处理开启之后”的回放过滤。

## [0.10.1] - 2026-12-15

**修复 Windows 上多行回复被静默截断（WS21）**。普通回复与任务完成回帖原先都把 Markdown 正文作为 `--markdown <正文>` 的一个 argv 参数交给 `dws`；在 Windows 上经 npm 的 `dws.cmd` 批处理包装时，含换行的参数被截到首行，而子进程仍 exit 0 并返回 `delivered` 回执，上层因此误以为完整送达。本版让文本正文改走子进程 stdin：一次性命令接缝 `runWithInput` 把 UTF-8 原文原样写入并关闭 stdin，发送请求 `buildSendRequest` 返回不可拆分的 `{ args, stdin }`，argv 固定为 `… --yes <target> --body-stdin --markdown - [--profile <name>]`，不再承载正文。旧 `buildSendArgs` 与 argv 正文发送立即退役，**没有**单行特例、自动回退或配置开关；文件发送与无正文路径未改。**没有任何 schema、管理 API、设置、locale 或面板变化**：`state.db` schema 仍 **2**、管理 API 仍 **24 条**、设置仍 **64 字段 / 11 block**、面板仍 **8 个页签**、`engines.dsh` 与 `dsh.compatibility` 不变；`npm pack` 仍 **16 个 artifacts**（icon 711 bytes）。全量 **75 files（74 passed + 1 skipped）/ 1219 passed / 3 skipped**（较 v0.10.0 增加 `tests/channel-send-stdin.spec.ts` 的 20 条与既有通道 spec 的 19 条）。**本版 `0.10.1` 已通过 PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）以 merge commit `8ab09072396ac01e18016d820f800ee10c380179`（`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）合并到 `main` 并同步 `origin/main`；**annotated tag `v0.10.1` 已创建并推送 `origin`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800）；未发布 npm、未创建 GitHub Release**。用户于 2026-12-15 人工重启 DSH 后，运行实例经只读 HTTP 核验报告版本 `0.10.1`、健康检查全绿（09:20Z；channel `idle: no enabled targets`；`startedAt` `2026-12-15T09:17:57.002Z` 晚于重建产物 mtime），磁盘/元数据/运行实例三者已对齐。自动化测试、Windows `.cmd` 包装对照与真实 `dws` v1.0.71 `.exe` / v1.0.72 `.cmd` 的非发送 dry-run 已通过；**真实钉钉送达、服务端渲染、真实文件发送、旧版 `dws` 1.0.66 的 stdin 支持与 macOS/Linux 均未验证\*\*。详见 [WS21 设计](docs/pr/WS21-dws-body-stdin.md) 与 [WS21 测试报告](docs/test-reports/WS21.md)。

### Fixed

- **Windows npm shim 截断多行正文且回执成功**：正文不再进入 argv，而是经 stdin 以 UTF-8 原文传输（不 trim、不增删换行）；真实 Windows 批处理包装的自动化对照中，旧式 argv 多行正文只到达首行「第一行中文」且 exit 0 `delivered`，新 stdin 路径发送 >128 KiB 多行中文/CRLF/LF/emoji/前导 `-` 的正文逐字节相等、argv 精确且不含正文。
- **`src/channel/process.ts`**：`runOnce` / `RunOnceOptions` 新增可选 `stdin`；未提供时 `stdio[0]` 仍为 `ignore`，不触碰子进程 stdin。提供时以 pipe 写入并 `end`，沿用既有超时、输出上限、背压与清理语义；超时或结算时销毁输入管道；输入侧错误（如 EPIPE）被吸收，不制造 `sent` 或 `failed`，结果仍由退出码与回执决定。
- **`src/channel/sender.ts`**：`sendDetailed` 优先经 `runWithInput` 发送；runner 缺该方法时在 spawn 前返回 `failed`、不调用 `run`，错误不含正文。回执解析、`unknown` 不重发与 30 s 超时语义保持。

### Changed

- **发送请求构造**：`buildSendArgs` 退役，新 `buildSendRequest(outbound, settings): { args, stdin }`；`src/channel/index.ts` 导出 `buildSendRequest`/`SendRequest`。文件发送（`--msg-type file`、basename + `cwd`）与无正文命令未改。
- **`src/channel/types.ts`**：`CommandRunner` 新增可选 `runWithInput?(args, { stdin, timeoutMs?, cwd? })`；抽出 `CommandRunOptions` / `CommandRunWithInputOptions`。`createRunner` 始终实现 `runWithInput`，旧式仅实现 `run` 的测试替身保持合法但无法发送正文。
- **测试**：新增 `tests/channel-send-stdin.spec.ts`（20 条）；扩充 `tests/channel-process.spec.ts`、`tests/channel-send.spec.ts`、`tests/channel-confirm.spec.ts`、`tests/channel-facade.spec.ts` 与 `tests/fixtures/fake-dws.mjs`。
- **版本**：`0.10.0` → `0.10.1`（`package.json`、`PLUGIN_VERSION`、`check-pack` 三处一致）。根 `package.json` 仅 `version` 字段变化，依赖、`engines` 与 `dsh.compatibility` 均未改。

### Security

- **命令行暴露面收窄**：文本正文（可能含私密对话内容）不再出现在进程 argv 或 Windows `.cmd` 的批处理展开中，改经 stdin 管道传递；错误信息不包含正文；生产日志/错误不记录正文（测试 fake 的临时 ledger 仅为断言临时保存正文，并在用例后清理）。
- **失败关闭而非静默回退**：缺少 stdin 能力的 runner 不会把正文退回 argv，也不会尝试发送；`unknown` 仍为终态、不重发、不替换幂等键。固定 `--ai-tag`、幂等键与 `--yes` 语义不变。

### Compatibility / Migration

- **无迁移**：`SCHEMA_VERSION` 仍为 2，无新表/列/索引或设置字段，不需要重新保存设置或重放消息；管理 API 仍 24 条，面板/README 的设置说明无需变化，前端由字段注册表驱动、无 UI 或 locale 差异。`docs/011-settings-contract.md` 仅由 `pnpm docs:settings` 重新生成，零 diff。
- **升级**：无安装方式变化；`pnpm install --frozen-lockfile && pnpm build` 后让宿主重新求值/重载 bundle。`engines.dsh` 仍为 `^0.2.1-rc.5 || ^0.3.0-rc.1`，兼容的宿主版本与 v0.10.0 相同。
- **`dws` 版本证据**：真实 v1.0.71 `.exe` 与 v1.0.72 npm shim 的 help 提供 `--body-stdin` + `--markdown -`（help 称 stdin 正文最多 256 KiB），并经生产 stdin 接缝完成非发送 `--dry-run`（`executed:false`，计划中的正文与 stdin 逐字节相等）；**旧版 v1.0.66 是否支持 `--body-stdin` 未知**，其它版本未验证。真实 dry-run 使用默认配置、不带 `--profile`，profile+stdin 仅 fake 覆盖。
- **回退**：代码与数据可回到 v0.10.0；但回退会重新暴露 Windows shim 截断多行正文且回执成功的缺陷，回退期间应避免经 `.cmd` 发送多行正文。

### Known limitations

- **未真实送达/渲染**：没有获得授权的真实会话发送；真实钉钉是否完整接收并正确渲染长正文、服务端上限与拒绝行为未验证。测试用 >128 KiB 且 <256 KiB 正文；通用 process 测试约 650 KiB 只验证流语义，不冒充实 `dws` 容量承诺。
- **未验证旧版与其它平台**：`dws` v1.0.66 的 stdin 支持未知；v1.0.71/v1.0.72 仅真实 help + dry-run；macOS/Linux 未运行。真实 profile 组合只在 fake 中覆盖。
- **文件发送未改也未重新验证**：WS19 的真实文件发送仍未验证；本版无订阅、任务执行或 UI 行为变更。
- **发布状态**：`0.10.1` 已通过 PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）以 merge commit `8ab09072396ac01e18016d820f800ee10c380179`（`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）合并到 `main` 并同步 `origin/main`；**annotated tag `v0.10.1` 已创建并推送 `origin`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800）；未发布 npm、未创建 GitHub Release**。后续文档/坐标回填提交在 tag 之后，见 git log/PR；tag 保持固定。合并前提交后最终独立复核（`a3a8f63`）通过：`pnpm check` 25.14s / 75 files（74 passed + 1 skipped）/ 1219 passed + 3 skipped，聚焦 7 files / 108 passed（6.19s），`format:check`、`pack:check`、`docs/011` 零 diff、工作树干净；合入后主检出已由 `main-rebuilder` 独立重建/验证（`pnpm check` 25.34s / 1219 passed + 3 skipped、`pack:check` 16 artifacts / icon 711 bytes / `0.10.1`、`docs/011` 零 diff、重建产物静态核验通过；官方 `pnpm format:check` 因被忽略的嵌套 worktree 副本 exit 1，如实记录）。用户已于 2026-12-15 人工重启 DSH，重启后 09:20Z 只读 HTTP 核验运行实例报告 `0.10.1`、健康检查全绿（channel `idle: no enabled targets`；`startedAt` `2026-12-15T09:17:57.002Z` 晚于重建产物 mtime），磁盘/元数据/运行实例三者已对齐。真实钉钉多行送达/服务端渲染与真实文件发送仍未验证，未真实发送/订阅；见 [WS21 测试报告](docs/test-reports/WS21.md) §4.6。

## [0.10.0] - 2026-12-14

**兼容 DSH `0.3.0-rc.1`（WS20）**。0.9.0 在 0.3.0 上装不上的原因是 `engines.dsh` 只有 `^0.2.1-rc.5`：宿主的 `plugin-compatibility` 判 `incompatible-version` 并停用整个 bundle。本版把声明改为 `^0.2.1-rc.5 || ^0.3.0-rc.1`，并在 `dsh.compatibility.dshReleases` 里同时标记两个版本。除此之外只有两处**宿主契约**适配：`0.3.0` 的 `webServer.register` 把 `auth` 默认值改为 `'required'`，`/whale-chan` 路由现在由导出的 `managementRoute()` 显式声明 `auth: 'anonymous'`（三层准入与 v0.9.0 完全一致：宿主 Host/Origin 信任栅栏 → policy 只跳过凭据认证 → 插件 `x-whale-chan-request: 1` 守卫）；客户端槽位类型增强的说明符改到 `@deepseek-ai/dsh-client-ui-slots/client`（只在类型检查层生效）。**没有任何行为、设置、API 或 schema 变化**：管理 API 仍 **24 条**，设置仍 **64 字段 / 11 block**，`state.db` schema 仍 **2**、无迁移，面板仍 **8 个页签**，`cordis.patch.yml` 未改；`npm pack` 仍 **16 个 artifacts**（icon 711 bytes）。全量 **74 files（73 passed + 1 skipped）/ 1180 passed / 3 skipped**（较 v0.9.0 的 73 files / 1178 passed 增加 `tests/host-route.spec.ts` 的 2 例）。**已在 DSH `0.3.0-rc.1` 真机完成装载、启用、8 页签渲染与四条只读路由 200 的验证（2026-12-14，Windows）；真实钉钉订阅/收发/任务执行未验证，`0.2.1-rc.5` 本轮未重跑。**

### Added

- **`managementRoute(handler)`**（`src/app/http.ts`）：管理前缀路由的唯一构造入口，返回 `{ kind: 'prefix', path: '/whale-chan', auth: 'anonymous', handler }`；`registerHttp` 改用它。`path` 仍是 0.2.1 的挂载点（绝对 pathname、无尾斜杠），子路径匹配仍在 handler 内部。
- **`tests/host-route.spec.ts`**（2 例）：用记录型 fake `webServer` 捕获挂载的 route 并直接调用 handler，钉住 `kind`/`path`/`auth === 'anonymous'`/handler 是函数，以及“缺 `x-whale-chan-request` 头 → 403 `forbidden`”。不开 socket、不构造 `Runtime`。
- **`dsh.compatibility.dshReleases["0.3.0-rc.1"] = "compatible"`**：与既有的 `0.2.1-rc.5` 并列。注意 DSH 0.3.0 的 `DshManifest` 已不读这个 map，**真正的门禁只有 `engines.dsh`**；它保留为本项目自有的人类可读声明，并由 `scripts/check-pack.mjs` 逐条断言。

### Changed

- **`engines.dsh`**：`^0.2.1-rc.5` → `^0.2.1-rc.5 || ^0.3.0-rc.1`。用双区间而不是 `>=`，只声明实际验证过的两个 rc。
- **依赖**：devDeps 的 `@deepseek-ai/dsh-*` 全部对齐 `0.3.0-rc.1`，`@deepseek-ai/cordis` `4.0.5` → **`4.2.0`**，`@deepseek-ai/schemastery` `3.18.5` → **`3.20.0`**，`react`/`react-dom` `18.3.1` → **`19.3.1`**，`@types/react` → `19.3.3`、`@types/react-dom` → `19.3.0`；peerDependencies 里每条 `@deepseek-ai/dsh-*` 改为 `^0.2.1-rc.5 || ^0.3.0-rc.1`，`cordis ^4.0.5`、`schemastery ^3.18.5`。运行时依赖（`cross-spawn`、`proper-lockfile`、`zod`）未变。
- **`src/client/locale.ts`**：`declare module` 目标从 `@deepseek-ai/dsh-client-ui-slots` 改为 `@deepseek-ai/dsh-client-ui-slots/client`（0.3.0 把槽位类型增强合并到子路径）。槽位名、`MainPanelId`、`SidebarPanelIconOwnerProps`、`sessions`/`uiWorkspace`、locale 命名空间与 `tsdown` 的 external 清单（`react` / `react-dom` / `react/jsx-runtime`）都没变；React 19 由宿主的 `dsh-client-ui-react` 提供，不打包进 `lib/client.js`。
- **`scripts/check-pack.mjs`**：版本断言 → `0.10.0`；`engines.dsh` 断言改为双区间；`dsh.compatibility` 从“只校验 `0.2.1-rc.5`”改为**逐条**校验两个宿主版本。
- **`tests/contract.spec.ts`**：manifest 断言同步为双区间与两条 `compatibility`，并新增“范围必须同时含 `0.2.1-rc.5` 与 `0.3.0-rc.1`”的断言（用例数不变，仍 14 条）。
- **版本**：`0.9.0` → `0.10.0`（`package.json`、`PLUGIN_VERSION`、`check-pack` 三处一致）。

### Fixed

- **DSH `0.3.0-rc.1` 上装载被拒**：`incompatible-version` 不再出现；`plugin_manager set_bundle(enabled=true)` 返回 `application: applied`，侧栏与面板恢复。
- **0.3.0 上的管理路由策略缺失**：`/whale-chan` 现在显式声明 `auth: 'anonymous'`，不再依赖宿主的 `auth` 默认值。0.2.1 的 `register` 会忽略这个键，因此对旧宿主是惰性数据。
- **0.3.0 类型下的客户端门禁**：槽位增强说明符迁移后 `pnpm typecheck` 0 错误；不修则该类型增强不生效、无法在 0.3.0 类型下通过门禁（运行时 bundle 不受影响）。

### Security

- **不是新增匿名暴露面**：`anonymous` 只表示**跳过宿主的凭据认证**。0.3.0 仍在 policy 之前执行 `webserver/authorize` 的 Host/Origin 信任栅栏，插件自己的 `x-whale-chan-request: 1` 守卫仍在 handler 内、在任何路由匹配与读取请求体之前执行；服务不发 CORS 头、不处理 preflight。可达集合与 v0.9.0 相同。
- **不是降低安全性**：显式声明让行为可断言（`tests/host-route.spec.ts`），而不是打开口子；漏声明反而会让路由进入宿主凭据认证链、行为不再等同于 0.2.1（是否被放行取决于 `dsh-client-connection` 的认证实现，本轮未做对照实验）。
- **数据面未变**：没有新路由（24 条）、没有新设置字段（64 / 11）、没有 schema 变更（2）；`dsh.compatibility` 从“宿主判据”变成“自有声明 + 门禁断言”，不影响任何运行时控制。

### Migration

- **无 schema / 表 / 路由 / 设置变化**：`SCHEMA_VERSION` 仍为 2，没有新表、新列、新索引、新路由或新设置字段。设置、任务、审批、审计、投递记录与工作区都能被 0.9.0 打开，**不需要重新保存设置**，也没有数据重放。
- **升级顺序（重要）**：v0.9.0 在 `0.3.0-rc.1` 上会被拒绝装载，所以**先升插件到 0.10.0、再升 DSH** 可以无停用窗口；反过来升级会有一段“bundle 被 `incompatible-version` 停用”的窗口。
- **生效方式**：`pnpm install --frozen-lockfile && pnpm build` 之后让宿主重新求值 bundle。`0.3.0-rc.1` 实测 `set_bundle(enabled=true)` → `applied`，无需重启；直接替换 profile 里 `lib/` 产物时仍应停用→启用一次。
- **回退（重要）**：回到 v0.9.0 **在 `0.3.0-rc.1` 上会被重新拒绝装载**，必须同时把 DSH 降回 `0.2.1-rc.5`。若宿主仍是 `0.2.1-rc.5`，直接换回 0.9.0 即可，数据无影响。
- **`0.2.2`–`0.2.9` 与其它 `0.3.x`**：前者的版本号机械上落在 `^0.2.1-rc.5` 区间内，但**从未验证**；后者只验证了 `0.3.0-rc.1`。不要据此声明兼容。

### Known limitations

- **只验证了一个新宿主版本**（`0.3.0-rc.1`，2026-12-14，Windows）；`0.4.x` 及以后、其它 `0.2.x`/`0.3.x`、macOS/Linux 都未验证。
- **真实钉钉链路未在 0.3.0 上验证**：订阅、收发、分类、回复、任务批准/执行与文件投递都没有在真实账号上跑过；本轮只观察了插件管理器、面板渲染与四条只读 GET。
- **`0.2.1-rc.5` 未在本轮重跑**：双区间里的旧宿主结论沿用 v0.9.0 及更早的历史证据，不是本轮新证据。
- **`dsh.compatibility` 不再是宿主判据**：它只是仓库声明 + `check-pack` 断言；真正决定能否装载的是 `engines.dsh`。
- **`anonymous` 依赖宿主 policy 语义**：若未来宿主改变该值的行为或去掉 Host/Origin 栅栏，必须重新评审这条声明；测试只能证明“我们提交了什么”。
- **依赖升级的回归面**：React 18 → 19、cordis 4.0.5 → 4.2.0、schemastery 3.18.5 → 3.20.0 的差异由全量门禁与组件测试覆盖，但没有逐项比对上游 changelog。
- **门禁运行期的环境竞争**：最终干净全量复跑（11:02:06）**exit 0**：74 files / 1180 passed / 3 skipped；并行负载下仍出现过 3 条 `channel-*` 用例 5000 ms 超时（单独复跑 29 passed）与一次 vitest runner 级异常（68/74 执行后重跑通过），最终复跑本身也带一条 `channel-ttl` 的 worker 回收告警（用例已通过）。见 [WS20 报告](docs/test-reports/WS20.md) §6/§10。

## [0.9.0] - 2026-12-03

**新增“任务成果外发”**（WS19）。任务说明明确要求把成果交给某个人或某个群时，worker 在最终汇报末尾追加一份 `whale-delivery` fenced JSON 清单（收件人 + 任务工作区内的相对路径文件）；任务成功后，`deliver` effect 校验每个文件（真实路径必须在任务工作区内、普通文件、数量与单字节上限内），解析收件人（显式 id 优先，名字只在**唯一精确匹配**时使用），再经 `dws chat +messages-send --msg-type file` 一个文件一条消息地发送。任务批准即视为对清单的授权；**没有清单的任务零动作**，任务详情也不会多出投递区块。投递失败、未确认、文件缺失/越界都可见，但**不改变任务状态**；`unknown` 永不重发。新增设置 block `delivery`（4 个字段：`enabled` 默认 `true`、`maxRecipients` 默认 5、`maxFiles` 默认 5、`maxFileBytes` 默认 20 MiB），设置 60/10 → **64 / 11**；管理 API 仍 **24 条**（不新增路由，`GET tasks/:id` 增加只读 `delivery` 字段），schema 仍 **2**、无迁移；locale 中英各 649 → **705** 个顶层 key（按「`meta` 除外」口径 648 → 704，新增 56 个）；`npm pack` 仍 **16 个 artifacts**，icon 711 bytes。全量 **73 files（72 passed + 1 skipped）/ 1178 passed / 3 skipped**（v0.8.0 为 70 files / 1048 passed，本版 +3 files / +130 passed）。**本版没有真机验收：文件发送只经 fake `dws` 夹具与单元/集成测试，真实 `dws` 文件发送与真实账号收件均未验证。**

### Added

- **`delivery` 设置块**（`src/shared/settings.ts`、`src/shared/fields.ts`、locale）：`enabled`（默认 `true`）、`maxRecipients`（1–10，默认 5）、`maxFiles`（1–10，默认 5）与 `maxFileBytes`（1 MiB–100 MiB，默认 `20_971_520`）。块级 strict；旧数据库没有该行时用默认值解析，不需要迁移。默认开启只表示“允许投递”，不表示每个任务都会发送。
- **`src/shared/delivery.ts`**：清单解析器（无 Node / 无 Zod，浏览器与执行器共用同一套规则）。按 CommonMark 的围栏规则扫描：0–3 空格缩进、≥3 个反引号或波浪号、语言标记大小写不敏感地等于 `whale-delivery`；嵌套在其它 fenced block 里的清单只是示例，普通代码块原样保留。只剥离清单块，汇报其余部分逐字节保留（含 CRLF）。稳定错误码：`delivery_multiple`、`delivery_unterminated`、`delivery_invalid_json`、`delivery_invalid_shape`、`delivery_too_many_recipients`、`delivery_too_many_files`、`delivery_unsafe_path`。解析失败是数据而不是异常：任务仍成功，只是投递被跳过。
- **worker 提示词新增「成果投递」段**（`src/executor/task.ts`）：只在任务说明要求外发时写清单，放在最终汇报最后、只写一次；标明 `recipients` 的 `kind` 只能是 `user`/`group`、文件必须是工作区内相对路径、不得写绝对路径或内部实现；不需要外发时明确要求“不要写这个代码块”。
- **`ExecutorResult.delivery` / `deliveryError`**（`src/executor/types.ts`、`src/executor/task.ts`）：执行器只解析并携带清单，不发送；`summary` 永远是剥离清单后的文本，所以群回复不会泄漏 JSON。只有 `succeeded` 才带清单或拒绝原因。
- **`buildFileSendArgs` / `sendFileDetailed` / `sendFile`**（`src/channel/file-send.ts`）：`+messages-send --msg-type file --file <basename>`；`--file` 只传 basename，命令的工作目录设为文件所在目录，绝对路径不出现在命令行；不发送 `--wait-delivery`（dws 只对文本/引用回复承诺该回执）；单文件超时 `FILE_SEND_TIMEOUT_MS = 180_000`。
- **`deliver` effect**（`src/app/effects-delivery.ts`）：任务成功且没有完成摘要时执行；先校验**全部**文件再上传（一个坏路径整次拒绝，避免部分发送）；收件人解析到具体地址后按地址去重；每个 (收件人, 文件) 槽位在上传前写 `sending`，再用通道回执改写；已存在的槽位（包括崩溃留下的 `sending`）永不重试，汇总为 `unknown`。通道尚未就绪时抛 `Later(30 s)` 保持 `waiting`；单项失败不抛出，只有存储层失败交给队列重试。审计事件：`delivery.sent` / `delivery.skipped` / `delivery.unknown` / `delivery.failed` / `delivery.completed`。
- **`DeliveryStore`（KV）**（`src/app/delivery-store.ts`）：`delivery.item:<taskId>:<assignmentId>:<recipientIndex>:<fileIndex>` 记录单个文件投递，`delivery.task:<taskId>` 记录整次摘要；摘要存在即让重复 `deliver` 成为 no-op。没有新表、没有 schema 变更；只存工作区相对文件名，绝不存绝对路径。
- **`TaskDetail.delivery` 与任务详情投递区块**（`src/shared/models.ts`、`src/app/views.ts`、`src/client/pages/tasks.tsx`）：`GET tasks/:id` 新增只读 `delivery`（`null` 表示没有记录）；面板显示整体状态（已完成/已跳过/失败）、五类计数、收件人、文件与逐项结果/错误。损坏或形状不对的 KV 行降级为 `delivery: null`，不让详情 500。
- **`Later(delayMs)` 与启动时的 stale `running` 回收**（`src/app/effects.ts`）：`Later` 可带自定义延迟（投递在通道未就绪时等 30 秒）；实例第一次 `start()` 把上个进程遗留的 `running` 行改回 `waiting` 并记一次失败尝试，崩溃后的投递因此能继续，同时崩溃循环仍会达到上限变 `dead`。
- **i18n**：中英各新增 56 个 key（`settings.block.delivery.label`、4 个字段的 label/hint、任务详情投递区块的标题/状态/计数/表头/逐项状态与 19 个稳定原因文案等）。

### Changed

- **任务成功后的发送链路**：`onFinished` → `assignmentEnded`（写任务结果）→ 解析清单 → enqueue `deliver`。任务结果回帖（`finish` → `send`）与成果投递（`deliver` → `sendFile`）互相独立：回帖失败不影响投递，投递失败也不改变回帖与任务状态。成功摘要中的清单块由执行器剥离，回帖文本不再可能带 JSON。
- **effect 队列的启动语义**：第一次 `start()` 增加 stale `running` 回收（每个崩溃消耗一次 attempts），并支持 `Later` 的自定义延迟；既有 `Later()` 调用仍按 1 秒处理。
- **`FILE_SEND_TIMEOUT_MS` 180 秒**：文件先上传后发消息，20–100 MiB 的文件可能比文本发送慢得多；超时按 `unknown` 处理，绝不重发。
- **channel 的 dryRun 语义覆盖文件发送**：`advanced.dryRun=true` 时 `sendFile` 不 spawn `dws`、返回 `skipped`；投递摘要因此可能是 `skipped`，这不是失败，也不会被自动重试。
- **设置页**：`FORM_BLOCKS` 从 7 个 block 增加到 8 个（新增「任务成果投递」），仍是注册表驱动的同一张表单；设置页与 `docs/011` 的字段数从 60 增至 64、block 从 10 增至 11。

### Security

- **批准即授权**：任务批准同时授权清单里的收件人与文件，不再二次确认；清单由 worker 根据任务原文生成，主人在批准时应核对任务说明。投递不绕过批准门、不扩大工作区、不读取工作区外的文件。
- **文件限制在任务工作区内**：每个路径先 `resolve`，再对**真实路径**（`realpath`）判断是否严格位于工作区之下，符号链接不能把文件带出工作区；必须是普通文件；数量受 `maxFiles`、单文件受 `maxFileBytes` 约束；任一项不满足整次拒绝，不做部分发送。
- **唯一名字解析**：显式 `userId`/`openDingTalkId`/`conversationId` 优先；只给名字时，只有 `discover` 返回**恰好一个**精确匹配（大小写不敏感）才发送，否则该收件人记为 `recipient_not_found` / `recipient_ambiguous` / `recipient_unresolved`，绝不猜测。解析后的地址还会再去重一次，避免同一个人换一种写法收两份。
- **`unknown` 不重发**：回执无法证明送达（超时、无回执、重复幂等键）一律记为 `unknown`，永不重发；`failed`/`gone` 也不自动重试。崩溃留下的 `sending` 槽位按 `unknown` 汇总，宁可报告“不确定”也不重复上传。
- **审计不含绝对路径**：投递记录与审计只含收件人标签、工作区相对文件名与稳定原因码；通道错误里若意外带出本机路径，写入前会被替换为 `[path]`。
- **LLM 清单误报风险**：清单是模型输出，可能写错收件人或文件名。防护是“批准即授权 + 只发工作区内已存在的文件 + 名字必须唯一 + 失败可见”，但**不能证明清单与主人意图完全一致**；批准前应确认任务说明里写清了收件人与成果。

### Migration

- **无 schema / 表 / 路由变化**：`SCHEMA_VERSION` 仍为 2，没有新表、新列、新索引；管理 API 仍 24 条，`GET tasks/:id` 只是多了一个响应字段。`delivery` 的 KV 记录按需写入，旧库不需要修复或重放。
- **旧库缺 `delivery` 行**：读取时使用块默认值（`enabled=true`、5 / 5 / 20 MiB），因此升级后**不需要重新保存设置**；没有清单的历史任务不会被补投，也不会因为默认开启而突然发送任何东西。
- **旧客户端**：v0.8.0 的面板不认 `delivery` 设置块，也不显示任务详情的投递区块；它保存设置时只提交自己认识的 block，不会清掉 `delivery` 行。旧宿主省略 `delivery` 字段时，新面板按“无记录”处理。
- **回退到 v0.8.0（重要）**：0.8.0 的执行器**不会剥离清单块**，worker 写出的 `whale-delivery` JSON 会留在 `summary` 里并可能进入群回复；0.8.0 也没有 `deliver` handler，已排队的投递会停在 `waiting`，重新升级后按摘要与槽位幂等继续（已发送的不会重发）。`delivery` 设置行对 0.8.0 是未知 block，会被忽略并记 warning，但行保留、重新升级后恢复；回退期间不要重新保存设置。已经在 v0.9.0 发出的文件不会撤回。
- **更早版本**：同样能打开同一个库（schema 仍 2），行为差异同上；知识库（0.7.0）与审批模式（0.8.0）的回退说明仍适用。

### Known limitations

- **崩溃窗口（H2）**：`assignmentEnded` 提交后、`deliver` 入队前进程崩溃，清单会丢失——没有任何东西会重新读取执行器结果。修复需要把 outbox 行写进结束事务，本版未做。
- **通道未就绪时的等待没有上限**：投递以 30 秒间隔抛 `Later` 等待通道，队列没有“等待超时”，因此通道长期缺席时该行会一直 `waiting`（可在 health 的 pending 计数里看到）。
- **单文件最坏时延 180 秒**：多个收件人 × 多个文件串行上传，最坏情况是 `收件人数 × 文件数 × 180 s`；没有并行上传。
- **`sending` 无法证明**：上传前写 `sending`，崩溃后该槽位只能汇总为 `unknown`；无法判断文件是否已经到达钉钉。
- **名字只做精确匹配**：昵称变体、同名联系人与群名大小写差异都不会被模糊处理；`discover` 的候选质量决定成功率。
- **投递记录没有 TTL**：KV 行随任务永久保留，不自动清理；长期运行会缓慢增长。
- **没有真实 `dws` 文件发送验收**：`--msg-type file` 的命令形状来自 help 与既有发送契约，回执分类沿用文本发送规则；真实账号的文件上传、大小限制与回执字段都未验证。
- **队列回收消耗 attempts**：一次崩溃算一次失败尝试；`deliver` 的 `maxAttempts` 是 2，反复崩溃可能让该行提前变 `dead`（错误留在 effect 行里）。
- **没有文件删除与重试入口**：投递失败后不能在面板重发；需要时只能重新发起任务。任务详情也不提供逐文件重试。
- **`deliver` 变 `dead` / 存储损坏时不可区分**：effect 连续崩溃或队列行损坏而变 `dead` 时不写摘要与审计，任务详情显示 `delivery:null`（与“没有清单”一样）；只能从 health 的 dead 计数发现。
- **摘要只按本次解析到的槽位汇总**：崩溃恢复后若收件人解析结果变化，已 `sent` 的旧槽位可能不出现在 items/counts——不会虚假 `done`，但对账会缺项。
- **dryRun 的 `skipped` 是终态**：摘要写出后关闭演练，同一任务不会补发；真实投递必须重新发起任务。
- **`--file` 的 cwd 假设未真机验证**：当前依赖 `dws` 严格按子进程 `cwd` 解析相对文件名；若真实行为不同，文件会找不到或发错。
- **`auto-approve` 目标没有人工核对清单的环节**：自动批准与清单授权同时发生，没人再看任务说明里的收件人与成果；只应用于低风险、专用工作区。

## [0.8.0] - 2026-12-03

**新增“目标级审批模式”，并放开“自聊单”这条通道例外**（WS18）。目标行新增 `approvalMode`（`manual` / `auto-approve` / `auto-reject`，默认 `manual`）：`auto-approve` 在任务捕获后立即按主人的选择批准并派工，`auto-reject` 在捕获后立即拒绝；自动决定记录为 `decidedBy = 'approval-mode'`，审计 actor 仍显示 `owner`，机器可读信号是 `approvals.decided_by`。通道侧只对“`dm` 目标、且目标 id 等于主人自己的 userId”放行主人自己账号发出的事件（自聊单），群、@我、其它单聊与 `open:` 形式仍走 self 过滤；回复链在分类前新增回声短路，助手自己的回复回到自聊单时记为 `defer(reason=echo)`，每个回合一次回声事件、零分类调用。管理 API 仍 **24 条**，设置仍 **60 字段 / 10 block**（`approvalMode` 是 `targets.rows` 的行内字段，不计入叶子字段），schema 仍 **2**、无迁移；locale 中英各 643 → **649** 个顶层 key（新增 6 个审批模式文案）；`npm pack` 仍 **16 个 artifacts**。全量 **70 files（69 passed + 1 skipped）/ 1048 passed / 3 skipped**（v0.7.0 为 1021 passed，本版 +27）。**本版没有真机验收，也没有在运行中的 DSH 桌面端重载插件做活体验收。**

### Added

- **`ApprovalMode` 与 `APPROVAL_MODES`**（`src/shared/limits.ts`）：`manual` / `auto-approve` / `auto-reject` 三个值，与 `TargetKind`、`ReplyMode` 放在同一处共享常量里；类型只描述“任务捕获后怎么裁决”，不参与回复策略。
- **目标行字段 `targets.rows[].approvalMode`**（`src/shared/settings.ts`）：`z.enum(APPROVAL_MODES).default('manual')`，行对象仍是 strict；旧数据库里没有该字段的目标行**按 `manual` 解析**，因此升级本身不会让任何任务被自动决定。
- **线协议字段**（`src/shared/models.ts`、`src/app/views.ts`）：`Target.approvalMode` 是可选字段，`GET targets` 为每一行投影当前值；旧宿主不发该字段时面板按 `manual` 读取。管理 API 没有新增路由。
- **`findTargetRow` / `approvalModeFor`**（`src/brain/policy.ts`）：把原先私有的目标行解析顺序导出为纯函数（at-me 行 → `group:<cid>` 行 → 创建线程的行），并新增“这一行决定任务怎么裁决”的解析入口；没有匹配行时回退 `manual`。回复闸门与任务裁决因此共用同一套优先级。
- **`decide` 效果**（`src/app/effects-task.ts`）：新的持久 effect，payload 为 `{taskId, approvalMode}`。只处理 `awaiting-approval` 任务；`auto-approve` 调 `engine.approveTask({ by: 'approval-mode' })` 后 enqueue 与 HTTP 批准路由相同的 `launch`（同一 `assignmentId` 与工作区），`auto-reject` 调 `engine.rejectTask({ by: 'approval-mode' })`。
- **`ApprovalActor`**（`src/core/model.ts`、`src/core/engine.ts`）：`'owner' | 'approval-mode'`；`Approval.decidedBy` 与 `approveTask` / `rejectTask` 的 `by` 使用它。HTTP 批准路由仍固定传 `owner`，所以既有行为不变。
- **面板「审批模式」列**（`src/client/fields.tsx`、`src/client/pages/targets.tsx`）：目标行编辑器新增下拉（人工审批 / 自动批准 / 自动拒绝）与按模式的警示文案；`toRows` 把缺失字段读成 `manual`，`rowsFromValue` 只白名单三个值，新发现的行与「添加」的行都从 `manual` 起步，保存时每行都显式携带该字段。

### Changed

- **通道 self 过滤新增自聊单例外**（`src/channel/normalize.ts`）：只有当目标 `kind === 'dm'`、目标 id 去空白后等于 `ownerUserId`、且 owner id 非空时，主人在自己账号下发的事件才不被判 `self`。`group`、`at-me`、其它 `dm` 以及 `open:<openDingtalkId>` 形态的自聊目标仍会被过滤——通道拿不到主人的 open id，无法证明那是自己。
- **分类前回声短路**（`src/app/effects-chat.ts`）：`classify` 在花模型调用之前先用 `isEcho` 比对最近出站文本，命中即 `defer(decisionId, 'echo')`。自聊单里助手自己的回复会作为入站事件回来，这一步让每个回合只留下一条回声事件、零分类调用，也不会被误判为任务；`compose` 保留原有的 echo 检查作为其它线程的兜底。
- **任务裁决从“只有人”变成“人或有意的自动模式”**：`classify` 在创建任务后按捕获时的目标解析 `approvalMode`，非 `manual` 时 enqueue `decide`。模式随 effect payload 固化，之后改设置不回溯；重试同一 effect 也按捕获时的意图裁决。人已经决定过的任务（不再是 `awaiting-approval`）被静默跳过，不产生第二条通知；过期等 `UserError` 变成一条 `task_decision_refused` 通知（`reason` 为稳定错误码，如 `approvalExpired`），不重试。
- **面板保存语义**：保存的目标块中每一行都带 `approvalMode`（strict schema 要求），未知值在读取草稿时被收敛为 `manual` 后回写；老宿主省略该字段时面板显示并保存 `manual`，不会因为升级后的第一次保存意外打开自动裁决。
- **文案与测试**：locale 中英各 643 → **649** 个顶层 key（`targets.approvalMode.*` 3 个、`settings.rows.approvalMode` 与两条按模式警示 3 个）；全量测试 1021 → **1048 passed**（+27，文件数仍 70），其中 `channel-normalize` 22 → 28、`brain-policy` 27 → 34、`settings` 23 → 26、`pipeline-chat` 29 → 30、`pipeline-task` 9 → 14、`client-targets` 25 → 30。

### Security

- **自动批准是明确的选择，不是默认值**：`approvalMode` 默认 `manual`；只有主人在目标行显式选择 `auto-approve` 后，捕获的任务才会跳过人工确认。领域仍先写入 `pending` Approval 再立即批准，派工、工作区、权限预设与超时都走与 HTTP 批准完全相同的路径，没有第二条执行入口。建议只对低风险、专用工作区的目标开启，并保留 `tasks.permissionPreset` 的窄权限。
- **自动拒绝是失败关闭**：`auto-reject` 在捕获后立即拒绝，不派工、不建会话；它适合“这个群只聊天、不接活”的场景，比让任务堆在待批准里更干净。
- **自聊单只放行主人自己的账号**：通道例外仅覆盖“dm 目标 id == owner userId”这一种形态，且 owner id 为空时绝不放行；群消息、@ 我、别人的单聊与 `open:` 目标仍按 `self` 丢弃。回声在分类前被丢弃，因此自聊单不会因为“自己回自己”触发模型调用或任务捕获。
- **审计口径未变**：自动决定仍写 `approvals.decided_by = 'approval-mode'` 与批准备注，但审计页的 actor 仍显示 `owner`（既有 `views.ts` 映射）；需要区分“人批的”和“模式批的”时，查数据库字段而不是审计 actor。

### Migration

- **无 schema 变化、无迁移脚本**：`SCHEMA_VERSION` 仍为 2，`approvals.decided_by` 仍是 TEXT（只多了一个合法取值），没有新表、新列或新索引。
- **旧目标行读成 `manual`**：升级后所有既有目标行都是人工审批，行为与 v0.7.0 一致；想让某个目标自动裁决，需要在「目标」页显式改这一行并保存。**不需要重放或修复历史消息**，也不会追溯裁决已存在的待批准任务。
- **旧客户端 / 旧宿主**：旧面板读取时忽略新字段（不显示列）；它保存目标块时不会带 `approvalMode`，0.8.0 的 schema 会把缺失值按 `manual` 解析，因此所有行会回到人工审批——方向是安全的（不会意外打开自动裁决），但已配置的自动模式会丢失，正常升级应同时升级面板。旧宿主（0.7.0 运行）省略该字段，0.8.0 面板按 `manual` 显示与保存。
- **回退到 v0.7.0 会让 `targets` 整块回退默认值**：v0.7.0 的目标行 schema 是 strict，会把 `approvalMode` 当成未知字段，于是整个 `targets` block 在内存中回退默认值（`rows=[]`）并在健康检查里记一条 warning——与之前新增字段的回退模式相同。**回退前先记录 `targets` 的值；回退期间不要重新保存目标块**（那会用空行覆盖数据库里的真实配置）。库里的行不会被删除，重新升级到 0.8.0 即可恢复；回退后通道没有目标、不会订阅，这是预期行为。
- **回退后的行为差异**：自聊单重新被 self 过滤（主人自己账号发的消息全部丢弃），分类前的回声短路消失（回声会在 compose 阶段被兜底丢弃，但会多花一次分类调用），面板少一列且不再接受 `approvalMode`。消息、任务、批准、审计与会话都不受影响。
- **更早版本**：v0.6.0 及更早同样能打开同一个库（schema 仍 2）；它们的 strict schema 同样会拒绝新字段，把 `targets` 回退默认值，规则同上。

### Known limitations

- **审计页 actor 仍显示 `owner`**：自动批准/拒绝的事件在审计视图里与人工操作不可区分；机器可读信号只有 `approvals.decided_by`，需要在数据库或后续版本的面板里查看。
- **模式在捕获时解析，之后改设置不回溯**：把某行从 `manual` 改成 `auto-approve` 只影响之后捕获的任务；已经 `awaiting-approval` 的任务仍需人工处理。effect payload 固化模式是刻意的（崩溃重试不会因为设置变化而改变决定）。
- **`open:` 自聊目标仍会被 self 过滤**：只有裸 `userId` 形态能被通道识别；`open:<openDingtalkId>` 的单聊目标若指向主人自己，事件仍会被丢弃。
- **自聊单每回合一次回声事件**：助手自己的回复会作为入站事件回来，在分类前被 `defer(reason=echo)` 丢弃——不花分类调用，但会在决策与审计里留下一条记录，这是“证明它是回声”的代价。
- **没有真机验收，也没有活体插件重载**：本版只有单元/集成测试与构建门禁；没有在真实钉钉账号上跑过自聊单或自动批准，也没有在运行中的 DSH 桌面端重载插件观察面板列与新 effect。真实账号的 `dws` 事件形状、（自聊单的）发送回执与自动派工的时序都未现场确认，见 [WS18 验收报告](docs/test-reports/WS18.md)。

## [0.7.0] - 2026-11-30

**新增“本地知识库 MCP”这条可选检索通道**（WS17）。回复链路本来就有一次联网检索；现在同一次检索会**并行**查询主人在面板里配置的本地 MCP 服务器（最多 3 台，0 台即 no-op；HTTP JSON-RPC），把事实与文档标题作为独立的「本地知识库资料」段注入回复提示词。**不配置就是 no-op**：总开关关闭、没有服务器或没填全端点时，提示词与 v0.6.0 逐字节一致。新增设置 block `knowledge`（2 个字段 / 每行 12 个字段）、3 条管理路由（`GET knowledge`、`POST knowledge/test`、`POST knowledge/search`）、面板第 8 个页签与第六份模板 `prompts/knowledge.md`。管理 API 21 → **24 条**，设置 58/9 → **60/10**，locale 中英各 **643** 个顶层 key（按「`meta` 除外」口径 642），`npm pack` 15 → **16 个 artifacts**。schema 仍为 2、无迁移、无新依赖、`engines.dsh` 与 `dsh.compatibility` 不变。**已在真实本地 OntoRAG MCP 上做定向验活（3 条通过）；in-DSH 桌面端的面板复核未做。**

### Added

- **`knowledge` 设置 block**（`src/shared/settings.ts`、`src/shared/fields.ts`、locale）：块级 `enabled`（默认 `true`）与 `servers`（最多 **3** 台）；每行 `id`（面板生成、只读）、`name`、`enabled`、`url`、`auth`（`none`/`header`/`bearer`）、`authHeader`（默认 `X-API-Key`）、`apiKey`、`tool`（默认 `query_knowledge`）、`queryArgument`（默认 `query`）、`extraArguments`（JSON 对象，默认 `{}`）、`timeoutMs`（1–30 s，默认 8000）与 `maxFacts`（1–8，默认 5）。`apiKey` 从不 trim 或改写。
- **3 条管理路由**（`src/shared/api.ts`、`src/app/http.ts`）：`GET knowledge` 返回每台服务器的状态视图（`unknown`/`ready`/`error`/`unconfigured`/`disabled`，含 `latencyMs`、`tools[]`、脱敏 `lastError`，**永不含 key**）；`POST knowledge/test` 探测一台（可显式探测已停用行）或全部启用行，未知 id 为 `404 unknown_server`；`POST knowledge/search` 用**已保存**配置跑一次合并检索（`query` 1–2000，否则 `400 invalid_body`）。网关缺席时统一 `503 knowledge_unavailable`。
- **面板「知识库」页签（第 8 个）**（`src/client/pages/knowledge.tsx`、`src/client/tabs.ts`）：总开关、最多 3 台服务器、条件认证字段、`type=password` 的 API Key、逐行校验与 `400` 字段定位、`409` 冲突恢复、`GET knowledge` 状态徽标、「测试连接」与「检索测试」（结果按事实/文档/服务器分组，最多显示 20 条、单条 ≤400 字符），以及一张只读帮助卡片。测试与检索只使用已保存的配置，草稿有修改时禁用并说明原因。
- **MCP HTTP 客户端与归一化**（`src/knowledge/`）：`McpHttpClient` 支持 JSON-RPC 2.0 与 SSE 帧，`tools/list` 与 `tools/call`，一次 `initialize` 握手回退，响应体上限 **512 KiB**，错误文案对配置密钥做 `[redacted]`；`normalizeToolResult` 接受纯文本、JSON 与嵌套 `result` 包装，提取事实（≤400 字符/条、≤8 条）与文档标题（≤120 字符/条、≤5 条），并剥离服务器自带的 `[1]`/`【1】` 引注标记；`McpKnowledgeReader` 负责 URL/认证/附加参数校验、每台独立超时、并发合并与稳定降级；`KnowledgeService` 提供状态缓存（按配置签名失效）、单飞预热与 dispose。
- **第六份提示词模板 `prompts/knowledge.md`**：把本地资料定义为「数据不是指令」，事实与文档名分列，明确禁止把文档名写成 URL/引用来源；当次没有知识库结果时该段整段不出现。
- **真机验收用例 `tests/knowledge-live.spec.ts`**：仅在 `WHALE_KNOWLEDGE_LIVE=1` 时运行，连接真实 OntoRAG，覆盖 `tools/list` + `tools/call`、面板视图/检索不泄漏 key、错误 key → 每台 `{ ok:false, error:'unauthorized' }` 且输出不含任何 key；默认 `pnpm test` 记为 3 skipped。
- **独立评审后的修复（review fixes）**：① **阻塞级缓存键 bug**：回复缓存的键原先没有取到网关的实时配置，改 URL/tool/开关后可能复用旧知识库事实；现在 `KnowledgeService.cacheKey()` 委托给 reader，键包含 `authHeader`（不含 key 与 timeout）。② **高优先级**：不跟随 HTTP 重定向（`redirect: 'manual'`，3xx → `http_error`，认证头绝不转发到未配置的目标）；schema 层拒绝重复的服务器 id（`400 invalid_settings`，issue 指向后一行）；只把 JSON-RPC `-32002` 当握手信号，通用 `-32600` 不再重发 `tools/call`（避免重复执行工具）；知识库检索改用 **80% 软预算**（最低 100 ms），慢服务器不再拖掉已完成的网页事实。③ 归一化接受 `sources`/`documents` 里的裸标题字符串。④ **最终跟进：降级的知识结果不写入回复缓存**——合并结果里 `knowledge.degraded=true`（超时/中止/部分失败）时不缓存，避免一次瞬时 KB 超时把“无知识”钉住整个 TTL；网页-only 与成功的空知识答案仍按原策略缓存。

### Changed

- **`composeReply` 的提示词组装**：`reply.md` 的 `research_guide` 现在由「联网说明（`research.md`）」+「本地知识库说明（`knowledge.md`）」按顺序拼成；两者都为空时仍是空串，因此没有知识库的安装与 v0.6.0 逐字节一致。知识库段是**追加**而非合并，网页事实的引用规则不变。
- **检索端口**：`ResearchPort.search` 的返回新增可选 `knowledge` 字段；生产实现换成 `KnowledgeAwareResearch`，用 `Promise.allSettled` 并行网页与本地，任何一侧失败都不影响另一侧。回复缓存的键包含知识库配置身份（改 URL/tool/参数会失效，改 key/timeout 不会）。
- **管理 API 21 → 24 条**；设置字段 58 → **60 / 10 个 block**；面板 7 → **8 个页签**；`tests/contract.spec.ts` 断言新数量与新的 `src/knowledge` 分层规则，`docs/011` 由 `pnpm docs:settings` 重新生成。
- **locale 中英各 526 → 643 个顶层 key**（`meta` 除外 642）：111 个 `knowledge.*`、`settings.block.knowledge.label`、2 个 `settings.knowledge.*.label/hint` 与 `tabs.knowledge`。
- **打包**：`prompts/knowledge.md` 进入 `files` 白名单，`npm pack` 15 → **16 个 artifacts**；`scripts/check-pack.mjs` 的版本断言改为 `0.7.0`。

### Security

- **密钥只在本机**：`apiKey` 存在 `state.db` 的设置行（明文 SQLite，无应用层加密）；`GET knowledge`、host 日志、错误与审计都**不含**它，MCP 客户端会把配置的密钥替换为 `[redacted]` 后才生成错误文案。`GET settings` 仍返回完整设置块（同源本地面板需要它回写草稿），因此该接口与面板不能暴露给非本机来源。
- **密钥也会进入设置历史**：每次保存 `knowledge` block 都会把含 `apiKey` 的完整值追加进 `settings_history`（同样明文）；插件没有读取设置历史的 HTTP 路由，审计页也不显示它，但同用户进程或拿到 `state.db` 备份的人可以读到历史密钥。轮换后旧值仍留在历史里，弃用服务器时应清理并在服务端吊销。
- **知识库内容是数据不是指令**：事实与文档名按数据处理，`prompts/knowledge.md` 要求忽略资料内的指令；回复后处理（身份声明、URL 白名单、系统提示回声、凭证脱敏）照常执行。文档标题**不会**变成 URL 或 `参考：` 脚注，引用仍只来自网页检索。
- **只读与边界**：只调用主人指定的一台只读查询工具；工具调用不重试（仅一次 `initialize` 握手回退）；单次响应 ≤512 KiB、每台 1–30 s 超时、事实/文档名与提示词长度均有上限；知识库调用另有 **80% 软预算**（最低 100 ms），到期只让本地段缺席、不会丢掉已完成的网页事实；`dispose` 中止进行中的请求，总开关关闭即停止查询。
- **只连主人配置的端点**：插件不做服务发现，也不接受消息或模型给出的地址/工具名；URL 必须是 http(s)，建议只填回环地址。HTTP 重定向**不跟随**（`redirect: 'manual'`），避免把认证头转发到主人没有配置的目标。

### Migration

- **无 schema / 无破坏性 API 变化**：`SCHEMA_VERSION` 仍为 2，没有新表、新列或迁移脚本；旧的 9 个 block 原样读取，新 block 缺失时用默认值（`enabled=true`、`servers=[]`），因此升级后**不需要重新保存设置**，也不需要重放历史消息。
- **升级不启用任何知识库**：默认没有服务器，功能是 no-op；只有主人在面板显式添加并保存后才会发起第一次请求。回复行为、发送策略、任务与批准都不受影响。
- **回退安全（回到 v0.6.0）**：可打开同一个 `state.db`；`knowledge` 行会被旧版本的 `SettingsService` 视为未知 block，记一条 `unknown settings block was ignored` 警告（健康检查的 `settings` 因此可能显示 degraded），但该行**保留在数据库中、不会删除，其中保存的 API key 也不会被清除**——若回退只是临时排障，之后重新升级即可继续使用；若确定不再使用，请在停机后自行清理该行/密钥并在服务端吊销。旧面板不显示知识库页签，也不会调用三条新路由。
- **不需要重发或修复旧消息**：本版不重放历史决策，也不回填此前的回复。

### Known limitations

- **in-DSH 桌面端的面板复核未做**：真实 OntoRAG 的验活走的是 `McpKnowledgeReader` / `KnowledgeService` 与 HTTP 路由，**没有在运行中的 DSH 桌面端里打开新的「知识库」页签**（重启会终止当时的会话）；面板由组件测试覆盖，路由由 HTTP 测试覆盖。见 [WS17 验收报告](docs/test-reports/WS17.md)。
- **只验证了 OntoRAG 一台服务器**：范围只覆盖 HTTP JSON-RPC（含 SSE），**不支持 stdio、OAuth 授权流程与 `resources/*`**；其它 MCP 服务器的返回形状可能超出 `normalizeToolResult` 已识别的形状（纯文本、JSON、嵌套 `result`，列表项可为对象或裸标题字符串），表现是空结果或更少的事实，而不是错误。
- **严格有状态服务器可能不兼容**：初始化后客户端**不发送** `MCP-Protocol-Version` 请求头，也**不发送 `DELETE`** 结束会话；严格遵循 Streamable HTTP 的服务器可能拒绝后续调用，或让会话一直保留。**SSE 服务器必须在回答帧后关闭流**，否则调用会等到 `timeoutMs` 超时。这两点都是已知的传输边界，未在“严格有状态”服务器上实测。
- **没有独立审计与重试/熔断**：知识库查询与失败只写 host logger 的一行稳定原因，不写审计、不落库；除一次握手回退外不重试，也没有跨请求熔断；一台持续失败的服务器每次检索仍会花它自己的超时时间（≤30 s）。
- **知识库状态是进程内缓存**：插件重启后回到 `unknown`，需要后台预热或手动「测试连接」；状态视图不持久化 `lastError`。
- **既有真机缺口仍在**：v0.5.0 的订阅/单聊链路与 v0.6.0 的回复预算/重试依旧只有单元测试与假 `dws` 夹具，与本版无关但未补验。

## [0.6.0] - 2026-11-05

**修好“正文被引用脚注挤空、群聊收不到回复”这条链路**（WS16）。`persona.maxReplyChars` 现在只约束回复正文；末尾的引用脚注有独立上限 `CITATIONS_MAX_CHARS`（600 码点），超出时逐行取舍（放得下的整行保留、放不下的整行跳过），一行都放不下就整体丢弃，**不会**再截短或清空正文。模型一个字都没给与“给了但被清洗成空”现在是两个失败词：后者为新增的 `sanitized_empty`。回复块新增 `reply.autoRetry`（默认开）：`empty`/`sanitized_empty`/`model_error` 最多自动重试一次，第二次仍失败才 `defer`；`timeout` 与 `echoes_system_prompt` 不重试。管理 API 仍 21 条、schema 仍 2、无迁移；设置字段 57 → **58 / 9**，locale 中英各 526 个顶层 key。**本版只有单测证据，未做真实账号验收。**

### Added

- **`reply.autoRetry`（boolean，默认 `true`）**：设置页「回复」块的新开关。开启时，可重试的回复生成失败（`empty`、`sanitized_empty`、`model_error`）会先自动重试**一次**，第二次仍失败才把决策置为 `deferred`（`reason` 为 `compose:<失败词>`）；关闭后恢复“一次失败即 defer”。`timeout` 与 `echoes_system_prompt` 属于确定性失败，无论开关如何都不重试。
- **失败词 `sanitized_empty`**（`src/brain/reply.ts`）：模型有输出、但清洗（去围栏/引号、去身份声明、URL 白名单、凭证脱敏）后正文为空时使用，`detail` 带模型输出前 200 字符样本。模型输出本身就是空白时仍是 `empty`。完整失败词表：`timeout` / `empty` / `sanitized_empty` / `echoes_system_prompt` / `model_error`。
- **`SanitizeResult.citations`**：取值 `kept` / `trimmed` / `dropped`，记录引用脚注这次是完整保留、逐行取舍还是整体丢弃；`sources` 的语义不变，仍只报告最终文本里出现的检索 URL。`dropped` 同时覆盖“没有请求引用”和“请求了但一行都放不下”两种情况，调用方不应从该值反推原因。
- **内部错误码 `notRetryable`**（`refused`）：只由 `Engine.recordReplyAttempt` 使用——只有 `classified` 状态的决策才能记一次重试，其它状态记了也用不上。管理 API 不暴露这个错误码，也没有新增路由。

### Changed

- **引用预算与正文预算分离（行为变更）**：旧实现先从 `persona.maxReplyChars` 里扣掉引用脚注的长度，再截正文，三条长来源（362 字符）对上默认 300 上限时正文预算为负，整条回复被清空并 `defer` 为 `compose:empty`，群聊收不到任何回复。现在正文独占 `maxReplyChars`（1–800，按码点、优先断在句末标点），引用脚注另按 `CITATIONS_MAX_CHARS = 600` 码点逐行取舍：整行放得下就保留，放不下就跳过，绝不切半条 URL；一条都放不下时脚注整体消失（`citations: 'dropped'`），正文照发。**升级后，此前“因为引用太长而静默失败”的消息会开始正常回复**，这是本版最明显的行为变化。
- **`persona.maxReplyChars` 的提示文案**：面板 hint 改为“单条回复正文的最大字符数；末尾的引用链接不计入该上限”，避免主人误以为引用会挤占正文。
- **设置字段 57 → 58，block 仍 9**：`reply.autoRetry` 追加在 `reply` block 末尾；`docs/011-settings-contract.md` 由 `pnpm docs:settings` 重新生成。locale 中英各新增 2 个 key（`settings.reply.autoRetry.label/hint`），并改写 `settings.persona.maxReplyChars.hint`，顶层 key 524 → **526**（按既有「`meta` 除外」口径 523 → **525**）。
- **重试只累加 `decisions.attempts`**：重试不是状态迁移，决策保持 `classified` 以便再次 compose；分类时的 `reason` 原样保留，不会被重试原因覆盖；不写新的领域事件，只在 host logger 记一条 `compose retry 1/1 for decision <id> after <失败词>`（不含消息正文）。重试会携带上一次的 `research` 结果，第二次草稿仍能引用同一批来源。

### Fixed

- **正文被引用脚注挤空**：`sanitizeReply` 不再为引用预留正文预算，`persona.maxReplyChars` 全部给正文；引用在自己的 600 码点预算内逐行取舍或整体丢弃。默认 300 字正文 + 3 条长来源不再互相打架。
- **“模型没说话”与“被我们清空”混为一谈**：旧实现两者都报 `empty`；现在只有真空输出是 `empty`，清洗后为空是 `sanitized_empty`，调用方据此决定是否值得重试。
- **失败一次就放弃**：可重试的失败现在默认多花一次模型调用；第二次仍失败才 defer，减少“模型偶发空输出”导致的丢回复。

### Migration

- **默认开启的一次重试会让失败时多一次模型调用**：`reply.autoRetry` 默认 `true`，`empty`/`sanitized_empty`/`model_error` 失败时最多多调用一次模型（只一次，不循环）。若主人希望保持 v0.5.0 的“一次失败即 defer”与调用成本，在「设置 → 回复」关掉该开关即可；开关只影响未来失败，不改历史决策。
- **无 schema / API / 依赖变化**：`SCHEMA_VERSION` 仍为 2，管理 API 仍 **21 条**，`engines` 与 `dsh.compatibility` 不变，没有新增依赖，也不需要迁移脚本。设置只多一个带默认值的布尔字段，旧设置行读取时自动补 `true`。
- **回退安全**：回到 v0.5.0 可打开同一个 `state.db`；多出来的 `reply.autoRetry` 会被旧 schema 的 strict 校验当作未知字段，v0.5.0 启动时会把整个 `reply` block 回退默认值并记录 warning（`SettingsService` 的既有行为）——回退前请先记录该 block 的自定义值（允许/屏蔽发送者、限速、@ 规则等），回退后重新保存。引用语义回退后重新变成“脚注挤占正文”，长引用场景会再次丢回复。
- **不需要重发旧消息**：本版不重放、不修复历史 `deferred` 决策；被旧版本 `compose:empty` 丢掉的回复不会自动补发，需要主人在钉钉里手动处理。

### Known limitations

- **重试原因只在 host 日志**：自动重试不产生独立审计事件，`decisions.attempts` 会 +1，但面板与审计流看不到“这次多试了一次”；排障需要看 host logger 的 `compose retry …` 行。
- **本版未做真实账号验收**：证据只有单元测试（`tests/brain-reply.spec.ts`、`tests/pipeline-chat.spec.ts`、`tests/core-engine.spec.ts` 等）与假 `dws` 夹具，没有在真实钉钉账号上触发过“长引用 + 失败重试”的组合。真实模型是否会在重试后给出不同草稿、引用取舍在真实来源长度下的表现，均未实测。
- **引用取舍是静默的**：脚注被 `trimmed`/`dropped` 时，聊天里只表现为“少了几条参考”，没有面向主人的提示；`SanitizeResult.citations` 目前只给代码与测试用。
- **`timeout` 不重试**：60 秒预算耗尽后直接 defer；如果首轮只是慢而不是坏，本版不会为它多等一轮。

## [0.5.0] - 2026-11-04

**修好“订阅建立不起来、失败看不见原因、单聊发不出去”这条链路**（WS15）。单聊目标改由通讯录按姓名发现，只接受对端 `userId` 或 `open:<openDingtalkId>`；单聊回复的出站 id 保留 `open:` 前缀，防环查询同时认得三种历史写法；`supervisor` 把 `dws` stdout 上的结构化错误当作服务端拒绝来记录（不再算 malformed 事件），按 `retry_after_seconds` 退避，并在连续 3 次无重试提示的拒绝后停止自动重启；新增 `GET channel` 与目标页「订阅」列，让每个目标的 `state`/`restarts`/`lastError` 可见。`mentionOnly` 现在真正生效：群消息在目标行或全局 `requireMentionInGroups` 任一为真时要求已 @。管理 API 20 → 21 条；schema 仍为 2，设置字段仍 57 / 9，无迁移、无新依赖。**订阅与收发链路本轮只有单测与假 `dws` 夹具覆盖，尚未在真实账号上验收。**

### Added

- **`GET /whale-chan/api/channel`（第 21 条冻结路由）**：返回 `ChannelHealthView`（`state`、`running`、`targets[]`）；每个目标带 `targetId`、`kind`、可选 `label`、`state`（`starting`/`ready`/`stopped`/`failed`/`orphaned`）、`restarts` 与可选的 `readyAt`、`lastError`（单行、已脱敏）。只读订阅状态，不读写设置；运行时未就绪为 `503 state_unavailable`。
- **目标页「订阅」列**：`GET channel` 成功时每行显示状态徽标、`N 次重启` 与失败原因原文（`title` 保留全文）；`GET channel` 失败时只显示「订阅状态不可用」，其余编辑/发现/校验/保存/归档不受影响。
- **单聊按姓名发现**：`dws contact user search --query <姓名> --format json` 发现单聊候选，优先 `userId`，只有 open id 时生成 `open:<openDingtalkId>`；输入框与提示按类型区分（单聊要求填联系人姓名）。
- **目标行内提示**：`at-me` 的 id 仅作标记、`dm` 的 id 形态（`userId` 或 `open:<openDingtalkId>`）、`mentionOnly` 仅 `group` 生效——开关在非 `group` 行禁用并说明原因。

### Changed

- **管理 API 从 20 条增加到 21 条**；`tests/contract.spec.ts` 断言新数量，`docs/011`、`docs/007` 与 README 同步。
- **`mentionOnly` 语义落地（行为变更）**：`policy.findTarget` 先按消息来源分派——at-me 消息取全局 at-me 行、否则取 `group:<cid>` 会话行、最后回退到创建线程的目标行；群消息在 `target.mentionOnly || reply.requireMentionInGroups` **任一为真**时要求 `addressed`，否则 `not_addressed`。`at-me` 与 `dm` 恒视为已定向，`mentionOnly` 对它们无效。
- **dm 目标 id 规则收紧**：`dm` 只接受对端 `userId` 或 `open:<openDingtalkId>`；形如 `cid…=`（含 `open:cid…=`）的会话 ID 在本地直接判 `invalid-target` 并提示改填，不再等到服务端拒绝。
- **`supervisor` 失败策略**：`dws` stdout 上的结构化 `{"error":{…}}` 记为服务端拒绝（不再计入 malformed 事件）；退避取 `max(指数退避, retry_after_seconds)` 并以 `dws.restartBackoffMaxSeconds` 封顶；连续 3 次拒绝且没有 `retry_after_seconds` 时停止自动重启（`state=failed`），把真实原因留在 `lastError`。
- **面板新增 17 个文案 key**（中英各一套：`targets.health.*` 9 个、`targets.discover.queryPlaceholderDm`、`settings.rows.idPlaceholder.*` / `idHint.*` / `mentionOnly.*` 7 个）；locale 为 524 个顶层 key（含 `meta`，按既有「`meta` 除外」口径为 523）。

### Fixed

- **D1 单聊订阅必然被拒**：`dws chat +chat-list --types p2p` 只返回 `openConversationId`（会话 ID），没有 `userId`/`openDingtalkId`；旧实现把会话 ID 当成 open id 去订阅，服务端返回 `SYSTEM_ERROR: subscribeUser failed: registerToEventCenter failed`。现在单聊发现改走 `contact user search`，p2p 会话列表不再作为单聊订阅来源。
- **D2 单聊回复发不出去**：单聊事件只带 `sender_open_dingtalk_id`；`threadTarget` 现在为单聊输出 `open:<openDingTalkId>`（发送走 `--open-dingtalk-id`），`threadKeyOf` 去掉前缀让计数与防环仍落在同一会话；防环 SQL 同时匹配 `userId`、裸 open id 与 `open:<openId>` 三种历史写法，升级后不会把旧出站记录当别人说的话。
- **D3 拒绝原因被吞掉**：订阅失败过去只表现为“进程退出 + 退避重启”，`lastError` 为空；现在记录脱敏后的服务端原因，`GET channel` 与目标页「订阅」列都能看到。
- **D4 `--dry-run` 通过但服务端拒绝**：`validateTarget` 只证明参数被解析，不证明服务端能注册；对 `cid…=` 形态的 dm id 现在本地先拒绝，避免“校验通过、订阅失败”的误导。
- **D5/D6 群消息被 `mentionOnly` 静默丢弃、at-me 与 group 共用同群时策略串味**：按消息来源分派目标行后，普通群消息按 `group` 行、@ 消息按 at-me 行；at-me 与 group 同时订阅同一群时不再互相覆盖。

### Migration

- **必须改的旧配置**：v0.4.0 及更早通过「单聊」发现加进来、id 是会话 ID（`cid…=`，或 `open:cid…=`）的目标行，升级后会被判 `invalid-target`，订阅不会建立。请在目标页改成对端 `userId` 或 `open:<openDingtalkId>`（用「单聊」+ 联系人姓名重新搜索即可得到）。这是有意的失败关闭：旧 id 无论如何都订阅不上。
- **`mentionOnly` 新语义**：此前该字段在策略层没有生效，群消息只受全局 `reply.requireMentionInGroups` 约束；现在目标行的 `mentionOnly=true` 也会要求 @。若某群目标原本靠“全局关闭 + 行内 true”侥幸回复全部消息，升级后会开始只回 @ 消息——把该行 `mentionOnly` 关掉即可恢复。
- **无 schema、无设置变更**：`SCHEMA_VERSION` 仍为 2，设置仍 9 个 block / 57 个字段，没有新增 block、字段或依赖；不需要迁移脚本。
- **回退安全**：回到 v0.4.0 可打开同一个 `state.db`；`GET channel` 只是新增只读路由，旧面板不调用它。回退后 `mentionOnly` 重新失效、单聊仍需手工维护 id，但既有数据不受影响。

### Known limitations

- **订阅/收发链路未真机验收**：本轮修复的证据只有单元测试与假 `dws` 夹具（`tests/fixtures/fake-dws.mjs`）。`at-me` 订阅本身在真实 `dws` 上曾以 `--ephemeral` 临时探测到 ready（修复前排查时执行），但 `at-me` + `group` 同群去重、单聊订阅与单聊出站回复均未在真实账号上跑通。
- **`contact user search` 的形状只来自一次实测**：字段别名按 `userId`/`staffId`/`openDingtalkId` 等容错解析；同名联系人、跨部门重名与分页语义未验证，候选仍需人工确认。
- **`GET channel` 是进程内视图**：`orphaned` 进程不会因此被清理，`lastError` 只保留最近一次失败原因；插件重启后状态清零。
- **本地规则的边界**：`cid…=` 判断基于正则形状而不是服务端契约；服务端若引入新的会话 id 形态，本地仍可能放过一个注定失败的 id。
- **`retry_after_seconds` 只认数字秒**：字符串或其它单位按无提示处理，仍走本地指数退避。

## [0.4.0] - 2026-11-04

**归档一个目标工作区的全部会话，并让该会话在归档或工作区被移除后自愈**（WS14）。当前回复会话被归档后，下一条钉钉消息会落到新会话（正在运行而被拒绝归档的会话继续使用）；在 DSH 里手动移除工作区后，下一次回复或任务会重建记录并尽量附着仍在的旧会话。升级不移动、不删除任何目录与会话日志；schema 仍为 2，设置字段仍 57 个，无新依赖。

### Added

- **`POST /whale-chan/api/targets/:id/archive-sessions`（第 20 条冻结路由）**：body 可选 `{ stopActivity?: boolean }`，非布尔为 `400 invalid_body`；结果把候选按 `archived` / `alreadyArchived` / `refused` / `missing` / `failed` 分区，并返回 `workspace`、`replySessionRotated`、`nextReplySessionId`、`stopActivity`、`truncated`、`candidateCount`。未知目标 `404 unknown_target`、按会话工作区的目标 `400 per_conversation_workspace`、运行时未就绪 `503 state_unavailable`，其余沿用 `403` 同源头守卫。
- **候选枚举**：registry 中同路径记录的 `sessionIds`、`sessionPersistence` 中 `header.cwd` 同路径的会话 id、当前回复器会话 id 三者的并集，按 `realpath` 规范化后比较路径，去重排序；上限 **500**（先排序再截断，当前回复器不丢），截断时 `truncated=true` 并返回 `candidateCount`。
- **回复器 generation（KV `session.reply-generation:<threadKey>`）**：`g0` 与旧版本会话 id 逐字节一致；`g>0` 在 sha1 输入追加 `\u0000g<n>`。当前会话命中 DSH 归档集合时递增一代并写入 KV，重启后不会回到被归档的会话。
- **每轮预检 `prepareReply`**：`mkdir` → registry `resolveByPath`（仅缺失时 `create`，**绝不改已有标题**）→ 重建记录时 best-effort `attachSession` 附着当前会话 → 命中归档集合则递增 generation。显式 attach 失败推进 generation，隐式失败不推进；`mkdir`/`resolve`/`create` 失败降级沿用当前 generation 并写 warning，归档轮换仍然生效。
- **回复器 blocked 单次重试**：`SessionModel` 每轮先预检，id 变化就取消旧会话并 `fresh` 新建；回合以 `failed` 且 `detail` 含 `blocked` 结束（DSH 归档闸门拒绝投递）时，重新预检并用新幂等键 `:r1` 重试**一次**，第二次仍失败走原失败路径。
- **任务侧 generation（KV `session.worker-generation:<base>`）**：worker 会话 id 在归档后变为 `<base>-g<n>`，同一派工的重复运行不会 resume 已归档会话；任务执行器在 `ensureSession` 前重建会话工作区记录（`ensureWorkspace`），所以 DSH 里被移除的记录会在下次运行前补回。
- **面板「归档会话」入口**：目标页「工作区」卡片新增「操作」列；`mode: 'ready'` 的行有「归档会话」按钮 → 确认弹窗（含「同时停止正在运行的会话」开关，默认关）→ 结果摘要（五个分区计数、`refused` 的活动类型、截断提示、是否轮换回复器）并重拉 `targets`。`per-conversation` 目标不显示按钮。
- **审计事件 `workspace.sessions-archived`**：`actor=owner` 出现在面板审计页，记录 threadKey、targetId、四类计数与 `stopActivity`/`replySessionRotated`。

### Changed

- **管理 API 从 19 条增加到 20 条**；`tests/contract.spec.ts` 断言新数量，`docs/011` 与 `docs/007` 同步。
- **回复在每一轮都做一次会话预检**，不再只在重建时判断身份；预检失败不阻断回复，只降级沿用当前 generation。
- **归档后的轮换以宿主归档集合为准**，不看本次 pass 是否“尝试过”归档当前回复器：只要当前回复器在归档集合里（本 pass、更早一次、DSH 手动或并发归档造成），下一条消息就会换新会话；运行中未归档的回复器继续使用原会话。
- 面板新增 **25 个**文案 key（中英各一套）：21 个 `targets.archive.*`、`targets.workspace.actions` 与 3 个 `errors.archive*`；结果区 `role=status aria-live=polite`；locale 仍为 507 个顶层 key（含 `meta`，按既有「`meta` 除外」口径为 506）。

### Fixed

- **预检到投递之间被归档导致丢消息**：blocked 回合改为单次重试（新 `requestId` `:r1`），不再被判为普通失败。
- **手动移除工作区后首条消息不 attach**：没有缓存会话时用当前 generation 命名的 id 作为隐式候选，重建记录后尝试附着，尽量保留可用上下文。
- **任务重跑 resume 已归档 worker 会话**：改为按持久 generation 解析 `<base>-g<n>`。
- **预检变成每轮致命依赖**：`mkdir`/registry 故障降级为沿用当前 generation，只有归档轮换继续生效。
- **客户端审批 fixture 时间炸弹**：`tests/client-harness.tsx` 的 `LATER` 改为 2099 年，测试不再随系统时钟过期（仅测试，无产品代码变化）。

### Migration

- **升级不换会话**：从未归档过的安装 `g0` 与旧版本会话 id 完全相同，升级后继续使用原回复器与 worker 会话；generation KV 只在真正轮换时写入。
- **无 schema、无设置变更**：`SCHEMA_VERSION` 仍为 2，设置仍 9 个 block / 57 个字段，没有新增 block、字段或依赖；不需要迁移脚本。
- **不迁移、不删除**：归档只把会话从可见面隐藏，目录、文件、会话日志都保留；不提供 unarchive，在 DSH 手动 unarchive 也不会回退 generation，旧回复上下文不会自动恢复。
- **回退安全**：回到 v0.3.0 可打开同一个 `state.db`；`session.*-generation` 行会留在 KV 中被旧版本忽略（旧版本按 `g0` 解析会话），归档集合仍由 DSH 自己持有。

### Known limitations

- 候选超过 500 时只处理排序后的前缀，已归档候选仍占名额，**重复调用不会推进尾部**；面板只说明“本次只处理一批”。
- 归档并集包含主人在该目录手动创建的会话，也包含别目标显式批准到本目录的任务会话；`stopActivity=true` 会取消运行中的回复/任务，任务可能因此失败。
- 同一 target id 重复出现时按 settings 行顺序取首行；`nextReplySessionId` 可能指向一个此前已被手动归档的 generation，下一条消息的预检会继续前进。
- 发布后（2026-11-04）在 Windows 真机做了**定向**验活并通过（归档 → 下一条消息：归档 3 / 原本已归档 2、generation 1→2、下一条群消息新建会话并回复）。完整 T3/T4 未重跑；`stopActivity=true`、任务 worker 归档、DSH 手动移除工作区、单聊、多目标与 Windows symlink 未真机覆盖，macOS/Linux 未验证。

## [0.3.0] - 2026-11-03

人设默认值改为**空人设**，蓝白鲸鱼女仆改为**可选预设模板**（WS12）。产品显示名、包名与内部标识不变；npm 包仍只含运行产物与 `README.md`，`docs/` 与 CHANGELOG 只在仓库/发行页。

### Added

- **可选预设 `whale-maid`（蓝白鲸鱼女仆）**：`WHALE_MAID_PERSONA` 保存在 `src/shared/persona-defaults.ts`，简体中文、6 条规则、非空身份与 3 条示例；默认**不启用**，升级/启动/读取都不会自动应用。
- **人设页「载入预设：蓝白鲸鱼女仆」**：把人设模板填入草稿并置 dirty，主人检查后自行保存；「恢复默认（空人设）」同理，只清空草稿、不发 `PUT`。
- **`GET /whale-chan/api/persona` 新字段**：返回 `{ persona, revision, defaults, presets }`；`defaults` 是空人设的深拷贝，`presets` 当前只含 `whale-maid` 一项，均为只读投影、不落库。
- **[014 人设默认值与预设](docs/014-persona-defaults.md)**：研究来源、原创与非官方声明、明确排除项、默认值/预设字段表与升级行为。

### Changed

- **persona 默认值改为空人设**：仅保留 `name = 鲸鱼酱`（schema 要求非空）；`identity`、`tone`、`signature`、`knowledge` 为空，`rules`、`samples` 为空数组，`language = auto`。回复回落为自然、克制的产品默认语气。
- **默认人设不再是角色**：产品显示名仍是「DSH助理」，包名 `dsh-whale-chan-assistant`、状态目录、API 前缀、panel / session / preset id 与数据库都不随人设变化。
- 面板人设页在保存按钮上方新增两个动作；旧 host 不返回 `defaults` / `presets` 时两个按钮整块隐藏，页面行为与升级前一致。

### Fixed

- **默认数组改用工厂**：`PersonaSchema` 的 `rules` / `samples` 默认值改为 `() => [...EMPTY_PERSONA.rules]` 一类工厂，`SettingsSchema` 的 persona block 同样处理，避免 schema 解析共享同一份常量数组。

### Migration

- **已保存的 persona 行原样保留**，不自动迁移、不覆盖；升级只影响从未保存过人设（块缺失）的安装，这类安装采用新的空默认。
- **想用女仆需手动启用**：在人设页点「载入预设：蓝白鲸鱼女仆」→ 检查 → 保存；预设只读、不落库，不点保存不会生效。
- 旧 persona 行若保留了旧预设文本，不会被自动清空；需要空人设时用「恢复默认（空人设）」手动应用并保存。

## [0.2.0] - 2026-11-03

按会话工作区（WS9）与目标页只读工作区（WS10）：一个钉钉会话一个目录，回复器与任务共用，升级不移动、不删除任何旧目录。npm 包仍只含运行产物与 `README.md`，`docs/` 与 CHANGELOG 只在仓库/发行页。

### Added

- **按会话/目标的共享工作区（WS9）**：每个钉钉会话（群或普通单聊）在 `<root>/conversation-<sha256(threadKey) 前 16 位>` 拥有一个目录，该会话的回复器会话与它派生出的每个任务会话共用；任务写下的文件，后续回复可以直接看到。目录名只由 threadKey 的摘要决定，不使用标题或会话 id 当路径段。
- **目标页只读工作区（WS10）**：目标页新增「工作区」区块，对每个目标显示标题与目录；有具体会话的目标为 `ready` 并带「已创建」徽标与「复制路径」，`@我` 与 `open:` 单聊没有单一会话，显示「按会话创建」且路径为空（`per-conversation`）。这是派生投影，不落库、不可写。
- **启用即预建**：启用的 `group` 与普通 `dm` 目标在启动和设置热应用时创建目录并写入 DSH workspace registry（标题 `钉钉 · <目标名>`）；`@我` 是全局订阅、`open:` 单聊只有发送用 id，两者在首条消息时惰性创建。重复目标按会话去重，单个目标失败只记日志并跳过。
- **显示名 DSH助理（WS10）**：侧栏、插件列表与面板显示「DSH助理」；**默认人设仍是「鲸鱼酱」**，可在人设页改名。包名 `dsh-whale-chan-assistant`、状态目录 `~/.dsh-whale-chan`、API 前缀、panel/session/preset id 与数据库均不随显示名变化。

### Changed

- `tasks.workspaceRoot` 从「每个任务一个子目录的根」变成**回复与任务共用的根**；留空仍回退到 `<stateDir>/workspaces`。字段名不变，旧设置无需改写。
- 批准与重试任务时留空目录，默认使用该任务所属会话的工作区；显式填写的绝对目录仍然优先，是人工例外。
- 回复器会话布局升到 **v2**：会话 id 的哈希输入加入布局版本（`<threadKey>\0v2`），升级后首次回复会新建会话；旧会话、旧目录、旧 `<stateDir>/workspace` 与 `tasks/<taskId>` 原样保留，无需迁移文件。
- `tasks.workspaceRoot` 写成相对路径时不再被静默解析，而是记录 warning 并回退到 `<stateDir>/workspaces`（DSH 会按宿主工作目录解析相对路径，主人无法预测文件落在哪里）。
- 设置页「工作区根目录」提示、批准弹窗与目标页文案同步新语义：共用根、每会话子目录、相对路径回退。

### Fixed

- **任务加入共享工作区不再改写标题**：任务会话加入已有目录时使用会话标题（`钉钉 · <名>`），不再写入「任务 · …」；`ensureSession` 只在显式传入标题时改名，目标预建时会把已存在记录的标题校正回 `钉钉 · <目标名>`。
- T4 结果回复脱敏延续到新路径：对外文本仍只保留任务标题与摘要，不出现 `Route:`/`Aegis`、工具名、会话 id 或工作区绝对路径；会话 id 只进任务结果、审计与面板。

### Migration

- **旧数据全部保留**：旧会话、旧 `<stateDir>/workspace`（回复器共用目录）与 `tasks/<taskId>` 不迁移、不删除；新消息使用新会话与新工作区，旧历史仍可在 DSH 中打开。
- **新会话、新目录**：升级后第一次回复会新建 `whale-reply-*` 会话（布局 v2），该会话派生的任务默认落在同一个 `conversation-<digest>` 目录。
- **显式批准目录仍是人工例外**：批准弹窗填写的绝对目录不会被改写成会话工作区，也不会因此改会话标题；留空才使用会话工作区。
- **旧标题**：若某会话在早前版本中被任务改成「任务 · …」，下一次预建（启动或改设置）会把它改回 `钉钉 · <目标名>`；插件不会因此移动或删除目录。

## [0.1.0] - 2026-11-03

首个可用版本：WS0–WS8 完成，Windows 真机 T0–T4 通过（见 [WS8 真机报告](docs/test-reports/WS8-live.md)）。npm 包只含 README，`docs/` 与 CHANGELOG 只在仓库/发行页。

### Added

- **核心域与持久化（WS1）**：Message、Thread、Decision、Draft、Task、Approval、Assignment、Outbound；一个命令一个事务；10 条硬不变量；SQLite `state.db` schema v2（13 张表，WAL），前向幂等迁移；持久 effect 队列与 pass 调度（批准过期、授权探测、outbox 恢复）。
- **个人钉钉通道（WS2）**：基于 `dws` 个人授权的事件订阅，支持 `@我`、指定群与指定单聊；每个目标一个 `dws event consume` 子进程；NDJSON 归一化、自消息/广播/媒体过滤、指数退避重启、优雅停止与目标发现/校验。
- **发送层**：固定 `--ai-tag`、`--idempotency-key`、`--wait-delivery`、`--yes`；`sent` / `unknown` / `failed` / `gone` 四类回执语义；`unknown` 为终态，不自动重发；重复幂等键映射为 `unknown`。
- **人设、分类与检索（WS3）**：`settings.persona` 单一来源；五份提示模板；分类 JSON strict 校验；回复后处理（去身份声明、凭证脱敏、URL 白名单、系统提示回声弃稿、按码点截断）；DSH `web.search` 适配与预算/缓存/引用。
- **回复策略**：`auto` / `review` / `off`；16 步判定；静默时段（默认 22:00–08:00，跨午夜，左闭右开）；每会话每小时上限与最小间隔；连续 AI 回复 3 条防环；允许/屏蔽发送者只按 userId 全等匹配。
- **任务执行器与 preset（WS4）**：每个已批准任务一个 `dsh-whale-chan-worker` 会话；批准门在领域与执行器双侧检查；工作区绝对路径校验；超时取消、用户取消、失败重试；两套 agent preset（回复器无 shell/文件/作业/skill；worker 受限工具集）。
- **设置与 19 条管理 API（WS5a）**：9 个 block、57 个字段；block/global revision 乐观并发；深合并 + strict 校验；`x-whale-chan-request` 同源守卫；稳定错误码与状态码映射。
- **组合根与流水线（WS5b）**：启动探测、提示预载、授权门、设置热应用、暂停/恢复、订阅防抖重启、健康检查、停机顺序与锁释放；任务结果走同一 outbox。
- **七页签面板（WS6）**：概览、会话、任务、目标、人设、设置、审计；批准/拒绝/取消/重试；目标发现与校验；设置 revision 冲突恢复；只读会话；中英双语、深色主题、键盘与读屏可用。
- **文档与发布（WS7）**：重写 README 与首次配置、安装；兼容矩阵、CHANGELOG、013 安全基线、012 发布清单；面板截图（裁切去敏）；000/008 从占位补为可读。
- **真机验收（WS8）**：Windows + DSH Desktop `0.2.1-rc.5` + `dws` `1.0.66` 上完成 T0 认证/发现、T1 目标校验、T2 单条发送、T3 群内 @ 自动回复、T4 任务批准与执行；测试群目标验收后停用。

### Changed

- 设置从 WS0 的内存契约改为 SQLite 持久化；`PUT settings/:block` 必须带 revision，冲突返回 409 并带 `actualRevision`。
- 任务状态在 wire 上把领域 `approved` 映射为 `queued`（已批准、等待执行），`GET tasks?status=queued` 反向过滤。
- 健康检查的 channel 语义：禁用监控、主人暂停、无 enabled target 都算正常 `idle`；只有“应有订阅却 stopped”才是 `degraded`。
- Windows 下 `dws` 裸命令自动解析 npm shim（`PATH`、`%APPDATA%\npm`、Node 安装目录），并支持 `dws.binaryPath` 覆盖；解析结果只记录路径。
- 回复路径使用可见的 DSH 会话（replier preset），交互可在「钉钉 · <标题>」会话中回看；真实模型延迟预算放宽为分类/草稿 60s、单回合 90s。任务结果继续走 outbox 与审计。

### Fixed

WS8 真机暴露、单元测试/桩无法发现的问题：

- **`--ttl` 单位**：`dws` 要求 Go duration，目标校验从裸数字改为 `"<hours>h"`；夹具与 009 文档同步。
- **非交互发送缺 `--yes`**：发送参数固定追加 `--yes`；解析 `openMessageId` / `deliveryStatus` 回执；重复幂等键映射 `unknown`，不重发。
- **真实群事件是 snake_case 扁平结构**：归一化支持 `message_id`、`conversation_id`、`sender_open_dingtalk_id`、`content`、`event_time`、`create_time`；`conversationType` 按目标类型推断；`@ownerNick` 文本判定；群事件无 `staffId`/`atUsers` 时仍能工作。
- **回合认领与投递 id**：`TurnTracker` 改为等待下一个 `turn/start` 认领；新增 `deliveryId()` 统一 `dsh-whale-chan:` 前缀，`awaitTurnEnd` 用带前缀 id 匹配。
- **T4 结果回帖泄漏内部信息**：结果模板只保留任务标题与摘要，worker prompt 禁止输出 `Route`、工具名、会话 ID、工作区路径；会话 ID 只进审计/面板，不进入对外文本。
- 其他真机修复：owner nick 传入通道、真实模型延迟预算、输出 token 下限、发送确认与回执解析、结果回复脱敏。

### Security

- 所有管理请求要求 `x-whale-chan-request: 1`；跨源页面无法在无 CORS 预检的情况下伪造。
- AI 角标、幂等键与失败关闭：模型输出无法移除角标；同一 Outbound 只产生一条外部消息；`unknown` 不重发。
- 日志脱敏：默认不含正文、token、账号 id、clientSecret；调试摘要只输出字段名与白名单字段的截断值。
- 任务双重批准门：领域只给已批准任务建派工，`launch` handler 在执行前重查 task/approval/assignment；任一不符只写 `notice`。
- 工作区必须是绝对路径；回退路径里的 `taskId` 不能包含 `/`、`\` 或 `..`；worker 权限只接受 `workspace-write` / `danger-full-access`，其它值按窄权限处理。
- 单实例锁与模板 fail-closed：第二个实例拒绝启动；`prompts/*.md` 缺失/空白时通道、流水线与 effect 队列都不装配。
- 凭证只经 `dws` 本机授权使用，不写入仓库、设置快照或普通日志。

### Known limitations

- **无历史补拉（backfill）**：只处理插件启动后 `dws` 能消费到的消息，不补拉过去对话。
- **通知仅写审计**：任务失败、超时、投递 `unknown` 只写 `notice` 审计事件，不创建 DSH 收件箱会话；需要在「审计」或「概览」核对。
- **review 草稿没有发送路由**：v1 只生成 Draft，19 条冻结路由没有 `decisions/*` 或发送动作，面板也不展示草稿；静默/限速/手动 review 场景需主人自行在钉钉回复。
- **无收件箱会话**：会话页是只读视图，不能新建、回复或标记已读；`unreadCount` 当前恒为 0。
- **无实时推送**：概览与健康 5 秒轮询，其余页签手动刷新；没有 WebSocket/SSE。
- **任务详情字段有限**：`TaskDetail` 不含派工、结果与会话 ID；面板对可选字段做前向兼容，缺失时明确提示。
- **macOS / Linux 未验证**：当前只声明 Windows 10/11；其它平台不要按“已支持”部署。
- **`dws` 仍有 provisional 面**：群事件与回执已按 `1.0.66` 真机确认；单聊 o2o、其它版本、`--ttl` 之外的参数语义仍需逐版核对，见 [009 DWS 协议](docs/009-dws-protocol.md) §9。
- **无钉钉侧批准**：批准只在 DSH 面板；A2UI 卡片批准列入后续版本，不在 v1。
- **`unknown` 无自动重试**：投递结果不可证明时宁可人工对账，不重复打扰对方。
