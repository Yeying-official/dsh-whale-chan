# 012 发布

> **当前状态（2026-12-15）：v0.10.1（WS21）已通过 PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）以 merge commit `8ab09072396ac01e18016d820f800ee10c380179`（`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）合并到 `main` 并同步 `origin/main`；用户已人工重启 DSH，运行中插件实际报告 `0.10.1`，健康检查全绿（09:20Z 只读 HTTP 核验；channel `idle: no enabled targets`）；磁盘/元数据/运行实例三者已对齐 `0.10.1`。**annotated tag `v0.10.1` 已创建并推送 `origin`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800）；未发布 npm、未创建 GitHub Release**。后续文档/坐标回填提交在 tag 之后，见 git log/PR；tag 保持固定。 来源分支 `fix/ws21-dws-body-stdin`（worktree 目录 `dsh-dd38669f-2b5e`）仍保留未删除；合并坐标回填提交见 git log。该修复只针对 Windows npm `dws.cmd` 截断多行文本正文且回执成功的问题：正文改经 stdin（`--body-stdin --markdown -`），不再进入 argv；无 schema/API/设置/locale/面板变化。门禁：提交后最终独立复核（`a3a8f63`，合并前最终树）`pnpm check` exit 0（**75 files（74 passed + 1 skipped）/ 1219 passed + 3 skipped**，Duration 25.14s；类型检查 0 错误，`lib/index.js` 492.50 kB、`lib/client.js` 330.13 kB），聚焦 7 files / 108 passed（6.19s），`pnpm format:check` 通过，`pnpm pack:check` 16 artifacts / icon 711 bytes / 版本断言 `0.10.1`，`pnpm docs:settings` 写 64 字段且 `docs/011` 零 diff，工作树干净；提交前实跑 Duration 54.86s / 6.27s，计数一致；合入后主检出已由 `main-rebuilder` 独立重建/验证（`main` `5f9f717`：`pnpm check` 25.34s / 1219 passed + 3 skipped、`pack:check` 16/711/0.10.1、`docs/011` 零 diff、重建产物静态核验通过；**官方 `pnpm format:check` 因被忽略的嵌套 worktree 副本 exit 1，属环境性非绿项，见 §2.1**）。**真实钉钉多行送达/服务端渲染、真实文件发送、旧版 `dws` 1.0.66 的 stdin 支持、真实 profile+stdin 与 macOS/Linux 仍未验证\*\*；真实 CLI 只做了 v1.0.71 `.exe` / v1.0.72 `.cmd` 的非发送 dry-run（`executed:false`）。详见 §0、§2.1 与 [WS21 测试报告](test-reports/WS21.md) §4.6。
>
> **以下为 v0.10.0 的历史发布记录（2026-12-14，已合并到 `main` `039988a` 并打本地 tag `v0.10.0`；§2–§4、§6–§9 中写“本版/已执行/已完成”的内容均指 v0.10.0 当时状态，不是 v0.10.1 的发布声明）**：
>
> 当前状态：**v0.10.0 已 `--no-ff` 合并到 `main` 并打 annotated tag**——合并提交 `039988a`（`chore(merge): ws20 dsh 0.3 compatibility`，parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头），20 files / +2125 −1480），annotated tag `v0.10.0` 打在 `039988a` 上（message `v0.10.0: DSH 0.3.0-rc.1 compatibility`，本地、未 push）。分支 `feat/ws20-dsh-0.3-compat`（worktree `dsh-d1e7174a-2032`，基线 `0ff96ba`）的实现/文档提交为 `4585f15`（`chore(release): support DSH 0.3.0-rc.1 and bump to 0.10.0`）、`3f49059`（`fix(host): declare anonymous auth for the management route`）、`3e67cb4`（`fix(client): target the ui-slots client augmentation`）、`62495ab`（`docs(host): clarify the management route auth layers`）、`71d2ed0`、`d4dd934`、`95cc6ad`（文档）、`b29a1c4`（证据归属修正）、`949fa3d`（最终复跑回填）。管理 API 仍 **24 条**、设置仍 **64 字段 / 11 block**、`state.db` schema 仍 **2** 且无迁移，`npm pack` 仍 **16 个 artifacts**（icon 711 bytes）；`engines.dsh` 首次改为 `^0.2.1-rc.5 || ^0.3.0-rc.1`，`dsh.compatibility` 同时标记两个宿主版本。全量 **74 files（73 passed + 1 skipped）/ 1180 passed / 3 skipped**（v0.9.0 基线为 73 files / 1178 passed / 3 skipped，本版 +1 file / +2 passed）。
>
> 合并坐标：`039988a`（`039988adf6fbc76fa997f9ba21c9318a1152aeb0`，`--no-ff` 合并 `feat/ws20-dsh-0.3-compat` 到 `main`，parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头），20 files / +2125 −1480）；tag `v0.10.0`（annotated，打在 `039988a`，message `v0.10.0: DSH 0.3.0-rc.1 compatibility`，本地、未 push）；本次坐标回填提交后 `main` 比 `origin/main`（`0ff96ba`）多 **11** 个提交（9 个 WS20 分支提交 + 1 个 merge + 1 个坐标 docs 提交）。分支内坐标：基线 `0ff96ba`，实现/文档提交 `4585f15`、`3f49059`、`3e67cb4`、`62495ab`、`71d2ed0`、`d4dd934`、`95cc6ad`、`b29a1c4`、`949fa3d`。
>
> 版本 `0.10.0`，日期 `2026-12-14`。`private: true`，不发布到 npm。
>
> 真机：**已在本机 DSH Desktop `0.3.0-rc.1` 上完成装载、启用、面板与只读路由验活**（2026-12-14，Windows）：`list_bundles` 显示 `0.10.0` 且无 `incompatible-version`、`set_bundle(enabled=true)` → `application: applied`（无需重启）、侧栏出现「DSH助理」、8 个页签渲染、概览健康检查全绿（`dws` 可用 / 状态目录 writable / 数据库 schema v2）、`GET overview|tasks|audit|health` 全 200 `application/json`。**真实钉钉订阅/收发/任务执行未验证；`0.2.1-rc.5` 本轮未重跑；`0.2.2`–`0.2.9` 与 macOS/Linux 未验证。** 证据见 [WS20 测试报告](test-reports/WS20.md)。
>
> 门禁口径：`typecheck` 0 错误、`test` 1180 passed / 3 skipped / 74 files、`build` 成功、`pack:check` 16 artifacts / icon 711 bytes、`format:check` 通过、`docs/011` 生成无差异。**运行期出现过并行负载导致的 3 条 `channel-*` 用例超时（单独复跑 29 passed）与一次 vitest runner 级异常（68/74 执行后重跑通过）**；最终干净全量复跑于 **2026-12-14 11:02:06** 完成，`pnpm test` **exit 0**（74 files / 1180 passed / 3 skipped，Duration 32.30s），伴随一条 `[vitest-pool]` worker 回收告警（`channel-ttl.spec.ts`，该文件用例已通过）。详见 [WS20 报告](test-reports/WS20.md) §6/§10。
>
> 历史（v0.9.0，2026-12-03）：已 `--no-ff` 合并到 `main` `2383ad5`（`chore(merge): ws19 task result delivery`，parents `147cf50` + `b67ff18`，62 files / +5756 −393），annotated tag `v0.9.0` 打在 `2383ad5`（本地、未 push）；管理 API 24 条，schema 2，设置 64 / 11，测试 1178 / 73（+3 skipped），16 artifacts；任务成果外发只有单元/集成测试与 fake `dws` 证据，真实文件发送与面板投递区块未验证。历史（v0.8.0，2026-12-03）：合并 `main` `fbc0bf4`，tag `v0.8.0` 打在 `fbc0bf4`（本地、未 push），设置 60 / 10、测试 1048 / 70。历史（v0.7.0，2026-11-30）：合并 `main` `d3fc481`，tag `v0.7.0` 打在 `d3fc481`，知识库 HTTP 路径做过定向验活（真实 OntoRAG，3 条通过）。v0.6.0（2026-11-05）实现提交 `18ac297` / `c0d4b39`，未合并、未打 tag。v0.5.0（2026-11-04）合并 `main` `858f6fd`，tag `v0.5.0` 指向 `3a8c788`（本地、未 push）。更早：v0.4.0 合并 `main` `d0ed2e6`，tag `v0.4.0` 指向 `c82027a`。

## 0. v0.11.0（WS22 · 全部会话）实现候选状态（分支 feat/ws22-all-conversations；未合并 main、未打 tag、未发布 npm）

- **当前坐标**：分支 `feat/ws22-all-conversations`，worktree `dsh-b90ea7bd-a7df`，基线 `main` `5ad6e66`（v0.10.1）+ 设计提交 `ea8e08e` / `88b9162`；实现提交按切片拆分（合约与通道 `5f74781`、策略/app `a75b839`、目标页/契约 `7090fb3`），文档与发布收口提交在其后（哈希见 `git log`）。**lead 已收到 ws22-reviewer 独立审核报告（无 blocker，独立复跑全部门禁通过）；按 lead 评审方案已新增修复提交 `fix(ws22): address independent review findings`（新 commit，不 amend 既有提交）：N-3 全量 DM 绑定过滤非 dm 同 id 行、N-4 已有 all 行时其它行 kind 下拉 all 选项禁用，SF-1 发送者名单命名空间边界/SF-2 本地自消息过滤身份前提只补文档与现状回归测试（不改闸门/self 判定语义），N-1/N-2/N-5 修正文档口径。最终自动化：75 passed + 1 skipped files / 1317 passed + 3 skipped（聚焦 16 spec 421 passed）。lead 尚未完成合并决定/独立复跑后放行；未创建或推送任何 tag；未发布 npm、未创建 GitHub Release。**
- **版本号**：`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 断言三处 `0.10.1 → 0.11.0`（本分支候选，合并与 tag 由 lead 决定）。`engines.dsh`、`dsh.compatibility`、依赖与 `cordis.patch.yml` 未改。
- **本版能力**：目标页可添加/开启/关闭/删除「全部会话」目标（`kind='all'`，固定 id `@all`、至多一条，新行默认 `review` / `manual` / `mentionOnly=true`）。启用时通道启动两条独立单键订阅（`user_im_message_receive_group_all`、`user_im_message_receive_o2o_all`），在快照 `health()` 中聚合为一条逻辑目标 `@all` 记录；消息仍归一化为具体 `group`/`dm`，`targetId='@all'`。沿用既有策略：无启用 at-me/显式群行时群 @ 与单聊落 `review` 草稿；启用的 `at-me` 行覆盖群 @；禁用的不覆盖、回落显式群行 → `all` 行；显式 `open:<openDingTalkId>` dm 行可精确覆盖全量单聊，裸 `userId` 行在 open-id-only 全量单聊先到时回落 `all`（已接受的第一版残余限制）。只有治理行是启用的 `all` 行且未 @ 的群消息在 `(all.mentionOnly || reply.requireMentionInGroups)` 时于模型前 `defer(not_addressed)`（消息/线程/决策仍落库，零分类调用）；显式群行（含禁用）、`all` 行禁用或删除、已 @、单聊与普通 `at-me` 不早停。线程仍按会话惰性建工作区：无标题全量群标题 `@全部` 加线程摘要、任务/回复/执行器共用目录、`all` 行备注不当标题、`all` 不预建不归档；关闭/删除 `all` 不删历史。第一版**不做开启时间水位**（重开后 TTL 内未记录过的旧消息可能被补收，靠 `message_id` 去重）。
- **兼容/迁移**：schema 仍 v2，无迁移、无新表/列/路由；设置仍 **64 字段 / 11 block**（`kind` 增加值与行内 `replyMode` 条件默认不增叶子字段）、管理 API 仍 **24 条**、面板仍 **8 页签**；旧三类行缺省 `replyMode` 仍 `auto`、`SETTINGS_DEFAULTS` 快照不变。旧版本 strict schema 不识别 `kind='all'`，**回退到 ≤0.10.1 前先停用/移除 `all` 行**（否则旧版回读时整个 `targets` 块降为默认 `rows=[]` 并记 warning；不保存目标块时原库行保留，重新升级可恢复）。
- **验证（全部为自动化与 fake `dws`；本轮无真实钉钉账号操作）**：`pnpm typecheck` 0 错误；`pnpm test` **75 passed + 1 skipped（76 files）/ 1317 passed + 3 skipped**（基线 v0.10.1 为 74 passed + 1 skipped / 1219 passed + 3 skipped；新增 98 条，含新文件 `tests/pipeline-all-conversations.spec.ts` 19 条）；设计 §11.3 聚焦 16 个 spec **421 passed**；`pnpm build` 成功；`pnpm pack:check` 16 artifacts / icon 711 bytes；`pnpm format:check` 全绿；`pnpm docs:settings` 后 `git diff --exit-code docs/011-settings-contract.md` 零差异（生成 64 字段）。逐条细节、实际输出与覆盖缺口见 [WS22 报告](test-reports/WS22.md)。
- **未验证/风险**：两个全量事件键只来自本机 `dws 1.0.71` 的 `event list --category im`（存在、enabled、`rule_type=all`、无 required params）、`event schema --flatten`（字段集相同；顶层 `type` 区分流）与各自单键 `--dry-run`（设计文档 [D] 级）。**真实账号订阅注册、两条并发订阅的权限/限流、真实群/单聊消息收发、停止与 TTL 断线回放、真实热路径排序/重复投递、真实发送/任务执行与 DSH 桌面端重载验活均未进行**；不写成真机已验证。分类前早停只覆盖治理行为启用 `all` 的未 @ 群消息，其它路径（显式群行、`off`、`all` 禁用、`mentionOnly=false`）仍可能产生分类调用与待批准任务。
- **后续**：由 lead 独立复跑门禁、审核并决定是否合并 `main`/打 annotated tag/发布；本分支不合并、不推送 tag、不发布 npm。历史 v0.10.1 状态保留在下一节及之后，不修改历史发布结论。

