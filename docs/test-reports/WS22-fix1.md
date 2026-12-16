# WS22-fix1 验收报告：v0.11.1 全量单聊自聊输入与 `all` 启用时的 enabled-only 覆盖

> 分支：`fix/ws22-all-self-chat`；worktree：`ws22-self-chat-fix`；基线：`main` `6d7c3f8`（v0.11.0 已合并，parents `5ad6e66` + `715f006`）。
> 报告日期：2026-12-16。执行环境：Windows 开发机，Node `v24.15.0`，pnpm `11.4.0`，Vitest `4.1.8`，TypeScript `6.0.3`。
> 修复提交：`99711b4 fix(ws22): accept all-dm self-chat input and ignore disabled explicit rows`（本报告与文档/版本提交在其后，最终哈希见 `git log`）。版本 `0.11.1`（`package.json`、`src/shared/limits.ts` 的 `PLUGIN_VERSION`、`scripts/check-pack.mjs` 断言三处；`engines.dsh`/`dsh.compatibility`/依赖/`cordis.patch.yml` 未改）。**未合并 `main`、未写主工作区、未创建/推送 tag、未发布 npm、未创建 GitHub Release；未改动用户运行态 state.db/设置。**
> **脱敏说明**：本报告、测试与本次新增/改写的文档中出现的账号标识 `owner-staff-id` / `owner-open-id`、昵称 `测试主人` 及对应线程/会话占位值均为合成占位，不代表任何真实账号标识；运行态诊断只保留描述性事实。
> **验证性质**：本报告全部结果是自动化测试、fake `dws`/假通道/假模型与真实 `normalizeEvent` 纯函数 + Runtime/SQLite/effects 集成；**没有在修复后的真实钉钉账号或运行中的 DSH 上验证**。v0.11.0 的运行态事实来自 lead 的只读诊断，只证明缺陷存在；修复后的真实验收由 lead 之后执行。

## 1. 运行反馈与根因（v0.11.0 运行态，lead 只读诊断核实）

用户反馈：启动「全部会话」后，通过会话 id `owner-staff-id` 的会话发送消息没有回复。

- 该会话 id 等于 `dws auth status` 的 `user_id`（主人自己的账号），既有线程是自聊：`dm:owner-open-id`，title「测试主人」，`thread.targetId = owner-staff-id`。
- 用户设置：显式 dm 行 `{kind:'dm', id:'owner-staff-id', label:'测试主人', replyMode:'auto', approvalMode:'auto-approve', enabled:false}`；`at-me`/`group`/其他 `dm` 都 disabled；`all` 行 `{kind:'all', id:'@all', label:'all', mentionOnly:true, replyMode:'review', approvalMode:'manual', enabled:true}`。
- 运行实例 v0.11.0：运行时报告 `0.11.0`；channel `@all` 聚合 ready（两条全量流各自 ready）；`dws event status` 显示 `o2o_all` consumer `received=2 dropped=0`；但插件 state.db 重启后只写入一条 group-all 流的未 @ 群消息（正确 `deferred/not_addressed`），**没有任何 DM 消息或决策**。
- **根因 1（消息被归一化丢弃）**：`normalizeEvent` 以 `all` 目标 + `o2o_all` 事件（`sender_open_dingtalk_id=owner-open-id`、`sender=测试主人`、auth `ownerUserId=owner-staff-id`、`ownerNick=测试主人`）→ 旧规则返回 `{skip:'self', detail:'sender-is-owner'}`；同一事件用显式自聊 dm 目标（`kind:'dm', id=ownerUserId`）→ 正常允许。`selfConversation` 只对 `target.kind==='dm' && target.id===ownerUserId` 放行，all-dm 没继承；事件 sender open id 与 owner staff id 命名空间不同，靠 `ownerNick` 命中 `selfByNick` 后被 `self` 过滤丢弃。消息在 `effects` 之前就跳过，未入库、无线程推进、无决策、无回复。
- **根因 2（即使放行也会被旧行挡住）**：既有线程 `thread.targetId` 仍指向旧、现已 disabled 的显式 dm 行；`findTargetRow` 的 all 上下文 DM 分支 step a 返回绑定行时不看 `enabled`，于是 `gateReply` 得 `target_disabled`，`all` 不接管。更一般地，`all` 启用时任何 disabled 的显式 `group`/`dm` 行仍会压住 `all`，导致启用「全部会话」并停掉旧目标后旧会话都不再被覆盖。同理 disabled 的显式 `at-me` 行以外的 disabled 显式群行仍治理 → 未 @ 群消息不再被 all 的 earlyGate 早停。

