# 兼容矩阵

> 当前候选：`dsh-whale-chan-assistant` `0.11.0` — **WS22（全部会话监控目标）只在分支 `feat/ws22-all-conversations`（worktree `dsh-b90ea7bd-a7df`，基线 `main` `5ad6e66` + 设计提交 `ea8e08e`/`88b9162`）完成实现、测试与文档收口，待 lead 独立审核/合并；未合并 `main`、未创建/推送 tag `v0.11.0`、未发布 npm、未创建 GitHub Release。** `engines.dsh`/`dsh.compatibility` 未改；本版只有自动化与 fake `dws` 证据，**没有真实钉钉账号订阅/收发/停止/TTL 回放/任务执行，也没有在运行中的 DSH 桌面端装载本分支**；两条全量事件键仅有本机 dws 1.0.71 的离线 catalog/schema/单键 dry-run 证据（[D] 级），详见 §5.12。tick 2 起为 v0.10.1 已合并/已打 tag 时的历史状态，保留不改写。
> 历史适用范围（v0.10.1 已合并并打 tag 时）：`dsh-whale-chan-assistant` `0.10.1`（**已合并到 `main` 并创建、推送 annotated tag `v0.10.1`（指向 `a895bf6`）；未发布 npm、未创建 GitHub Release**；WS0–WS21 实现完成）。Windows 真机 T0–T4 由 v0.1.0 完成，v0.2.0 工作区做 T3/T4 复验，v0.3.0 人设默认/预设做重载核对，v0.4.0 做发布后定向真机验活（归档 → 下一条消息），v0.7.0 做本地知识库的定向验活（真实 OntoRAG、HTTP 检索路径），v0.10.0 做 DSH `0.3.0-rc.1` 的装载/启用/面板验活；**v0.5.0 的订阅/收发链路与 v0.6.0 的回复预算/重试均尚未真机验收，v0.7.0 的知识库页签未在运行中的 DSH 桌面端复核；v0.8.0 的自聊单与目标级审批模式未真机验收；v0.9.0 的任务成果外发只有单元/集成测试与 fake `dws` 证据，真实文件发送与收件均未验证；v0.10.0 的真实钉钉收发与任务执行同样未验证；v0.10.1 完成自动化测试、Windows `.cmd` 包装对照与真实 `dws` v1.0.71/v1.0.72 的非发送 dry-run，并在用户于 2026-12-15 人工重启 DSH 后经只读 HTTP 核验运行实例报告 `0.10.1`、健康检查全绿（09:20Z；channel `idle: no enabled targets`），磁盘/元数据/运行实例三者已对齐 `0.10.1`；真实钉钉多行送达/服务端渲染、真实文件发送、旧版 v1.0.66 的 stdin 支持、真实 profile 组合与 macOS/Linux 仍未验证**。
> 最后核对：2026-12-16（Asia/Shanghai；WS22 候选实现与自动化验证；v0.10.1 运行实例历史结论保留于下文）。
>
> **权威顺序**：`package.json` 的 `engines.dsh` / `dsh.compatibility` 与 WS8 的 T0–T4 记录 > 本文 > 其它说明。本文中的“已验证”只表示在本机 Windows 环境实际跑过，不表示在所有同版本环境都成立。

## 1. 结论

| 组件          | 已验证                                                                                                                                                                                                                                                                                                                                                       | 状态                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DSH Desktop   | `0.2.1-rc.5`（历史，Windows x64）与 `0.3.0-rc.1`（2026-12-14，Windows x64 装载/启用/面板）                                                                                                                                                                                                                                                                   | 二者都是 **compatible**，`engines.dsh` 与 `dsh.compatibility` 同时声明；`0.2.1-rc.5` 本轮**没有**重跑，`0.3.0-rc.1` 有真实装载与只读路由证据（见 §5.10）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| DSH 其它版本  | `0.2.2`–`0.2.9`、其它 `0.3.x`、`0.4.x` 及以后均无                                                                                                                                                                                                                                                                                                            | 未验证；`0.2.2`–`0.2.9` 机械上落在 `engines.dsh` 的 `^0.2.1-rc.5` 区间内，但从未安装过，不要假设向前/向后兼容                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `dws`         | `1.0.66`（`f215043e`，2026-10-28）历史真机；v0.10.1 非发送 dry-run：`1.0.71`（`.exe`，`d59df157`，2026-12-03）与 `1.0.72`（npm shim，`94040e17`，2026-12-10）                                                                                                                                                                                                | 群事件/发送回执已在 `1.0.66` 上真机确认（历史）；**单聊链路（联系人发现、`open:` 出站、服务端拒绝）v0.5.0 已修复但未真机验收**。WS21 在 `1.0.71`/`1.0.72` 上只做了真实 CLI 的**非发送** `--dry-run`（`executed:false`）：接受 `--body-stdin --markdown -` 且计划回显正文保真；真实送达/渲染与 `1.0.66` 是否支持 `--body-stdin` 未验证；其它版本仍 provisional                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Windows       | 10/11                                                                                                                                                                                                                                                                                                                                                        | 已实测（开发机与桌面端）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 真机验收      | T0–T4（Windows 10/11、DSH `0.2.1-rc.5`、`dws` `1.0.66`）+ v0.2.0 工作区复验 + v0.3.0 人设默认/预设核对 + **v0.4.0 发布后定向验活（归档 → 下一条消息）** + **v0.7.0 本地知识库定向验活（真实 OntoRAG）** + **v0.10.0 的 DSH `0.3.0-rc.1` 装载/启用/面板验活**；v0.10.1 只有真实 CLI 非发送 dry-run（不是送达验收）；v0.5.0、v0.6.0、v0.8.0 与 v0.9.0 均未验收 | v0.4.0 归档链路定向通过：面板归档 3 / 原本已归档 2 / 0 拒绝 / 0 失败、generation 1→2、下一条群消息新建 g2 并回复。v0.7.0 知识库通过：3 条用例、探测 54 ms、检索 416 ms、面板 338 ms、错误 key → `unauthorized`。v0.10.0 在 `0.3.0-rc.1` 上通过：`list_bundles` 为 `0.10.0` 且无 `incompatible-version`、`set_bundle(enabled=true)` → `applied`、8 页签渲染、`overview`/`tasks`/`audit`/`health` 全 200。v0.10.1：`dws` v1.0.71 `.exe` 与 v1.0.72 `.cmd` 经生产 stdin 接缝各执行 `--dry-run`（`executed:false`、计划回显正文逐字节等于 stdin）；**不是送达验收**。**v0.5.0 的订阅/单聊修复、v0.6.0 的引用预算/自动重试、v0.7.0 的面板页签、v0.8.0 的自聊单/审批模式与 v0.9.0 的任务成果外发只有自动化测试证据；v0.10.0 的真实钉钉收发与任务执行也未验证**。见 [WS8](test-reports/WS8-live.md)、[WS9/WS10](test-reports/WS9-10.md)、[WS12](test-reports/WS12-persona.md)、[WS14](test-reports/WS14.md)、[WS14-live](test-reports/WS14-live.md)、[WS15](test-reports/WS15.md)、[WS16](test-reports/WS16.md)、[WS17](test-reports/WS17.md)、[WS18](test-reports/WS18.md)、[WS19](test-reports/WS19.md)、[WS20](test-reports/WS20.md) 与 [WS21](test-reports/WS21.md) |
| macOS / Linux | 无                                                                                                                                                                                                                                                                                                                                                           | **未验证**，不作为支持承诺                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Node.js       | 24.15.0（开发）、24.22.3（DSH Desktop `0.3.0-rc.1` 自带，Electron 44.11.5）                                                                                                                                                                                                                                                                                  | 已实测；`engines` 允许 `^22.19.0 \|\| >=24.0.0`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 单实例        | 同一 `stateDir` 一个进程                                                                                                                                                                                                                                                                                                                                     | 已实现并由测试覆盖；崩溃后锁 stale 10 秒                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 模型路由      | 宿主默认；或按回复器/执行器分别指定 provider + model + effort                                                                                                                                                                                                                                                                                                | 代码路径已测；未逐一验证所有 provider                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## 2. DSH 版本