## 0. v0.10.1（WS21）合并与 tag 后状态（已合并到 main，已创建并推送 annotated tag v0.10.1，未发布 npm）

日期 `2026-12-15`；`private: true`，不发布到 npm。

| 项                                                                                            | 合并后状态                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 版本                                                                                          | `0.10.1`（`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处一致；`engines`/依赖/`dsh.compatibility` 均未改）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 合并                                                                                          | **已完成**：PR #2（https://github.com/Yeying-official/dsh-whale-chan/pull/2）以 merge commit `8ab09072396ac01e18016d820f800ee10c380179`（`chore(merge): ws21 stdin body delivery`，parents `609f7df` + `84b4071`）合并到 `main` 并同步 `origin/main`；来源分支 `fix/ws21-dws-body-stdin`（worktree 目录 `dsh-dd38669f-2b5e`）仍保留未删除；合并坐标回填提交见 git log                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 实现/文档切片                                                                                 | 基线 `609f7df`；实现 `b8cd762` + `0d48439`（生产仅改 `src/channel/{index,process,sender,types}.ts`）；文档/版本 `a3a8f63` + `84b4071`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 合约                                                                                          | 管理 API 仍 **24 条**；设置仍 **64 字段 / 11 block**；schema 仍 **2**、无迁移；面板仍 **8 页签**；`cordis.patch.yml` 未改；`docs/011` 仅生成、零 diff                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 自动化门禁（提交后最终独立复核，a3a8f63）                                                     | `pnpm check` exit 0，一次通过、无失败/复跑：75 files（74 passed + 1 skipped）/ 1222 tests（1219 passed + 3 skipped），Duration **25.14s**；tsdown build 成功（`lib/index.js` 492.50 kB、`lib/client.js` 330.13 kB）；聚焦 7 files / **108 passed**，6.19s；`pnpm format:check` 通过；`pnpm pack:check` → 16 artifacts / icon 711 bytes（断言 `0.10.1`）；`pnpm docs:settings` → 64 fields 且 `git diff --exit-code docs/011` 零差异；工作树干净。提交前取证实跑为 54.86s / 6.27s，计数一致（不同运行）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 真实 CLI 证据等级                                                                             | **非发送 dry-run**：v1.0.71 `.exe` 与 v1.0.72 npm shim 经生产 stdin 接缝、`--dry-run`、合成目标/key、默认配置；4 次运行全部 exit 0、`executed:false`、`preview_kind:"plan"`，98-byte 合成正文 SHA-256 `2005496666d14ca9bb2bdaee817b5e96cac451bda843f5253b6f7632ea043f31` 与计划回显逐字节相等。**未真实发送/订阅/改设置/授权**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 真机验收                                                                                      | **未做真实送达/渲染验收**；运行时版本/健康已于 2026-12-15 09:20Z 只读 HTTP 核验（运行实例 `0.10.1`、健康全绿，见 §2.1 与 §4.6），但**不等同真实钉钉消息验收**。真实钉钉送达、服务端渲染、真实文件发送、真实 256 KiB 超限、旧版 `dws` 1.0.66 的 stdin 支持、真实 `--profile`+stdin、macOS/Linux 均未验证；channel `idle: no enabled targets`，未真实发送/订阅                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 合入后主检出重建/独立验证（已核验；main `5f9f717`，2026-12-15，由 `main-rebuilder` 独立执行） | `pnpm install --frozen-lockfile` exit 0（Already up to date，无锁改动）；`pnpm check` **exit 0 一次通过**：typecheck 0 错误，vitest 75 files（74 passed + 1 skipped）/ 1222 tests（1219 passed + 3 skipped），Duration **25.34s**（08:58:51–08:59:30 UTC）；tsdown 成功（`lib/index.js` 492.50 kB / gzip 139.04 kB、`lib/index.d.ts` 0.90 kB、`lib/client.js` 330.13 kB / gzip 68.75 kB），仅通用 WARN 建议 ESM，无失败/超时/复跑；`pnpm pack:check` exit 0（16 artifacts / icon 711 bytes / version `0.10.1`）；`pnpm docs:settings` 64 fields 且 `docs/011` 零差异。重建产物静态核验：`lib/index.js` 492503 bytes，mtime UTC `2026-12-15T08:59:30.191Z`，SHA-256 `c778d4e4bae20d8f47b9fb8e49aa6bba5a97f74a9b49fb3f9e80776cc50bc0eb`，含 0.10.1/`--body-stdin`/`runWithInput`/`buildSendRequest`/`runWithInput is missing`/新发送形态，不含旧 `buildSendArgs` 与旧 `args.push('--markdown', outbound.text)`；`lib/client.js` 330126 bytes，SHA-256 `aca397dff4c0236a01c88a7de2c6c395f4ef51b1cd7bfcdce4b7c15f40ea34f6`（client 不内嵌版本串）。工作树干净，HEAD=origin/main=`5f9f717`（本次回填前）；合并 `8ab0907` + docs 回填 `5f9f717` 已推送 `origin/main`。详见 [WS21 测试报告](test-reports/WS21.md) §4.5 |
| 官方 `pnpm format:check`（主检出）                                                            | **exit 1（环境性非绿项）**：Prettier 扫描到被 `.gitignore` 忽略的 `.agents/worktrees/*/docs/011-settings-contract.md` 10 个嵌套 worktree 副本有格式问题，不是主检出跟踪文件被改；未运行 `--write`、未改 `.prettierignore`。限定主检出跟踪文本文件检查通过（`All matched files use Prettier code style!`）；不能写成全门禁绿。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| tag                                                                                           | **已完成**：annotated tag `v0.10.1` 已创建并推送 `origin`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，peeled 指向 `a895bf6cb0ad091e64159ef339dc23eb44836b34`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800）；本地与 `origin` 均已存在；后续文档/坐标回填提交在 tag 之后，见 git log/PR，tag 保持固定                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 发布 / 发布后验证                                                                             | **未发布 npm、未创建 GitHub Release**；仅创建并推送 tag；发布后独立验证未做（用户报告已人工验证；助手未独立查看具体消息，自动化/运行时激活证据不等同独立消息验收）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 运行时复核（2026-12-15 09:20Z）                                                               | **用户已人工重启 DSH，运行中插件实际报告 `0.10.1`，健康检查全绿；磁盘/元数据/运行实例三者已对齐 `0.10.1`**。`GET /whale-chan/api/state` 返回 `ok:true,name:"dsh-whale-chan-assistant",version:"0.10.1",startedAt:"2026-12-15T09:17:57.002Z"`（=17:17:57 Asia/Shanghai，晚于重建产物 mtime；旧实例 `05:59:43.984Z`/`0.10.0`）；`GET /health` 为 `ok:true,status:"ok"`，各项检查 ok（channel `idle: no enabled targets`、effects 0 pending/0 dead、`dws.available/authenticated:true`、`binaryPath:"dws"` 为运行时自报、不推断具体 `dws.exe` 版本）。真实钉钉送达/渲染仍未验证；channel idle 无启用目标，未真实发送/订阅；annotated tag `v0.10.1` 已创建并推送 `origin`（指向 `a895bf6`，tag 对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`）；未发布 npm、未创建 GitHub Release                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 文档                                                                                          | `CHANGELOG.md` 顶部新增 `## [0.10.1] - 2026-12-15`（保留旧版本）；README、006/007/008/009/010/012/013/兼容矩阵/PROGRESS 更新当前口径；新增 [WS21 设计](pr/WS21-dws-body-stdin.md) 与 [WS21 测试报告](test-reports/WS21.md)；WS2 设计与 WS8 真机报告中的旧 `buildSendArgs`/argv 描述只加“历史，已被 WS21 取代”注记，不改当时结论；`docs/011` 不手改；`docs/005` 无关未改                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 回退                                                                                          | 代码/数据可回到 0.10.0（schema 仍 2、无迁移）；但会重新暴露 Windows shim 多行正文截断且回执成功的缺陷。回退期间避免经 `.cmd` 发多行正文                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## 1. 发布决策（v0.10.0 历史）

| 项         | 规则                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 版本       | `0.10.0`；`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处一致                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 版本真源   | `tests/contract.spec.ts` 断言 manifest 版本等于 `PLUGIN_VERSION`；`check-pack` 再断言一次                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 宿主兼容   | `engines.dsh = "^0.2.1-rc.5 \|\| ^0.3.0-rc.1"`；`dsh.compatibility.dshReleases` 同时标记 `0.2.1-rc.5` 与 `0.3.0-rc.1`。**注意**：0.3.0 的 `DshManifest` 已不读 `dsh.compatibility`，实际门禁只有 `engines.dsh`；该 map 是本项目自有的人类可读声明 + `check-pack` 断言，不要删除                                                                                                                                                                                                                                                                         |
| 合约       | 管理 API 仍 **24 条**（本版不加路由、不改路由语义）；设置仍 **64 字段 / 11 block**；schema 仍 **2**、无迁移；面板仍 **8 个页签**；`cordis.patch.yml` 未改                                                                                                                                                                                                                                                                                                                                                                                               |
| 发布渠道   | `private: true`，**不发 npm**；以本地目录或归档 bundle 安装到 DSH                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 产物       | `pnpm build` 生成 `lib/`；`npm pack --dry-run` 为 **16 个 artifacts**（与 v0.9.0 相同），icon 711 bytes                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 文档       | `docs/` 与 `CHANGELOG.md` **只在仓库/发行页**；npm 包只含 `README.md` 与运行产物，README 里的 docs 链接包内不可达                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 合并与发布 | **已完成**：`--no-ff` 合并到 `main` `039988a`（`chore(merge): ws20 dsh 0.3 compatibility`，parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头），20 files / +2125 −1480）；annotated tag `v0.10.0` 打在 `039988a`（message `v0.10.0: DSH 0.3.0-rc.1 compatibility`，本地、未 push）；合并后主检出 `pnpm install --frozen-lockfile && pnpm build && node scripts/check-pack.mjs` 成功（16 artifacts / icon 711 bytes），`set_bundle(enabled=true)` → `applied`、`list_bundles` 显示 `0.10.0` 且无错误、面板仍渲染、`GET /whale-chan/api/health` 仍 200 |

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

本次在 WS20 工作树（`dsh-d1e7174a-2032`，分支 `feat/ws20-dsh-0.3-compat`，基线 `0ff96ba`）实跑 `pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm pack:check`、`pnpm format:check`、`pnpm docs:settings`；数字如下（**本分支实测，2026-12-14**）：

- `pnpm typecheck`：0 错误；
- `pnpm test`：**74 files（73 passed + 1 skipped）/ 1180 passed / 3 skipped**（跳过的是 `tests/knowledge-live.spec.ts` 的 3 条真机用例）；
- `pnpm build`：成功（宿主 ESM + 客户端 CJS）；ESM `lib/index.js` **490.66 kB**（gzip **138.43 kB**）、`index.d.ts` **0.90 kB**；CJS `lib/client.js` **330.13 kB**；
- `pnpm format:check`：`All matched files use Prettier code style!`；
- `pnpm pack:check`：`pack check passed: 16 artifacts, icon 711 bytes`，版本断言 `0.10.0`；
- `pnpm docs:settings`：`wrote docs/011-settings-contract.md with 64 fields`；
- `git diff --exit-code docs/011-settings-contract.md`：无输出（生成器输出与已提交的 011 一致；本版**没有**手改 011）；
- `git diff --check`：无空白错误。

**运行期的红与复跑（如实记录，不当成“从未失败”）**：

| 序  | 场景                             | 结果                                                                                                                                                                                               |
| --- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a   | 10:25 全量（协调者独立复核）     | exit 0：74 files / 1180 passed / 3 skipped；伴随一条 `[vitest-pool]` worker 回收告警（`client-audit.spec.ts`，用例已通过）                                                                         |
| b   | 10:33 全量（文档任务并行负载下） | **exit 1**：`channel-facade` / `channel-review` / `channel-supervisor` 各一条用例 5000 ms 超时；本版未改 `src/channel`                                                                             |
| c   | 10:35 单独复跑上述 3 个 spec     | exit 0：29 passed                                                                                                                                                                                  |
| d   | 实现期另一次全量                 | 6 个 vitest runner 级错误（只执行 68/74），随后重跑通过（来自实施报告）                                                                                                                            |
| e   | 11:02 最终干净全量复跑（协调者） | **exit 0**：74 files（73 passed + 1 skipped）/ 1180 passed / 3 skipped，Duration 32.30s；伴随一条 `[vitest-pool]: Timeout terminating forks worker ... channel-ttl.spec.ts` 告警，该文件用例已通过 |

测试数相对 v0.9.0（**73 files / 1178 passed / 3 skipped**）增加 **+2 passed、+1 file**：新增 `tests/host-route.spec.ts`（2 例，钉住管理路由的 `kind`/`path`/`auth` 与“缺头即 403”）；`tests/contract.spec.ts` 数量不变（14 例），只把 manifest 断言同步成双区间与两条 `compatibility`。逐项见 [WS20 报告](test-reports/WS20.md) §4。

### 2.1 v0.10.1 合入后主检出独立重建/验证（已核验；2026-12-15，main `5f9f717`）

由 `main-rebuilder` 在主检出独立执行：

- `pnpm install --frozen-lockfile` exit 0（`Already up to date`，无锁文件改动）。
- `pnpm check` **exit 0，一次通过**：typecheck 0 错误；vitest 75 files（74 passed + 1 skipped）/ 1222 tests（1219 passed + 3 skipped），Duration **25.34s**（08:58:51–08:59:30 UTC）；tsdown 成功：`lib/index.js` 492.50 kB（gzip 139.04 kB）、`lib/index.d.ts` 0.90 kB、`lib/client.js` 330.13 kB（gzip 68.75 kB）；仅 tsdown 通用 `WARN`（建议 ESM 代替 CommonJS），无测试失败/超时/复跑。
- `pnpm pack:check` exit 0：16 artifacts / icon 711 bytes / version 断言 `0.10.1`；`pnpm docs:settings` 生成 64 fields，`git diff --exit-code docs/011-settings-contract.md` exit 0 零差异。
- **官方 `pnpm format:check` 在主检出 exit 1（环境性非绿项）**：Prettier 扫描到被忽略的 `.agents/worktrees/*/docs/011-settings-contract.md` 10 个嵌套 worktree 副本有格式问题，不是主检出跟踪文件被改；未运行 `--write`、未改 `.prettierignore`。限定主检出跟踪文本文件检查通过（`All matched files use Prettier code style!`）。不写成全门禁绿；分支 worktree 此前通过，但主检出官方命令本次 exit 1。
- 重建产物静态核验：`lib/index.js` 492503 bytes，mtime UTC `2026-12-15T08:59:30.191Z`，SHA-256 `c778d4e4bae20d8f47b9fb8e49aa6bba5a97f74a9b49fb3f9e80776cc50bc0eb`；包含 0.10.1、`--body-stdin`、`runWithInput`、`buildSendRequest`、`runWithInput is missing` 与新发送形态；不含旧 `buildSendArgs`、不含旧 `args.push('--markdown', outbound.text)`。`lib/client.js` 330126 bytes，SHA-256 `aca397dff4c0236a01c88a7de2c6c395f4ef51b1cd7bfcdce4b7c15f40ea34f6`（client 不内嵌版本串，不影响 host 版本）。
- 工作树与产物：`main = origin/main = a4faed7`、`git status --short --branch` 干净（当前文档回填提交坐标见 git log/PR）；`lib/index.js` 为重建产物（mtime UTC `2026-12-15T08:59:30.191Z`，492503 bytes，含 0.10.1/`--body-stdin`/`runWithInput`，不含旧 `buildSendArgs`）。合并 `8ab0907` + docs 回填 `5f9f717`/`a4faed7` 已推送 `origin/main`。
- 运行时复核（2026-12-15 09:20Z / 17:20 Asia/Shanghai，`lead` 只读 HTTP，新 GUI URL `http://127.0.0.1:62313`）：**用户已人工重启 DSH，运行中插件实际报告 `0.10.1`，健康检查全绿；磁盘/元数据/运行实例三者已对齐 `0.10.1`**。`GET /whale-chan/api/state`（带 `x-whale-chan-request: 1`）返回 `ok:true`、`name:"dsh-whale-chan-assistant"`、`version:"0.10.1"`、`stateDir:"C:\\Users\\admin\\.dsh-whale-chan"`、`startedAt:"2026-12-15T09:17:57.002Z"`（=2026-12-15 17:17:57 Asia/Shanghai；晚于重建产物 mtime `2026-12-15T08:59:30.191Z`，旧实例为 `05:59:43.984Z`/`0.10.0`）。`GET /health`（`observedAt:2026-12-15T09:20:23.040Z`）返回 `ok:true,status:"ok"`，checks 全部 ok：state/stateDir writable/database schema v2/lock/settings/prompts/effects（0 pending/0 dead）/channel（`idle: no enabled targets`）/auth（`dws authorization valid`）/executor idle；`dws.available:true,authenticated:true,binaryPath:"dws"`（运行时自报解析结果，不推断具体 `dws.exe` 版本）。真实钉钉多行送达/服务端渲染与真实文件发送仍未验证，channel idle 无启用目标，未真实发送/订阅。详见 [WS21 测试报告](test-reports/WS21.md) §4.6。

