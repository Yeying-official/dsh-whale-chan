# 012 发布

> 当前状态：**v0.7.0 已收口完成**——已以 `--no-ff` 合并到 `main` `d3fc481`（`chore(merge): ws17 local knowledge mcp`），annotated tag `v0.7.0` 打在 `d3fc481` 上（本地、未 push）。实现提交在 `feat/ws17-*` 系列分支（合约 `d5dff3a`、面板 `1b5056d`、后端 `d743d63`、真机验收用例 `a4bc132`、评审修复 `3fa074d`/`824516b`/`c394db4`/`7730871`/`f5d0ed8`，集成合并 `c6f40fb`/`4095740`/`b1c29f5`/`bc68416`），文档与版本收口在 `feat/ws17-docs` 与最终 `docs/ws17-merge`（基线 `a4bc132`）。WS0–WS17 已完成；v0.7.0 增加本地知识库 MCP 通道（`knowledge` block、3 条路由、第 8 个页签、第六份模板），管理 API 21 → **24 条**，schema 仍为 2，设置字段 58 → **60 / 10 个 block**，locale 中英各 **643** 个顶层 key（按「`meta` 除外」口径 642），`npm pack` 15 → **16 个 artifacts**。in-DSH 桌面端「知识库」页签仍未复核。
>
> 版本 `0.7.0`，日期 `2026-11-30`。`private: true`，不发布到 npm。
>
> 真机：**本地知识库做过一次定向验活**（真实本地 OntoRAG MCP；`WHALE_KNOWLEDGE_LIVE=1` 下 3 条通过，探测 54 ms、检索 416 ms、面板 338 ms，错误 key → 每台 `unauthorized` 且不泄漏 key）。**in-DSH 桌面端的面板复核未做**（重启会杀掉运行中的会话）；面板由组件测试、路由由 HTTP 测试覆盖。v0.5.0 的订阅/单聊与 v0.6.0 的回复预算/重试仍未真机验收，见 [WS17 验收报告](test-reports/WS17.md)。
>
> 历史（v0.6.0，2026-11-05）：实现提交 `18ac297` / `c0d4b39`（分支 `fix/ws16-reply-budget`），管理 API 21 条，schema 2，设置 58 / 9，测试 894 / 63；未真机验收。v0.5.0（2026-11-04）已合并到 `main` `858f6fd`，tag `v0.5.0` 已本地打（annotated，指向 `3a8c788`，本地、未 push）；其订阅/收发链路同样**未真机验收**。更早坐标：v0.4.0 已合并到 `main` `d0ed2e6`，tag `v0.4.0` 指向 `c82027a`（本地、未 push），归档链路的定向真机验活见 [WS14-live](test-reports/WS14-live.md)。

## 1. 发布决策

| 项         | 规则                                                                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 版本       | `0.7.0`；`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处一致                                                                                                                         |
| 版本真源   | `tests/contract.spec.ts` 断言 manifest 版本等于 `PLUGIN_VERSION`；`check-pack` 再断言一次                                                                                                                                      |
| 合约       | 管理 API **24 条**（新增 `GET knowledge`、`POST knowledge/test`、`POST knowledge/search`）；设置 **60 字段 / 10 block**（新增 `knowledge` block）；schema 仍 2；`engines` 与 `dsh.compatibility` 不变（仍只标记 `0.2.1-rc.5`） |
| 发布渠道   | `private: true`，**不发 npm**；以本地目录或归档 bundle 安装到 DSH                                                                                                                                                              |
| 产物       | `pnpm build` 生成 `lib/`；`npm pack --dry-run` 为 **16 个 artifacts**（新增 `prompts/knowledge.md`），icon 711 bytes                                                                                                           |
| 文档       | `docs/` 与 `CHANGELOG.md` **只在仓库/发行页**；npm 包只含 `README.md` 与运行产物，README 里的 docs 链接包内不可达                                                                                                              |
| 合并与发布 | 实现/文档代理只准备发布提交；合并、tag、push 与 profile 安装由发布负责人执行（本版已由 `lead` 于 2026-11-30 完成合并与本地 tag；未 push）                                                                                      |

## 2. 发布门禁

在干净工作区（`git status --porcelain` 为空）按顺序执行：

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm format:check
node scripts/check-pack.mjs
pnpm docs:settings
git diff --exit-code docs/011-settings-contract.md
git status --porcelain
```

期望（**数字为本分支实测**）：

