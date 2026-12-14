# WS20 · DSH 0.3.0-rc.1 兼容修复（v0.10.0）

> 分支：`feat/ws20-dsh-0.3-compat`（worktree `dsh-d1e7174a-2032`，基线 `0ff96ba`）
> 实现提交：`4585f15`（兼容声明、依赖与版本 0.10.0）、`3f49059`（路由声明 `auth`）、`3e67cb4`（客户端槽位增强路径）、`62495ab`（路由鉴权分层注释）；文档提交见 §9
> 合并坐标：**已合并**——`039988a`（`039988adf6fbc76fa997f9ba21c9318a1152aeb0`，`chore(merge): ws20 dsh 0.3 compatibility`，`--no-ff` 合并 `feat/ws20-dsh-0.3-compat` 到 `main`，parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头），20 files / +2125 −1480）；annotated tag `v0.10.0` 打在 `039988a`（message `v0.10.0: DSH 0.3.0-rc.1 compatibility`，本地、未 push）
> 真机：**已在本机 DSH Desktop `0.3.0-rc.1` 上装载、启用并观察面板与页面网络记录**（2026-12-14，Windows）；真实钉钉订阅/收发/任务执行未验证，`0.2.1-rc.5` 未在本轮重跑

## 1. 需求

DSH Desktop 升级到 `0.3.0-rc.1` 后，已安装的 `dsh-whale-chan-assistant` `0.9.0` 无法继续使用：插件管理器把它判为不兼容并停用整个 bundle，侧栏入口与面板一起消失。目标是让同一个插件包同时被 `0.2.1-rc.5` 与 `0.3.0-rc.1` 接受，并且**不改变任何产品行为**——设置、管理 API、数据库 schema、面板、回复与任务链路都保持 v0.9.0 的语义。

约束从第一天就明确：

1. **只修宿主契约**：不动回复策略、任务状态机、投递语义与路由数量；
2. **保留 0.2.1 的运行时行为**：同一个 bundle 仍要在 `0.2.1-rc.5` 上以原有方式工作；
3. **安全边界不变**：管理路由的暴露面必须与 v0.9.0 逐条一致，不能因为宿主默认值变化而放宽或收紧；
4. **诚实验证**：只有真的在 0.3.0 上装载并观察到面板与网络请求，才能写“已验证”；`0.2.1-rc.5` 只能写“历史验证、本轮未重跑”。

## 2. 根因证据

### 2.1 装载被拒（三个独立问题）

| #   | 问题                           | 旧形态                                                           | 0.3.0 的形态                                                 | 现象与判定                                                                                                                                                                                                                                                                           |
| --- | ------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `engines.dsh` 不接受 0.3.0     | `^0.2.1-rc.5`（`<0.3.0`）                                        | 宿主的 `plugin-compatibility` 按 `engines.dsh` 判定          | **已观察**：`incompatible-version`，bundle 被停用                                                                                                                                                                                                                                    |
| 2   | 管理路由未声明 `auth`          | `webServer.register({kind:'prefix',path:'/whale-chan',handler})` | `register` 的 `auth` 默认值变为 `'required'`                 | **语义变化，需显式声明**：0.3.0 把 `auth` 默认值改为 `required`，未声明 policy 时路由进入宿主凭据认证链，行为不再等同于 0.2.1。是否被该链放行取决于 `dsh-client-connection` 的认证实现，本轮**没有**在默认 policy 下做对照实验，因此按“语义变化、需显式声明”处理，而不是“已观察失败” |
| 3   | 客户端槽位的类型增强说明符失效 | `declare module '@deepseek-ai/dsh-client-ui-slots'`              | 槽位类型增强合并进 `@deepseek-ai/dsh-client-ui-slots/client` | **只在类型检查层破坏**：不修则无法在 0.3.0 的类型下通过门禁（`pnpm typecheck`），运行时 client bundle 本身不依赖这条声明、不受影响                                                                                                                                                   |

第 1 条是**唯一已观察到的“装不上”**原因；第 2 条是 0.3.0 下的路由语义变化（不显式声明就无法断言行为与 0.2.1 等价），第 3 条只在类型检查层破坏门禁。三者都必须在同一版本里一起修：缺第 1 条装不上，缺第 2 条语义不确定，缺第 3 条过不了门禁。

### 2.2 新旧包路径与 API 比对结论