## 2. 修复决议与实现

### 2.1 全量单聊继承自聊消息放行（`src/channel/normalize.ts`）

- 旧：`if (!selfConversation && (selfById || selfByNick)) return { skip: 'self', detail: 'sender-is-owner' }`，其中 `selfConversation` 仅显式 `kind==='dm' && target.id===ownerUserId`。
- 新：`const selfAccepted = selfConversation || (isAll && deliveryKind === 'dm'); if (!selfAccepted && (selfById || selfByNick)) return { skip: 'self', detail: 'sender-is-owner' }`。
- 效果：
  - 仅当 `target.kind==='all'` 且具体 `deliveryKind==='dm'`（`o2o_all` 流 / raw type 或 context.stream 识别为 dm）时，被既有 `selfById || selfByNick` 识别为主人的发送者不再跳过，而是作为自聊输入继续：`kind:'dm'`、`targetId:'@all'`、`conversationType:'direct'`、`threadKey:'dm:<senderUserId>'`（实发 open id 时即 `dm:<owner open id>`，与既有自聊线程一致）、`addressed:true`，进入入站/去重/分类/回复/任务/审批闸门，按 `all` 或 enabled 显式行的 `replyMode`/`approvalMode` 处理。
  - **全量群流（`all-group`）不继承**：主人自己的群消息仍 `{skip:'self'}`；普通显式 `dm`/`group`/`at-me`/`open:` 目标与显式裸 dm 自聊行的旧路径不变。
  - 仍依赖既有 `isEcho`（`effects-chat.classify` 在调用模型前比对同会话最近 outbound 文本）丢弃助手自己回复的回声：`defer('echo')`，不调用模型、不重复发送；`compose` 的 echo 检查保留为兜底。
  - **SF-2 边界保留**：识别仍是 `ownerUserId` 等值或 `ownerNick` 与事件 `sender` 昵称严格相等。若真实 auth 返回 staff id 而事件只有另一 open id 且 `ownerNick` 缺失/不同/改名，`selfById`/`selfByNick` 都不命中 → all-dm 消息**不会**被过滤，而是按普通 DM（发送者 open id、`addressed:true`）进入分类，可能按 `all.replyMode='auto'` 自动回复或生成草稿；all-group 会被当作普通群消息进入。因此不能宣称“全量流保证过滤主人自己的消息”，也不能把 all-dm 自聊输入写成真机已验证。
  - 放行只绕过 self 丢弃，不绕过发送者名单（仍按交付 `senderId`，通常为 open id）、广播、限流、防环、AI 角标或审批门。

### 2.2 `all` 启用时仅 enabled 显式行覆盖（`src/brain/policy.ts#findTargetRow`）

- 新增本地谓词 `overridesAll(row) = !allActive || row.enabled === true`（`allActive = allRow?.enabled === true`）。
- 群消息：addressed 且 fullContext 的 `rows.find(r => r.kind==='at-me' && r.enabled===true)` 覆盖保持；随后显式 group 行匹配加 `overridesAll(row)`；再随后 `fromAll || allActive` 返回 `allRow`、旧 `id===targetId` 回退不变。
- 单聊全量上下文（`allActive || fromAll || targetId === '@all'`）：creator 绑定 dm 查找 `id===lookup.targetId && kind==='dm' && overridesAll(row)`；身份匹配 dm 行条件 `kind==='dm' && overridesAll(row)`；fallback `if (allActive || fromAll) return allRow` 与 `undefined` target_missing 不变。
- 结果：
  - `allActive===true`：只有 **enabled** 的显式行（`at-me`/`group`/`dm`）能覆盖 `all`；disabled 的显式 group/dm 行被 `findTargetRow` 忽略（不返回，闸门也不报 `target_disabled`），由 enabled `all` 行接管其策略（`review` 草稿或显式 `auto`，`approvalMode` 取 `all` 行）。enabled 显式行即使 `replyMode='off'` 仍优先治理（`target_off`）；enabled 显式 `dm` `auto` 仍自动回复。disabled 的旧绑定 dm 行不再挡住旧线程；同会话多条 group 行时取第一条 enabled 的。
  - **`allActive===false`（`all` 不存在或 disabled）**：`overridesAll` 恒真，完全保留旧逻辑：绑定/身份/群行返回都不看 enabled；disabled 显式行仍由闸门报 `target_disabled`；`fromAll` 的旧 fallback、旧三字段 lookup 与 enabled at-me 覆盖均不变。普通 `messageKind==='at-me'` 事件仍走 `legacyTargetRow`（第一条 at-me 行不论 enabled）。