- `pnpm check`：typecheck 0 错误、**1021 passed / 3 skipped / 70 files（69 passed + 1 skipped）** 全通过、build 成功（宿主 ESM + 客户端 CJS）；
- `pnpm format:check`：`All matched files use Prettier code style!`；
- `check-pack`：`pack check passed: 16 artifacts, icon 711 bytes`，版本断言 `0.7.0`；
- `pnpm docs:settings`：`wrote docs/011-settings-contract.md with 60 fields`；
- `git diff --exit-code docs/011-settings-contract.md`：无输出（生成模板与已提交的 011 同步；任何差异都说明生成器模板落后于正文，必须先把模板改对再提交，不能靠手工改 011）；
- `git status --porcelain`：为空。

测试数相对 v0.6.0（**894 / 63**）增加 **127 passed / +7 files**：新增 6 个知识库 spec（`knowledge-mcp-client` 16、`knowledge-normalize` 10、`knowledge-reader` 18、`knowledge-service` 18、`knowledge-research` 11、`client-knowledge` 17）与默认跳过的真机 spec（`knowledge-live` 3 skipped），共 90 passed；其余 37 条新增分布在既有 spec——已核对 `api-routes` +8（40）、`pipeline-chat` +6（29）、`settings` +11（23）、`runtime-pipeline` +3（21）、`brain-research` +1（24），余下 8 条为 `contract`、`brain-prompts`、`client-shell` 等既有用例的更新。评审修复（缓存键、重定向、重复 id、`-32600`、80% 软预算、裸字符串标题、降级知识结果不缓存）的回归测试已包含在上述增量中。

## 3. 版本与变更日志

- [x] `package.json` → `"version": "0.7.0"`
- [x] `src/shared/limits.ts` → `PLUGIN_VERSION = '0.7.0'`
- [x] `scripts/check-pack.mjs` → 版本断言 `0.7.0`
- [x] `CHANGELOG.md` → `## [0.7.0] - 2026-11-30`，含摘要、Added / Changed / Security / Migration / Known limitations；`0.6.0` 及更早段落保留
- [x] `docs/compatibility.md` → 适用版本 `0.7.0`、§5.6 行为变更（附加式功能、无 schema/API 破坏、回退警告、知识库可选）
- [x] `docs/PROGRESS.md` → WS17 行、发布坐标（版本 0.7.0、70 / 1021 + 3、60 字段 / 24 路由）、快照时间 2026-11-30
- [x] `README.md` → v0.7.0 状态、功能表「本地知识库（MCP）」、架构图 8 页签 / 24 路由 / knowledge 模块、首次配置可选知识库、安装验证版本 `0.7.0`、011 索引 60 字段、015 索引、文末当前版本
- [x] `docs/005-panel.md` → 8 个页签、§3.7 知识库交互、locale 643 / 642、路由 24 条
- [x] `docs/007-architecture.md` → `src/knowledge` 层与依赖规则、§6.10 知识库通道、测试索引、v1 限制
- [x] `docs/004-prompts.md` → 六份模板、`knowledge.md` 变量与职责、知识库合并、预算表
- [x] `docs/006-deployment.md` → §11 本地知识库配置与排障
- [x] `docs/008-cookbook.md` → 环境/测试计数、§6.1 新增服务器、8 页签、16 artifacts
- [x] `docs/013-security.md` → §12 本地知识库 MCP 边界
- [x] `docs/010-design.md` → 状态行、可选检索来源一句话、版本/路由数
- [x] `docs/011-settings-contract.md` → 由 `scripts/generate-settings-docs.mjs` 重新生成（60 字段，含 `knowledge`）；**未手改**
- [x] `docs/015-knowledge-mcp.md` → 用途、字段、传输范围、OntoRAG、降级矩阵、安全、扩展点、排障
- [x] `docs/pr/WS17-knowledge-mcp.md` → 需求、决策、文件级实现、测试/真机证据、评审修复（§4.1）、兼容与回退、合并坐标（已填）
- [x] `docs/test-reports/WS17.md` → 门禁实测输出、测试计数、真机证据摘要、评审修复（§4.1）、覆盖缺口
- [x] 合并坐标：`--no-ff` 合并到 `main` `d3fc481`（`chore(merge): ws17 local knowledge mcp`）；实现提交 `d5dff3a`/`1b5056d`/`d743d63`/`a4bc132`，评审修复 `c6f40fb`/`4095740`，文档 + v0.7.0 `b1c29f5`，最终文档一致性 `bc68416`
- [x] 发布 tag：`v0.7.0`（annotated）已打在 `d3fc481` 上（本地、未 push）
- [ ] 真机复核：in-DSH 桌面端打开「知识库」页签一次（本版未做，重启会杀掉运行中的会话）；v0.5.0 / v0.6.0 的历史真机缺口与本版无关但仍在
- [ ] 发布复核人确认“知识库 HTTP 路径已验活、面板未在 DSH 内复核”的表述与 [WS17 报告](test-reports/WS17.md)、CHANGELOG 一致

