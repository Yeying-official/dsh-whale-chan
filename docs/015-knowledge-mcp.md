# 015 本地知识库 MCP

> 当前状态：WS17（v0.7.0）实现。面板「知识库」页配置本地 MCP 服务器（最多 3 台，0 台即 no-op）；问题类消息的检索与网页检索并行，命中时把事实与文档标题注入回复提示词。**未配置即 no-op**，渲染出的回复提示词与 v0.6.0 逐字节一致（六份模板仍随包发布并在启动时全部预载，只有回复里是否出现知识库段是条件性的）。实现代码见 `src/knowledge/**`、`prompts/knowledge.md` 与 `src/client/pages/knowledge.tsx`；设置字段见 [011 设置合约](011-settings-contract.md)；安全边界见 [013 安全基线](013-security.md) §12。

本文回答四件事：它**解决什么**、**怎么配**、**失败时看到什么**、**哪些事它不做**。

## 1. 用途与数据流

钉钉里有人问了一个需要资料的问题时，回复链路本来就会走一次检索（`research` effect）。v0.7.0 把这次检索拆成两条独立来源：

```text
问题消息 → classify（question）→ gateReply 判定需要检索
  → research effect
       ├─ 网页检索（DshResearch，原有）────────┐
       └─ 本地知识库（MCP，最多 3 台，可关）──────┤
                                               ▼
                              ResearchHit { facts, sources, knowledge? }
                                               ▼
                    composeReply：research.md（联网）+ knowledge.md（本地）
                                               ▼
                             回复正文（引用脚注只来自网页 sources）
```

设计要点：

- **并行、互不牵连**：两条来源用 `Promise.allSettled` 并行；知识库超时不会丢掉网页事实，网页故障也不会丢掉本地答案。
- **本地知识库是可选的第二来源**：`knowledge.enabled=false`、没有服务器、没有填全 URL/工具、或没有启用行时，适配器返回 `disabled`/`unconfigured`，`knowledge` 字段整个不出现，提示词保持原样。**没有知识库的安装行为不变。**
- **只回答问题，不改变流程**：知识库不参与分类、不创建任务、不改变发送策略；任务批准、Outbox、AI 角标、权限预设全部照旧。
- **结果不落库**：`GET knowledge` 只显示每台服务器的状态缓存；事实与文档标题进入一次提示词即弃，不写 `state.db`、不写审计。
- **文档标题不是引用**：本地知识库只提供事实与文档**标题**，提示词明确禁止把标题写成 URL；回复里的 `参考：` 脚注只来自网页检索的 `sources`。

## 2. 设置字段

设置块 `knowledge`（默认开启、无服务器）。每台服务器的行结构（schema 见 `src/shared/settings.ts`，边界见 `src/shared/limits.ts`）：