- `approvalModeFor`、`gateReply`、`earlyGateForGroup` 共用 `findTargetRow`，自动跟随治理行。`earlyGateForGroup` 判定框架不改：治理行为 enabled `all` 且未 @ 群且 `(all.mentionOnly || reply.requireMentionInGroups)` → `not_addressed`（消息/线程/决策已落库、零分类模型调用）。**`all` 启用时 disabled 显式 group 行不再挡早停**（治理行变为 enabled `all`）；enabled 显式 group/at-me、已 @、单聊、`all` 禁用/删除仍不早停；`all` 未启用时 disabled group 行仍治理且不早停。
- 用户场景：保持用户原设置 → 旧 dm 行 disabled、`all` enabled → 旧线程由 enabled `all` 治理（`review` 草稿不发送，无 `target_disabled`；若 `all.replyMode='auto'` 则自动回复到 `open:owner-open-id`）。若显式测试主人 dm 行保持 enabled（`auto` + `auto-approve`）→ 显式行仍优先，自动回复/审批。配置路径由主人选择，无新增 UI/字段。
- **影响面/运营安全**：仅上述两个生产文件；未改 `gateReply` 匹配、未改 normalize self 识别信号、未改 schema/设置字段/路由/locale/UI/依赖/`engines`/`cordis.patch.yml`、未新增 review 草稿发送入口。`all` 启用期间把旧显式行设为 disabled 不再等于排除该会话（由 enabled `all` 接管）；要停止全量监控须停用/删除 `all`，或使用 enabled 显式行的 `replyMode='off'` 等策略。`all` 禁用/删除时旧规则恢复。

## 3. 测试改动（含旧断言修订理由）

### 3.1 改写旧期望（按 lead 新决议；未删除其它有效断言）