## 4. 安装与卸载

命令与 v0.6.0 相同，本版**没有**安装方式变化（不新增 profile 步骤，不改 bundle 结构，不改依赖）。知识库是安装后的**可选**配置，不配置时与 v0.6.0 行为一致。

### 4.1 桌面端（推荐）

1. 启动 DSH Desktop `0.2.1-rc.5`，打开侧栏「插件」→「添加插件」。
2. 选择「安装第三方插件」，在「包名或地址」填本仓库的绝对路径（本地目录会以 `link:` 依赖写入 `desktop` profile）。
3. 安装完成后按提示重启 DSH；侧栏出现「DSH助理」，面板显示 `0.7.0`。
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

- `GET /whale-chan/api/state` 返回 200，版本 `0.7.0`；管理请求带 `x-whale-chan-request: 1`。
- `GET /whale-chan/api/channel` 返回 `{ state, running, targets }`；未配置目标时 `state` 为 `stopped`、`targets` 为空数组。运行时未就绪时该路由返回 `503 state_unavailable`，这是正常启动窗口。
- `GET /whale-chan/api/knowledge` 返回 `{ enabled, servers, checkedAt }`：默认 `enabled=true`、`servers=[]`、`checkedAt=null`；`GET knowledge` 的任何响应都**不含** `apiKey`。
- `GET /whale-chan/api/persona` 返回 `{ persona, revision, defaults, presets }`：从未保存过人设的安装中 `persona` 与 `defaults` 均为空人设（仅 `name=鲸鱼酱`），`presets` 含 `whale-maid`。
- 概览健康检查：`stateDir`、`database`、`lock`、`settings`、`prompts` 正常；`channel` 在没有启用目标时为 `idle`，这是正常状态；知识库没有独立检查项，未配置时不出现异常。
- 面板有**八个页签**，顺序为概览、会话、任务、目标、人设、知识库、设置、审计；「知识库」页可添加/删除服务器（最多 3 台）、保存、测试连接与检索。
- 「设置 → 回复」块末尾出现 **「失败时自动重试一次」**（`reply.autoRetry`，默认开）；「设置 → 人设」的字数上限 hint 为“单条回复正文的最大字符数；末尾的引用链接不计入该上限”。
- 「目标」页：表格右侧有只读「订阅」列（`GET channel` 不可用时只出提示条）；`dm` 行提示 `userId` 或 `open:<openDingtalkId>`，「仅 @」开关在非 `group` 行禁用。
- 「目标」页的「工作区」区块显示已启用目标的具体目录（`ready`）或「按会话创建」（`per-conversation`）；`ready` 行右侧有「归档会话」按钮，`per-conversation` 行没有。
- 归档一次后 `GET /whale-chan/api/targets` 的 `workspace` 仍可用；「审计」页出现 `workspace.sessions-archived`（`actor=owner`）。
- 「人设」页两个动作可用且**不会自动保存**：恢复默认只清草稿，载入预设只填草稿；写入仍需点保存。
- `cordis.patch.yml` 已生效：面板出现，两套 preset 行 active（日志无 `agent-preset/not-found`）。

> v0.7.0 的知识库验活走的是 `McpKnowledgeReader` / `KnowledgeService` 与 HTTP 路由（真实 OntoRAG，3 条通过），**没有在运行中的 DSH 桌面端里打开「知识库」页签复核**。面板显示页签只证明 bundle 安装成功，页签本身由 `tests/client-knowledge.spec.tsx` 覆盖。
>
> v0.6.0 的回复预算与重试、v0.5.0 的订阅/单聊仍无真机证据；它们与本版改动无关，但同样没有被补验。

## 5. 打包与产物

```bash
pnpm build
npm pack --dry-run --json --ignore-scripts
```

16 个 artifacts（较 v0.6.0 新增 `prompts/knowledge.md`）：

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

**v0.7.0 不重跑 T0–T4；本版新增的知识库通道**已做定向验活——它只读取本机 MCP，不经过钉钉，因此不需要测试群。**in-DSH 桌面端的面板复核未做**（重启会杀掉运行中的会话），这是本版明确的残余缺口。