- **`@deepseek-ai/dsh-host-webserver`**：`WebRoute` 新增可选 `auth`；`register` 的 `auth` 默认值从“不校验”变为 `'required'`。除此之外 `kind`/`path`/`handler` 的语义未变，`prefix` 路由仍是“路径前缀 + 插件自己再匹配子路径”。
- **`@deepseek-ai/dsh-client-ui-slots`**：包根仍导出槽位注册与 `MainPanelId` 等类型；**类型增强的声明目标迁到子路径 `./client`**。槽位名、`sessions`/`uiWorkspace`、`SidebarPanelIconOwnerProps` 都没有改名。
- **`DshManifest`（宿主解析的清单类型）**：0.3.0 已**不再读取** `dsh.compatibility`。也就是说门禁只剩 `engines.dsh` 一条；本项目保留的 `dsh.compatibility.dshReleases` 不再是宿主判据，而是**自有的人类可读声明 + `check-pack` 断言**，用于让“支持哪些宿主版本”这件事在仓库里可审计。
- **React**：0.3.0 的客户端 React 由宿主包 `dsh-client-ui-react` 提供（19.x）。插件仍然只把 `react` / `react-dom` / `react/jsx-runtime` 列为 external，不把 React 打进 `lib/client.js`。

## 3. 决策与取舍

| 决策                | 选择                                                         | 理由                                                                                                                          |
| ------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `engines.dsh` 范围  | `^0.2.1-rc.5 \|\| ^0.3.0-rc.1`（双区间，不是放宽成 `>=`）    | 只声明**实际验证过**的两个 rc；`>=` 会把 0.4.x 与未来版本一起放进来，等于替宿主做未验证的兼容承诺                             |
| `dsh.compatibility` | 保留 `0.2.1-rc.5: compatible`，新增 `0.3.0-rc.1: compatible` | 宿主 0.3.0 不读它，但它是仓库内可读声明，`check-pack` 会逐条断言；删掉会让“支持版本”只剩一条正则，失去可审计性                |
| 管理路由鉴权        | 显式声明 `auth: 'anonymous'`，抽成导出的 `managementRoute()` | 0.3.0 的默认值会**收紧**（不是放宽）；显式声明等于把 0.2.1 已有的威胁模型写成契约，并且让 `tests/host-route.spec.ts` 能钉住它 |
| 客户端类型增强      | 只改说明符到 `@deepseek-ai/dsh-client-ui-slots/client`       | 槽位名与增强内容都没变，改路径是唯一必要的适配；不改 `tsdown` external 清单                                                   |
| 依赖升级            | devDeps 全部对齐 `0.3.0-rc.1`，peer 改成双区间               | 开发与门禁要在目标宿主上跑；peer 双区间让 0.2.1 profile 的解析不报 unmet                                                      |
| 设置 / API / schema | **零改动**                                                   | 兼容修复不应夹带行为变更；64 字段 / 11 block、24 条路由、schema 2 全部保持，`cordis.patch.yml` 不动，因此迁移成本为零         |
| 版本                | `0.9.0` → `0.10.0`                                           | 只是打包与声明层面的变化，但用户必须换代才能装到 0.3.0；minor bump 让“同一个包名不同兼容面”这件事在版本号上可见               |

### 3.1 为什么 `anonymous` 不是“新增匿名暴露”

三层依次生效，缺一不可：

1. **宿主的信任栅栏**：0.3.0 在 policy 之前先跑 `webserver/authorize`（Host/Origin 校验），跨站页面在这一层就被拒绝；
2. **policy**：`anonymous` 只表示“跳过凭据认证”，不做额外拦截，也不放开栅栏；
3. **插件自己的守卫**：`createHttpHandler` 在任何路由匹配与读取请求体之前，要求 `x-whale-chan-request: 1`；服务不发送 CORS 允许头，也不处理 preflight。

因此在 0.3.0 上，`/whale-chan/*` 的可达集合与 0.2.1 相同：本机同源页面 + 显式带守卫头的请求。**声明 `anonymous` 不是把路由变成公开接口，也不是降低安全性**；相反，如果漏写这个字段，0.3.0 会把面板挡在宿主凭据认证后面——那是功能破坏，不是安全收益。

0.2.1 的 `register` 会照原样保存 route 对象、忽略多余字段，所以 `auth` 键在 0.2.1 上是惰性数据，运行时行为逐字节等价于 v0.9.0。