| 文件/用例（旧标题或要点）                                                                                                                                                                                                                    | 旧期望                                                                                                                      | 新期望及理由                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tests/brain-policy.spec.ts` · `keeps explicit group precedence when the group row itself is disabled (gate reports target_disabled)`（改名为 `lets an enabled all row take over when the only explicit group row is disabled (WS22-fix1)`） | `all` enabled + disabled group 行 → 返回 disabled group，闸门 `target_disabled`，无早停                                     | v0.11.1：返回 enabled `all`，`approvalModeFor` 取 `all.manual`；addressed 按 `all.auto` allowed；未 @ 时 `earlyGateForGroup` → `not_addressed`；并断言 `all` disabled 旧路径仍返回 disabled group → `target_disabled`                                                                                                                                                                                              |
| `tests/brain-policy.spec.ts` · `E(a): never stops a message governed by an explicit group row (enabled or disabled), whichever stream delivered it`（改为 enabled explicit group）                                                           | disabled 显式 group 行仍治理 → 不早停，gate `target_disabled`                                                               | v0.11.1：enabled 显式 group 行仍不早停；disabled 显式 group 行被忽略 → 治理行 `all` → earlyGate `not_addressed`、gateReply `not_addressed`（来源 `@all` 或显式 id）                                                                                                                                                                                                                                                |
| `tests/pipeline-all-conversations.spec.ts` · `E(a): a disabled explicit group row still governs (no early stop); classification runs and the gate reports target_disabled`（改为 disabled group ignored → all early-stop）                   | 分类 1 次、决策 `deferred/target_disabled`                                                                                  | v0.11.1：分类 0 次、模型 0 次、无发送、消息仍落库（targetId `@all`）、决策 `deferred/not_addressed` —— disabled 显式 group 行不再挡早停。另加新用例：同配置 enabled `all.auto` + addressed 消息由 all 回复（旧行为会 `target_disabled`）                                                                                                                                                                           |
| `tests/channel-normalize.spec.ts` · `does not extend the self conversation exception to the all target`（改为 `treats the owner own message on the all-dm stream as self-chat input while the all-group stream still filters self`）         | all-dm 主人消息（ownerUserId==senderOpenId + ownerNick 匹配）`skip:'self'`；all-group 同                                    | v0.11.1：all-dm 主人消息返回完整 InboundMessage（`kind:'dm'`、`targetId:'@all'`、`threadKey:'dm:<id>'`、`addressed:true`、text 保留）；all-group 仍 `skip:'self'`；另固定显式自聊 dm 放行、显式 group/其它 dm/open: 仍过滤的旧行为                                                                                                                                                                                 |
| `tests/channel-normalize.spec.ts` · `filters the same messages via the nickname fallback when ownerNick equals the event sender name`（改名并扩充）                                                                                          | staff ownerUserId + 不同 open id + 匹配 ownerNick：all-dm 与 all-group 都 `skip:'self'`；等值 id 的 all-dm 也 `skip:'self'` | v0.11.1：匹配 ownerNick 时 all-dm **作为自聊输入接受**（sender `{userId:openId, openDingTalkId:openId}`、threadKey `dm:<openId>`、addressed true），all-group 仍 `skip:'self'`；无匹配 ownerNick 的 all-dm 仍按普通 DM 进入（SF-2 边界）；`ownerUserId==senderOpenId` 时 all-dm 同样接受、all-group 仍 `skip:'self'`。第一条 SF-2 用例（staff ownerUserId + 不同 open id 且无 ownerNick → 进入归一化结果）保留不变 |

其余旧断言（`all` 禁用/不存在时的 `target_disabled`/`target_missing`、`fromAll` 旧 fallback、enabled at-me 覆盖 R1/R2、enabled 显式 group/dm 优先、`open:` 匹配、旧三字段 lookup、N-3 绑定、R3 残余限制、`replyMode='off'` enabled 等）未修改且全部通过。

### 3.2 新增回归

- `tests/brain-policy.spec.ts` **+4**（53→57）：`WS22-fix1: while the all row is active only enabled explicit rows override it`
  1. disabled 绑定 dm 行 + 预置旧线程 `targetId=disabled dm id` + enabled `all` → `findTargetRow` 为 `all`，`approvalModeFor` 为 `all.manual`，all `review` → gate `target_review`，all `auto` → `allowed`（不再 `target_disabled`）。
  2. 身份匹配跳过 disabled dm 行，取第一条 enabled 匹配行（`open:od-peer`）；只有 disabled dm 行时回落 `all`；disabled 裸 id 在 enabled `open:` 行之前也被跳过。
  3. enabled 显式 dm（bound，`auto`/`auto-approve`）仍返回该行、gate allowed/auto、approval auto-approve；enabled `replyMode='off'` 行仍优先 → `target_off`（不被 all `auto` 绕过）。
  4. `all` disabled 或不存在：旧三字段 lookup 返回 disabled dm → `target_disabled`；`fromAll` 持久化来源返回 disabled 绑定 dm → `target_disabled`；disabled 显式 group（all disabled 或不存在）仍治理 → `target_disabled`。
- `tests/pipeline-all-conversations.spec.ts` **+5**（19→24）：
  - 新增 E(a) 用例：enabled `all`（`auto`）+ disabled 显式 group 行 + addressed 消息 → 分类 1 次、`sent`、回复发到该群（旧行为 `target_disabled`）。
  - 新 describe `WS22-fix1 live regression: owner self-chat on the all-dm stream and disabled legacy rows`（真实 `normalizeEvent` → `FakeChannel.emit` → 真实 Runtime/SQLite/effects/Engine，假模型）：
    1. **auto 诊断场景**：settings = all enabled（`replyMode:'auto'`, `approvalMode:'manual'`）+ 旧测试主人 dm 行 `enabled:false, replyMode:'auto', approvalMode:'auto-approve'`；预置旧线程 `{key:'dm:owner-open-id', targetId:'owner-staff-id', kind:'dm', title:'测试主人', peer:{userId:'owner-open-id', openDingTalkId:'owner-open-id', nick:'测试主人'}, counts.inbound:1}`；raw `o2o_all` 事件 `{type:'user_im_message_receive_o2o_all', sender_open_dingtalk_id:OWNER_OPEN, sender:'测试主人', content:'在吗？帮我记一下', …}`，normalize context `{ownerUserId:OWNER_STAFF, ownerNick:'测试主人', target:all, now}` → 得到 InboundMessage（`targetId:'@all'`、`kind:'dm'`、`threadKey` 同旧线程、`conversationId=OWNER_OPEN`、`addressed:true`、sender `{userId:OPEN, openDingTalkId:OPEN, nick:'测试主人'}`、无 label 标题）。emit → idle：`store.messages.get` 有该消息（targetId `@all`、dm、threadKey、text）；`engine.thread` 为旧线程、kind dm、targetId 仍旧 staff id、title 测试主人、counts.inbound 2；决策 1 条 `{status:'sent', messageId}`；分类 1 次、模型共 2 次（classify+compose）；`channel.sends` 1 条 `{kind:'reply', target:{kind:'dm', conversationId:OWNER_OPEN, peerUserId:'open:'+OWNER_OPEN}}`。随后把同一条已发送回复正文作为新的 `o2o_all` raw 事件（新 event/message id、content=sent）经同一 normalize（被接受为自聊输入，断言入库）→ emit → idle：messages 2 条、decisions 2 条，最新 `{messageId, status:'deferred', reason:'echo', intent:null}`；模型调用仍 2 次、分类仍 1 次、sends 仍 1 条（回声不调用模型、不重复发送）。
    2. **review 诊断场景**：all enabled `replyMode:'review', approvalMode:'manual'` + 旧 dm 行 disabled + 同旧线程 + 新 `o2o_all` 事件 → 消息入库（targetId `@all`、dm、threadKey）、线程推进 inbound 2、决策存在 `{status:'drafted', intent:'chat', draft.text 非空, outboundId:null}`、分类 1 次、模型共 2 次、`channel.sends` 为空、`store.outbound.pending()` 为空 —— 证明 ingestion 不再丢弃，review 只生成草稿不发送。
    3. **enabled 显式 dm 仍优先**：all enabled `review` + 测试主人 dm 行 `enabled:true, replyMode:'auto', approvalMode:'auto-approve'` + 同旧线程 + 新 raw 事件 → 决策 `sent`、发送 1 条到 `open:OWNER_OPEN`（显式行策略生效）。
    4. **all-group 仍过滤 self**：同一 owner `user_im_message_receive_group_all` raw（`sender_open_dingtalk_id:OPEN`, `sender:'测试主人'`, `content:'@测试主人 在吗'`）→ normalize `{skip:'self', detail:'sender-is-owner'}`（即使正文 @ 主人）；并验证不匹配 ownerNick 且无 ownerNick 的 all-dm 按普通 DM 进入（SF-2 边界），同事件匹配 ownerNick 时被接受为自聊输入。
- `tests/channel-normalize.spec.ts` 仍 41 条（未增用例数；改写上述 2 条旧用例并扩充断言覆盖等值 id、staff id+open id 差异、无匹配/缺省 ownerNick 的普通 DM、显式目标不变、all-group 仍过滤）。

### 3.3 实际结果（自动化）

- **原 16-spec 聚焦组**（与 v0.11.0 审核修复轮相同的文件集）：`Test Files 16 passed (16)`；`Tests 430 passed (430)`；`Start at 13:08:32`；`Duration 11.25s (transform 5.73s, setup 0ms, import 13.95s, tests 26.01s, environment 2.57s)`。较 v0.11.0 同组 421 passed 净增 9 条（全部来自 `brain-policy` +4 与 `pipeline-all-conversations` +5）。
- **扩展 17-spec 组**（原组去掉 `tests/settings.spec.ts` 36 条，加入 `tests/brain-classifier.spec.ts` 20 条与 `tests/core-engine.spec.ts` 33 条，用于覆盖政策字段不进提示词与线程标题等）：`Test Files 17 passed (17)`；`Tests 447 passed (447)`。逐文件：`api-routes` 47、`brain-classifier` 20、`brain-policy` **57**（53+4）、`channel-facade` 11、`channel-normalize` 41、`channel-supervisor` 17、`channel-targets` 28、`client-i18n` 8、`client-targets.tsx` 36、`contract` 14、`core-engine` 33、`pipeline-all-conversations` **24**（19+5）、`pipeline-chat` 30、`pipeline-task` 18、`session-archive` 23、`thread-state` 9、`workspaces` 31 = **447**。
- 全量 `pnpm test`：`Test Files 75 passed | 1 skipped (76)`；`Tests 1326 passed | 3 skipped (1329)`；`Start at 13:08:52`；`Duration 32.48s (transform 7.72s, setup 0ms, import 68.97s, tests 116.32s, environment 27.80s)`。唯一 skipped 仍为仓库既有 `tests/knowledge-live.spec.ts` 3 条（默认不跑的真机知识库用例，与本修复无关）。较 v0.11.0（1317 passed + 3 skipped / 1320）净增 **9 条**（brain-policy +4、pipeline-all-conversations +5）。

## 4. 门禁输出（实际执行，最终提交前）

| 命令                                                                       | 实际输出/结果                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm typecheck`                                                           | `$ tsc --noEmit`；退出 0、无错误输出                                                                                                                                                                                                 |
| 原 16-spec 聚焦组（见 §3.3）                                               | `Test Files 16 passed (16)`；`Tests 430 passed (430)`；`Duration 11.25s`；exit 0（最终复跑）                                                                                                                                         |
| 扩展 17-spec 组（含 `brain-classifier`/`core-engine`）                     | `Test Files 17 passed (17)`；`Tests 447 passed (447)`；exit 0                                                                                                                                                                        |
| `pnpm test`（全量）                                                        | 见 §3.3：75 passed + 1 skipped files / 1326 passed + 3 skipped；exit 0                                                                                                                                                               |
| `pnpm build`                                                               | 退出 0：`ℹ [CJS] lib\\client.js 333.09 kB │ gzip: 69.89 kB`、`✔ Build complete in 1809ms`；`ℹ [ESM] lib\\index.js 509.98 kB │ gzip: 144.67 kB`、`ℹ [ESM] lib\\index.d.ts 0.90 kB │ gzip: 0.43 kB`、`✔ Build complete in 1834ms` |
| `pnpm pack:check`                                                          | 退出 0：`pack check passed: 16 artifacts, icon 711 bytes`（`scripts/check-pack.mjs` 版本断言 `0.11.1`）                                                                                                                              |
| `pnpm format:check`                                                        | `All matched files use Prettier code style!`（最终文档/提交前复跑通过；exit 0）                                                                                                                                                      |
| `pnpm docs:settings && git diff --exit-code docs/011-settings-contract.md` | `wrote docs/011-settings-contract.md with 64 fields`；diff 退出 0、零差异（无字段/设置契约变化）                                                                                                                                     |
| `git status --short`（提交后）                                             | 空（工作树干净）；分支 `fix/ws22-all-self-chat`，HEAD 见 §1/汇报（`99711b4` + 后续 docs/release 提交；不 amend、不合并 main）                                                                                                        |