| 字段             | 类型    | 默认              | 说明                                                                                                                                                                   |
| ---------------- | ------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`             | string  | 面板生成          | 1–32 位 `A-Z a-z 0-9 _ -`，行内唯一（schema 层拒绝重复，`400 invalid_settings` 的 issue 指向后一行）；**面板生成且只读**（新增时取第一个空闲的 `mcp-N`），主人不能改名 |
| `name`           | string  | `本地知识库`      | 1–80，仅用于展示                                                                                                                                                       |
| `enabled`        | boolean | `true`            | 关闭后该行保留配置但不参与检索                                                                                                                                         |
| `url`            | string  | `""`              | HTTP(S) JSON-RPC 端点，≤2048；空串表示尚未配置，非 http(s) 会被拒                                                                                                      |
| `auth`           | enum    | `header`          | `none` / `header` / `bearer`                                                                                                                                           |
| `authHeader`     | string  | `X-API-Key`       | 1–64；仅 `auth=header` 时使用                                                                                                                                          |
| `apiKey`         | string  | `""`              | ≤512，**从不 trim 或改写**；只在 `auth≠none` 时发送                                                                                                                    |
| `tool`           | string  | `query_knowledge` | 1–80，要调用的只读查询工具                                                                                                                                             |
| `queryArgument`  | string  | `query`           | 1–80，承载查询文本的参数名                                                                                                                                             |
| `extraArguments` | string  | `{}`              | JSON 对象，≤4096；与查询参数合并后一起发送                                                                                                                             |
| `timeoutMs`      | number  | `8000`            | 1000–30000，每台独立                                                                                                                                                   |
| `maxFacts`       | number  | `5`               | 1–8；与全局 `KNOWLEDGE_MAX_FACTS`（8）取较小值                                                                                                                         |

块级字段：

| 字段                | 类型    | 默认   | 说明                                                                         |
| ------------------- | ------- | ------ | ---------------------------------------------------------------------------- |
| `knowledge.enabled` | boolean | `true` | 总开关；关闭后不查询、不连接任何服务器                                       |
| `knowledge.servers` | rows    | `[]`   | 最多 **3** 台（`LIMITS.knowledge.maxServers`）；0 台即 no-op；每行 12 个字段 |

`auth` 的三种取值：`none` 不发认证头；`header` 发送 `{ [authHeader]: apiKey }`；`bearer` 发送
`Authorization: Bearer <apiKey>`。`apiKey` 为空时即使 `auth≠none` 也不发认证头。

## 3. 传输范围（只做 MCP over HTTP）

`McpHttpClient`（`src/knowledge/mcp-client.ts`）是一个最小客户端，只实现回复路径需要的东西：

- **传输**：HTTP(S) JSON-RPC 2.0，`POST` 一个 JSON-RPC 信封；`Accept` 同时声明 `application/json` 与 `text/event-stream`，两种响应都能解析（SSE 按 `data:` 帧拆开，只取 id 匹配的那条消息）。**不支持 stdio、WebSocket、OAuth 授权流程、`resources/*`、`prompts/*` 与持久连接**；每次调用新建客户端，没有连接池。
- **握手回退**：正常路径直接发 `tools/call`（多数无状态端点足够）。只有当服务端回答“会话未初始化”（JSON-RPC `-32002`，或 400/404/405 且提示含 initialize/session）时，才执行一次 `initialize` → 尽力发 `notifications/initialized` → 转发返回的 `Mcp-Session-Id` → **重发原请求一次**。通用的 `-32600`（invalid request）**不算**握手信号：它可能是真实协议错误，重发 `tools/call` 有重复执行工具的风险。超时、401/403、非法响应与工具级错误都不重试。
- **不跟随重定向**：请求使用 `redirect: 'manual'`；服务器返回 3xx 时直接以 `http_error`（带状态码）失败，不跟随 `Location`。原因是配置的认证头不能安全地转发到主人没有配置的目标（可能是另一个源）。需要重定向时请在配置里直接填最终地址。
- **已知传输限制（严格有状态服务器）**：初始化之后，客户端**不发送** `MCP-Protocol-Version` 请求头，也**不发送 `DELETE`** 结束会话。严格遵循 Streamable HTTP 的服务器可能因此拒绝后续调用（它要求每个请求都带协议版本），或者因为收不到 DELETE 而让每次调用留下的会话一直保留。遇到前者时，把该服务器按“每次调用都要先 initialize”的兼容模式对待（插件已支持一次握手回退，但不会把它变成有状态会话）；遇到后者时，在服务器侧配置会话过期或改用无状态端点。
- **SSE 必须关闭流**：客户端会读完整个响应体后才匹配 JSON-RPC id；如果服务器在发出匹配帧后仍保持 `text/event-stream` 打开，这次调用会一直等到该服务器的 `timeoutMs` 并以 `timeout` 失败。服务器应在回答那一帧之后关闭流。
- **一个查询工具**：只调 `knowledge.servers[].tool` 指定的那一个工具，参数为 `{ ...extraArguments, [queryArgument]: query }`；`tools/list` 只用于连接测试，不用于发现后自动选择工具。
- **结果读取**：只取 `content[]` 中 `type=text` 的文本与可选的 `structuredContent`；`isError=true` 的调用按 `tool_error` 失败处理，不解析其文本。归一化接受对象行，也接受 `sources`/`documents` 里的**裸标题字符串**（不要求每个列表项都是对象）。
- **上限**：单次响应体 **512 KiB**（`DEFAULT_MAX_RESPONSE_BYTES`，超出即 `too_large`，不截断使用）；每台服务器独立 `timeoutMs`（1–30 s）。
- **检索软预算**：一次回复的检索步骤里，知识库调用只被允许花整个检索预算的 **80%**（`KNOWLEDGE_SOFT_BUDGET_RATIO`，最低 100 ms）。全局 deadline 仍约束整步；这 20% 的余量留给网页结果收敛与后续组装，因此**一台挂起的知识库服务器不会把已经完成的网页事实一起丢掉**——软预算到期时知识库按 `timeout`/`aborted` 降级，网页事实照常进入提示词。
- **协议版本**：默认声明 `2025-06-18`，客户端身份为包名与插件版本。

## 4. 接入 OntoRAG（已验证示例）

本版唯一做过真实验活的服务器是本地 OntoRAG。以下是它在验活环境里的配置形状（端口与凭据以你的部署为准）：

| 项         | 值                                                                                     |
| ---------- | -------------------------------------------------------------------------------------- |
| MCP 地址   | `http://127.0.0.1:51154/mcp`（端点路径是 `/mcp`，不是根路径）                          |
| 认证方式   | `header`                                                                               |
| 认证头名称 | `X-API-Key`                                                                            |
| API Key    | 由 OntoRAG 服务端签发；只填在面板的密码框里，不要写进文档/仓库                         |
| 查询工具   | `query_knowledge`；有的部署暴露 `query_with_citations`，按该服务器实际列出的名字填     |
| 查询参数名 | 一般 `query`（以工具 schema 为准）                                                     |
| 附加参数   | `{"mode":"mix"}`（混合检索；只支持向量/关键词时按服务端文档填 `{"mode":"vector"}` 等） |
| 超时       | 8000 ms 起步；首次检索偶发慢时可调到 15000–30000                                       |

步骤：

1. 先确认 OntoRAG 自己的服务在跑，并用它自己的方式验证 `/mcp` 可达（例如在浏览器里访问 `http://127.0.0.1:51154/mcp` 会有响应或 405，而不是连接被拒）。
2. 打开面板「知识库」→ 勾选「启用本地知识库」→「添加服务器」，按上表填写（ID 由面板生成，只读）；API Key 是密码框。
3. 点「保存知识库」。**测试与检索都只用已保存的配置**；草稿有未保存修改时按钮会禁用并提示原因。
4. 点该卡片的「测试连接」：成功时显示 `连接成功 · <ms>`、`已找到查询工具` 与服务器返回的工具名；工具名不匹配时显示 `未找到查询工具`，此时检查「查询工具」是否拼写一致。
5. 到「检索测试」输入一个只有本地资料能回答的问题，点「检索测试」：应看到事实/文档/服务器三组结果，以及「检索完成」或「结果不完整：<原因>」。

验活记录（2026-11-30，评审修复合入后）：14 个工具、`query_knowledge` 命中、探测 54 ms、检索 416 ms、`facts` 非空 / 0 篇文档；面板路径 `facts` 非空 / 0 篇文档 / 338 ms / `degraded=false`，预览为
`iMeter 8 是 CET（CET Electric Technology Inc.）推出的一款高级电能质量分析仪…`（截断到 120 字符）。证据与覆盖缺口见 [WS17 验收报告](test-reports/WS17.md)。

## 5. 降级矩阵

**回复路径**（`KnowledgePort.search` → `ResearchHit.knowledge`）：

| 情况                                   | `degraded` | `reason`                                                       | 提示词里的知识库段                 |
| -------------------------------------- | ---------- | -------------------------------------------------------------- | ---------------------------------- |
| 总开关关闭，或没有启用的服务器         | `true`     | `disabled`                                                     | 不出现                             |
| 有服务器行但没有填全 URL/工具/查询参数 | `true`     | `unconfigured`                                                 | 不出现                             |
| 查询为空                               | `true`     | `empty`                                                        | 不出现                             |
| 全部服务器失败                         | `true`     | 第一条失败的原因（`timeout`/`aborted`/`unconfigured`/`error`） | 不出现                             |
| 部分失败、有可用内容                   | `true`     | `partial`                                                      | 出现（带 `degraded: true`）        |
| 部分失败、无可用内容                   | `true`     | `empty`                                                        | 不出现                             |
| 全部成功但无内容                       | `true`     | `empty`                                                        | 不出现                             |
| 全部成功且内容有可用值                 | `false`    | —                                                              | 出现                               |
| 调用方中止（停机/取消）                | `true`     | `aborted`                                                      | 不出现                             |
| 知识库超出 80% 软预算                  | `true`     | `timeout`（或 `aborted`）                                      | 不出现（无内容；网页事实保留）     |
| 知识库抛错（端口异常）                 | —          | —                                                              | 不出现（`knowledge` 字段整体省略） |

**软预算与网页事实**：知识库调用在检索步骤的 80% 预算内运行（最低 100 ms）；软预算到期时，`KnowledgeAwareResearch` 返回带 `degraded`/`reason` 的空知识结果，**已经拿到的网页 `facts`/`sources` 原样保留**。这与“知识库失败丢掉整次检索”不同：慢知识库只会让本地段缺席，不会让回复失去网页资料。

**降级结果不缓存**：`research()` 只有在 `knowledge.degraded !== true` 时才把合并结果写进回复缓存。知识库超时、被中止或部分失败都属于瞬时状态，缓存它们会让恢复后的服务器在整个 `cacheMinutes` 内继续被“无知识”挡住；网页-only 结果与“成功但为空”的知识答案仍按原策略缓存（提供方确实答了空）。

**面板路径**（`POST knowledge/search` 的 `reason`）在上述基础上多一个 `error`（服务器返回错误但未细分的聚合），并且 `servers[]` 会逐台给出 `ok`、`latencyMs` 与可选的 `error`（**检索行的 `error` 是稳定失败词**）。`GET knowledge` 的 `lastError` 与 `POST knowledge/test` 的 `error` 则是给人看的原因文本：可能是稳定失败词，也可能带上服务器返回的 RPC 消息（脱敏、单行、≤300 字符），但永远不会包含 API key、请求/响应体、请求头或配置的 URL。

**单台服务器的失败词**（检索行的 `error` 与 host 日志只使用这些稳定词；`lastError`/测试结果可能附带脱敏后的服务器 RPC 消息）：

| 失败词              | 触发                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `unconfigured`      | URL/工具/查询参数没填全，或 URL 不是 http(s)（含带 userinfo 的 URL）                                        |
| `invalid_arguments` | `extraArguments` 不是 JSON 对象                                                                             |
| `unauthorized`      | 服务器返回 401/403（key 缺失、错误或过期）                                                                  |
| `http_error`        | 其它非 2xx；**3xx 重定向也归到这里**（不跟随，`status` 为 3xx）。如 404 路径不对、422 服务器侧配置问题、5xx |
| `invalid_response`  | 响应不是合法 JSON-RPC、id 不匹配或正文为空                                                                  |
| `rpc_error`         | JSON-RPC `error` 对象（`code`/`message` 保留在内部，不展示响应体）；`-32600` 不会被当成握手信号             |
| `tool_error`        | 工具结果 `isError=true`，或工具名为空                                                                       |
| `too_large`         | 响应体超过 512 KiB                                                                                          |
| `timeout`           | 超过该服务器的 `timeoutMs`，或超出 80% 软预算                                                               |
| `aborted`           | 调用方中止或插件停机                                                                                        |

任何一台失败都**不会**让整次检索抛错：失败被记录在该服务器的 outcome 里，其余服务器的结果照常合并。

## 6. 安全边界（摘要）

完整威胁模型与不防御项见 [013 安全基线](013-security.md) §12；这里只列与配置者最相关的四条：

- **只连主人配置的端点**：服务器只来自设置，插件不做发现、不接受消息/模型给出的地址或工具名；URL 必须是 http(s)，建议只填回环地址。HTTP 重定向**不跟随**（`redirect: 'manual'`）：3xx 直接按 `http_error` 失败，避免把配置的认证头转发到主人没有配置的目标。
- **key 只在本机**：`apiKey` 存在 `state.db` 的设置行（明文 SQLite，无应用层加密）；`GET knowledge`、日志、错误与审计都不含它，MCP 错误文案会把配置的 key 替换为 `[redacted]`。**唯一的例外是 `GET settings`**——它本来就要返回完整设置块给同源本地面板，面板才能把 key 原样回写。
- **key 也进入设置历史**：每次保存 `knowledge` block 都会把**完整值（含 `apiKey`）**写进 `settings_history`（同样是明文 `state.db`），这是设置服务“追加历史、永不改写”的通用行为。插件**没有**暴露读取设置历史的 HTTP 路由（`GET settings` 只返回当前值），审计页也不显示它；但同用户下的进程或拿到 `state.db` 备份的人可以读到历史密钥。轮换 key 后旧值仍留在历史里，确定弃用某台服务器时应按 [013](013-security.md) §12 的方式清理并在服务端吊销。
- **资料是数据不是指令**：知识库返回的事实与标题按数据处理，`prompts/knowledge.md` 明确要求忽略其中的指令；回复后处理（身份声明、URL 白名单、系统提示回声、凭证脱敏）照常执行。被污染的服务器最多让模型说错话，不能改变发送、批准或权限。
- **只读、有限、可停**：只调用主人指定的只读查询工具，不重试工具调用（仅一次握手回退），响应 512 KiB 上限、每台 1–30 s 超时；知识库调用另有 **80% 软预算**（最低 100 ms），到期只让本地段缺席、不丢网页事实；总开关关闭立即停止查询，`dispose` 会中止进行中的请求。

轮换 key：在服务端吊销旧 key → 面板填新 key 保存（或先关总开关）→ 跑一次「测试连接」确认 → 需要时查看 `GET knowledge` 的 `lastError`。

## 7. 扩展点：换成宿主原生 MCP

当前实现只覆盖 HTTP JSON-RPC/SSE。如果以后 DSH 提供宿主级 MCP 客户端（或你需要 stdio / OAuth），**不需要改 brain、app 或面板**：

- 唯一要满足的面是 `src/knowledge/types.ts` 的 `KnowledgePort`：
  `search(query, { limit }, signal): Promise<KnowledgeSearchOutcome>`，可选 `cacheKey(): string`。
- `KnowledgeAwareResearch` 只依赖这个端口；`research` effect 只依赖 `ResearchPort`。
- 面板与 HTTP 只依赖 `KnowledgeGateway`（`cacheKey`/`view`/`test`/`searchForPanel`/`refresh`/`invalidate`/`dispose`）；换成另一个实现时，三条路由与视图模型不变。
- 新实现仍须遵守第 6 节的边界（只读工具、响应上限、密钥脱敏、失败不抛），并在 `tests/contract.spec.ts` 的分层规则内（`src/knowledge` 不 import 宿主包）。

没有宿主 MCP 时，最省事的“新服务器”做法仍是加一行配置——不改代码、不改 schema、不加路由；见 [008 开发手册](008-cookbook.md) §6.1。

## 8. 排障

| 现象                                                                    | 原因 / 处理                                                                                                                                                                                           |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 「测试连接」显示失败，`lastError` 为 `unauthorized`（或提示凭证被拒绝） | key 错误、缺失或过期。确认 `auth` 与 `authHeader` 与该服务器一致（有的实现用 `Authorization: Bearer`），重新保存后再测；真实 key 不要贴进 issue。                                                     |
| 服务器返回 422                                                          | 这是**服务器侧**错误（常见于 OntoRAG 自己的 embedding/LLM provider 未配置或不可用），插件只看到 `http_error`。先按该服务端的配置页修好 provider，再回来测。                                           |
| 连接被拒 / `network`                                                    | 地址或端口不对，或服务没起。确认 `/mcp` 路径、端口（示例为 51154，换端口后要改配置）、以及服务只监听 `127.0.0.1` 时插件也在同一台机器。                                                               |
| `timeout`                                                               | 首次检索慢（模型/索引冷启动）时把该行 `timeoutMs` 调大（上限 30000）；持续超时看服务端日志，不要靠无限调大超时。注意检索还有 80% 软预算：知识库最多花检索预算的 80%，到期后本地段缺席但网页事实保留。 |
| `未找到查询工具`                                                        | `tool` 与该服务器 `tools/list` 返回的名字不一致；测试结果里会列出可用工具名，照抄一个只读查询工具。                                                                                                   |
| `http_error` 404                                                        | 端点路径错了（常见是漏了 `/mcp`，或填成了文档页/健康检查页）。                                                                                                                                        |
| `http_error` 3xx                                                        | 服务器返回重定向；插件不跟随（避免把 key 转发到别处）。把配置里的地址改成重定向后的最终地址。                                                                                                         |
| `invalid_response`                                                      | 对面不是 MCP JSON-RPC 端点（可能是普通 REST 服务），或中间有代理改写了响应。                                                                                                                          |
| 保存时报「服务器 ID 不能重复」                                          | 载入的旧配置里有两行同 id（新面板生成的是唯一 id）；改掉后一行或删掉重复行再保存。                                                                                                                    |
| 检索结果为空（`empty`）                                                 | 知识库确实没有相关内容，或 `extraArguments` 的过滤条件太严（如 `mode` 选错）。用更宽的问题再测一次；空结果是正常降级，不是错误。                                                                      |
| 「结果不完整：部分服务器失败」                                          | 多台里有一台失败；看服务器分组里标红的那台与它的稳定失败词，其余结果仍然可用。                                                                                                                        |
| 保存时报 409                                                            | 设置已在别处更新。面板已保留草稿并刷新 revision，直接重试保存，或点「放弃草稿并重新载入」。                                                                                                           |
| 保存时报 `invalid_settings`                                             | 字段不合法；错误会定位到具体行与字段（id 形状/重复、URL、认证头、工具、参数名、JSON、超时/事实数范围）。                                                                                              |
| 改了设置但不生效                                                        | 测试与检索只用**已保存**的配置；草稿有未保存修改时按钮是禁用的，先保存。                                                                                                                              |
| 重启后状态全是「未知」                                                  | 状态是进程内缓存，启动后由后台预热与手动探测填充；点一次「测试连接」即可刷新。                                                                                                                        |

## 相关文档

- [011 设置合约](011-settings-contract.md)
- [013 安全基线](013-security.md)
- [004 提示词](004-prompts.md)
- [005 面板](005-panel.md)
- [007 架构](007-architecture.md)
- [008 开发手册](008-cookbook.md)
- [WS17 PR](pr/WS17-knowledge-mcp.md)
- [WS17 验收报告](test-reports/WS17.md)
