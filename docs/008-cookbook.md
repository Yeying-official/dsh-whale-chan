# 008 开发手册

> 状态：WS7 补全。面向在本仓库做二次开发或评审的人；安装与发布见 [012 发布](012-release.md)，架构见 [007 架构](007-architecture.md)。
>
> **版本注记（2026-12-17）**：当前版本 **v0.12.1**（WS23 审核历史目标会话纠正；已合并 `main` `c2ca023`，未打 tag、未发布）已通过 [PR #5](https://github.com/Yeying-official/dsh-whale-chan/pull/5)（state MERGED，mergedAt `2026-12-17T00:47:42Z`；评论审核 COMMENTED，结论审核通过可合并）合并到 `main`，merge commit `c2ca023`（`chore(merge): ws23 target conversation history fix`，parents `b68627d` + `70e3ff0`；提交链 `83271d4→70e3ff0→c2ca023`：代码修复提交 `83271d4`，文档/版本提交 `70e3ff0`），本地 `main` 已同步至 `c2ca023`（与 `origin/main` 相同）；已构建/验证；合并前独立 verifier 在 HEAD `70e3ff0` 全门禁通过（`pnpm check` exit 0、1450 passed + 3 skipped tests、`format:check`/`pack:check`/`docs:settings` 零差异）；合并后 lead 在主检出 `E:\DSHWork\dsh-Whale-chan-Assistant` 于 `main` `c2ca023` 实跑 `pnpm check` exit 0：typecheck 0 错误，Vitest **81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests**，Duration **41.97s**；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN；本次仅文档合并坐标回填提交见 `git log`。管理 API 仍 27 条、设置仍 64 字段/11 block、面板仍 9 页签、schema 仍 v3；审核历史改读目标会话的 DWS 最近 5 条可读文本，不读本地 `messages`/`outbound`、无本地回退、不缓存/不落库，`outbound.thread_key` 仅 schema 兼容不再是历史读源。后续仅真实浏览器/钉钉发送/读屏验收与发布流程可选 tag/发布（未执行）。详见 [WS23-fix1 报告](test-reports/WS23-fix1.md) 与 [纠正设计](pr/WS23-history-conversation-fix.md)。

## 1. 环境

- Node.js 24（`engines` 允许 `^22.19.0 || >=24.0.0`，但只在 24 上验证）。
- pnpm 11.4.0（`packageManager` 固定；`pnpm install --frozen-lockfile` 必须可复现）。
- Windows 10/11 为当前验证平台；macOS/Linux 未验证，见 [兼容矩阵](compatibility.md)。
- DSH 包固定在 `0.3.0-rc.1`（devDeps），peer 声明为 `^0.2.1-rc.5 || ^0.3.0-rc.1`；`engines.dsh` 用同一双区间。**不要在未评估 `engines.dsh` 的情况下自行升级**——0.3.0 的 `DshManifest` 已不读 `dsh.compatibility`，真正的门禁只剩 `engines.dsh`。
- 当前版本（v0.12.1，WS23 审核历史目标会话纠正；已通过 PR #5 合并 `main` `c2ca023`，主检出检查通过；未打 tag、未发布）的全量门禁：**81 passed + 1 skipped 文件（82）/ 1450 passed + 3 skipped tests（1453）**。跳过的 3 条是 `tests/knowledge-live.spec.ts` 的真机用例（需要 `WHALE_KNOWLEDGE_LIVE=1` 与真实 OntoRAG），默认 `pnpm test` 不访问任何外部服务。聚焦相关 6 文件 152 passed（`channel-chat-history` 16、`review-read` 25、`reply-review` 36、`pipeline-review` 13、`api-routes` 47、`contract` 15），`client-reviews` 25 通过（客户端未改）。**合并前独立 verifier 于 HEAD `70e3ff0` 全门禁通过（check exit 0、1450+3、format/pack/docs:settings 零差异）；合并后 lead 于 `main` `c2ca023` 主检出实跑 `pnpm check` exit 0：typecheck 0 错误、Vitest 81 passed + 1 skipped 文件 / 1450 passed + 3 skipped tests、Duration 41.97s；build 成功 `lib/client.js` 377.46 kB（gzip 78.36 kB）、`lib/index.js` 550.53 kB（gzip 155.85 kB）、`lib/index.d.ts` 0.90 kB；无 worker 清理告警、仅 tsdown ESM 建议 WARN。** 历史门禁：v0.12.0 为 80 passed + 1 skipped 文件 / 1424 passed + 3 skipped；v0.10.1（WS21，已合并 `main` 并打 annotated tag `v0.10.1`，未发布 npm）为 75 files / 1219 passed / 3 skipped；v0.10.0 为 74 files / 1180 passed / 3 skipped。本次增量/改写与合并后证据见 [WS23-fix1 报告](test-reports/WS23-fix1.md)。

## 2. 常用命令

| 命令                 | 用途                                                      |
| -------------------- | --------------------------------------------------------- |
| `pnpm install`       | 安装锁定依赖                                              |
| `pnpm typecheck`     | `tsc --noEmit`                                            |
| `pnpm test`          | Vitest 全量测试                                           |
| `pnpm build`         | tsdown 生成 `lib/index.js` 与 `lib/client.js`             |
| `pnpm check`         | typecheck → test → build（提交前必须绿）                  |
| `pnpm format:check`  | Prettier 检查；必要时 `pnpm exec prettier --write <file>` |
| `pnpm pack:check`    | manifest、图标、files 与 `npm pack` 产物检查              |
| `pnpm docs:settings` | 从 `fields.ts` 重新生成 `docs/011-settings-contract.md`   |

## 3. 分支与工作区

- 一个工作流一个分支 + 一个 worktree；不要在主 checkout 里切分支，也不要在共享目录里并行改同一文件。
- 分支命名 `feat/wsN-...`、`fix/...`、`docs/...`；合并用 `--no-ff`，合并提交写清工作流。
- 提交遵循 Conventional Commits；一个提交只做一件事。提交前 `git status --porcelain` 必须为空。
- 本仓库的 `main` 由编排方维护；实现分支不自动合并、不 push、不安装 profile。

## 4. 分层与边界

```text
client → shared
channel / brain / executor / knowledge → core → shared
app（存储、effect、HTTP、组合根）→ core / shared / Node
```

- `src/core`：纯领域类型与 `Engine`，零 I/O，不 import `node:*`、`@deepseek-ai/*` 或其它层。
- `src/shared`：设置 schema、字段表、API 合约、视图模型、边界常量；浏览器与 Node 通用，不含 Node 内置模块。
- `src/app`：SQLite、迁移、effect 队列、pass、设置服务、HTTP、组合根；只有 `runtime.ts` / `dingtalk-channel.ts` 可以 import channel/executor。
- `src/channel`：唯一启动 `dws` 子进程的层；不做领域决策、不写 Store。
- `src/brain`：人设、提示、分类、检索预算、策略与限流；不直连 I/O，不 import DSH 包。
- `src/knowledge`（WS17）：本地知识库 MCP 客户端与检索合并；只依赖 `node:*`、`../brain`、`../shared`，不 import 宿主包或 app/channel/executor/client。
- `src/executor`：DSH 会话与任务执行；不直接发钉钉消息、不写领域存储。
- `src/client`：面板；只依赖 shared 类型与字段表，不导入宿主实现。

`tests/contract.spec.ts` 会强制这些方向；新增跨层调用前先想清楚是否应该走 app 的窄接口。

## 5. 新增一个设置字段

1. `src/shared/settings.ts`：加 Zod 字段、默认值与边界（数值边界优先引用 `src/shared/limits.ts`）。
2. `src/shared/fields.ts`：加字段路径、类型、label/hint key、范围/选项；字段表是面板表单的唯一来源。
3. `locale/zh.json`、`locale/en.json`：加 label/hint，两个 key 集合必须一致。
4. `pnpm docs:settings` 重新生成 `docs/011-settings-contract.md`。
5. 跑 `pnpm test`：契约测试会检查 schema ↔ fields ↔ locale ↔ 文档一一对应；设置服务测试会检查默认值与 revision。
6. 如果字段影响运行时行为，补对应单元/集成测试；不要只改 schema。
7. 新增的是**整个 block**（如 WS19 的 `delivery`）时，还要：在 `src/shared/settings.ts` 的 `SETTINGS_BLOCKS` 与 `SettingsSchema` 里加块、在 `tests/__snapshots__/settings.spec.ts.snap` 接受默认值快照、在 `src/client/pages/settings.tsx` 的 `FORM_BLOCKS` 里注册表单；**并手动更新 `scripts/generate-settings-docs.mjs` 头部叙述**——那里是历史字面量（WS17/WS18 的 60 / 10、WS19 的 64 / 11），不会自动随 `FIELDS.length` 变化，写错就会出现“WS17 增至 64/11”这类史实错误。改完重新 `pnpm docs:settings` 并再跑一次确认无 diff。

## 6. 新增一条管理 API

1. `src/shared/api.ts`：在 `ApiContract` 与 `API_ROUTES` 中同时加方法/路径；保持 `API_PREFIX` 与 `x-whale-chan-request` 守卫。
2. `src/shared/models.ts`：定义请求/响应视图；不要让客户端直接看到领域对象。
3. `src/app/http.ts`：实现 handler，统一错误码映射（`missing` 404、`invalid` 400、`refused` 409、未就绪 503）。
4. `src/app/store-read.ts`：只读查询加分页与行映射；写操作必须走 `Engine` 命令，不在 handler 里直接写库。
5. `tests/api-routes.spec.ts` / `tests/task-actions.spec.ts`：覆盖成功、分页、错误码与同源守卫。
6. 更新 `docs/011` 的“管理 API 变更”与 `docs/005` 的页签路由表。**27 条**是当前冻结数量（WS14 新增 `POST targets/:id/archive-sessions`，WS15 新增只读 `GET channel`，WS17 新增 `GET knowledge` / `POST knowledge/test` / `POST knowledge/search`，WS23 新增 `GET reviews` / `POST reviews/:id/approve` / `POST reviews/:id/reject`；WS18 与 WS19 都不新增路由，WS19 只在 `GET tasks/:id` 增加只读 `delivery` 字段）。写操作走领域 `Engine` 命令；审核路由只调 app 层 `ReplyReviewService`，不信任请求体，列表/历史只读投影在 `src/app/review-read.ts`（细则见 [007 架构](007-architecture.md) §6.15 与 [005 面板](005-panel.md) §3.9），可对照 [WS17 PR](pr/WS17-knowledge-mcp.md)；新增端点属于合约变更，需要评审。

### 6.0 改动宿主兼容声明（WS20）

改 `engines.dsh` / `dsh.compatibility` 时，下面四处必须一起动，否则门禁或文档会自相矛盾：

1. `package.json`：改 `engines.dsh` 区间，并在 `dsh.compatibility.dshReleases` 里逐条写清哪个宿主版本被验证过。
2. `scripts/check-pack.mjs`：同步版本断言、`engines.dsh` 字面量与 `compatibility` 的逐条断言（现在会分别校验 `0.2.1-rc.5` 与 `0.3.0-rc.1`）。
3. `tests/contract.spec.ts`：`manifest.engines` 与 `dsh.compatibility` 是精确比对；新增版本时要连断言一起改（14 例，数量不变）。
4. 文档：`docs/compatibility.md` 的版本表与判定流程、`docs/006-deployment.md` §10.5 的升级说明、[WS20 PR](pr/WS20-dsh-0.3-compat.md) 的取舍记录。

注意事项：

- **区间语义**：`^0.2.1-rc.5` 覆盖 `>=0.2.1-rc.5 <0.3.0`，所以 `0.2.2`–`0.2.9` 会“机械地”被接受——没验证过的版本不要写进“已支持”，只写“区间会接受但未验证”。
- **`dsh.compatibility` 不再是宿主判据**：它现在只是仓库声明 + `check-pack` 断言。想让某个宿主版本真正可用，必须让 `engines.dsh` 接受它，并在该宿主上做装载/启用/面板验证。
- **依赖升级同步**：devDeps 决定开发与门禁在哪个宿主类型下编译，peerDeps 决定 profile 里的解析是否报 unmet。升级 DSH 包时两者一起改，并跑全量 `pnpm test`——0.3.0 的客户端槽位类型增强在 `@deepseek-ai/dsh-client-ui-slots/client` 子路径，类型层改动只会在 `pnpm typecheck` 暴露。

### 6.0.1 改动文本发送传输（WS21 起）

文本回复与任务完成回帖的正文**不得进入 argv**：Windows npm `dws.cmd` 会把含换行的 argv 截到首行却仍返回成功回执。改动这条路径时保持以下边界：

1. `src/channel/types.ts`：`CommandRunner.runWithInput?` 为可选能力，`createRunner` 必须实现；缺能力时调用方失败关闭，不得退回 `run` 或 argv。
2. `src/channel/process.ts`：`runOnce` 的 `stdin` 省略时保持 `stdio[0]='ignore'`；提供时原样写入并 `end`，沿用超时、输出上限与清理语义，吸收 EPIPE 等输入侧错误且不改变以退出码/回执为准的分类。
3. `src/channel/sender.ts`：只有 `buildSendRequest(outbound, settings)` 构造文本发送，返回不可拆分的 `{ args, stdin }`，argv 固定含 `--body-stdin --markdown -`；不要重新引入 `--markdown <正文>`、单行特例、自动回退或配置开关。文件发送仍归 `file-send.ts`，本次未改。
4. `tests/channel-send-stdin.spec.ts` / `tests/channel-process.spec.ts` 与 `tests/fixtures/fake-dws.mjs`：新增/更新正文矩阵（多行、CRLF/LF、空行、emoji、前导 `-`、首尾换行、>128 KiB）、Windows `.cmd` 对照、EPIPE/超时/无回执→`unknown` 不重发、错误不含正文；fake 的旧 argv 入口只作为对照，不是生产回退。
5. 文档：[009 DWS 协议](009-dws-protocol.md) §5/§5.4、[007 架构](007-architecture.md) §6.1、[013 安全基线](013-security.md) §15、[WS21 PR](pr/WS21-dws-body-stdin.md)；无设置/API/schema/前端变化，[011 设置合约](011-settings-contract.md) 只由生成器重出。

### 6.1 新增一台知识库 MCP 服务器（WS17）

知识库**不需要改代码**就能接一台新服务器：在面板「知识库」页添加一行，填 HTTP(S) 端点、认证方式（无/请求头/Bearer）、只读查询工具名、查询参数名与可选 `extraArguments`，保存后在页面里「测试连接」并跑一次检索。最多 3 台，字段与默认值见 [011](011-settings-contract.md)，协议范围、OntoRAG 示例、降级矩阵与排障见 [015 本地知识库 MCP](015-knowledge-mcp.md)。

只有要换**传输方式**（例如宿主原生 MCP、stdio 或 OAuth）时才需要改代码：`src/knowledge/types.ts` 的 `KnowledgePort` 是唯一需要实现的面，`McpKnowledgeReader` / `KnowledgeService` 是可替换的实现；`brain` 只认 `ResearchHit.knowledge`，`app` 与面板只认 `KnowledgeGateway`。新增服务器行**不改 schema**（`knowledge.servers` 是数组），也不新增 API 路由。

## 7. 新增一个面板页签或交互

1. `src/client/pages/<name>.tsx`：只通过 `src/client/api.ts` 调 HTTP，不 import 宿主实现。
2. `src/client/tabs.ts` 与 `app.tsx`：注册页签、顺序、hash/localStorage 行为。
3. `locale/{zh,en}.json`：所有文案走 `ctx.locale`；`src/client/**` 不写中文字面量。
4. `tests/client-*.spec.tsx`：用 `client-harness.tsx` 渲染真实 App，只 mock `fetch`；断言请求路径/请求体、错误态、键盘与焦点。
5. 交互要覆盖加载、空态、400/403/404/409/503、取消与卸载；新增危险操作要有确认与说明。
6. 更新 `docs/005`；涉及 API 的同步 `docs/011`。

## 8. 测试策略

- **领域/存储**：纯内存或临时 SQLite；断言事务、幂等、状态机与回滚。
- **通道**：`tests/fixtures/fake-dws.mjs` 模拟 NDJSON/退出码/回执；不启动真实 `dws`，不发真实消息。
- **brain**：stub `ModelPort` / `ResearchPort`；覆盖分类失败、低置信、回复清洗、限流、防环、静默。
- **执行器**：fake `SessionHost`；覆盖批准门、工作区、模型路由、超时/取消、重试、回调次数、清单解析与 `summary` 剥离。
- **投递**：`delivery-manifest`（纯解析，不需要宿主）、`effects-delivery`（fake channel + 临时 KV/Store）、`channel-file-send`（fake `dws` 夹具），覆盖工作区越界、大小/数量上限、名字歧义、`unknown` 不重发与崩溃槽位。真实 `dws` 文件发送不在自动化范围内，见 [WS19 报告](test-reports/WS19.md)。
- **API**：真实 handler + 临时 Store；覆盖 27 条路由、错误码、分页、同源头；知识库三条路由用 fake `KnowledgeGateway` 覆盖 200/400/404/503/405 与“永不序列化 API key”；审核三条路由另由 `tests/reply-review.spec.ts`、`tests/review-read.spec.ts`、`tests/pipeline-review.spec.ts`、`tests/review-migration.spec.ts`、`tests/client-reviews.spec.tsx` 覆盖（v0.12.1：审核历史改为目标会话只读 DWS，新增 `tests/channel-chat-history.spec.ts` 覆盖只读参数/DM peer/解析/失败关闭，`review-read`/`reply-review`/`pipeline-review`/`api-routes`/`contract` 覆盖异步列表、并发/超时/整页 deadline、失败隔离、无本地回退与 Runtime 懒注入；受限列表/历史、确认与原样批准、并发与 fail-closed、schema v3 迁移与跨页超时核对，详见 [WS23 验收报告](test-reports/WS23.md) 与 [WS23-fix1 报告](test-reports/WS23-fix1.md)）。
- **宿主接缝**：`tests/host-route.spec.ts` 用记录型 fake `webServer` 捕获 `registerHttp` 挂载的 route，直接调用 handler 的 stub 请求/响应，钉住 `kind`/`path`/`auth: 'anonymous'` 与“缺 `x-whale-chan-request` 即 403”。它不开 socket、不构造 `Runtime`，因此在没有宿主的环境里也能回归装载契约。
- **知识库**：`tests/fixtures/mcp-server.ts` 起一个真实的本地 HTTP JSON-RPC 服务器（不是 mock `fetch`），覆盖 tools/list、tools/call、SSE、401、超大响应与超时；`knowledge-*.spec.ts` 不访问外网，`knowledge-live.spec.ts` 默认跳过，只有显式 `WHALE_KNOWLEDGE_LIVE=1` 才连真实 OntoRAG。
- **会话身份/归档**：`tests/session-recovery.spec.ts` 与 `tests/session-archive.spec.ts` 用 fake registry、persistence 与 `SessionHost` 覆盖 generation、工作区重建、候选并集与轮换；归档的破坏性边界（不删目录、不 unarchive）由这些 spec 钉住，不要改成真实文件系统删除。
- **客户端**：真实组件 + mock fetch；覆盖九页签（含审核页）、批准流、409 恢复、知识库保存/探测/检索、审核确认/焦点/常驻 live region/超时只读跨页核对与不自动重发、i18n、无障碍。
- 不把真实账号、群 ID、消息正文写进夹具或快照；测试产物不进 git。

## 9. 打包与发布

- `package.json.files` 只发布 `lib`、`assets`、`prompts`、`locale/*.json`、`cordis.patch.yml`、`README.md`、`LICENSE`；`src`/`tests`/`docs` 不随包。
- 当前 `npm pack` 为 16 个 artifacts（WS17 新增 `prompts/knowledge.md`；WS19、WS20 与 WS21 都没有新增打包文件，`src/shared/delivery.ts`、`managementRoute()` 与正文 stdin 改动都打进 `lib/index.js`）；改 `files` 必须同步 `scripts/check-pack.mjs` 的期望与文档。
- `cordis.patch.yml` 同时声明宿主行与两套 agent preset；改 preset 的工具集要更新 `tests/presets.spec.ts` 与 `docs/006` §5。
- 版本 bump、tag、干净 profile 安装与回滚见 [012 发布](012-release.md)；本文不重复发布步骤。

## 10. 文档同步

- 改设置字段 → [011 设置合约](011-settings-contract.md)；
- 改协议/事件/发送 → [009 DWS 协议](009-dws-protocol.md)；
- 改面板 → [005 面板](005-panel.md)；
- 改任务成果外发（清单、`deliver` effect、文件发送） → [003 执行](003-execution.md) §8.3、[007 架构](007-architecture.md) §6.11、[009 DWS 协议](009-dws-protocol.md) §5.3 与 [WS19 PR](pr/WS19-delivery.md)；
- 改知识库 MCP / 知识库页 → [015 本地知识库 MCP](015-knowledge-mcp.md)；
- 改分层/effect/outbox → [007 架构](007-architecture.md)；
- 改安全边界 → [013 安全基线](013-security.md)；
- 改安装/兼容/版本 → 根 README、[兼容矩阵](compatibility.md)、[012 发布](012-release.md)。
- 改宿主装载契约（`engines.dsh`、管理路由 `auth`、客户端槽位说明符） → [兼容矩阵](compatibility.md) §2/§5.10、[006 部署](006-deployment.md) §10.5、[013 安全基线](013-security.md) §14 与 [WS20 PR](pr/WS20-dsh-0.3-compat.md)；同时更新 `scripts/check-pack.mjs` 与 `tests/contract.spec.ts`（见 §6.0）。
- 改文本发送传输/正文 stdin → [009 DWS 协议](009-dws-protocol.md) §5/§5.4、[007 架构](007-architecture.md) §6.1、[013 安全基线](013-security.md) §15、[WS21 PR](pr/WS21-dws-body-stdin.md)；同时更新 `channel-send-stdin` / `channel-process` 测试与 fake 对照（见 §6.0.1）。

文档与实现不一致时，先判断哪边是错的：安全/状态机/合约以测试与冻结合约为准，叙述性文档跟随实现修正。

## 相关文档

- [003 执行](003-execution.md)
- [005 面板](005-panel.md)
- [007 架构](007-architecture.md)
- [009 DWS 协议](009-dws-protocol.md)
- [011 设置合约](011-settings-contract.md)
- [013 安全基线](013-security.md)
