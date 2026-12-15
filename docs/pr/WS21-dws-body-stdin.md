# WS21 · 钉钉回复正文经 stdin 发送（一次性 stdin 接缝与 `--body-stdin`）

- 分支：`fix/ws21-dws-body-stdin`（worktree 目录 `dsh-dd38669f-2b5e`）
- 基线：`609f7df`（v0.10.0 之后的文档收尾）
- 实现：`b8cd762`（S1：`fix(channel): support stdin for one-shot commands`，3 文件）→ `0d48439`（S2：`fix(channel): send text bodies through stdin`，8 文件）
- 版本与合并：`0.10.0` → `0.10.1`；已通过 PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）以 merge commit `8ab09072396ac01e18016d820f800ee10c380179`（`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）合并到 `main` 并同步 `origin/main`；**annotated tag `v0.10.1` 已创建并推送 `origin`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800）；未发布 npm、未创建 GitHub Release**。后续文档/坐标回填提交在 tag 之后，见 git log/PR；tag 保持固定。来源分支 `fix/ws21-dws-body-stdin`（worktree 目录 `dsh-dd38669f-2b5e`）仍保留未删除；合并坐标回填提交见 git log
- 状态：实现、文档与自动化门禁完成，并通过 PR #2 合并；合入后主检出已由 `main-rebuilder` 独立重建/验证（见 [WS21 报告](../test-reports/WS21.md) §4.5；官方 `pnpm format:check` 在主检出因被忽略的嵌套 worktree 副本 exit 1，属环境性非绿项）。**合并不等同真机送达验收**。真实 CLI 只做了**非发送** dry-run；真实钉钉送达/渲染、真实文件发送、真实订阅与设置修改未做。**用户已于 2026-12-15 人工重启 DSH；重启后 09:20Z 只读 HTTP 核验运行实例报告 `0.10.1`、健康检查全绿（channel `idle: no enabled targets`），磁盘/元数据/运行实例三者已对齐 `0.10.1`（详见 [WS21 报告](../test-reports/WS21.md) §4.6）；真实送达/渲染等限制不变**
- 关联：[009 DWS 协议](../009-dws-protocol.md)、[007 架构](../007-architecture.md)、[013 安全基线](../013-security.md)、[WS21 测试报告](../test-reports/WS21.md)、[WS2 设计](WS2-dws.md)（历史）

## 1. 问题与根因

### 1.1 现象

Windows 上 npm 全局安装的 `dws` 是批处理包装 `dws.cmd`，真正执行的是同目录的 `dws.exe`。回复正文原先作为 `--markdown <正文>` 的一个 argv 元素传给子进程。当正文包含换行时，`dws.cmd` 的批处理参数展开把该参数**截到第一行**，子进程仍正常执行并以 0 退出，还返回 `deliveryStatus: "delivered"` 的回执：

- 用户只收到正文第一行；上层拿到 `sent` 回执，审计与 Outbox 都记为已发送，没有任何错误信号。
- 普通回复与任务完成回帖共用 `send`/`sendDetailed` 这条发送路径，因此两者同时受影响；WS2 的 T2 真机验收只发过**单行**正文，没有暴露这个问题。
- 该缺陷只在 Windows shim 的参数传递层出现；直接以 `.exe` 启动时 argv 不经过 `.cmd`。测试用真实 Windows 批处理包装复现了对照：同一 `.cmd` 包装下，旧式 argv 多行正文只收到首行「第一行中文」，exit 0 且回执为 delivered。

### 1.2 根因与证据链

根因是**正文的传输通道选错**（把多行文本放进了 `cmd.exe` 会重新展开的 argv），而不是 `dws` 的发送命令或回执分类。历史调查同时确认：

- 真实 `dws` **v1.0.71**（`C:\Users\admin\.dsh\cache\dingtalk\desktop\dws-1.0.71-win32-x64\dws.exe`，commit `d59df15787f8044d2c9b7f5b188b4893318ef887`，2026-12-03T02:51:35Z）的 help 提供了 `--body-stdin` 与 `--markdown -` 的组合：正文经 stdin 传入，`-` 作为正文占位。help 写明 stdin 正文最多 **256 KiB**。
- 真实 npm shim `dws.cmd` 对应 `dws` **v1.0.72**（commit `94040e17038a6b5192bb4c97e52850529875e3e7`，2026-12-10T02:26:10Z），同样接受该形状并经生产 `stdin` 接缝通过非发送 dry-run。
- 历史文档只证明 v1.0.66 的单行 T2 与 help；**v1.0.66 是否支持 `--body-stdin` 未知**，不能据新版本 help 推断旧版可用。
- `runOnce` 原先固定 `stdio: ['ignore', 'pipe', 'pipe']`，没有向一次性命令喂 stdin 的接缝。

## 2. 决策与取舍

| 备选                                                      | 结论       | 理由                                                                                                                                                                             |
| --------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 选中：正文走 stdin，argv 只留 `--body-stdin --markdown -` | **采用**   | 正文不再经过 `.cmd`/shell 参数展开；所有换行、空格、emoji 与前导 `-` 都只是字节流，不需要转义规则或平台特例。真实 v1.0.71/v1.0.72 dry-run 已确认该形状被接受（`executed:false`） |
| 保留 `--markdown` argv 作为回退                           | **不保留** | 回退会在 shim 上静默截断；若在回执不明时回退还可能重复发送。发送形状只有一条，旧 argv 正文构造与导出立即退役                                                                     |
| 对单行正文走旧 argv、多行才走 stdin                       | **拒绝**   | 同一语义两条传输路径，单行仍会受引号/`%`/`!`/首字符 `-` 等批处理展开差异影响；测试与排障面翻倍                                                                                   |
| 新增配置开关选择传输方式                                  | **拒绝**   | 用户无法从开关名判断哪条在当前 `dws` 上正确；不应把已知会截断正文的路径留给配置。无新设置字段                                                                                    |
| 同步改文件发送/订阅/其他一次性命令                        | **不做**   | 文件发送（`--msg-type file`、basename + `cwd`）与无正文路径未报告问题且不在本次缺陷内；保持原样，避免扩大回归面                                                                  |
| 把正文加入 CLI 的其他参数（如 `--text`、临时文件）        | **拒绝**   | `--text` 仍是 argv，问题相同；临时文件会引入落盘生命周期、权限与清理失败的新风险，`dws` 亦未以此契约提供正文输入                                                                 |

### 2.1 选定形状

```text
chat +messages-send --as user --ai-tag --idempotency-key <key> --wait-delivery -f json --yes
    <target: --chat-id <id> | --user <userId> | --open-dingtalk-id <openDingTalkId>>
    --body-stdin --markdown - [--profile <name>]