## 3. 版本与变更日志

- [x] `package.json` → `"version": "0.10.0"`；`engines.dsh` 双区间；`dsh.compatibility` 新增 `0.3.0-rc.1`；devDeps 对齐 `0.3.0-rc.1`、`cordis 4.2.0`、`schemastery 3.20.0`、React 19；peerDeps 改双区间
- [x] `src/shared/limits.ts` → `PLUGIN_VERSION = '0.10.0'`
- [x] `scripts/check-pack.mjs` → 版本断言 `0.10.0`；`engines.dsh` 断言改双区间；`compatibility` 改为逐条校验两个宿主版本
- [x] `src/app/http.ts` → 新增导出 `managementRoute()`（`prefix` / `/whale-chan` / `auth: 'anonymous'`），`registerHttp` 改用它，并补三层鉴权注释（`62495ab`，+6/−2）
- [x] `src/client/locale.ts` → 类型增强说明符改为 `@deepseek-ai/dsh-client-ui-slots/client`
- [x] `tests/host-route.spec.ts` → 新增 2 例（路由形状与缺头 403）
- [x] `tests/contract.spec.ts` → manifest 断言同步（14 例不变）
- [x] `CHANGELOG.md` → `## [0.10.0] - 2026-12-14`，含摘要、Added / Changed / Fixed / Security / Migration / Known limitations；`0.9.0` 及更早段落保留
- [x] `docs/compatibility.md` → 适用版本 `0.10.0`、最后核对 2026-12-14、§2 版本表新增 `0.3.0-rc.1` 与 §2.1 真实装载证据、§5.10 兼容修复小节、判定流程更新
- [x] `docs/PROGRESS.md` → 快照时间 2026-12-14、WS20 行（分支/提交/门禁/真机）、发布坐标已回填（`039988a` / `v0.10.0`）
- [x] `README.md` → v0.10.0 状态、DSH 兼容表、架构与路由说明补 `managementRoute`、安装后验证版本 `0.10.0`、WS20 PR/报告索引、文末当前版本
- [x] `docs/006-deployment.md` → §1 宿主要求、§10.5 升级到 0.10.0（DSH 0.3.0-rc.1 要求、重载生效、无迁移、`auth` 语义、回退注意）
- [x] `docs/007-architecture.md` → §6.5 `managementRoute()` 与三层准入、§8 测试索引加 `tests/host-route.spec.ts`、§9 两条宿主兼容限制、状态行
- [x] `docs/010-design.md` → 版本 `0.10.0`、§7 路由暴露面的同源威胁模型、§8 管理路由只对本机同源开放、§10 兼容声明
- [x] `docs/013-security.md` → §2 控制表同源 API 行、§14 管理路由的鉴权分层（不是新增匿名面、`anonymous` 只跳过凭据认证）
- [x] `docs/008-cookbook.md` → 门禁数字（74 / 1180、16 artifacts、64 字段）、§6.0 改宿主兼容声明的步骤、宿主接缝测试策略
- [x] `docs/011-settings-contract.md` → **未改**；`pnpm docs:settings` 重新生成后无差异（64 字段）
- [x] `docs/005-panel.md` / `docs/009-dws-protocol.md` → **未改**：本版没有面板页签/字段变化，也没有 `dws` 协议变化
- [x] `docs/pr/WS20-dsh-0.3-compat.md` → 需求、根因证据、决策与取舍、文件级改动、测试证据、安全影响、兼容/回退、已知限制
- [x] `docs/test-reports/WS20.md` → 代表性通过运行、逐 spec 增量、运行异常与复跑、真机装载与面板/网络证据、覆盖矩阵、未覆盖项
- [x] 合并坐标：`039988a`（`chore(merge): ws20 dsh 0.3 compatibility`，parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头），20 files / +2125 −1480）；分支提交 `4585f15`、`3f49059`、`3e67cb4`、`62495ab`、`71d2ed0`、`d4dd934`、`95cc6ad`、`b29a1c4`、`949fa3d`；坐标回填提交见 `git log`
- [x] 发布 tag：`v0.10.0`（annotated，打在 `039988a`，message `v0.10.0: DSH 0.3.0-rc.1 compatibility`，本地、未 push）
- [x] 最终干净全量复跑：2026-12-14 11:02:06 `pnpm test` exit 0（74 files / 1180 passed / 3 skipped，Duration 32.30s；`channel-ttl` 的 worker 回收告警不影响结论）；运行期异常见 §2 a–e 与 [WS20 报告](test-reports/WS20.md) §6/§10
- [ ] 真实钉钉链路：订阅、收发、任务批准/执行与文件投递仍未在 0.3.0 上验证（本版未做）

