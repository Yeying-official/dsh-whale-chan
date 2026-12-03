# WS19 · 任务成果外发（v0.9.0）

> 分支：`feat/ws19-task-delivery`（worktree `dsh-60606bdd-c634`，实际基点为 `147cf50`；`main` 上 v0.8.0 合并提交 `fbc0bf4` 之后还有 `647255b` / `ce7350b` / `147cf50` 三个纯文档提交）
> 实现提交：`7a684db`、`b42d13e`（A）→ `d1e6529`、`30d4030`（B）→ `847434a`（C）；文档/版本 `88ed1d2`；收尾 `b67ff18`
> 合并坐标：**已合并**——`2383ad5`（`chore(merge): ws19 task result delivery`，parents `147cf50` + `b67ff18`，62 files / +5756 −393）；annotated tag `v0.9.0` 打在 `2383ad5`（本地、未 push）

## 1. 需求

主人希望任务不只会“回帖说做完了”，还能把**成果文件**交给真正需要它的人或群。典型场景：让助理整理一份纪要、生成一张表，然后把文件发到项目群或某个同事的单聊，而不是只把文件留在任务工作区里。

需求阶段由用户确认了两条边界，它们决定了整个设计：

1. **任务批准即授权**：清单里的收件人与文件不再单独弹确认；主人在面板批准任务时，就同时授权了这次外发。少一次点击，但清单必须在任务说明的要求范围内。
2. **没有清单就零动作**：默认开启不等于默认发送。只有任务说明明确要求“把成果交给某人/某群”时，worker 才写清单；其余任务与 v0.8.0 完全一样——不写记录、不发消息、任务详情不多任何区块。

由此推导出的附加约束：文件只允许来自任务工作区；投递失败必须可见但**不能把任务改成失败**；`unknown` 永不重发。

## 2. 设计决策

| 决策         | 选择                                                        | 理由                                                                      |
| ------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| 谁决定发给谁 | worker 在最终汇报末尾写机器可读清单                         | 任务说明只有 worker 完整读过；宿主不读懂自然语言，也不替模型猜收件人      |
| 清单形态     | 一个 `whale-delivery` fenced JSON 块                        | 可被严格解析、可从人类汇报中剥离；普通代码块不受影响                      |
| 解析放在哪   | `src/shared/delivery.ts`，纯函数、无 Node/Zod               | 执行器、浏览器与契约测试共用同一套规则；解析失败是数据不是异常            |
| 发送放在哪   | `deliver` 持久 effect（app）+ `channel.sendFile`（channel） | 崩溃可恢复、重试可控；app 仍只经结构化端口调通道，不 import `src/channel` |
| 授权时点     | 批准即授权 + `delivery.enabled` 总开关                      | 不增加二次确认；不想用可整块关掉                                          |
| 文件边界     | 工作区相对路径 + `realpath` 校验 + 普通文件 + 数量/大小上限 | 防止清单把工作区外的文件带出去                                            |
| 收件人解析   | 显式 id 优先；名字只在唯一精确匹配时使用                    | 发错人比发不出去更糟；歧义必须可见失败                                    |
| 幂等         | 每 (收件人, 文件) 槽位 + 整次摘要，KV 持久                  | 崩溃后不重复上传；`sending` 无法证明时汇总为 `unknown`                    |
| 失败语义     | 投递独立运行 `done`/`skipped`/`failed`，不改任务状态        | 任务完成是事实，投递失败是另一件事；回帖照常                              |
| 数据面       | 只写既有 `kv` 表，不新增表/路由/迁移                        | 投递是附属记录，不需要扩 schema                                           |

## 3. 清单格式

worker 只在最终汇报的**最后**写一次：

````text
```whale-delivery
{"recipients":[{"kind":"user","name":"张三"},{"kind":"group","conversationId":"cid…"}],"files":["report.md","out/纪要.md"]}
```
````

- `recipients`：`kind` 只能是 `user` / `group`。用户可带 `userId`、`openDingTalkId` 或 `name`；群可带 `conversationId` 或 `name`。至少要有一个可寻址字段。
- `files`：任务工作区内的相对路径。绝对路径、盘符、UNC、`..` 段、NUL/控制字符与 >260 字符在解析阶段拒绝。
- 语言标记大小写不敏感；块必须闭合；只接受一个清单块；空数组、非法 JSON、形状不对、超过 `maxRecipients`/`maxFiles` 都整份拒绝。
- 稳定错误码：`delivery_multiple`、`delivery_unterminated`、`delivery_invalid_json`、`delivery_invalid_shape`、`delivery_too_many_recipients`、`delivery_too_many_files`、`delivery_unsafe_path`；执行器把它们放进 `ExecutorResult.deliveryError`，任务仍是 `succeeded`。

