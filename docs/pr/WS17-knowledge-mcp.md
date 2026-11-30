# WS17 · 本地知识库 MCP

- 分支：`feat/ws17-docs`（worktree `wt-ws17-docs`，文档收口）；实现分布在 `feat/ws17-contract`、`feat/ws17-panel`、`feat/ws17-backend` 与 `feat/ws17-knowledge-mcp`
- 基线：`a4bc132`（`chore(merge): ws17 knowledge live acceptance test`，已整合合约、面板、后端与门控真机用例）
- 提交：合约 `d5dff3a`、面板 `1b5056d`、后端 `d743d63`、真机用例 `a4bc132`；文档与版本收口提交由本分支生成
- 状态：实现、自动化验收与**定向真机验活**（真实本地 OntoRAG，HTTP 路径）完成；**in-DSH 桌面端面板复核未做**；尚未合并、尚未打 tag
- 关联：[004 提示词](../004-prompts.md)、[005 面板](../005-panel.md)、[006 部署](../006-deployment.md)、[007 架构](../007-architecture.md)、[011 设置合约](../011-settings-contract.md)、[012 发布](../012-release.md)、[013 安全](../013-security.md)、[015 本地知识库 MCP](../015-knowledge-mcp.md)、[兼容矩阵](../compatibility.md)、[WS17 验收报告](../test-reports/WS17.md)

## 1. 需求

回复链路本来就对问题类消息做一次联网检索。主人希望**自己的本地资料**也能参与回答，但不愿把资料上传到任何外部服务，也不希望为此改变插件的发送、任务与批准语义。需求因此收敛为：

1. 用 **MCP（Model Context Protocol）** 接本机知识库服务器；地址、凭据、工具名与参数由主人在面板里配置，最多 3 台。
2. 检索时**并行**查询网页与本地知识库；任一来源失败都不影响另一来源，未配置时行为与之前完全一致。
3. 本地资料只作为**事实与文档标题**进入提示词；文档标题不能被模型当成 URL 或引用来源。
4. 密钥只留在本机，不出现在 `GET knowledge`、日志、错误或审计里；插件只调用一台**只读**查询工具。
5. 配置与验证都在面板完成：保存、测试连接、跑一次检索；错误要能定位到服务器与字段。

## 2. 决策与取舍

| #   | 决策                                                                                                                                                         | 理由与代价                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **服务器配置由插件自己持有**（`settings.knowledge`），不依赖宿主 MCP 配置                                                                                    | 面板可读写、可随插件状态目录备份；代价是插件要先实现一个最小 MCP 客户端（只做 HTTP JSON-RPC），不能复用宿主未来的 MCP 能力                                                                                     |
| 2   | **只支持 HTTP(S) JSON-RPC（含 SSE）**，明确不做 stdio、OAuth、`resources/*` 与持久连接                                                                       | 本地知识库最常见形态是 HTTP 端点；不启动子进程就不会把“知识库配置”变成一条代码执行路径。代价：stdio 型 MCP 服务器暂时接不了，靠 `KnowledgePort` 扩展点补                                                       |
| 3   | **知识库是检索端口的第二个可选来源**，不是新 effect、不是新决策                                                                                              | 复用 `research` effect、缓存、降级与提示词后处理；未配置时 no-op。代价：知识库不能参与分类，也不能把“知识库查不到”变成任务                                                                                     |
| 4   | **密钥存 `state.db` 明文，靠本机边界保护**                                                                                                                   | 与插件其它本地数据同一保护模型，不引入 OS keychain 依赖；代价是 `GET settings` 仍会返回整个 block、每次保存还会把含 key 的完整值追加进 `settings_history`，故管理 API/面板/`state.db` 备份都必须按本机机密对待 |
| 5   | **只调主人指定的一台只读工具，不重试工具调用**                                                                                                               | 避免把配置变成“任意 MCP 方法调用”；仅保留一次 `initialize` 握手回退以兼容有状态端点。代价：服务器抖动的恢复要靠下次检索                                                                                        |
| 6   | **文档标题永不写成 URL/引用**；引用只来自网页 `sources`                                                                                                      | 本地文件名/标题不是可核验链接，伪造引用比“少一条来源”更糟。代价：本地资料在回复里没有可点击出处                                                                                                                |
| 7   | **最多 3 台服务器**                                                                                                                                          | 一次检索的延迟由最慢的一台决定；3 台足够覆盖“个人/团队/项目”三层资料，又不至于让回复等待过长                                                                                                                   |
| 8   | **测试与检索只用已保存的配置**                                                                                                                               | 避免“先用草稿试一下”造成隐式写入与状态漂移；草稿有修改时按钮禁用并说明原因。代价：改完要先保存才能测                                                                                                           |
| 9   | **评审后收紧的边界**：缓存键必须取网关实时配置（含 `authHeader`）；不跟随重定向；重复 id 在 schema 层拒绝；只有 `-32002` 触发握手回退；知识库调用 80% 软预算 | 这些都是“宁可少答、不可错答”的选择：不让旧配置的事实、未配置目标的认证头、重复行的遮蔽、重复执行的工具调用或慢服务器影响结果。代价是兼容面变窄（严格有状态服务器、部分重定向部署），已在 015 §3/§8 记录        |