## 4. 安装与卸载

本版**没有**安装方式变化（不新增 profile 步骤、不改 bundle 结构、不改打包文件清单），但**宿主版本要求变了**：v0.9.0 在 `0.3.0-rc.1` 上会被 `plugin-compatibility` 拒绝装载，必须先换成本版。

### 4.1 桌面端（推荐）

1. 启动 DSH Desktop `0.2.1-rc.5` 或 `0.3.0-rc.1`，打开侧栏「插件」→「添加插件」。
2. 选择「安装第三方插件」，在「包名或地址」填本仓库的绝对路径（本地目录会以 `link:` 依赖写入 `desktop` profile）。
3. 安装完成后按提示重启 DSH，或停用→启用一次 bundle；在 `0.3.0-rc.1` 上实测 `set_bundle(enabled=true)` 返回 `application: applied`，无需重启。
4. 侧栏出现「DSH助理」，面板显示 `0.10.0`。
5. 卸载/停用：「插件」→「已安装」→ 停用或卸载，重启 DSH。状态目录与工作区目录**不会**自动删除。

> 从 v0.9.0 升级时注意顺序：**先升插件到 0.10.0，再升 DSH 到 0.3.0-rc.1**，中间没有插件被停用的窗口；反过来升级会有一段“bundle 被 `incompatible-version` 停用”的窗口。