解析器按 CommonMark 的围栏规则工作：0–3 空格缩进、≥3 个反引号或波浪号、反引号围栏的 info string 不得含反引号；进入 fenced block 后内容跳过，只有同字符、不短于开启围栏且无 info string 的行才关闭；未闭合的**清单**块在下一个“可能是兄弟围栏”的行处截断并重扫，因此“截断清单 + 完整清单”报 `delivery_multiple` 而不是非法 JSON。只剥离清单块，普通代码块原样保留。

## 4. 文件级实现

### 4.1 WS19-A（`7a684db` + `b42d13e`）：合约与解析

| 文件                              | 变化                                                                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/limits.ts`            | 新增 `LIMITS.delivery`（接收人/文件 1–10、单文件 1 MiB–100 MiB）；`PLUGIN_VERSION` 在文档/版本提交 `88ed1d2` 改为 `0.9.0` |
| `src/shared/settings.ts`          | 新增 `DeliverySchema`（strict，4 个字段默认值）并加入 `SettingsSchema`/`SETTINGS_BLOCKS`                                  |
| `src/shared/fields.ts`            | 4 个字段的路径、类型、默认值、范围与 i18n key                                                                             |
| `src/shared/delivery.ts`          | 清单解析器：围栏扫描、收件人/文件校验、去重、稳定错误码（约 470 行）                                                      |
| `src/executor/types.ts`           | `ExecutorResult.delivery` / `deliveryError`                                                                               |
| `src/executor/task.ts`            | worker 提示词新增「成果投递」段；成功汇报走 `parseDeliveryManifest`，`summary` 用剥离后的文本                             |
| `locale/{zh,en}.json`             | 设置 block/字段文案 + `settings.unit.bytes`（10 个 key）                                                                  |
| `tests/delivery-manifest.spec.ts` | 36 条（围栏、剥离、形状、上限、路径、去重）                                                                               |
| `tests/executor-task.spec.ts`     | 增补清单解析/剥离与“只随成功携带”                                                                                         |
| `tests/settings.spec.ts`          | 增补 4 个字段的默认值/范围/未知键                                                                                         |

`b42d13e` 是第一轮评审的修复：把最初的简化围栏匹配换成 CommonMark 兼容扫描，补了嵌套、未闭合、兄弟围栏与反引号 info 的用例。

### 4.2 WS19-B（`d1e6529` + `30d4030`）：发送与恢复

| 文件                                                             | 变化                                                                                                                                                   |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/channel/file-send.ts`                                       | `buildFileSendArgs` / `sendFileDetailed` / `sendFile`；`FILE_SEND_TIMEOUT_MS = 180_000`；`--file` 只传 basename、`cwd=dirname`、不传 `--wait-delivery` |
| `src/channel/index.ts` / `src/channel/types.ts`                  | 门面暴露 `sendFile` 与 `FileSendRequest`；所有参数仍是一个 argv 元素                                                                                   |
| `src/app/channel-runtime.ts` / `src/app/dingtalk-channel.ts`     | 结构化 `ChannelFileSender` 端口与适配器；app 不 import channel 内部                                                                                    |
| `src/app/delivery-store.ts`                                      | `DeliveryStore`（KV）：`delivery.item:*` 与 `delivery.task:*`，只存相对路径                                                                            |
| `src/app/effects-delivery.ts`                                    | `deliver` handler：文件校验、收件人解析/去重、逐项发送、摘要与审计、通道未就绪 `Later(30 s)`                                                           |
| `src/app/effects-task.ts`                                        | 成功后 enqueue `deliver`（有 `delivery` 或 `deliveryError` 时）                                                                                        |
| `src/app/effects.ts`                                             | `Later(delayMs)` 自定义延迟；第一次 `start()` 回收上个进程遗留的 `running` 行（计一次尝试）                                                            |
| `src/app/views.ts` / `src/shared/models.ts`                      | `TaskDetail.delivery` 投影与 wire 类型；损坏/形状错误降级为 `null`                                                                                     |
| `src/app/http.ts` / `src/app/pipeline.ts` / `src/app/runtime.ts` | 把 `DeliveryStore` 注入视图与 effect 依赖                                                                                                              |
| `tests/channel-file-send.spec.ts`                                | 16 条（参数、basename/cwd、目标、幂等键、回执、超时、dryRun）                                                                                          |
| `tests/effects-delivery.spec.ts`                                 | 41 条（校验、解析、逐项失败、disabled、Later、崩溃 `sending`、摘要幂等、审计）                                                                         |
| `tests/effects.spec.ts`                                          | 增补 `Later` 延迟与 stale `running` 回收                                                                                                               |
| `tests/api-routes.spec.ts` / `tests/pipeline-task.spec.ts`       | `delivery` 视图、无清单零动作、投递失败不影响任务                                                                                                      |