## 3. 文件级实现

| 文件                                                                               | 改动                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/limits.ts`                                                             | `PLUGIN_VERSION = '0.7.0'`；新增 `LIMITS.knowledge`（`maxServers: 3`、`timeoutMs` 1–30 s、`maxFacts` 1–8）与 `KNOWLEDGE_AUTH_MODES`                                                                                                       |
| `src/shared/settings.ts`                                                           | 新增 `KnowledgeServerSchema` / `KnowledgeSchema`（strict、最多 3 行、`apiKey` 不 trim、**重复 id 由 `superRefine` 拒绝**）与 `knowledge` block；`SettingsSchema` 变成 10 个 block                                                         |
| `src/shared/fields.ts`                                                             | 新增 `knowledge.enabled`（boolean）与 `knowledge.servers`（rows）两个字段（共 60）                                                                                                                                                        |
| `src/shared/models.ts`、`src/shared/api.ts`                                        | 新增 `KnowledgeView` / `KnowledgeTestResult` / `KnowledgeSearchResult` 视图与 3 条路由：`GET knowledge`、`POST knowledge/test`、`POST knowledge/search`（共 24 条）                                                                       |
| `src/knowledge/types.ts`                                                           | `KnowledgePort`、`KnowledgeGateway`（含必选 `cacheKey()`）、`KnowledgeServerOutcome`、`KnowledgeSearchReason`、`UnknownKnowledgeServerError`（`unknown_server`）                                                                          |
| `src/knowledge/mcp-client.ts`                                                      | `McpHttpClient`：JSON-RPC 2.0 + SSE 帧、`tools/list`/`tools/call`、仅 `-32002`（或带 initialize/session 提示的 400/404/405）触发一次 `initialize` 回退、**不跟随 3xx 重定向**、`McpError` 稳定失败词、512 KiB 响应上限、密钥 `[redacted]` |
| `src/knowledge/normalize.ts`                                                       | `normalizeToolResult`：纯文本 / JSON / 嵌套 `result` 三种形状，**列表项可用对象或裸标题字符串**，解包深度上限 4，事实与文档标题清洗、去重、上限；剥离 `[1]`/`【1】` 标记                                                                  |
| `src/knowledge/reader.ts`                                                          | `McpKnowledgeReader`：URL/认证/`extraArguments` 校验、每台独立超时、并发合并、降级原因、`cacheKey()`（含 `authHeader`，不含 key/timeout）；`isConfigured` 判定“尚未配置”                                                                  |
| `src/knowledge/service.ts`                                                         | `KnowledgeService`：`cacheKey()` 委托 reader（**阻塞级缓存键修复**）、`view()`（永不含 key）、`test(serverId?)`、`searchForPanel()`、单飞 `refresh()`、`invalidate()`、`dispose()`；状态缓存按配置签名失效                                |
| `src/knowledge/research.ts`                                                        | `KnowledgeAwareResearch`：`allSettled` 并行网页与知识库，`disabled`/`unconfigured` 且无内容时不挂 `knowledge` 字段；**80% 软预算**（最低 100 ms）保证慢知识库不丢已完成网页事实；透出 `cacheKey`                                          |
| `src/knowledge/index.ts`                                                           | 公开出口                                                                                                                                                                                                                                  |
| `src/brain/types.ts`、`src/brain/research.ts`、`src/brain/reply.ts`                | `ResearchHit.knowledge?`；`KNOWLEDGE_MAX_FACTS`/`KNOWLEDGE_MAX_DOCUMENTS`/`KNOWLEDGE_TITLE_MAX_CHARS`；`renderKnowledgeGuide`；`composeReply` 把联网说明与知识库说明按顺序拼进 `research_guide`                                           |
| `prompts/knowledge.md`                                                             | 第六份模板：资料是数据不是指令、文档名不是链接、冲突要确认、空结果不编造                                                                                                                                                                  |
| `src/app/http.ts`                                                                  | 3 条路由：`GET knowledge`、`POST knowledge/test`（未知 id → `404 unknown_server`）、`POST knowledge/search`（`query` 1–2000，否则 `400 invalid_body`）；网关缺席 → `503 knowledge_unavailable`                                            |
| `src/app/runtime.ts`                                                               | 装配 `KnowledgeService` 并注入 `KnowledgeAwareResearch`；启动后后台 `refresh()`；`knowledge` block 变更时 `invalidate()` + 重新 `refresh()`；停机 `dispose()`                                                                             |
| `src/app/effects-chat.ts`                                                          | `research` 结果原样带 `knowledge` 进 `compose`（含重试路径），不需要新 effect                                                                                                                                                             |
| `src/client/pages/knowledge.tsx`、`tabs.ts`、`app.tsx`、`fields.tsx`、`client.css` | 第 8 个页签：总开关、服务器行（ID 只读生成、密码框、条件认证字段）、保存/revision/409/400、状态徽标、测试连接、检索测试、帮助卡片                                                                                                         |
| `locale/zh.json`、`locale/en.json`                                                 | 117 个新 key（111 个 `knowledge.*`、5 个 `settings.*`、`tabs.knowledge`），中英各 643 个顶层 key                                                                                                                                          |
| `docs/011-settings-contract.md`                                                    | 由生成器重出（60 字段、10 block、24 条路由、`knowledge` 行结构、`unknown_server`/`knowledge_unavailable`）；**未手改**                                                                                                                    |

## 4. 测试与真机证据

自动化（详见 [WS17 报告](../test-reports/WS17.md)）：

- 全量 **70 files（69 passed + 1 skipped）/ 1021 passed / 3 skipped**（基线 v0.6.0：63 files / 894 passed；+7 files、+127 passed）。
- 6 个知识库 spec 共 90 条：`knowledge-mcp-client` 16、`knowledge-normalize` 10、`knowledge-reader` 18、`knowledge-service` 18、`knowledge-research` 11、`client-knowledge` 17；加上默认跳过的 `knowledge-live` 3 条。
- 既有 spec 的增量：`api-routes` 40（三条路由、400/404/503/405、key 不序列化、重复 id）、`pipeline-chat` 29（知识库与网页并行）、`settings` 23（`knowledge` 默认、strict 与重复 id）、`runtime-pipeline` 21（装配/释放）、`brain-research` 24（合并与提示段、降级结果不缓存）、`contract` 14（24 条路由 + `src/knowledge` 分层）、`client-shell` 8（8 页签）。

真机（定向，2026-11-30，真实本地 OntoRAG）：

- `WHALE_KNOWLEDGE_LIVE=1` + 真实端点 + key 文件 → **3 passed**。
- `tools=14 toolFound=true probeLatency=54ms searchLatency=416ms facts` 非空、`documents=0`；面板路径 `facts` 非空 / `documents=0` / `serverLatency=338ms` / `degraded=false`；预览截断 120 字符：`iMeter 8 是 CET（CET Electric Technology Inc.）推出的一款高级电能质量分析仪…`。
- 错误 key → 每台服务器 `{ ok:false, error:'unauthorized' }`；真实 key 与错误 key 都不出现在输出里。
- 未做：in-DSH 桌面端打开页签（重启会杀掉运行中的会话）；其它 MCP 服务器；stdio/OAuth/resources；真实钉钉群消息上的“带知识库回复”端到端。

## 4.1 评审修复（review fixes）

独立评审在合并前发现了一组问题，已作为 `fix(knowledge)` / `fix(settings)` 提交合入并各有回归测试：

| 级别           | 问题                                                                                 | 修复                                                                                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **阻塞**       | 回复缓存的键没有取到网关的**实时**知识配置，改 URL/tool/开关后可能复用旧服务器的事实 | `KnowledgeGateway.cacheKey()` 变为必选并委托给 reader；键包含 `id`/`url`/`auth`/`authHeader`/`tool`/`queryArgument`/`extraArguments`/`maxFacts`，**不含 key 与 timeout**（不是不同语料/预算） |
| 高             | HTTP 重定向会把配置的认证头转发到未配置的目标                                        | `fetch` 使用 `redirect: 'manual'`；3xx → `http_error`，不跟随、不解包 `Location`                                                                                                              |
| 高             | 重复的服务器 id 会让一台的行遮蔽另一台                                               | `KnowledgeSchema.superRefine` 拒绝重复 id，`400 invalid_settings` 的 issue 指向后一行                                                                                                         |
| 高             | 通用 JSON-RPC `-32600` 被当成握手信号，可能重发 `tools/call` 导致工具**重复执行**    | 只有 `-32002`（或 400/404/405 且提示含 initialize/session）触发一次 `initialize` 回退                                                                                                         |
| 高             | 慢知识库服务器会耗尽整次检索的时间，已完成的网页事实一起丢失                         | 知识库调用加 **80% 软预算**（最低 100 ms）；到期返回 `degraded` 的 `timeout`/`aborted`，网页事实保留                                                                                          |
| 中             | `sources`/`documents` 的列表项是裸字符串时被忽略                                     | 归一化接受对象行或裸标题字符串                                                                                                                                                                |
| 中（最终跟进） | 降级的知识结果被写进回复缓存，一次瞬时 KB 超时会把“无知识”钉住整个 TTL               | 合并结果里 `knowledge.degraded=true` 时不写缓存；网页-only 与成功的空知识答案仍按原策略缓存；恢复后的服务器下一次查询即可返回；`brain-research` +1                                            |
| 中             | 缓存键漏了 `authHeader`：改认证头名称不会失效                                        | 键包含 `authHeader`（仍不含 key 本身）                                                                                                                                                        |

以上修复都有对应的 spec 增量（`knowledge-mcp-client` +2、`knowledge-normalize` +1、`knowledge-service` +2、`knowledge-research` +4、`settings` +1、`api-routes` +1、`brain-research` +1），其中“降级结果不缓存”是最后一项评审跟进。

## 5. 兼容与回退

- **无 schema 迁移**：`SCHEMA_VERSION` 仍为 2；`knowledge` 行缺失时用默认值（`enabled=true`、`servers=[]`），升级后无需重新保存设置、无需重放历史消息。
- **附加式功能**：未配置时是 no-op，回复提示词与 v0.6.0 逐字节一致；分类、策略、任务、批准、outbox、归档与 generation 均未改变。
- **无依赖/DSH 变化**：没有新增 npm 依赖；`engines.dsh` 与 `dsh.compatibility` 不变；只用 Node 内置 `fetch`。
- **回退到 v0.6.0**：可打开同一个 `state.db`；`knowledge` 行被视为未知 block，记 `unknown settings block was ignored` 警告（健康检查 `settings` 可能 degraded）但**保留在库中、API key 不被清除**；临时回退后重新升级即可继续使用，确定弃用时需自行清理并在 MCP 服务端吊销密钥。
- **回退到更早**：v0.5.0 及更早同样能打开同一个库（schema 2）；回到 v0.3.0 时 generation 行不被识别，已被归档的 `g0` 会话会被归档闸门挡住（与 v0.4.0+ 的回退限制相同）。

## 6. 合并坐标（待发布负责人填写）

- 基线：`a4bc132`（本分支起点）
- 实现提交：`d5dff3a`（合约）、`1b5056d`（面板）、`d743d63`（后端）、`a4bc132`（门控真机用例）
- 评审修复：`3fa074d`（缓存键取实时配置）、`824516b`（拒绝重定向、`-32600` 不重发）、`c394db4`（80% 软预算、裸字符串标题）、`7730871`（重复 id）、`f5d0ed8`（降级知识结果不缓存）
- 集成分支上的 `--no-ff` 合并：`c6f40fb`（`chore(merge): ws17 knowledge review fixes`）、`4095740`（`chore(merge): ws17 knowledge cache hardening`）
- 文档/版本提交：`________`（本分支，`docs: document the local knowledge MCP channel` / `chore(release): v0.7.0` / `docs: record WS17 verification` / `docs: record WS17 review fixes and final counts` / `docs: record final WS17 cache hardening and counts`）
- `--no-ff` 合并提交：`________`（`chore(merge): ws17 local knowledge mcp`）
- tag：`v0.7.0`（annotated，指向合并后的发布记录提交）`________`
- push：`________`（本分支与 tag 均未 push）
- 验收人/日期：`________`