### 4.2 自建 profile（CLI）

```bash
# 安装本地目录；CLI 把参数转发给 profile 内的 pnpm
dsh plugin --profile <name> add <repo-path>

# 卸载
dsh plugin --profile <name> remove dsh-whale-chan-assistant
```

`desktop` profile 由桌面端保留，不走这个入口；不要在桌面端运行时手动改 profile 的 `package.json`。

### 4.3 安装后验证

- `GET /whale-chan/api/state` 返回 200，版本 `0.10.0`，管理请求带 `x-whale-chan-request: 1`。**这一条同时验证管理路由的 `auth` 声明**（本轮真机实际取样的是 `overview`/`tasks`/`audit`/`health` 四条只读路由，`/state` 没有单独取样）：在 `0.3.0-rc.1` 上漏声明会让请求进入宿主凭据认证链（是否被放行取决于 `dsh-client-connection` 的认证实现，未做对照实验）。
- 面板有**八个页签**，顺序为概览、会话、任务、目标、人设、知识库、设置、审计。
- 设置页有 **8 个子块**（监控/回复/检索/任务/任务成果投递/模型/DWS 通道/高级），保存草稿后回读 revision 正常；`GET settings` 仍返回 64 个叶子字段 / 11 个 block。
- 概览健康检查：`dws` 可用、`stateDir` 可写、数据库 schema **v2**、`lock`/`settings`/`prompts` 正常；`channel` 在没有启用目标时为 `idle`，这是正常状态。
- `API_ROUTES` 仍为 **24 条**；`GET channel` / `GET knowledge` / `GET persona` / `GET targets` 的响应形状与 v0.9.0 相同。
- 插件管理器里 `dsh-whale-chan-assistant` 版本为 `0.10.0` 且**没有** `incompatible-version`；本插件的 `dsh.compatibility` 标记了当前宿主版本。
- `cordis.patch.yml` 已生效：面板出现，两套 preset 行 active（日志无 `agent-preset/not-found`）。