| 级别           | 目标                                   | 本版处理                                                                                                                                                                                      | 证据/通过标准                                                                                      |
| -------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| T0–T2          | 认证/发现、目标校验、单条发送          | 不重跑（通道未改）                                                                                                                                                                            | [WS8 报告](test-reports/WS8-live.md)；v0.5.0 的订阅/单聊待补验见 [WS15 报告](test-reports/WS15.md) |
| T3             | 群内 @ 自动回复                        | 不重跑分类/策略（本版未改）；知识库段只在配置后追加到检索说明                                                                                                                                 | [WS8 报告](test-reports/WS8-live.md)                                                               |
| T4             | 任务批准与执行                         | 不重跑（执行器未改）                                                                                                                                                                          | 同 v0.5.0                                                                                          |
| 知识库（HTTP） | 真实 MCP：探测、检索、错误 key、不泄漏 | **已验活（2026-11-30）**：`tools=14`、`toolFound=true`、探测 54 ms、检索 416 ms、面板 338 ms、`facts` 非空、`documents=0`、`degraded=false`；错误 key → 每台 `unauthorized`；任何输出不含 key | [WS17 报告](test-reports/WS17.md)                                                                  |
| 知识库（面板） | in-DSH 打开「知识库」页签并保存/测试   | **未做**（重启会终止运行中的会话）；页签由 `client-knowledge.spec.tsx` 覆盖，路由由 `api-routes.spec.ts` 覆盖                                                                                 | [WS17 报告](test-reports/WS17.md) §4；发布负责人可在下次重启窗口补一次                             |
| 回复预算/重试  | v0.6.0 遗留项                          | 未验收（沿用 v0.6.0 的待办）                                                                                                                                                                  | [WS16 报告](test-reports/WS16.md)                                                                  |
| 订阅/单聊      | v0.5.0 遗留项                          | 未验收（沿用 v0.5.0 的待办）                                                                                                                                                                  | [WS15 报告](test-reports/WS15.md)                                                                  |
| 归档/恢复      | 归档当前回复器后下一条消息换会话       | 沿用 v0.4.0 的定向真机验活                                                                                                                                                                    | [WS14-live](test-reports/WS14-live.md)                                                             |
| 人设默认/预设  | 空默认、`whale-maid` 预设、面板        | 沿用 v0.3.0 的重载核对                                                                                                                                                                        | [WS12 报告](test-reports/WS12-persona.md)                                                          |

知识库验活的命令形状（**不含密钥**；`WHALE_KNOWLEDGE_KEY_FILE` 指向部署机上的 key 文件，文件内容形如 `{"keys":[{"key":"…"}]}`，两者都不要提交或写进报告）：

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

- 证据写入 `docs/test-reports/WS17.md`；真机验收完成后在**同一文件**追加“真机结论”小节（不要改写成既成事实）。日期、DSH 版本、`dws` 版本、OS、Node、目标类型（不要写真实群名/账号/服务器密钥）、命令、脱敏输出与结论齐全。
- 知识库证据只记录延迟、事实数、文档数与 ≤120 字符的预览；错误 key 用伪造值；key 文件路径与真实 key 都不进入输出。
- 截图必须裁掉真实群名、成员昵称、账号 id 与消息正文；本版未新增浏览器截图，页面行为由组件测试覆盖。
- 验收后把测试群目标设为 `enabled=false`（保留该行与工作区），让通道回到 `idle: no enabled targets`；知识库若只用于验活，验完把总开关或该行 `enabled` 关掉即可（配置与 key 保留在 `state.db`）。
- v0.5.0/v0.6.0 需要补的历史真机清单不变：① 单聊订阅与单聊出站回复；② 长引用正文完整、脚注最多 3 条且没有被截半；③ 可重试失败只重试一次后 `defer`，`decisions.attempts` +1；④ 关掉 `reply.autoRetry` 后同样的失败直接 `defer`。补验前先备份 `stateDir`，只在测试群执行。

## 7. 打 tag（已完成）

以下命令保留为历史/可选复核步骤；`v0.7.0` 已由发布负责人执行，文档代理未 push/tag。

```bash
# 最终门禁（干净工作区）
pnpm check
pnpm format:check
node scripts/check-pack.mjs
git status --porcelain

# annotated tag（已在 d3fc481 上执行）
git tag -a v0.7.0 -m "dsh-whale-chan-assistant 0.7.0"
git show --stat v0.7.0
```