- 构建产物只写入 gitignore 的 `lib/`（未跟踪）；无锁文件、依赖、locale 或 `cordis.patch.yml` 变化。`docs/011-settings-contract.md` 生成后零差异，未提交改动。
- 过程中无失败的门禁项需要隐藏或豁免；仅测试代码中按新决议改写上述 5 条旧期望。

## 5. 未验证项与限制（修复后真机验收由 lead 之后做）

- **v0.11.1 修复后的真实账号未验证**：真实 `o2o_all` 自聊事件进入 state.db（messages/threads/decisions）、真实回复发送并送达 `open:<owner open id>`、真实回帖回流由 `isEcho` 判 `deferred/echo`、all-group 主人自己的消息仍 `skip:'self'`、enabled 显式行/disabled 旧行的真实治理、真实任务捕获/审批/执行、真实停止、`--ttl` 回放、并发两全量顿阅的权限/限流、真实事件字段形状与名单稳定性——全部仍需在真实账号测试环境逐项验证。本轮仅本地自动化/假 dws/假模型/真实 normalizeEvent+Runtime/SQLite/effects，**不能当作活体验收**。
- **v0.11.0 运行态事实范围**：只由 lead 只读诊断证明（运行实例报告 `0.11.0`、`@all` 两流 ready、`o2o_all received=2 dropped=0`、group-all 一条未 @ 入库并 `deferred/not_addressed`、无 DM 消息/决策、用户设置/线程/消息关系），不证明修复已在真实账号生效。
- **SF-2 身份命名空间边界仍在**：识别主人依赖 `ownerUserId` 与事件 sender id/open id 等值，或 `ownerNick` 与事件 `sender` 严格相等。真实 auth 返回 staff id 而事件只有另一 open id 且昵称缺失/不同/改名时，all-dm 消息**不过滤**而按普通 DM 进入（可能按 `all.replyMode='auto'` 自动回复/草稿），all-group 按普通群消息进入。未验证前不得宣称“全量流保证过滤主人自己的消息”或“all-dm 自聊已真机验证”；dws skill 文档所称上游 self-loop 过滤本插件未真机验证，本地判定仍为第二道。
- **SF-1 名单未改**：`blockedSenders`/`allowedSenders` 仅按通道交付的 `senderId` 去空白全等匹配；事件只有 open id 时按通讯录 userId 填的条目不命中（屏蔽不生效、允许名单 fail-closed）。设置页只可手工填原始字符串，无联系人选择器/open-id 映射；真实全量事件下的稳定可用性未活体验证。all-dm 自聊放行只绕过 self 丢弃，仍要过名单（名单通常看到 owner open id，只含 staff userId 的 allowed 名单会拒绝它、只含 staff userId 的 blocked 不屏蔽它）。
- **enabled-only 覆盖的运营语义**：`all` 启用时 disabled 显式行被忽略、由 enabled `all` 接管；停用旧行不再排除该会话。要停止全量监控须停用/删除 `all`，或使用 enabled 显式行 `replyMode='off'` 等。`all` 禁用/删除时旧规则恢复（disabled 显式行仍 `target_disabled`）。
- **其它未验证/历史限制**：未在运行中的 DSH 桌面端重载 v0.11.1 bundle 或人工点验（无 UI 改动；N-4 jsdom 组件测试保留）；真实 dws 两全量流订阅的并发权限/限流、真实发送字段/任务执行/停止/TTL 回放仍未活体验证；两键离线证据仅本机 dws 1.0.71 catalog/schema/单键 dry-run（[D] 级）；`review` 草稿仍无面板发送入口；不做开启时间水位；裸 `userId` 显式 dm 行在 open-id-only 全量单聊首条先到时仍回落 enabled `all`；对外健康仅聚合逻辑目标。
- **回退**：v0.11.1 → v0.11.0 无 schema/数据变化但恢复两个缺陷；回到 ≤0.10.1 前先停用/移除 `all` 行（旧 strict schema 不识别 `kind='all'`）。修复分支不合并、不打 tag、不发布 npm；未改用户运行态 state.db/设置。