> **0.10.0 的真机证据只到“装得上、打得开、读得通”**：装载/启用/8 页签/四条只读路由 200 已观察；**真实钉钉订阅、收发、任务执行与文件投递没有在 0.3.0 上跑过**，`0.2.1-rc.5` 也没有在本轮重跑。上面列的是安装后**应当看到**的形态，除已标注为真机观察的项外，其余由自动化门禁与 v0.9.0 的历史证据支撑。

## 5. 打包与产物

```bash
pnpm build
npm pack --dry-run --json --ignore-scripts
```

16 个 artifacts（与 v0.9.0 相同；列表自 v0.7.0 新增 `prompts/knowledge.md` 后未变；WS20 没有新增打包文件，`managementRoute()` 打进 `lib/index.js`）：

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

> **v0.10.1（WS21）说明（2026-12-15）**：v0.10.1 已通过 PR #2 合并到 `main`（合并已完成；annotated tag `v0.10.1` 已创建并推送 `origin`，指向 `a895bf6`；未发布 npm、未创建 GitHub Release），但**没有做真实送达验收**，合并也不等同真机送达。已有证据是自动化（含 Windows `.cmd` 包装对照）与真实 CLI **非发送** `--dry-run`（`executed:false`）；真实送达/渲染、真实超限、真实 `--profile` 组合、旧版 `dws` 1.0.66 的 stdin 支持与 macOS/Linux 均未验证。正式放量前应在获授权的测试目标按 T2 发送一条多行正文，核对钉钉端完整显示、无截断、回执与实际一致。以下 v0.10.0 表格为历史记录。

**v0.10.0 不重跑 T0–T4**（回复、分类、任务与投递逻辑均未改）。本版新增的真机证据只有“宿主兼容”一条，**已通过**；真实钉钉链路仍未验证。