- **`v0.7.0` 已打 tag**：annotated tag 打在 `main` 的 `--no-ff` 合并提交 `d3fc481`（`chore(merge): ws17 local knowledge mcp`）上；本地、**未 push**。实现提交在 `feat/ws17-*`（合约 `d5dff3a`、面板 `1b5056d`、后端 `d743d63`、真机验收用例 `a4bc132`、评审修复 `3fa074d`/`824516b`/`c394db4`/`7730871`、缓存加固 `f5d0ed8`，集成合并 `c6f40fb`/`4095740`/`b1c29f5`/`bc68416`），文档与版本收口在 `feat/ws17-docs` 与最终 `docs/ws17-merge`；验收人 `lead`，日期 2026-11-30。
- tag 指向的提交包含版本 bump、CHANGELOG、compatibility、PROGRESS、004/005/006/007/008/010/011/012/013/015 与 WS17 报告/PR。
- 打 tag 后如需归档，再执行 `npm pack --ignore-scripts`；产物不入库（`.gitignore` 已忽略 `*.tgz`）。

## 8. 回滚

发布出问题时按“先停、再保数据、最后换版本”的顺序：

1. **停用/卸载 bundle**：DSH 桌面端「插件」→ 已安装 → 停用或卸载，重启 DSH；侧栏入口消失，面板路由不再挂载。
2. **保留状态目录**：不要卸载时顺手删 `~/.dsh-whale-chan`。其中是消息、任务、批准、审计与设置历史，删除不可恢复；会话工作区默认也在其下的 `workspaces/`。
3. **备份**：停机后等 `state.db-wal` 消失（或已合并），复制整个 `stateDir`（含 `workspaces/`）；在线备份用 `sqlite3 state.db ".backup '<backup>.db'"`。
4. **回退版本**：重新安装上一个已知可用版本。0.7.0 **没有 schema 变更**（仍是 2），回退到 v0.6.0 可以打开同一个库；设置多出的 `knowledge` block 会被 v0.6.0 的 `SettingsService` 视为未知 block，启动时记一条 `unknown settings block was ignored` 警告（健康检查的 `settings` 可能因此显示 degraded），但**该行保留在数据库里、不会删除，其中的 API key 也不会被清除**。若只是临时排障，之后重新升级即可继续使用；若确定不再使用知识库，停机后自行清理该行/密钥并在 MCP 服务端吊销。
5. **回退后的行为差异**：回复不再并行查询本地知识库，提示词回到 v0.6.0 的形态；面板少一个「知识库」页签，`GET knowledge` / `knowledge/test` / `knowledge/search` 三条路由消失（旧面板也不会调用）。消息、任务、批准、审计、归档与会话 generation 都不受影响。
6. **回退到更早版本**：v0.5.0 及更早同样能打开同一个库（schema 仍 2）；回到 v0.3.0 时 `session.*-generation` 行不被识别，会按 `g0` 解析会话，已被 v0.4.0+ 归档的 `g0` 会话会被归档闸门挡住。优先只在未归档过的工作区继续使用。
7. **恢复**：把备份放回一个没有 `.lock` 的目录；确认没有进程占用后再启动。
8. **通知**：在发布记录与 CHANGELOG 中写明回滚原因、影响版本与数据处置（尤其是“回退不会删除知识库行与 API key”这一点，避免误以为吊销了密钥）。

## 9. 发布后验证

- 面板显示版本 `0.7.0`，健康检查全绿或仅 channel idle（未配置目标）；页签为 8 个。
- `GET /whale-chan/api/state` 版本 `0.7.0`；`API_ROUTES` 为 24 条（新增三条知识库路由）。
- `GET /whale-chan/api/knowledge` 返回 `{ enabled, servers, checkedAt }` 且**不含 `apiKey`**；`POST knowledge/test` 对一个未配置的 id 返回 `404 unknown_server`。
- `GET /whale-chan/api/settings` 的 `knowledge` block 为 `{ enabled: true, servers: [] }`（若未配置）；`PUT settings/knowledge` 带错 revision 为 `409 settings_conflict`，未知字段为 `400 invalid_settings`。
- 配置一台真实本地 MCP（如 OntoRAG）后「测试连接」显示延迟与「已找到查询工具」，「检索测试」返回事实/文档；关掉总开关保存后，`GET knowledge` 显示 `disabled`，且回复不再查询知识库。
- 触发一次带检索的回复：正文完整，`参考：` 之后最多 3 条来源（只来自网页），知识库的文档名不会变成链接。
- 检查 `state.db` 的 schema 仍为 2、`effects` 无 dead 行；设置历史出现一次 `knowledge` block 的更新（若主人保存过）。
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
- [WS12 人设报告](test-reports/WS12-persona.md)
- [WS9/WS10 真机报告](test-reports/WS9-10.md)
- [WS8 真机报告](test-reports/WS8-live.md)
- [WS6 测试报告](test-reports/WS6.md)