`30d4030` 是第二/三轮评审的后端加固：`gone` 目标计入失败、崩溃留下的 `sending` 汇总为 `unknown` 并补审计、KV 摘要损坏不再让 `GET tasks/:id` 500、通知/摘要的 reason 收敛为稳定码、通道错误脱掉本机路径、队列回收计一次 attempts。

### 4.3 WS19-C（`847434a`）：面板与文案

| 文件                             | 变化                                                                                           |
| -------------------------------- | ---------------------------------------------------------------------------------------------- |
| `src/client/pages/settings.tsx`  | `FORM_BLOCKS` 加入 `delivery`（设置页第 8 个 block）                                           |
| `src/client/pages/tasks.tsx`     | 任务详情「结果」卡片下的只读投递区块：状态徽标、计数、接收人、相对路径文件、逐项表格、原因文案 |
| `src/client/client.css`          | 投递区块/表格的少量样式                                                                        |
| `locale/{zh,en}.json`            | 46 个 `tasks.delivery.*`（标题/状态/提示/计数/表头/逐项状态/19 个原因）                        |
| `tests/client-tasks.spec.tsx`    | 投递区块显隐、状态与计数、逐项、原因翻译与未知码原样显示                                       |
| `tests/client-settings.spec.tsx` | 设置页出现 delivery block、保存路径                                                            |
| `tests/client-i18n.spec.ts`      | 新增 key 的中英一致性                                                                          |

## 5. 数据与合约

- **设置**：新增 `delivery` block（4 个叶子字段），总数 60 / 10 → **64 / 11**；`contract.spec.ts` 与 `docs/011` 生成器同步。
- **管理 API**：仍 **24 条**，不新增路由；`GET tasks/:id` 的响应新增只读 `delivery`（`null` 表示无记录）。
- **KV**：`delivery.item:<taskId>:<assignmentId>:<recipientIndex>:<fileIndex>`（单文件投递，`sending`/`sent`/`unknown`/`failed`/`gone`/`skipped`）与 `delivery.task:<taskId>`（整次摘要）。没有新表、没有 schema 变更、没有迁移。
- **审计事件**：`delivery.sent`、`delivery.skipped`、`delivery.unknown`、`delivery.failed` 与整次 `delivery.completed`；payload 只含 taskId/assignmentId/kind/recipient/file/result/reason，不含绝对路径。
- **effect**：新 kind `deliver`，`maxAttempts: 2`、`baseDelayMs: 5000`；通道未就绪时 `Later(30 s)`。
- **依赖**：没有新增 npm 依赖；`engines.dsh` 与 `dsh.compatibility` 不变。

## 6. 失败语义

| 情况                              | 结果                                                     |
| --------------------------------- | -------------------------------------------------------- |
| 任务没有清单                      | 不入队、不写记录、不发消息（零动作）                     |
| `delivery.enabled=false`          | 整次 `skipped(reason=delivery_disabled)`                 |
| 清单被解析器拒绝                  | 整次 `skipped(reason=delivery_*)`，任务仍成功            |
| 分配/工作区缺失                   | 整次 `failed(workspace_missing)`                         |
| 任一文件缺失/越界/非普通文件/超限 | 整次 `failed`，一个文件都不发                            |
| 某收件人无法解析                  | 该收件人逐项 `failed(recipient_*)`，其余继续             |
| 通道未就绪                        | `Later(30 s)`，保持 `waiting`                            |
| 文件发送超时/无回执/重复幂等键    | 该槽位 `unknown`，**永不重发**                           |
| 目标不存在/不是成员               | `gone`，计入失败，不自动重试                             |
| 崩溃留下 `sending`                | 汇总为 `unknown(delivery_unproven)`                      |
| 任一 `failed`/`unknown`/`gone`    | 整次 `failed`；否则全 `skipped` → `skipped`，其余 `done` |

任务状态在任何一条路径上都不变：投递只是任务成功后的一次独立运行。

## 7. 安全

- 批准即授权清单，不二次确认；清单是模型输出，残余风险是“清单与主人意图不一致”，防护是工作区限制、唯一名字、上限与可见失败。
- 文件校验用 `realpath`：符号链接不能把文件带出工作区；两个名字解析到同一真实文件只发一次。
- 收件人显式 id 优先；名字必须唯一精确匹配，解析后按地址再去重。
- `unknown` 永不重发；`failed`/`gone` 不自动重试；`sending` 不重试。
- 审计与面板只含相对路径；通道错误落库前把本机路径替换为 `[path]`。
- 总开关可关；`dryRun` 下不 spawn `dws`，返回 `skipped`。

## 8. 测试证据