| 级别              | 目标                                         | 本版处理                                                                                                                                                                                                                                                       | 证据/通过标准                                                                                      |
| ----------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 宿主兼容（本版）  | 在 DSH `0.3.0-rc.1` 上装载、启用、打开面板   | **已做（2026-12-14）**：`list_bundles` → `0.10.0`、无 `incompatible-version`；`set_bundle(enabled=true)` → `application: applied`；8 页签渲染；概览健康全绿；`overview`/`tasks`/`audit`/`health` 全 200 `application/json`；无插件相关 4xx/5xx 与 console 错误 | [WS20 报告](test-reports/WS20.md) §7                                                               |
| T0–T2             | 认证/发现、目标校验、单条文本发送            | 不重跑（通道与发送逻辑未改）；`0.2.1-rc.5` 未在本轮重跑                                                                                                                                                                                                        | [WS8 报告](test-reports/WS8-live.md)；v0.5.0 的订阅/单聊待补验见 [WS15 报告](test-reports/WS15.md) |
| T3                | 群内 @ 自动回复                              | 不重跑（分类/策略未改）                                                                                                                                                                                                                                        | [WS8 报告](test-reports/WS8-live.md)                                                               |
| T4                | 任务批准与执行                               | 不重跑（执行器与投递逻辑未改）                                                                                                                                                                                                                                 | 同 v0.5.0；清单解析由 `executor-task` 覆盖                                                         |
| 真实钉钉链路      | 订阅 → 收发 → 分类 → 回复 → 任务 → 回帖/投递 | **未做**：本轮只读页面与插件管理器，没有在 0.3.0 上跑过真实消息                                                                                                                                                                                                | —                                                                                                  |
| 任务成果外发      | 真实任务写清单 → 文件经 `dws` 发到人/群      | 历史（v0.9.0）：仍**未做**，只有 fake `dws` 与单元/集成测试                                                                                                                                                                                                    | [WS19 报告](test-reports/WS19.md) §5                                                               |
| 自聊单 / 审批模式 | 真实账号往返、自动派工                       | 历史（v0.8.0）：仍未做真实账号验证                                                                                                                                                                                                                             | [WS18 报告](test-reports/WS18.md) §5                                                               |
| 知识库（HTTP）    | 真实 MCP：探测、检索、错误 key、不泄漏       | 历史（v0.7.0，2026-11-30）：`tools=14`、`toolFound=true`、探测 54 ms、检索 416 ms、面板 338 ms；错误 key → `unauthorized`                                                                                                                                      | [WS17 报告](test-reports/WS17.md)                                                                  |
| 归档/恢复         | 归档当前回复器后下一条消息换会话             | 沿用 v0.4.0 的定向真机验活                                                                                                                                                                                                                                     | [WS14-live](test-reports/WS14-live.md)                                                             |

v0.10.0 下次真机窗口建议（不要把结果提前写成既成事实）：

1. **只读对照**：在 `0.3.0-rc.1` 上分别用 0.10.0 与“临时去掉 `auth` 声明”的构建各发起一次 `GET /whale-chan/api/state`，记录宿主凭据认证链的实际行为（本轮没做这个对照实验，因此文档只写“语义变化”，不写“已观察失败”）。**只在测试 profile 做，验完还原。**
2. **真实链路**：按 T1 → T2 → T3 → T4 顺序在测试群跑一遍，重点确认 0.3.0 下 `dws event consume` 子进程、发送回执与任务会话创建没有变化。
3. **回退演练**：先记录 0.9.0 在 `0.3.0-rc.1` 上确实会被 `incompatible-version` 拒绝（预期），再验证 0.10.0 可重新启用；同时确认 `state.db` schema 未被改写。
4. 补验前先备份 `stateDir`，只在测试群或自己的单聊执行。

记录要求：

- 证据写入 `docs/test-reports/WS20.md`：口令式命令、脱敏输出与结论齐全，日期、DSH 版本、`dws` 版本、OS、Node 一个不少。
- 截图必须裁掉真实群名、成员昵称、账号 id 与消息正文；本版没有新增浏览器截图。
- 验收后把测试群目标设为 `enabled=false`（保留该行与工作区），让通道回到 `idle: no enabled targets`。
- v0.9.0 及更早的真机待办不变（文件发送、自聊单、审批模式、知识库面板、订阅/单聊、回复预算/重试），本版没有补验。

## 7. 打 tag（v0.10.1 已执行 annotated tag；v0.10.0 历史记录保留）

> **v0.10.1 已合并到 `main`（`8ab0907`）并已创建、推送 annotated tag `v0.10.1`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6cb0ad091e64159ef339dc23eb44836b34`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800；本地与 `origin` 均已存在，peeled=`a895bf6`）；后续文档/坐标回填提交在 tag 之后，见 git log/PR，tag 保持固定。** 本节及以下命令/坐标是 v0.10.0 的历史发布记录，不适用于 v0.10.1；v0.10.1 仅完成打 tag，未发布 npm、未创建 GitHub Release，未做发布后独立验证。

`v0.10.0` 的合并与 tag **已由协调者执行**：`--no-ff` 合并到 `main` `039988a`（parents `0ff96ba`（旧 `main` 头）+ `949fa3d`（分支头）），annotated tag `v0.10.0` 打在该提交上（本地、未 push）。实际命令形状：

```bash
# 最终门禁（干净工作区）
pnpm check
pnpm format:check
node scripts/check-pack.mjs
git status --porcelain

# 合并（--no-ff）
git switch main
git merge --no-ff feat/ws20-dsh-0.3-compat