```

- `--markdown -` 的 `-` 是 sentinel，正文不在 argv；`--body-stdin` 与 `--markdown -` 由同一个构造函数绑定输出。
- 正文经 stdin 以 UTF-8 原文一次性写入并关闭（EOF），**不 trim、不增删换行、不做编码转换**；Outbound 文本即 stdin 字节串。
- 文件发送、订阅、发现、`auth status` 等命令仍走原 `run` 路径，形状不变。

## 3. 模块边界与实现

| 模块                     | 改动                                                                                                                                                                                                                                                                                                                                                                                                                        | 约束                                                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `src/channel/types.ts`   | `CommandRunner` 新增**可选** `runWithInput?(args, { stdin, timeoutMs?, cwd? })`；抽出 `CommandRunOptions` / `CommandRunWithInputOptions`                                                                                                                                                                                                                                                                                    | 可选是为让只实现 `run` 的既有测试替身继续合法；需要 stdin 的调用方必须检查存在，缺方法即失败关闭，**绝不**退回 `run` 或把正文塞进 argv |
| `src/channel/process.ts` | `runOnce`/`RunOnceOptions` 接受可选 `stdin`；未提供时 `stdio[0]` 仍为 `ignore`，不触碰子进程 `stdin`。提供时以 pipe 写入原始字符串并 `end`；沿用既有超时、输出上限、背压由流缓冲承接。超时或结算时销毁输入管道以取消缓冲写入；一直挂 `error` 监听（EPIPE 等）且吞掉异常，不把输入错误写成命令失败/成功依据，**结果仍由退出码与回执决定**。`createRunner` 始终提供 `runWithInput`，解析 `cwd`/超时/`spawn` 覆盖与 `run` 同义 | 无 stdin 的行为逐字节保持；错误信息不携带正文片段                                                                                      |
| `src/channel/sender.ts`  | `buildSendArgs` 退役，新 `buildSendRequest(outbound, settings): SendRequest = { args, stdin }`。校验（空幂等键、空正文、空目标）仍在构造阶段完成；`sendDetailed` 优先调用 `runWithInput`，缺方法时**在 spawn 前**返回 `failed` 且不调用 `run`；超时默认仍 30 s，回执/unknown 语义不变                                                                                                                                       | `args` 为只读数组，与 `stdin` 同一次构造返回，调用方无法把一次发送的 argv 与另一次正文拼在一起                                         |
| `src/channel/index.ts`   | 导出 `buildSendRequest` / `SendRequest`，移除 `buildSendArgs`                                                                                                                                                                                                                                                                                                                                                               | 旧导出不保留兼容别名，避免再次被误用                                                                                                   |
| 测试与夹具               | `tests/channel-process.spec.ts`、`tests/channel-send-stdin.spec.ts` 新增；`channel-send`/`channel-confirm`/`channel-facade`/`fake-dws.mjs` 更新                                                                                                                                                                                                                                                                             | 见 [WS21 测试报告](../test-reports/WS21.md)；`fake-dws` 支持 stdin 正文与旧的正文 argv 对照，仅用于 fake，不改变生产回退策略           |

### 3.1 失败与终态

| 情况                                                     | 结果                                                    | 说明                                                                                                                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| runner 无 `runWithInput`（含旧的仅 `run` 替身/适配器）   | `failed`，不 spawn                                      | 错误提示缺 stdin 能力，**不含正文**；不自动重发；上层按既有 `failed` 语义处理（该路径不调用 `run`/不把正文塞回 argv）                                                |
| 子进程不读 stdin / 提前退出（EPIPE）/ 大正文超过流高水位 | 由退出码与输出分类；无回执→`unknown`，明确拒绝→`failed` | 输入侧错误不制造 `sent`；`unknown` 不重发、30 s 超时保持 `unknown`；账本只记一次尝试；生产日志/错误不落正文；测试临时 ledger 在用例后清理（fake 为断言临时保存正文） |
| 退出 0 + 明确回执                                        | `sent`                                                  | 回执解析与旧路径完全一致（`openMessageId`/`deliveryStatus` 等）                                                                                                      |
| 退出 0 但无回执、回执不明确、超时                        | `unknown`                                               | 不重发；不清空、不替换已有幂等键                                                                                                                                     |
| 文件发送/无正文命令                                      | 未改                                                    | 仍用原 path 与超时                                                                                                                                                   |

## 4. 兼容性、设置与前端对齐

- **无数据面变化**：`SCHEMA_VERSION` 仍为 2，无新表/列/迁移；管理 API 仍 **24 条**；设置仍 **64 字段 / 11 block**；`docs/011-settings-contract.md` 只由 `pnpm docs:settings` 生成，本版重跑后 `git diff --exit-code` 为 0。
- **无新设置字段**：`src/shared/settings.ts`、`fields.ts`、客户端设置页、locale 零变化；`src/client/**` 未改。设置页由字段注册表驱动，没有「发送方式」开关或新 UI；页签仍 8 个，中英 locale 与 v0.10.0 逐字节相同。
- **宿主兼容未改**：`engines.dsh` 仍为 `^0.2.1-rc.5 || ^0.3.0-rc.1`，`dsh.compatibility.dshReleases` 仍标记 `0.2.1-rc.5` 与 `0.3.0-rc.1`；未新增依赖，`cordis.patch.yml` 未改；`package.json` 仅 `version` 0.10.0 → 0.10.1。
- **版本一致**：`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 的断言三处同为 `0.10.1`；包仍 `private: true`，不发布 npm，`npm pack` 仍 16 artifacts / icon 711 bytes。
- **dws 兼容边界**：真实 CLI 仅对 v1.0.71 `.exe` 与 v1.0.72 `.cmd` 的 help 与**非发送 dry-run** 做过核对；v1.0.66 是否支持 `--body-stdin` 未知；实际送达与 256 KiB 上限未验证。macOS/Linux 未运行。

## 5. Git 切片

| 提交            | 内容                                                | 文件                                                                                                                                                                                                                                                                                         |
| --------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `b8cd762`（S1） | `fix(channel): support stdin for one-shot commands` | `src/channel/process.ts`、`src/channel/types.ts`、`tests/channel-process.spec.ts`（3 文件）                                                                                                                                                                                                  |
| `0d48439`（S2） | `fix(channel): send text bodies through stdin`      | `src/channel/index.ts`、`src/channel/sender.ts`、`src/channel/types.ts`（与 S1 合计后生产最终涉及 4 文件）、`tests/channel-send-stdin.spec.ts`（新）、`tests/channel-send.spec.ts`、`tests/channel-confirm.spec.ts`、`tests/channel-facade.spec.ts`、`tests/fixtures/fake-dws.mjs`（8 文件） |

S2 之后 `src/`、`tests/`、`scripts/` 中已无旧的 `buildSendArgs` 导出或 `--markdown <正文>` argv 正文发送实现；仅文档中的历史记录以「历史/已被 WS21 取代」注记保留。本轮文档与版本改动不触碰 `src` 行为、测试断言与 locale。

## 6. 验收标准与证据

| 标准                                                                                                             | 证据等级                                                        | 结果                                                                                            |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| argv 不含正文，精确为 `chat +messages-send … --body-stdin --markdown -`（`--profile` 位置正确）                  | 自动化（fake）                                                  | 通过，见 `tests/channel-send-stdin.spec.ts`                                                     |
| 正文经 stdin 逐字节到达：>128 KiB 多行中文、CRLF/LF、空行、emoji/组合、CJK 扩展 B、前导 `- `、首尾换行、无尾换行 | 自动化（fake + Windows `.cmd` 真实批处理包装）                  | 通过；测试正文 >128 KiB 且 <256 KiB，不冒充实 `dws` 容量承诺                                    |
| 同一 `.cmd` 包装旧 argv 多行只到首行且 exit 0 delivered                                                          | 自动化对照（fake；真实 Windows 批处理包装）                     | 复现，确认根因                                                                                  |
| 缺 `runWithInput` 在 spawn 前 `failed`；不调用 `run`、不泄漏正文                                                 | 自动化                                                          | 通过                                                                                            |
| no-receipt / 子进程忽略 stdin / 提前退出 EPIPE / 超时 → `unknown` 且只记一次、不重发；错误不含正文               | 自动化                                                          | 通过                                                                                            |
| Windows `.cmd` 包装 + 生产 `createRunner`/`buildSendRequest` 发送大正文逐字节一致                                | 自动化（fake dws 由 `.cmd` 启动）                               | 通过                                                                                            |
| 真实 CLI 非发送 dry-run：`.exe` v1.0.71 与 `dws.cmd` v1.0.72 均接受 stdin 形状，正文与 stdin 逐字节相等          | 真实 CLI dry-run（`--dry-run`，`executed:false`；合成目标/key） | 通过（独立 verifier，4 次运行全带 `--dry-run`）；**未真实发送**                                 |
| 设置/API/schema/UI/locale 零变化；011 生成无差异                                                                 | 自动化 + 生成器                                                 | 通过（64 字段，diff 为空；`src/client/**`、`src/shared/settings.ts`、`fields.ts`、locale 未改） |
| 全量/版本/打包门禁                                                                                               | 自动化                                                          | 通过；实际数字见 [WS21 测试报告](../test-reports/WS21.md)                                       |
| 真实钉钉送达、服务端 Markdown 渲染、真实超限与限流、真实文件发送、真实 profile+stdin 组合                        | **未验证**                                                      | 无授权，未做；真实 dry-run 不带 profile（默认配置），profile+stdin 仅 fake 覆盖                 |
| macOS / Linux、v1.0.66 `--body-stdin`、非默认 profile 真机                                                       | **未验证**                                                      | 不宣称                                                                                          |

## 7. 设计取舍复核（为何这不是“回退 + 开关”）

- **单一正文通道**：正文只有 stdin 一条路；`--markdown -` 只是告诉 `dws` “正文来自 stdin”的哨兵。即便在 argv 不截断的平台上，同一形状也成立（未在 POSIX 实测）。
- **无兼容别名**：旧 `buildSendArgs` 已无导出、无调用；没有“单行特例”“自动回退”“配置开关”。任何调用方想用 stdin 就必须经过 `runWithInput`，缺能力时显式失败。
- **一次性命令接缝而非通用子进程封装**：`runWithInput` 只加在 `runOnce`/`createRunner`；长驻订阅 `DwsProcess` 的生命周期与停止语义未动；无输入时 `stdio` 仍为 `ignore`。
- **文件与无正文路径不动**：文件发送仍传 basename + `cwd`，参数与超时不变；不把这次修复扩大为文件上传协议改造。

## 8. 风险与回退

- **残余风险**：v1.0.71/v1.0.72 的真实送达与渲染未验证；256 KiB 只是 help 声明，真实上限与超限错误形状未知；v1.0.66 未知；真实 profile 参数与 stdin 的组合只在 fake 中覆盖；macOS/Linux 未运行。若真实 `dws` 在更大正文或特定服务端拒绝 stdin，回执分类可能落在 `unknown`（不会重发）；需在获授权的测试群按 [012 发布](../012-release.md) 的 T2 单条发送补验。
- **回退到 0.10.0**：无 schema/设置/API 变化，代码直接可回退；但回退会重新暴露 Windows shim 截断多行正文且回执成功的缺陷。若必须回退，避免在 Windows shim 上发送多行正文，或改用 `.exe` 绝对路径并先核对。
- **无需清理的数据**：版本 bump 不写库；本次未修改任何用户 profile/stateDir/设置；测试仅用临时目录与 fake，真实 CLI 操作均为 `--dry-run` 且 `executed:false`。

## 9. 合并后状态与运行边界（2026-12-15）

- **合并与同步**：PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）以 merge commit `8ab09072396ac01e18016d820f800ee10c380179`（`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）合并到 `main`；docs 回填提交 `5f9f717` 已推送 `origin/main`。**annotated tag `v0.10.1` 已创建并推送 `origin`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6cb0ad091e64159ef339dc23eb44836b34`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800；本地与 `origin` 均已存在，peeled=`a895bf6`）**；后续文档/坐标回填提交在 tag 之后，见 git log/PR，tag 保持固定。来源分支 `fix/ws21-dws-body-stdin` 与 worktree 目录 `dsh-dd38669f-2b5e` 仍保留未删除。
- **合入后主检出重建/独立验证（main `5f9f717`，由 main-rebuilder 独立执行）**：`pnpm install --frozen-lockfile` exit 0；`pnpm check` exit 0 一次通过（75 files = 74 passed + 1 skipped / 1222 tests = 1219 passed + 3 skipped，Duration 25.34s；tsdown 成功，lib 尺寸 492.50 kB / 330.13 kB，无失败/超时/复跑）；`pnpm pack:check` exit 0（16 artifacts / icon 711 bytes / version `0.10.1`）；`pnpm docs:settings` 64 fields 且 `docs/011` 零 diff；重建产物 `lib/index.js`（492503 bytes，SHA-256 `c778d4e4bae20d8f47b9fb8e49aa6bba5a97f74a9b49fb3f9e80776cc50bc0eb`）静态核验含 0.10.1、`--body-stdin`、`runWithInput`、`buildSendRequest` 等新形态，不含旧 `buildSendArgs`/旧 argv 正文。详见 [WS21 测试报告](../test-reports/WS21.md) §4.5。
- **环境性非绿项**：官方 `pnpm format:check` 在主检出 **exit 1**——Prettier 扫描到被 `.gitignore` 忽略的 `.agents/worktrees/*/docs/011-settings-contract.md` 10 个嵌套 worktree 副本有格式问题，不是主检出跟踪文件被改；未运行 `--write`、未改 `.prettierignore`。限定主检出跟踪文本文件检查通过（`All matched files use Prettier code style!`），不写成全门禁绿。
- **运行时复核与发布边界（2026-12-15）**：用户已人工重启 DSH；重启后 09:20Z 只读 HTTP 核验（新 GUI URL `http://127.0.0.1:62313`）运行实例 `GET /whale-chan/api/state` 报告 `version:"0.10.1"`、`startedAt:"2026-12-15T09:17:57.002Z"`（=17:17:57 Asia/Shanghai，晚于重建产物 mtime `08:59:30.191Z`；此前旧实例为 `05:59:43.984Z`/`0.10.0`）；`GET /health` 为 `ok:true,status:"ok"`，各项检查 ok（channel `idle: no enabled targets`、effects 0 pending/0 dead、dws 授权有效等；`binaryPath:"dws"` 是运行时自报解析结果，不推断具体 `dws.exe` 版本）。**磁盘/元数据/运行实例三者已对齐 `0.10.1`**；当前 channel idle 无启用目标，未真实发送/订阅；真实钉钉多行送达/服务端渲染与真实文件发送仍未验证；**annotated tag `v0.10.1` 已创建并推送 `origin`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800）；未发布 npm、未创建 GitHub Release**；发布后独立验证未做（用户报告已人工验证；助手未独立查看具体消息，自动化/运行时激活证据不等同独立消息验收）。详见 [WS21 报告](../test-reports/WS21.md) §4.6。

## 相关文档

- [009 DWS 协议](../009-dws-protocol.md)：发送形状、stdin/EPIPE/超时/unknown 与证据等级
- [007 架构](../007-architecture.md)：`CommandRunner` 端口与发送请求归属
- [013 安全基线](../013-security.md) §15：argv 暴露面退场与 stdin 边界
- [WS21 测试报告](../test-reports/WS21.md)
- [WS2 设计](WS2-dws.md) 与 [WS8 真机报告](../test-reports/WS8-live.md)（历史记录，已标注 WS21 取代的旧发送形状）