## 6. 变更文件（本轮修复）

- 生产：`src/channel/normalize.ts`、`src/brain/policy.ts`。
- 测试：`tests/channel-normalize.spec.ts`（修订 2 条旧用例并扩充断言）、`tests/brain-policy.spec.ts`（修订 2 条 + 新增 4 条 describe/用例）、`tests/pipeline-all-conversations.spec.ts`（修订 1 条 + 新增 1 条 E(a) + 新增 describe 4 条用例）。
- 版本：`package.json`、`src/shared/limits.ts`（`PLUGIN_VERSION`）、`scripts/check-pack.mjs` → `0.11.1`。
- 文档：`README.md`、`CHANGELOG.md`、`docs/002-authorization.md`、`docs/005-panel.md`、`docs/006-deployment.md`、`docs/007-architecture.md`、`docs/009-dws-protocol.md`、`docs/012-release.md`、`docs/013-security.md`、`docs/PROGRESS.md`、`docs/compatibility.md`、`docs/pr/WS22-all-conversations.md`（勘误横幅/§16）、`docs/test-reports/WS22.md`（后续状态/§7）、本文件 `docs/test-reports/WS22-fix1.md`。
- 未改：`docs/011-settings-contract.md`（生成器零差异）、locale、`src/shared/settings.ts`、`src/shared/api.ts`、`src/app/http.ts`、`src/client/**`、`src/app/effects-chat.ts`、`src/app/thread-state.ts`、`engines`/依赖/`cordis.patch.yml`、用户运行态数据。

## 7. 对话/提交状态

- 分支 `fix/ws22-all-self-chat` 从 `main` `6d7c3f8` 新建（worktree `ws22-self-chat-fix`）；修复代码/测试提交 `99711b4`；文档与版本提交为新提交，不 amend 任何旧提交。持续遵循：不合并 `main`、不写主工作区、不切用户运行数据、不推远端、不 tag、不发布 npm。