# annotated tag（合并提交产生后执行）
git tag -a v0.10.0 -m "v0.10.0: DSH 0.3.0-rc.1 compatibility"
git show --stat v0.10.0
```

- tag message 为 `v0.10.0: DSH 0.3.0-rc.1 compatibility`（见文首）；合并提交与 tag 坐标均为 `039988a`。
- 分支内坐标：基线 `0ff96ba`，实现 `4585f15` / `3f49059` / `3e67cb4` / `62495ab`，其后为 `71d2ed0` / `d4dd934` / `95cc6ad` / `b29a1c4` / `949fa3d` 五个文档提交（共 9 个分支提交 + 1 个 merge）。
- tag 指向的提交应包含版本 bump、`engines.dsh` 与 `compatibility`、路由 `auth` 声明、客户端说明符、`host-route` 测试，以及 README / CHANGELOG / 006 / 007 / 008 / 010 / 012 / 013 / 兼容矩阵 / PROGRESS / WS20 PR 与报告；`docs/011` 无差异（不需要改动）。
- 打 tag 后如需归档，再执行 `npm pack --ignore-scripts`；产物不入库（`.gitignore` 已忽略 `*.tgz`）。

## 8. 回滚

发布出问题时按“先停、再保数据、最后换版本”的顺序：

1. **停用/卸载 bundle**：DSH 桌面端「插件」→ 已安装 → 停用或卸载，重启 DSH；侧栏入口消失，面板路由不再挂载。
2. **保留状态目录**：不要卸载时顺手删 `~/.dsh-whale-chan`。其中是消息、任务、批准、审计与设置历史，删除不可恢复；会话工作区默认也在其下的 `workspaces/`。
3. **备份**：停机后等 `state.db-wal` 消失（或已合并），复制整个 `stateDir`（含 `workspaces/`）；在线备份用 `sqlite3 state.db ".backup '<backup>.db'"`。
4. **回退版本（关键）**：0.10.0 与 0.9.0 **没有 schema 差异**（仍是 2），`state.db`、工作区与会话 generation 都能被 0.9.0 打开；但 **0.9.0 在 `0.3.0-rc.1` 上会被 `incompatible-version` 重新拒绝装载**（它的 `engines.dsh` 只有 `^0.2.1-rc.5`）。因此：
   - 如果宿主仍是 `0.2.1-rc.5`：直接换回 0.9.0 即可，行为与发布前一致；
   - 如果宿主已经是 `0.3.0-rc.1`：必须**同时把 DSH 降回 `0.2.1-rc.5`**，否则只能停留在 0.10.0 或更新版本。
5. **回退后的行为差异**：管理路由不再有显式 `auth` 声明——在 `0.2.1-rc.5` 上没有影响（`register` 本来就忽略该键）；客户端槽位说明符回到旧路径，也只影响 0.2.1 类型下的编译（本仓库的 0.2.1 依赖版本已不在 devDeps 中，回退代码时应连 `package.json` 与锁文件一起回退）。消息、任务、批准、审计、归档与会话 generation 都不受影响。
6. **回退到更早版本**：v0.8.0 及更早同样能打开同一个库（schema 仍 2），但 `delivery`（v0.9.0）与 `knowledge`（v0.7.0）等 block 的规则见 [兼容矩阵](compatibility.md) §5.7–§5.9；它们与 DSH 版本无关。
7. **恢复**：把备份放回一个没有 `.lock` 的目录；确认没有进程占用后再启动。
8. **通知**：在发布记录与 CHANGELOG 中写明回滚原因、影响版本与数据处置（尤其是“回退到 0.9.0 必须同时降 DSH 到 `0.2.1-rc.5`”这一点，避免误以为换回旧插件就能继续在 0.3.0 上用）。

v0.10.1（WS21，已合并到 `main` 并打 annotated tag `v0.10.1` @ `a895bf6`，未发布 npm）若需回退：可回到 v0.10.0，无 schema/设置/API 差异；但会重新暴露 Windows npm `dws.cmd` 截断多行正文且回执成功的缺陷，回退期间应避免经 `.cmd` 发送多行正文。**合入后主检出已独立重建为 0.10.1 产物**（`lib/index.js` SHA-256 `c778d4e4bae20d8f47b9fb8e49aa6bba5a97f74a9b49fb3f9e80776cc50bc0eb`），用户已于 2026-12-15 人工重启 DSH，运行实例只读 HTTP 核验为 `0.10.1`、健康检查全绿（重启前旧实例为 `0.10.0`，详见 [WS21 报告](test-reports/WS21.md) §4.6）；文档回填提交坐标见 git log/PR。若需回退，应先停用/重载并核对实际加载版本与产物。详见 [WS21 设计](pr/WS21-dws-body-stdin.md) §8。

## 9. 发布后验证

> **v0.10.1 已合并到 `main`（`8ab0907`），并已创建、推送 annotated tag `v0.10.1`（标签对象 `e8a3094959ffd81e487ac4265f51c877165d5ec2`，指向 `a895bf6`，message `v0.10.1: deliver DingTalk text bodies via stdin`，tagger time 2026-12-15 18:16:58 +0800；peeled=`a895bf6`）；未发布 npm、未创建 GitHub Release；发布后独立验证未做**。合入后主检出独立重建/验证已由 `main-rebuilder` 实跑并核验（见 §2.1 与 [WS21 报告](test-reports/WS21.md) §4.5、§4.6；官方 `pnpm format:check` 在主检出因被忽略的嵌套 worktree 副本 exit 1，属环境性非绿项）。**用户已于 2026-12-15 人工重启 DSH**；重启后 09:20Z 只读 HTTP 核验运行实例报告 `0.10.1`、健康检查全绿（channel `idle: no enabled targets`），磁盘/元数据/运行实例三者已对齐 `0.10.1`（详见 [WS21 报告](test-reports/WS21.md) §4.6）。真实钉钉多行送达/服务端渲染与真实文件发送未由助手独立验收（用户报告已人工验证；助手未独立查看具体消息，自动化/运行时激活证据不等同独立消息验收）；未真实发送/订阅；发布后独立验证未做（真实送达等仍需在授权测试目标补验，v0.10.1 未发布 npm/GitHub Release）。以下为 v0.10.0 历史记录。

**v0.10.0 的合并与 tag 已完成，发布后复核已部分完成**：合并前的真机装载/启用/面板/只读路由验活通过；合并后主检出重建并复验——`pnpm install --frozen-lockfile && pnpm build && node scripts/check-pack.mjs` 成功（16 artifacts / icon 711 bytes）、`set_bundle(enabled=true)` → `applied`、`list_bundles` 显示 `0.10.0` 且无错误、面板仍渲染、`GET /whale-chan/api/health` 仍 200。下列其余项仍需按清单核对：

- 插件管理器显示版本 `0.10.0`、无 `incompatible-version`；`set_bundle(enabled=true)` 返回 `applied`。
- 面板显示 `0.10.0`，健康检查全绿或仅 channel idle（未配置目标）；页签仍为 8 个；设置页仍为 8 个子块。
- `GET /whale-chan/api/state` 版本 `0.10.0`；`API_ROUTES` 仍为 24 条；`GET /whale-chan/api/settings` 仍为 64 字段 / 11 block。
- `state.db` 的 `PRAGMA user_version` 仍为 2，没有新表；设置、任务、审批与审计行数与升级前一致（至少抽查）。
- 日志里没有 `agent-preset/not-found`、没有 `incompatible-version`、没有路由注册错误；`effects` 无 dead 行。
- 记录发布日期、tag、安装来源与验证人（合并与 tag 坐标已在本文 §1/§3 与 [PROGRESS](PROGRESS.md) 回填）。

历史（v0.9.0，2026-12-03）：未做发布后活体复核（插件没有为 0.9.0 重载），任务成果外发与投递面板区块至今没有真机证据。历史（v0.8.0，2026-12-03）：用户手动重启 DSH 并重载插件，`GET state` → `0.8.0`、`GET health` → `ok`、自聊单订阅 `ready`、`GET targets` 带 `approvalMode`；真实账号往返未验证。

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
- [WS20 验收报告](test-reports/WS20.md)
- [WS20 PR](pr/WS20-dsh-0.3-compat.md)
- [WS21 验收报告](test-reports/WS21.md)
- [WS21 PR](pr/WS21-dws-body-stdin.md)
- [WS19 验收报告](test-reports/WS19.md)
- [WS19 PR](pr/WS19-delivery.md)
- [WS18 验收报告](test-reports/WS18.md)
- [WS18 PR](pr/WS18-self-dm-approval-modes.md)
- [WS17 验收报告](test-reports/WS17.md)
- [WS17 PR](pr/WS17-knowledge-mcp.md)
- [WS16 验收报告](test-reports/WS16.md)
- [WS16 PR](pr/WS16-reply-budget.md)
- [WS15 验收报告](test-reports/WS15.md)
- [WS15 PR](pr/WS15-target-subscriptions.md)
- [WS14 验收报告](test-reports/WS14.md)
- [WS14 PR](pr/WS14-archive-sessions.md)
- [WS12 人设报告](test-reports/WS12-persona.md)
- [WS9/WS10 真机报告](test-reports/WS9-10.md)
- [WS8 真机报告](test-reports/WS8-live.md)
- [WS6 测试报告](test-reports/WS6.md)