| DSH 版本       | 状态          | 说明                                                                                                                                                          |
| -------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0.2.1-rc.5`   | ✅ compatible | 历史验证（v0.1.0–v0.9.0）：`dsh.compatibility.dshReleases["0.2.1-rc.5"] = "compatible"`，曾在本机 desktop profile 以 `link:` 方式运行；**v0.10.0 本轮未重跑** |
| `0.3.0-rc.1`   | ✅ compatible | 2026-12-14 真机装载/启用/面板验活（证据见 §5.10）：`dshReleases["0.3.0-rc.1"] = "compatible"`；`engines.dsh` 接受它                                           |
| 其它 `0.2.x`   | ⚠️ 未验证     | `0.2.2`–`0.2.9` 机械上落在 `engines.dsh` 的 `^0.2.1-rc.5` 区间内（`>=0.2.1-rc.5 <0.3.0`），但从未安装或跑过门禁；不要据此声明兼容                             |
| 其它 `0.3.x`   | ❓ 未知       | 只声明并验证了 `0.3.0-rc.1`；其它 rc 与正式版需要重新核对 `engines.dsh`、`webServer.register` 的 `auth` 默认值与客户端槽位路径                                |
| `0.2.0` 及更早 | ❌ 不支持     | 依赖的 `@deepseek-ai/*` 包版本、客户端 inject 与权限 preset 契约不同                                                                                          |
| `0.4.x` 及以后 | ❓ 未知       | 需要重新核对宿主 API、`engines.dsh`、路由 `auth` 语义与 state schema；不要在未验证时直接升级生产实例                                                          |

判断依据：

- `package.json` 的 `engines.dsh` 为 `^0.2.1-rc.5 || ^0.3.0-rc.1`；`dsh.compatibility.dshReleases` 同时标记 `0.2.1-rc.5` 与 `0.3.0-rc.1`。
- **真正的门禁只有 `engines.dsh`**：DSH `0.3.0` 的 `DshManifest` 类型已不读 `dsh.compatibility`，`plugin-compatibility` 只拿 `engines.dsh` 与宿主版本比对。`dsh.compatibility` 是本项目**自有的人类可读声明**，由 `scripts/check-pack.mjs` 逐条断言，用于让“支持哪些宿主”在仓库里可审计——不要删除它。
- `scripts/check-pack.mjs` 会校验版本、`engines.dsh` 与两条 `compatibility`，CI/本地打包门禁不会放行被改坏的兼容声明。
- 桌面端历史运行版本为 `0.2.1-rc.5`（host protocol 4）；2026-12-14 起本机桌面端为 `0.3.0-rc.1`（Electron 44.11.5，Node `24.22.3`）。

### 2.1 `0.3.0-rc.1` 的真实装载证据（2026-12-14，v0.10.0 历史）

> 以下是 **v0.10.0** 的真机装载证据；v0.10.1 未改动宿主兼容声明/路由/客户端，合并后也**未重做真机装载/发布后验证**，其证据仅到自动化门禁与真实 CLI 非发送 dry-run。

本机 DSH Desktop `0.3.0-rc.1`（Windows，Electron 44.11.5，Node `24.22.3`）。**装载口径（可复现）**：`desktop` profile 里的 `link:` 依赖指向**主检出** `E:/DSHWork/dsh-Whale-chan-Assistant`，不是本分支的 worktree；验证时把 worktree 的 `lib/` 与 0.10.0 的 `package.json` **临时放入主检出**，再在插件管理器里启用（合并后由主检出 `pnpm build` 重建正式产物）。证据：

- `plugin_manager list_bundles`：`dsh-whale-chan-assistant` version **`0.10.0`**，**没有** `incompatible-version`；rows 含 host 行 + replier preset + worker preset。
- `plugin_manager set_bundle(enabled=true)`：返回 `application: applied`，**不需要重启**。
- 面板：侧栏出现「DSH助理」，8 个页签（概览/会话/任务/目标/人设/知识库/设置/审计）全部渲染；概览健康检查全绿（`dws` 可用、状态目录 writable、数据库 schema **v2**）；设置页显示 8 个子块（监控/回复/检索/任务/任务成果投递/模型/DWS 通道/高级）与保存草稿行为。
- 页面网络：`GET /whale-chan/api/overview`、`/tasks?...`、`/audit?...`、`/health` 均 `200 application/json`；未观察到插件相关 4xx/5xx 或 console 错误。

这四条分别证明：`engines.dsh` 声明被宿主接受、bundle 可启用、客户端 bundle 在 0.3.0 上能加载并渲染、管理路由的 `auth` 声明让只读路由仍然可达。客户端槽位**类型**增强只在类型检查层起作用，它是否生效由 `pnpm typecheck` 证明，面板渲染不能替代那条证据。**没有**验证真实钉钉订阅/收发/任务执行，也**没有**在本轮重跑 `0.2.1-rc.5`。完整记录见 [WS20 报告](test-reports/WS20.md)。

升级 DSH 前：

1. 在干净 profile（非生产状态目录）安装同版本插件；
2. 跑 `pnpm check` 与 `node scripts/check-pack.mjs`；
3. 按 [012 发布](012-release.md) 的 T0–T4 重新验收；
4. 确认 `state.db` schema 没有被新宿主改写；降级时不要用新库打开旧插件。

升级 DSH 后（或升级插件后）先看三件事：插件管理器里**没有** `incompatible-version`、`set_bundle(enabled=true)` 返回 `applied`、面板能打开且任一 `/whale-chan/api/*` 只读路由（例如 `GET /whale-chan/api/state`）返回 200。第三条同时验证管理路由的 `auth` 声明：`0.3.0` 的 `webServer.register` 默认 `auth: 'required'`，漏声明会让路由进入宿主凭据认证链。任何一条不成立都先回退到上一个可用插件版本，不要在生产实例上继续调。

插件 `0.3.0` 只改人设默认值与只读预设投影，`0.4.0` 只增加会话归档与会话/工作区恢复，`0.5.0` 只修目标订阅与增加只读的订阅健康接口，`0.6.0` 只改回复后处理（正文与引用预算分离）并新增一个带默认值的设置字段，`0.7.0` 只**增加**一个可选的本地知识库检索来源（`knowledge` block、3 条路由、第 8 个页签、第六份模板），`0.8.0` 只在目标行增加一个带默认值的 `approvalMode`、在通道入站侧放开自聊单、在回复链加一个分类前回声短路，并新增一个 `decide` effect，`0.9.0` 只**增加**一条任务成功后的文件投递链路（`delivery` block、`deliver` effect、`channel.sendFile` 与只读的 `delivery` 视图，没有新表/新路由）：这些版本**都不改变 DSH 兼容声明**，`engines.dsh` 当时是 `^0.2.1-rc.5`、`dsh.compatibility` 只标记 `0.2.1-rc.5`，`state.db` schema 一直是 2，因此没有“必须升级宿主”的要求。

插件 `0.10.0`（WS20）**第一次改动 DSH 兼容声明**：`engines.dsh` 变为 `^0.2.1-rc.5 || ^0.3.0-rc.1`，`dsh.compatibility` 同时标记两个版本。它是纯宿主契约适配（装载声明、管理路由 `auth` 声明、客户端槽位增强说明符），**没有**改设置、API、schema、面板页签或任何回复/任务行为；证据、安全口径与回退见 §5.10 与 [WS20 报告](test-reports/WS20.md)。

插件 `0.10.1`（WS21，已合并到 `main` 并打 annotated tag `v0.10.1`，未发布 npm）**不改 DSH 兼容声明、依赖、管理路由、客户端或设置**。它只把文本回复的正文从 argv 移到 stdin，以修复 Windows npm `dws.cmd` 截断多行正文却回执成功的缺陷；自动化与真实非发送 dry-run 证据见 §3 与 §5.11。

各版本依赖的宿主能力写在各自小节：0.4.0 依赖 DSH 已有的归档闸门与 workspace registry 行为（`archivedSessionIds`、`archiveSession`、`list`、`attachSession`），这些在 `0.2.1-rc.5` 上存在；0.5.0 只用到已有的 HTTP 路由与 `session/event` 之外的通道能力，不新增宿主依赖；0.6.0 只改 `src/brain/reply.ts` 的纯文本后处理与 `src/app/effects-chat.ts` 的一次重试，不新增宿主 API；0.7.0 只用 Node 内置 `fetch` 与既有 HTTP 路由，**不依赖 DSH 的 MCP 能力**，也不新增宿主 API；0.8.0 不新增宿主 API，`decide` 只是既有 effects 队列的新 kind，自聊单复用既有 `dws event consume` 事件形状；0.9.0 不新增宿主 API，`deliver` 是既有 effects 队列的新 kind，文件发送复用既有 `dws chat +messages-send` 子进程端口。其它 rc 版本需要重新核对后再声明。

## 3. `dws` 版本

| `dws` 版本 | 状态                                   | 说明                                                                                                                                                                                                                                                                                                       |
| ---------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `1.0.66`   | ✅ 历史实测（单行发送）                | 事件键、`event consume` 参数、`+messages-send`、`auth status` 按该版本 help/实测实现；Windows npm shim 已实际解析；**是否支持 `--body-stdin` 未知**，历史 T2 只发过单行正文（`--markdown <正文>` argv，现已退役）                                                                                          |
| `1.0.71`   | 🧪 仅帮助 + 非发送 dry-run             | `.exe`（`C:\Users\admin\.dsh\cache\dingtalk\desktop\dws-1.0.71-win32-x64\dws.exe`，`d59df157`，2026-12-03）；help 提供 `--body-stdin --markdown -` 并称 stdin 正文 ≤256 KiB；经生产 stdin 接缝的 `--dry-run` 接受该形状、计划回显正文与 stdin 逐字节相等（`executed:false`）；**真实发送/渲染/超限未验证** |
| `1.0.72`   | 🧪 仅帮助 + 非发送 dry-run（npm shim） | npm 全局 `dws.cmd`（`C:\Users\admin\AppData\Roaming\npm\dws.cmd`，`94040e17`，2026-12-10）；同样接受 `--body-stdin --markdown -` 的非发送计划并保真回显；npm shim 会截断多行 argv（自动化 `.cmd` 对照复现）；**真实送达未验证**                                                                            |
| 其它 1.0.x | ⚠️ provisional                         | 解析器对 snake_case / camelCase 做别名兼容，但字段集合、回执字段与 `--ttl` 语义未逐版验证；先跑 T1 只读观察                                                                                                                                                                                                |
| 更早版本   | ❌ 未验证                              | 事件键或 `--ai-tag`/`--idempotency-key` 可能不存在；不要降级后直接订阅                                                                                                                                                                                                                                     |

WS8 已在 Windows + `1.0.66` 上确认：群事件键与 snake_case 扁平字段（`message_id`、`conversation_id`、`sender_open_dingtalk_id`、`content`、`event_time`、`create_time`）、`@ownerNick` 文本判定、`+chat-search`、`--ttl` 需 Go duration、非交互发送需 `--yes`、`openMessageId`/`deliveryStatus` 回执，以及重复幂等键返回 `CONFLICT_ERROR` 时按 `unknown` 处理。这些是**历史**结论：WS21 起文本发送形状改为 stdin，真实送达只在 `1.0.71`/`1.0.72` 上以非发送 dry-run 核对过新形状，`1.0.66` 对新形状的支持未知。以下内容仍 provisional，真机 T1/T2 必须逐项核对（详见 [009 DWS 协议](009-dws-protocol.md) §9）：

- 单聊（o2o）订阅与出站链路：v0.5.0 已按“事件只带 `sender_open_dingtalk_id` → 发送走 `--open-dingtalk-id`”修好，并用 `contact user search` 代替 `+chat-list --types p2p` 发现联系人；**尚未在真实账号上跑通**，`o2o` 事件键的 ready 也未实测；
- `contact user search --format json` 的字段形状只在一次排查中实测（含 `userId`/`openDingTalkId`），同名/重名与分页未验证；
- `auth status --format json` 的账号 id 字段别名与过期时间格式（T0 只用 `user_name` 做 ownerNick）；
- Windows 上关闭 stdin 能否优雅结束订阅，以及 `event stop <id> --yes` 的实际语法；
- `--profile` 在 `event consume` / `auth status` / `send` 上的位置；
- 群目标“订阅全部消息 + 本地 mention 过滤”的权限前提；
- 群事件不含 `staffId`/`atUsers`/`conversationType`/`title`；发送者白名单在群场景需按 `sender_open_dingtalk_id` 配置。
- WS21 新发送形状：真实账号下的送达/服务端渲染、stdin 正文真实上限（help 称 256 KiB）与超限错误、`--profile`+stdin 真机组合；旧版 `1.0.66` 是否支持 `--body-stdin`。

## 4. 操作系统与运行时

| 项            | 已验证               | 说明                                                                                                      |
| ------------- | -------------------- | --------------------------------------------------------------------------------------------------------- |
| Windows 10/11 | ✅                   | 路径解析、npm shim、`cross-spawn`、`node:sqlite`、`proper-lockfile` 均在本机运行                          |
| macOS         | ❌ 未验证            | 代码没有 macOS 专属分支；`dws` 安装方式、信号语义与路径大小写需要重新验证；不要在 mac 上宣称已支持        |
| Linux         | ❌ 未验证            | 同上；另外 `dws` 的安装/授权与桌面端支持范围未确认                                                        |
| Node 24       | ✅ 24.15.0 / 24.22.3 | 使用内置 `node:sqlite`（`DatabaseSync`），无需原生编译；`engines` 仍允许 22.19+，但 22.x 未实测           |
| pnpm          | ✅ 11.4.0            | `pnpm install --frozen-lockfile`、`pnpm check`、`pnpm pack:check` 通过                                    |
| 模型 provider | ⚠️ 取决于宿主        | 留空 = 宿主默认；填 `provider/model/effort` = 只注入新会话，不修改全局默认；未逐一验证每个第三方 provider |

## 5. 单实例与持久化

- 同一 `stateDir` 只允许一个插件实例；第二个实例启动直接失败（`state directory is already in use`），不会排队重试。这是有意的：两个进程同时消费同一账号的事件会重复回复。
- 锁为目录 `<stateDir>/.lock`，stale 阈值 10 秒；不要在运行时手删。
- SQLite schema v2（13 张表，WAL）。打开更高版本数据库会拒绝，不降级；备份/恢复见 [006 部署](006-deployment.md) §9.4。
- 单实例与 schema 版本均不随 DSH/`dws` 版本变化而放宽。

### 5.1 工作区布局（v0.2.0）

- **一个会话一个目录**：`<root>/conversation-<sha256(threadKey) 前 16 位>`；`<root>` 取 `tasks.workspaceRoot`（展开 `~` 后必须是绝对路径），否则 `<stateDir>/workspaces`。回复器会话与该会话派生的每个任务共用同一目录。
- **目录名稳定**：同一 `threadKey` 的摘要固定，重启、升级与改标题都不会换目录；`tasks.workspaceRoot` 改成新根只影响之后解析出的路径，旧目录原地保留。
- **布局版本只进会话 id**：`WORKSPACE_LAYOUT_VERSION`（当前 `v2`）折进回复器会话 id，升级后第一次回复新建 `whale-reply-*` 会话；`state.db` schema 仍是 2，没有额外迁移，因此 v0.1.0 与 v0.2.0 可以打开同一个库。降级到 v0.1.0 时回复器回到 `<stateDir>/workspace`，`workspaces/` 与其中的文件保留但不再被使用。
- **DSH registry 幂等**：目录先 `mkdir -p` 再 `workspaceRegistry.create(path, title)`；已按同一 path 注册时只更新标题，不新建第二条记录。目录被手动删除后，下一次预建会重建目录并重新注册。
- **不随目标删除而回收**：停用/删除目标不会删除目录或注册记录，因为同一会话可能经其它目标到达，历史属于主人。

### 5.2 人设默认与预设（v0.3.0）

- **默认是空人设**：`EMPTY_PERSONA` 只保留 `name = 鲸鱼酱`，`identity`、`tone`、`signature`、`knowledge` 为空，`rules`、`samples` 为空数组，`language = auto`；回复语气回落为产品默认的中性风格。
- **蓝白鲸鱼女仆是可选预设**：`PERSONA_PRESETS` 当前只有 `whale-maid`，只出现在 `GET /whale-chan/api/persona` 的 `defaults` / `presets` 只读投影里，不落库、不会自动启用。启用必须由主人点「载入预设」→ 检查 → 保存（`PUT settings/persona`）。
- **旧 persona 行保留**：升级不迁移、不覆盖已保存的人设；从未保存过人设（块缺失）的安装才采用空默认。想清空旧的自定义内容，需要手动「恢复默认（空人设）」并保存。
- **不改变存储与协议**：persona 仍是 `settings.persona` 单一来源，`state.db` schema 仍是 2；新增的两个字段只是接口投影，旧 host/旧 panel 忽略即可。预设正文与来源见 [014 人设默认值与预设](014-persona-defaults.md)。

### 5.3 会话归档与恢复（v0.4.0）

- **归档集合由 DSH 持有**：插件只读 `workspaceRegistry.archivedSessionIds`、调用 `archiveSession` 并枚举 registry/sessionPersistence；没有自己的归档表，`state.db` schema 仍为 2。
- **generation 存 KV，不是 schema**：`session.reply-generation:<threadKey>` 与 `session.worker-generation:<base>` 两行只增不减。`g0` 与 v0.3.0 的会话 id 逐字节一致，所以**升级不换会话**；只有归档（或被闸门拒绝）才前进到 `g<n>` / `<base>-g<n>`。
- **回退到 v0.3.0 兼容但会失去自愈**：旧版本忽略 generation 行，按 `g0` 解析会话；如果这些 `g0` 会话已被归档，旧版本的回复会被归档闸门挡住。回退前先读 [012 发布](012-release.md) §8 第 5 条。
- **归档不删数据**：目录、文件与会话日志保留，不提供 unarchive；在 DSH 手动 unarchive 旧会话不会回退 generation，旧上下文不会自动恢复。
- **定向真机验活（2026-11-04）**：归档后的 `ArchivedSessionGate` 行为已真机确认——归档当前回复器后，下一条群消息创建新会话并正常回复，旧会话目录保留；证据见 [WS14-live](test-reports/WS14-live.md)。仍未真机覆盖：`stopActivity=true` 的真实取消、任务 worker 归档、DSH 手动移除工作区后的重建/attach、单聊、多目标并发、Windows symlink/realpath（仅 fake 覆盖）；完整 T3/T4 未重跑；macOS/Linux 未验证。自动化限制见 [WS14 报告](test-reports/WS14.md) §7。

### 5.4 目标订阅与单聊修复（v0.5.0）

- **不改变存储**：`state.db` schema 仍为 2，当时设置 9 个 block / 57 个字段（v0.6.0 起 58 / 9，v0.7.0 起 60 / 10），没有新表、新列或迁移；`GET channel` 是只读投影，不落库。
- **`dm` 目标 id 的形态变了**：只接受对端 `userId` 或 `open:<openDingtalkId>`；`cid…=`（会话 ID）在本地即判 `invalid-target`。v0.4.0 及更早通过「单聊」发现写入的会话 ID 行，升级后订阅不会建立，必须改填——这是行为变更，不是数据迁移。
- **`mentionOnly` 从“存了但没用”变成生效**：群消息在目标行或全局 `reply.requireMentionInGroups` 任一为真时要求 @。原本靠“全局关闭 + 行内 true”回复全部群消息的配置，升级后只回 @ 消息；把行内开关关掉即可恢复。
- **订阅失败不再静默**：服务端拒绝被记进 `lastError`（脱敏、单行），`GET channel` 与目标页「订阅」列可见；连续 3 次无 `retry_after_seconds` 的拒绝会停止自动重启（`state=failed`），不再无限重试。
- **未真机验收（诚实标注）**：以上行为都由单元测试与假 `dws` 夹具覆盖（63 files / 880 tests），**没有**在真实账号上验收。`at-me` 订阅本身曾在修复前以 `--ephemeral` 探测到 ready；`at-me`+`group` 同群去重、单聊订阅与单聊出站回复仍未真机确认。真机清单见 [012 发布](012-release.md) §6 与 [WS15 报告](test-reports/WS15.md)。
- **回退**：回到 v0.4.0 可打开同一个库；`GET channel` 消失、`mentionOnly` 重新失效、单聊发现重新产出会话 ID 候选，但已改正的 `userId`/`open:<id>` 目标仍然可用。

### 5.5 回复预算与单次自动重试（v0.6.0）

- **行为变更：正文与引用预算分离**：`persona.maxReplyChars` 只约束正文；引用脚注有独立上限 `CITATIONS_MAX_CHARS`（600 码点），超出时逐行取舍（整行放得下就保留、放不下就跳过），一条都放不下则整体丢弃，**不会再截短或清空正文**。升级后，此前因引用过长被 `compose:empty` 丢掉的消息会开始正常回复；被跳过的引用在聊天里只表现为“少了几条参考”。
- **行为变更：默认一次自动重试**：`reply.autoRetry`（默认 `true`）让 `empty`/`sanitized_empty`/`model_error` 最多多调用一次模型，第二次仍失败才 `defer`；`timeout` 与 `echoes_system_prompt` 不重试。重试只累加 `decisions.attempts` 并写 host 日志，不覆盖分类 `reason`、不产生新的领域事件。关掉开关即回到“一次失败即 defer”。
- **无 schema / API / DSH 依赖变化**：`SCHEMA_VERSION` 仍为 2，当时管理 API 仍 21 条（v0.7.0 起 24 条），`engines.dsh` 与 `dsh.compatibility` 不变，没有新依赖；设置字段 57 → 58（`reply.autoRetry`），`docs/011-settings-contract.md` 由生成器重出。
- **未真机验收（诚实标注）**：以上行为由单元测试覆盖（63 files / 894 tests），**没有**在真实账号上触发过“长引用 + 失败重试”。真实模型重试后的草稿差异、真实来源长度下的引用取舍表现均未实测，见 [WS16 报告](test-reports/WS16.md)。
- **回退**：回到 v0.5.0 可打开同一个 `state.db`；`reply.autoRetry` 对旧 schema 是未知字段，v0.5.0 启动时会把整个 `reply` block 回退默认并记 warning——回退前先记录该 block 的自定义值，回退后重新保存。回退后引用重新挤占正文预算，长引用场景会再次丢回复。

### 5.6 本地知识库 MCP（v0.7.0）

- **附加式功能**：新增 `knowledge` block（`enabled` + 最多 3 台服务器）、3 条路由、第 8 个面板页签与第六份模板 `prompts/knowledge.md`；**未配置即 no-op**，回复提示词与 v0.6.0 逐字节一致。设置 58/9 → **60/10**，管理 API 21 → **24 条**。
- **无 schema 迁移**：`SCHEMA_VERSION` 仍为 2，没有新表或新列；`knowledge` 行缺失时读取默认值（`enabled=true`、`servers=[]`），因此升级后**不需要重新保存设置**，也不需要重放历史消息。
- **无 DSH 依赖变化**：只用 Node 内置 `fetch` 与既有 HTTP 路由，`engines.dsh` 与 `dsh.compatibility` 不变；宿主不需要提供 MCP 能力。
- **回退到 v0.6.0**：可打开同一个 `state.db`；`knowledge` 行会被视为未知 block，记一条 `unknown settings block was ignored` 警告（健康检查的 `settings` 可能显示 degraded），但**该行保留、API key 不会被清除**——临时回退后重新升级即可继续使用；确定弃用时需自行清理并在 MCP 服务端吊销密钥。旧面板不显示知识库页签，也不会调用三条新路由。
- **定向验活（2026-11-30）**：真实本地 OntoRAG MCP 上 3 条通过（探测 54 ms、检索 416 ms、面板 338 ms、`facts` 非空、0 篇文档；错误 key → 每台 `unauthorized`，输出不含 key）。**只覆盖 HTTP JSON-RPC（含 SSE）与检索路径**：没有在运行中的 DSH 桌面端复核页签（组件测试覆盖），没有验证其它 MCP 服务器、stdio、OAuth 与 `resources/*`，也没有在真实钉钉群消息上触发过一次“带知识库的回复”。**严格有状态服务器与不关闭的 SSE 流是已知限制**（初始化后不发 `MCP-Protocol-Version`/`DELETE`；SSE 必须在回答帧后关流）。见 [WS17 报告](test-reports/WS17.md)。
- **边界**：知识库内容按数据处理、文档标题不会变成 URL/引用；只调主人指定的一台只读查询工具；响应 ≤512 KiB、每台 1–30 s；无独立审计、无重试/熔断。详见 [015](015-knowledge-mcp.md) 与 [013](013-security.md) §12。

### 5.7 目标级审批模式（v0.8.0）

- **行为**：`targets.rows[].approvalMode` 取 `manual` / `auto-approve` / `auto-reject`。`manual` 保持人工批准；`auto-approve` 在任务**捕获后立即**调用 `approveTask({ by: 'approval-mode' })`，并 enqueue 与 HTTP 批准路由完全相同的 `launch`（同一 `assignmentId`、同一会话工作区）；`auto-reject` 在捕获后立即 `rejectTask({ by: 'approval-mode' })`，不派工、不建会话。自动决定记录 `approvals.decided_by = 'approval-mode'`；人已经决定过的任务被静默跳过，过期等拒绝会留下一条 `task_decision_refused` 通知（`reason` 为稳定错误码，如 `approvalExpired`），不重试。
- **解析时点与顺序**：模式在**捕获时**解析并写进 `decide` effect 的 payload，之后改设置不回溯、崩溃重试也不会改变决定。解析顺序与回复闸门相同（at-me 行 → `group:<cid>` 行 → 创建线程的行），都不命中时回退 `manual`。
- **默认**：`manual`。旧数据库里没有该字段的目标行按 `manual` 解析，因此**升级本身不会让任何任务被自动决定**；自动模式必须由主人在「目标」页显式选择并保存。管理 API 仍 24 条，设置仍 60 字段 / 10 block（`approvalMode` 是行内字段，不是叶子字段），schema 仍 2，locale 中英各 649（较 v0.7.0 +6）。
- **回退到 v0.7.0（重要）**：v0.7.0 的目标行 schema 是 **strict**，会把 `approvalMode` 当成未知字段，于是**整个 `targets` block 在内存中回退默认值（`rows=[]`）**，并记录一条“存储值不再匹配 schema，默认值生效”的健康 warning；回退期间通道因此没有目标、不会订阅。**回退前先记录目标行；回退期间不要重新保存目标块**（那会用空行覆盖库里的真实配置）。库里的行不会被删除，重新升级到 0.8.0 即可恢复。
- **回退后的行为差异**：面板少「审批模式」一列；自动批准/拒绝不再发生（因为没有字段）；回退期间尚未执行的 `decide` effect 因为没有处理器而停在 `waiting`，重新升级后仍按捕获时的模式裁决，但只接受 `awaiting-approval` 任务。消息、任务、批准、审计与会话都不受影响。

### 5.8 自聊单（v0.8.0）

- **行为**：通道的 self 过滤只对一种形态放行——目标 `kind === 'dm'`、目标 id 去空白后等于主人的 `userId`、且 owner id 非空。此时主人自己账号下发的事件不再判 `self`，会进入回复链路；群、@我、其它单聊仍按 `sender-is-owner` 丢弃。分类前新增回声短路：助手自己的回复作为入站事件回来时直接 `defer(reason=echo)`，每个回合一次回声事件、**零分类调用**，也不会被分类成任务；`compose` 保留原有回声检查作为其它线程的兜底。
- **默认**：没有新设置、默认不启用。要使用它，需要在目标页新增 `dm` 行并把 id 填成主人自己的 `userId`；`open:<openDingtalkId>` 形态**不**享受例外（通道拿不到主人的 open id，无法证明是自己），空 owner id 也绝不放行。
- **边界**：这是通道层的收窄例外，不放宽发送者名单、广播过滤、群 @ 规则、防环上限或任务批准；自聊单里的任务仍按该行的 `approvalMode` 裁决（默认人工）。
- **回退到 v0.7.0**：自聊单重新被 self 过滤（主人自己账号发的消息全部丢弃），分类前的回声短路消失（回声会在 `compose` 被兜底丢弃，但每个回合多花一次分类调用）。没有 schema、设置或 API 变化需要处理。

### 5.9 任务成果外发（v0.9.0）

- **行为**：任务说明明确要求把成果交给某人/某群时，worker 在最终汇报末尾写一个 `whale-delivery` fenced JSON 清单（`recipients` + 工作区内相对路径 `files`）。任务成功后，插件校验文件（真实路径必须在任务工作区内、普通文件、数量 ≤5、单文件 ≤20 MiB，均可配置）、把收件人解析成具体地址（显式 id 优先；名字只在唯一精确匹配时使用），再经 `dws chat +messages-send --msg-type file` 一个文件一条消息地发送。任务批准即视为对清单的授权，不再二次确认。
- **默认与触发**：`delivery` block 默认 `enabled=true`（接收人/文件上限 5、单文件 20 MiB）。默认开启只表示“允许投递”，**没有清单的任务零动作**——不写记录、不发消息、任务详情也不多出投递区块。只有任务说明要求外发时才可能出现清单。
- **失败语义**：投递是成功之后独立的一次运行（`done` / `skipped` / `failed`）。失败、未确认、文件缺失/越界、收件人无法唯一解析都写在任务详情的只读投递区块与审计里；**任务仍是 `succeeded`**，完成回帖照常。`unknown`（回执无法证明）永不重发，`failed`/`gone` 也不自动重试；`delivery.enabled=false` 或 `dryRun` 记为 `skipped`。
- **无 schema / 路由 / 宿主依赖变化**：`SCHEMA_VERSION` 仍为 2，没有新表或新列（投递记录在既有 `kv` 表）；管理 API 仍 24 条，`GET tasks/:id` 只多一个只读 `delivery` 字段；`deliver` 只是既有 effects 队列的新 kind。设置 60/10 → **64/11**，locale 中英各 649 → **705**（`meta` 除外 704，新增 56）。
- **回退到 v0.8.0（重要）**：可打开同一个库，但 0.8.0 的执行器**不会剥离清单块**，worker 写出的 `whale-delivery` JSON 会留在 `summary` 并可能进入群回复；0.8.0 没有 `deliver` handler，已排队的投递会停在 `waiting`，重新升级后按摘要与槽位幂等继续（已发送的不会重发）；`delivery` 设置行对 0.8.0 是未知 block，会被忽略并记 warning，但行保留、重新升级后恢复，回退期间不要重新保存设置。已经发出的文件不能撤回。
- **未真机验收（诚实标注）**：文件发送只有单元/集成测试与 fake `dws` 夹具证据；真实账号的文件上传、大小上限、回执字段、群/单聊权限差异与慢速上传行为都未验证。投递记录无 TTL，面板没有重发入口；`assignmentEnded` 与 `deliver` 入队之间崩溃会丢清单。见 [WS19 报告](test-reports/WS19.md)。

### 5.10 DSH 0.3.0-rc.1 兼容（v0.10.0）

- **装载声明**：`engines.dsh` 从 `^0.2.1-rc.5` 改为 `^0.2.1-rc.5 || ^0.3.0-rc.1`；`dsh.compatibility.dshReleases` 保留 `0.2.1-rc.5: compatible` 并新增 `0.3.0-rc.1: compatible`。旧声明在 `0.3.0-rc.1` 上会被 `plugin-compatibility` 判 `incompatible-version` 并停用整个 bundle——这是 v0.9.0 在 0.3.0 上完全不可用的唯一原因。
- **管理路由的 `auth`**：`0.3.0` 的 `webServer.register` 默认 `auth: 'required'`，本插件的 `/whale-chan` prefix 路由原先没有声明。现在由 `src/app/http.ts` 的 `managementRoute()` 显式返回 `{kind:'prefix', path:'/whale-chan', auth:'anonymous', handler}`。`anonymous` **只跳过宿主的凭据认证**：宿主 `webserver/authorize` 的 Host/Origin 信任栅栏仍在前面，插件自己的 `x-whale-chan-request: 1` 守卫仍是 handler 内的准入判断，服务仍不发 CORS 头、不处理 preflight。**这不是新增匿名暴露面，也没有降低安全性**——它与 v0.9.0 的威胁模型相同。`0.2.1-rc.5` 的 `register` 会忽略 `auth` 键，运行时行为不变。
- **客户端槽位**：`0.3.0` 把槽位类型增强合并到 `@deepseek-ai/dsh-client-ui-slots/client`，`src/client/locale.ts` 的 `declare module` 说明符随之改变。槽位名、`MainPanelId`、`SidebarPanelIconOwnerProps`、`sessions`/`uiWorkspace`、locale 命名空间与 `tsdown` 的 external 清单都没有变；React 19 由宿主的 `dsh-client-ui-react` 提供，插件仍只 external `react` / `react-dom` / `react/jsx-runtime`。
- **无行为变化**：设置仍 **64 字段 / 11 block**、管理 API 仍 **24 条**、`state.db` schema 仍 **2** 且无迁移、面板仍 **8 个页签**、`cordis.patch.yml` 未改；设置页仍走插件自有 HTTP 契约（不是 DSH 设置窗口）。
- **自动化证据**：`pnpm test` 为 **74 files（73 passed + 1 skipped）/ 1180 passed / 3 skipped**（较 v0.9.0 的 73 files / 1178 passed 增加 `tests/host-route.spec.ts` 的 2 例）；`typecheck` 0 错误；`pack:check` 16 artifacts / icon 711 bytes / 版本断言 `0.10.0`；`docs/011` 生成无差异。
- **真机证据（2026-12-14）**：见 §2.1——`0.3.0-rc.1` 接受并启用 `0.10.0`，8 页签渲染，`overview`/`tasks`/`audit`/`health` 四条只读路由全部 `200 application/json`。**真实钉钉收发与任务执行未验证**。
- **回退**：回到 v0.9.0 在 `0.3.0-rc.1` 上会**重新被拒绝装载**（它的 `engines.dsh` 只接受 `^0.2.1-rc.5`），因此 0.3.0 宿主上只能用 0.10.0 或更新版本；数据层无影响（schema 仍 2，设置/任务/投递记录都能被 0.9.0 打开）。回到 `0.2.1-rc.5` 宿主不受本版影响。
- **未验证**：`0.2.2`–`0.2.9`、其它 `0.3.x`、`0.4.x` 及以后；`0.2.1-rc.5` 本轮没有重跑；macOS/Linux。设计与取舍见 [WS20 PR](pr/WS20-dsh-0.3-compat.md)。

### 5.11 文本正文经 stdin 发送（v0.10.1 / WS21，已合并到 main 并打 annotated tag v0.10.1，未发布 npm）

- **行为变更**：普通回复与任务完成回帖的文本正文不再作为 `--markdown <正文>` 的 argv 元素，而是经 `--body-stdin --markdown -` 由子进程 stdin 接收。正文以 UTF-8 原文写入并结束（EOF），不 trim、不增删换行。无单行特例、自动回退或配置开关；文件发送与无正文路径未改。旧 `buildSendArgs` 与 argv 正文退役。
- **根因与修复**：Windows npm `dws.cmd` 批处理展开把含换行的 argv 截到首行，`dws` 仍 exit 0 并返回 `delivered` 回执；旧路径因此静默丢正文。新路径的 argv 不含正文，runner 缺 `runWithInput` 时 spawn 前 `failed`、不调用 `run`；EPIPE/子进程不读 stdin/超时/无回执仍按退出码与回执分类，`unknown` 不重发；生产日志/错误不落正文，测试 fake 临时 ledger 在用例后清理。
- **合并、tag 与发布**：已通过 PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）以 merge commit `8ab09072396ac01e18016d820f800ee10c380179`（`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）合并到 `main` 并同步 `origin/main`；来源分支 `fix/ws21-dws-body-stdin` 与 worktree 目录 `dsh-dd38669f-2b5e` 仍保留未删除。**annotated tag `v0.10.1` 已创建并推送 `origin`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800）；未发布 npm、未创建 GitHub Release**；后续文档/坐标回填提交在 tag 之后，见 git log/PR，tag 保持固定。合入后主检出已由 `main-rebuilder` 独立重建并验证（见 [WS21 报告](test-reports/WS21.md) §4.5；官方 `pnpm format:check` 在主检出因被忽略的嵌套 worktree 副本 exit 1，属环境性非绿项）；发布后独立验证未做（用户报告已人工验证；助手未独立查看具体消息，自动化/运行时激活证据不等同独立消息验收），合并坐标回填提交见 git log。
- **运行时复核（2026-12-15）**：用户已人工重启 DSH；重启后 09:20Z 只读 HTTP 核验（新 GUI URL `http://127.0.0.1:62313`）运行实例 `GET /whale-chan/api/state` 报告 `version:"0.10.1"`、`startedAt:"2026-12-15T09:17:57.002Z"`（=17:17:57 Asia/Shanghai，晚于重建产物 mtime `08:59:30.191Z`；此前旧实例为 `05:59:43.984Z`/`0.10.0`）；`GET /health` 为 `ok:true,status:"ok"`，各项检查 ok（channel `idle: no enabled targets`、dws 授权有效、effects 0 pending/0 dead 等；`binaryPath:"dws"` 是运行时自报解析结果，不推断具体 `dws.exe` 版本）。磁盘/元数据/运行实例三者已对齐 `0.10.1`。真实钉钉送达/渲染仍未验证，未真实发送/订阅。详见 [WS21 报告](test-reports/WS21.md) §4.6。
- **无契约变化**：设置仍 **64 字段 / 11 block**、管理 API 仍 **24 条**、schema 仍 **2** 且无迁移、面板仍 **8 页签**；`src/client/**`、`locale/**`、`settings` schema/fields、`engines.dsh` 与 `dsh.compatibility` 零变化；`docs/011` 生成 64 字段且无差异；`npm pack` 16 artifacts / icon 711 bytes。版本仅 `package.json`、`PLUGIN_VERSION`、`check-pack` 三处 0.10.0 → 0.10.1。
- **自动化证据**：`pnpm check` exit 0——**75 files（74 passed + 1 skipped）/ 1219 passed / 3 skipped**（v0.10.0 为 74 / 1180 / 3；+`tests/channel-send-stdin.spec.ts` 20 条与既有通道 spec 19 条）；Windows 真实 `.cmd` 批处理包装 + fake `dws` 对照：旧 argv 多行正文只到首行「第一行中文」且 exit 0 delivered，新 stdin 路径 >128 KiB 多行中文/CRLF/LF/emoji/前导 `-` 逐字节相等。
- **真实 CLI 证据（仅非发送）**：`dws` v1.0.71 `.exe` 与 v1.0.72 `.cmd` 经生产 `createRunner().runWithInput`/`buildSendRequest`，默认配置、合成目标/key，执行 4 次带 `--dry-run` 的计划：exit 0、`executed:false`、`preview_kind:"plan"`、计划 `content` 解码后 `.text` 与 98-byte 合成 stdin（SHA-256 `2005496666d14ca9bb2bdaee817b5e96cac451bda843f5253b6f7632ea043f31`）逐字节相等。**没有真实发送、订阅、设置修改或授权**。
- **未验证**：真实钉钉送达与服务端渲染；真实 256 KiB 上限/超限；`dws` v1.0.66 的 `--body-stdin` 支持；真实 `--profile`+stdin（仅 fake；真实 dry-run 无 profile）；macOS/Linux；真实文件发送（本版未改也未验证）。
- **回退**：可回 0.10.0，无数据障碍（schema 仍 2）；但会重新暴露 Windows `.cmd` 多行正文截断缺陷。设计与证据见 [WS21 PR](pr/WS21-dws-body-stdin.md) 与 [WS21 报告](test-reports/WS21.md)。

### 5.12 全部会话监控目标（v0.11.0 / WS22，分支 `feat/ws22-all-conversations` 实现候选，未合并 main、未打 tag、未发布 npm）

- **版本状态**：`0.11.0` 只在分支 `feat/ws22-all-conversations`（worktree `dsh-b90ea7bd-a7df`，基线 `main` `5ad6e66` + 设计提交 `ea8e08e`/`88b9162`）完成实现与自动化验证，待 lead 审核合并；**未在 `main`、未创建/推送 tag、未发布 npm**。`engines.dsh` 与 `dsh.compatibility` 未改（声明未变：DSH `0.2.1-rc.5` / `0.3.0-rc.1`；本轮对这两个宿主都没有新装载证据）。
- **产品变化**：目标页可添加/开启/关闭/删除「全部会话」逻辑目标（`kind='all'`，`id` 固定 `@all`、至多一条、缺省 `replyMode='review'`、`mentionOnly=true`、`approvalMode='manual'`）。启用时通道启动两条独立单键全量订阅（`user_im_message_receive_group_all` / `user_im_message_receive_o2o_all`，各一子进程、独立 ready/重启/清理），对外 `health()` 聚合为一条 `targetId='@all'`、`kind='all'` 的 `TargetHealth`；消息归一化为具体 `group`/`dm`（`targetId='@all'`），沿用既有策略/工作区/去重/审批；分类前早停只在治理行是启用的 `all` 行且未 @ 群消息时（模型前 `defer(not_addressed)`，仍落库）；`all` 不继承自聊 `dm` 例外、不预建聚合目录、不可归档（`per_conversation_workspace`）；无标题全量群线程标题 `@全部` 加线程摘要，任务工作区忽略 `all` 行备注。关闭/删除只停订阅、不删历史；第一版不做开启时间水位。
- **兼容性风险/回退**：`state.db` schema 仍 v2 无迁移、设置仍 64 字段/11 block、管理 API 仍 24 条、面板仍 8 页签、依赖/`cordis.patch.yml` 未改；旧三类目标行缺省 `replyMode` 仍 `auto`、`SETTINGS_DEFAULTS` 快照不变。**旧版（≤0.10.1）的 strict schema 不识别 `kind='all'`**：带 `all` 行回退时旧版读 `settings` 会把整个 `targets` 块回读为默认 `rows=[]` 并记录 warning；不保存目标块时库中原始行保留、重新升级可恢复，回退期间不要保存目标块。建议回退前先停用/移除 `all` 行。DSH/`dws` 版本要求不因本版提高。
- **`dws` 证据等级（仍 [D]/provisional，绝不是真机验收）**：两条全量事件键只在本机 `dws 1.0.71`（`.exe`）上核对过离线证据：`event list --category im` 显示两键存在、enabled、`rule_type=all`、无 required params；`event schema <key> --flatten` 对两键给出相同字段集合（`type` 为固定事件键用于区分流；含 `conversation_id`、`sender_open_dingtalk_id`、`sender`、`content`、`message_id` 等，无 `sender_staff_id`/`conversationType`/标题）；各自单键 `event consume <key> --flatten --ttl … --dry-run` 通过。**真实账号订阅注册、两条并发订阅的权限/限流、真实群/单聊消息收发、停止、`--ttl` 断线回放、真实热路径排序/重复投递、真实字段形状以及 `1.0.66`/`1.0.72` 上两键是否存在均未活体验证**；自动化测试只证明 fake `dws` 与本地逻辑（含两条 argv、两次 `--dry-run`、失败流前缀、独立故障/清理的 fake 证据）。
- **发送者名单/自消息过滤边界（未活体验证，SF-1/SF-2）**：名单只按通道交付的 `senderId` 去空白全等匹配——事件只有 `sender_open_dingtalk_id` 时 `senderId` 即该 open id，按通讯录 `userId` 填的条目不命中（`blockedSenders` 不会屏蔽、`allowedSenders` 仅含 userId 时 fail-closed）；要配名单需填事件交付的 open id（设置页仅纯字符串手填，无发现/映射 UI，真实可用性未验证）。本地自消息过滤依赖 `ownerUserId` 等值或 `ownerNick` 与事件昵称严格相等的兜底（auth 返回 staff id 而全量事件只有另一 open id 时仅剩昵称兜底）；真实 auth/事件字段对应与主人自己的消息被过滤须在真实账号验证，未验证前不能当作保证。dws skill 文档所称上游 self-loop 过滤未由本插件真机验证。详见 [002](002-authorization.md) §11.5/§11.6。
- **独立审核修复**：ws22-reviewer 无 blocker；按 lead 方案新增 `fix(ws22): address independent review findings`：N-3 全量 DM 绑定只认 dm 行、N-4 已有 all 行时其它行 all 选项禁用；最终自动化 75 passed + 1 skipped files / 1317 passed + 3 skipped、聚焦 16 spec 421 passed。
- **未验证的宿主/平台面**：未在运行中的 DSH `0.3.0-rc.1`（或 `0.2.1-rc.5`）桌面端装载/重载本分支 bundle，未人工点击新增的目标行 UI；Windows 上只运行自动化/构建，macOS/Linux 未验证。`pnpm build` 成功与 `pnpm pack:check` 16 artifacts / icon 711 bytes 只说明包可构建/清单完整，不构成本机装载或真机验收。
- **自动化证据摘要**：`pnpm typecheck` 通过；`pnpm test` **75 passed + 1 skipped（76 files）/ 1317 passed + 3 skipped**（v0.10.1 基线 74/1219/3，新增 98 条）；聚焦 16 spec 421 passed；`pnpm format:check` 全绿；`pnpm docs:settings` 后 `docs/011-settings-contract.md` 零差异（64 字段）。逐条命令与结果见 [WS22 报告](test-reports/WS22.md)。

## 6. 兼容性判定流程

任何“支持某版本”的声明都必须留下证据：

1. **静态门禁**：`pnpm check`、`pnpm format:check`、`node scripts/check-pack.mjs` 全绿；
2. **安装**：在干净 profile 或干净机器上安装本地 bundle，重启后侧栏出现「DSH助理」，`GET /whale-chan/api/state` 200 且版本 `0.10.1`（v0.10.1 已合并到 `main` 并打 annotated tag `v0.10.1`（指向 `a895bf6`）；v0.10.0 的真实装载证据见 §2.1，`/state` 当时未单独取样）；「目标」页工作区块显示启用目标的目录（或「按会话创建」），`ready` 行还应有「归档会话」按钮、`per-conversation` 行没有；目标表右侧应有只读「订阅」列（`GET channel` 不可用时退化为提示条）和「审批模式」列（默认「人工审批」）；设置页应有「任务成果投递」block（`0.3.0-rc.1` 上设置页共 8 个子块），任务详情在有投递记录时显示投递区块、没有记录时不显示；面板应有 8 个页签，其中「知识库」在未配置时是空态；自聊单目标（`dm` 行 id 填本人 `userId`）能给本人发消息并收到回复；
3. **T0 只读**：`dws --version`、`dws auth status --format json` 的布尔字段；不订阅、不发送；
4. **T1 观察**：测试群订阅 + `dryRun`，确认事件解码、去重、断线重连、`unknown` 不重发；v0.5.0 起还要确认单聊订阅（`contact user search` 发现 → 保存 → `GET channel` 显示 `ready`）；
5. **T2 单条**：面板确认后向测试群发一条，确认 AI 角标、幂等键、回执；单聊回复要额外确认它走的是 `--open-dingtalk-id`（`lastError` 不应出现“用户无法解析”）；
6. **T3 全链路**：@我 → 分类 → 回复/任务 → 面板批准 → worker 会话 → 结果回帖；`at-me` 与群目标同订一群时确认普通消息按群行、@ 消息按 at-me 行；
7. 把版本、命令、输出摘要与截图写入对应的 `docs/test-reports/WSxx.md`（真机链路见 [WS8](test-reports/WS8-live.md)、工作区见 [WS9/WS10](test-reports/WS9-10.md)、归档/恢复见 [WS14](test-reports/WS14.md)、订阅/单聊见 [WS15](test-reports/WS15.md)、本地知识库见 [WS17](test-reports/WS17.md)、自聊单与审批模式见 [WS18](test-reports/WS18.md)、任务成果外发见 [WS19](test-reports/WS19.md)、宿主兼容见 [WS20](test-reports/WS20.md)、正文 stdin 的非发送证据与待补真机项见 [WS21](test-reports/WS21.md)），再更新本文、`engines.dsh` 与 `dsh.compatibility`。

未走完上述流程的版本，一律写“未验证”，不要写“应该可以”。