见 [WS19 报告](../test-reports/WS19.md)。摘要：新增 `delivery-manifest` 36、`effects-delivery` 41、`channel-file-send` 16；增补 `executor-task` 54、`settings` 30、`effects` 14、`api-routes` 45、`pipeline-task` 18、`client-tasks` 20、`client-settings` 11、`client-i18n` 8、`settings-service` 17；全量 **73 files（72 passed + 1 skipped）/ 1178 passed / 3 skipped**。所有 `dws` 交互走 `tests/fixtures/fake-dws.mjs`，**没有真实文件发送**。

## 9. 评审修复记录

| 轮次               | 问题                                                                                                                                                                      | 修复                                                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1（围栏）          | 初版围栏解析不是 CommonMark：嵌套 fenced block 里的清单被当成请求；未闭合清单会吞掉整份汇报；4 反引号/3 反引号兄弟围栏判断错误；反引号 info string 的非法行被当成开启围栏 | `b42d13e`：单遍 fence-aware 扫描器（同字符、不短于、无 info 才关闭；未闭合清单在兄弟围栏处截断并重扫；只剥离清单块），补 36 条用例并同步执行器提示词示例                       |
| 2（gone/crash/KV） | `gone` 目标被当成“已发送”；崩溃留下的 `sending` 被当成永不作废、摘要缺失；KV 摘要损坏会让 `GET tasks/:id` 500；收件人解析失败没有独立槽位会覆盖真实 `sent`                | `30d4030`：`gone` 计入失败；`sending` → `unknown(delivery_unproven)` 并补审计；摘要损坏/形状错误降级为 `delivery: null`；解析失败用 `*` 文件槽位；错误原因收敛为稳定码并脱路径 |
| 3（前端文案）      | 投递区块把未知原因直接吞掉；失败与跳过用同一色调；没有记录时渲染空区块；i18n key 与原因码不一致                                                                           | `847434a`：状态/逐项色板（failed 红、skipped 中性）、`failed`/`skipped` 说明、未知码原样显示、`delivery: null` 整块不渲染、46 个 key 与原因码一一对应、组件测试覆盖显隐与翻译  |

## 10. 兼容与回退

- **无 schema / 表 / 路由变化**：schema 仍 2，管理 API 仍 24 条；旧库缺 `delivery` 行按默认值解析，不需要重新保存。
- **旧客户端**：v0.8.0 面板不认 `delivery` block、不显示投递区块；保存设置不会清掉 `delivery` 行。
- **回退到 v0.8.0**：投递停止；已排队的 `deliver` 停在 `waiting`（重新升级后按摘要/槽位幂等继续）；`delivery` 设置行被旧 schema 忽略但保留；**清单不再被剥离**，若 worker 仍写出 `whale-delivery` 块，JSON 会留在 `summary` 并可能进入群回复。已发出的文件不能撤回。
- **更早版本**：同样能打开同一个库；`targets`/`knowledge` 的回退说明见 [兼容矩阵](../compatibility.md) §5.7/§5.6。

## 11. 已知限制

- `assignmentEnded` 提交后、`deliver` 入队前崩溃会丢清单（H2）；修复需要把投递意图写进结束事务。
- 通道未就绪时等待没有上限（每 30 秒 `Later`，队列无等待超时）。
- 单文件最坏 180 秒，多收件人 × 多文件串行累加。
- `sending` 无法证明送达，只能报 `unknown`。
- 名字只做唯一精确匹配；`discover` 候选质量决定成功率。
- 投递记录无 TTL；面板没有逐文件重发/删除。
- 队列回收一次崩溃消耗一次 attempts；`deliver` 上限 2，反复崩溃可能提前 `dead`。
- **没有真实 `dws` 文件发送验收**：命令形状来自 help，回执分类沿用文本发送规则。
- **`deliver` 变 `dead` / 存储损坏**：不写摘要与审计，任务详情 `delivery:null`，与“没有清单”不可区分，只能从 health 的 dead 计数发现。
- **摘要不是逐次累积**：只按本次解析到的槽位汇总；崩溃恢复后收件人解析结果若变化，旧 `sent` 槽位可能不出现在 items/counts（不会虚假 done，但对账缺项）。
- **dryRun 的 `skipped` 是终态**：关闭演练后同一任务不会补发。
- **`--file` 的 cwd 假设未真机验证**：依赖 `dws` 按子进程 `cwd` 解析相对文件名，否则会找不到或发错文件。
- **`auto-approve` 无人工核对**：自动批准与清单授权同时发生，没人复核收件人与成果。

## 12. 合并坐标

**已合并**：`--no-ff` 合并到 `main` `2383ad5`（`chore(merge): ws19 task result delivery`，parents `147cf50` + `b67ff18`，62 files changed / +5756 −393）；tag `v0.9.0` 为 annotated，打在 `2383ad5`，message `v0.9.0: task result delivery through dws file sends`（本地、未 push）。分支内坐标：`feat/ws19-task-delivery`，基线 `147cf50`，实现到 `847434a`，文档/版本 `88ed1d2`，收尾 `b67ff18`。