## 4. 文件级改动

| 文件                       | 变化                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`             | `version` 0.10.0；`engines.dsh` 双区间；`dsh.compatibility.dshReleases` 新增 `0.3.0-rc.1`；devDeps 的 DSH 包全部 `0.3.0-rc.1`、`cordis 4.2.0`、`schemastery 3.20.0`、`react`/`react-dom` 19.3.1、`@types/react` 19.3.3、`@types/react-dom` 19.3.0；peerDeps 每条 `@deepseek-ai/dsh-*` 改为双区间，`cordis ^4.0.5`、`schemastery ^3.18.5`；运行时依赖（`cross-spawn`、`proper-lockfile`、`zod`）未变 |
| `pnpm-lock.yaml`           | 依赖解析结果（仅版本对齐，无新增运行时依赖）                                                                                                                                                                                                                                                                                                                                                        |
| `src/app/http.ts`          | 新增导出 `managementRoute(handler)`：`{ kind:'prefix', path:'/whale-chan', auth:'anonymous', handler }`；`registerHttp` 改用它；`WebRoute` 改为类型导入；补充三层鉴权注释（`62495ab`，+6/−2 行 diff）                                                                                                                                                                                               |
| `src/client/locale.ts`     | 类型增强说明符 → `@deepseek-ai/dsh-client-ui-slots/client`                                                                                                                                                                                                                                                                                                                                          |
| `src/shared/limits.ts`     | `PLUGIN_VERSION = '0.10.0'`                                                                                                                                                                                                                                                                                                                                                                         |
| `scripts/check-pack.mjs`   | 版本断言 → `0.10.0`；`engines.dsh` 断言改为双区间；`dsh.compatibility` 改为**逐条**校验 `0.2.1-rc.5` 与 `0.3.0-rc.1`                                                                                                                                                                                                                                                                                |
| `tests/contract.spec.ts`   | manifest 断言同步（`engines`、`compatibility`），并新增“范围必须同时含两个版本”的两条断言（14 例，数量不变）                                                                                                                                                                                                                                                                                        |
| `tests/host-route.spec.ts` | **新增** 2 例：`registerHttp` 只挂一条 `prefix` 路由且 `path`/`auth`/`handler` 正确；缺 `x-whale-chan-request` 头返回 403 `forbidden`                                                                                                                                                                                                                                                               |

没有改动：`cordis.patch.yml`、`src/shared/{settings,api,models,fields}.ts`、`locale/*.json`、`prompts/*`、`src/client/**`（除 `locale.ts` 的说明符）、任何 effect / 通道 / 执行器 / 存储代码。

## 5. 测试证据

见 [WS20 报告](../test-reports/WS20.md)（每条门禁由谁执行、是否在文档阶段复跑，见其 §3）。摘要：

- `pnpm typecheck`：0 错误；
- `pnpm test`：**74 files（73 passed + 1 skipped）/ 1180 passed / 3 skipped**（基线 v0.9.0 为 73 files / 1178 passed / 3 skipped，本版 +1 file / +2 passed，即 `tests/host-route.spec.ts` 的 2 例）；
- `pnpm build`：ESM `lib/index.js` 490.66 kB（gzip 138.43 kB）、`index.d.ts` 0.90 kB；CJS `lib/client.js` 330.13 kB；
- `pnpm pack:check` → `pack check passed: 16 artifacts, icon 711 bytes`；
- `pnpm format:check` 通过；`pnpm docs:settings` → `wrote docs/011-settings-contract.md with 64 fields`，`git diff --exit-code docs/011-settings-contract.md` 无差异。

**运行期的红与复跑（不隐藏）**：主机并行负载下有过两次异常——一次全量 exit 1（`channel-facade` / `channel-review` / `channel-supervisor` 三条 5000 ms 超时，本版未改 `src/channel`，单独复跑这 3 个 spec 为 29 passed / exit 0）；实现期另一次全量出现 6 个 vitest **runner 级**错误（只执行 68/74），随后重跑通过。**最终干净全量复跑（2026-12-14 11:02:06）exit 0**：74 files / 1180 passed / 3 skipped，带一条 `channel-ttl` 的 worker 回收告警（用例已通过），见 [WS20 报告](../test-reports/WS20.md) §6/§10。门禁“通过”不等于“从未失败”。

## 6. 安全影响

- **威胁模型不变**：管理 API 仍只接受带 `x-whale-chan-request: 1` 的请求，仍不发 CORS 头、不处理 preflight；0.3.0 上还多保留宿主自己的 Host/Origin 栅栏。
- **`anonymous` 的语义边界**：只跳过宿主的凭据认证，不跳过栅栏、不代表“公开可读”。插件路由的准入判断始终在 handler 内部。
- **没有新增数据面**：没有新设置字段、新路由、新表、新审计事件；`state.db` schema 仍 2、无迁移。
- **依赖面**：DSH 包与 React 的升级都在 devDeps/peerDeps 层，`dependencies` 未变；运行时仍只 spawn `dws` 子进程。
- **攻击面变化为“零”**：唯一新增的可执行代码是 `managementRoute()`，它返回的对象形状更严格，但没有新增输入解析路径。

## 7. 兼容与回退

- **`0.2.1-rc.5`**：`engines.dsh` 双区间仍接受它；`register` 忽略 `auth` 键，运行时行为与 v0.9.0 相同。本轮**没有**在 0.2.1 上重跑门禁或安装，只能称“历史验证（v0.9.0 及更早），本轮未重跑”。
- **`0.2.2`–`0.2.9`**：机械上落在 `^0.2.1-rc.5` 区间内，但**从未验证**，不作出兼容承诺。
- **`0.3.x` 其它 rc**：不声明。`0.4.x` 及以后未知。
- **回退到 v0.9.0（重要）**：v0.9.0 的 `engines.dsh` 只有 `^0.2.1-rc.5`，所以在 `0.3.0-rc.1` 上会被 `plugin-compatibility` 重新拒绝（`incompatible-version`），bundle 被停用——也就是说**回退到 0.9.0 在 0.3.0 宿主上等于不可用**。数据层无影响：schema 仍 2，设置、任务、投递记录都能被 0.9.0 打开。要留在 0.3.0 上只能用 0.10.0 或更新版本。
- **回退到更早版本**：同样能打开同一个库（schema 仍 2）；`0.2.1-rc.5` 宿主上的回退不受本版影响，因为本版没有改任何持久化结构。

## 8. 已知限制

- **只验证了 `0.3.0-rc.1` 这一个宿主版本**；`0.4.x`、其它 rc 与未来的 manifest 变化都可能再次破坏装载。
- **`dsh.compatibility` 已不是宿主的判据**：它现在只是本仓库的声明 + `check-pack` 断言。真正的门禁是 `engines.dsh`，改它时必须同时想清楚范围语义。
- **`auth: 'anonymous'` 依赖宿主的 policy 语义**：如果未来版本的 `anonymous` 变成“完全公开”或去掉信任栅栏，本路由的暴露面会随之变化，届时必须重新评审（目前宿主仍在栅栏之后才到 policy）。
- **真实钉钉链路未验证**：本轮只证明插件能在 0.3.0 上装载、启用、渲染面板并由页面读通只读路由；订阅、收发、任务执行与文件投递都没有在真实账号上重跑。
- **`0.2.1-rc.5` 未在本轮重跑**：双区间里的旧版本结论沿用 v0.9.0 的历史证据，不是本轮新证据。
- **依赖升级的回归面**：React 18 → 19、cordis 4.0.5 → 4.2.0、schemastery 3.18.5 → 3.20.0 的行为差异由组件测试与全量门禁覆盖，但没有逐项比对上游 changelog。

## 9. 合并坐标

**已合并**：`--no-ff` 合并到 `main` `039988a`（`chore(merge): ws20 dsh 0.3 compatibility`，parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头），20 files / +2125 −1480）；annotated tag `v0.10.0` 打在 `039988a`（message `v0.10.0: DSH 0.3.0-rc.1 compatibility`，本地、未 push）。分支内坐标：`feat/ws20-dsh-0.3-compat`，基线 `0ff96ba`，实现 `4585f15` / `3f49059` / `3e67cb4` / `62495ab`，文档 `71d2ed0` / `d4dd934` / `95cc6ad` / `b29a1c4` / `949fa3d`。合并后主检出重建并复验通过（16 artifacts / icon 711 bytes、`set_bundle` → `applied`、`/whale-chan/api/health` 200）。
