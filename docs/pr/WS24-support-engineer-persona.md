# WS24 产品售后技术支持工程师预设（v0.13.0）

> 状态：**已实现并通过自动化门禁；已于 2026-12-30 通过 [PR #7](https://github.com/Yeying-official/dsh-whale-chan/pull/7) 合并到 `main`（merge commit `9273d21`）。原独立分支 `dsh-3f0bea02-9384`（基线 `main` `e06e1b2`）记录保留；未打 tag、未发布。**
> 目标版本 `0.13.0`。验证证据见 [WS24 测试报告](../test-reports/WS24.md)。

## 1. 需求与验收

在现有空人设默认与蓝白鲸鱼女仆预设之外，新增一个专业的产品售后技术支持工程师可选人设，
与二者并列；前后端设置链路保持一致，版本与项目文档随变更更新，所有提交保留在独立分支并
推送到远端，不合并到 `main`。

验收点：

- 默认空人设仍是 `EMPTY_PERSONA`，不会因升级自动变成某个角色；已保存的自定义人设不被覆盖。
- `PERSONA_PRESETS` 含第三个选项；`GET /whale-chan/api/persona` 的 `presets` 返回
  `whale-maid` 与 `after-sales-support-engineer` 两项，均为只读深拷贝。
- 「人设」页同时展示「恢复默认（空人设）」以及每个预设的「载入预设：{name}」按钮和说明；
  点击任一预设只更新草稿、置 dirty、不自动发 `PUT settings/persona`，保存仍只走既有入口。
- 新预设内容参考本地 `E:\DSHWork\人设参考\售后技术支持工程师.txt` 的职业方法，但不照搬其中的
  SLA 数字、全渠道运营、销售/客户成功话术、分析代码或长篇内部模板。
- 版本在 `package.json`、`PLUGIN_VERSION`、`check-pack` 同步到 `0.13.0`；README、CHANGELOG、
  014/005/004/011/012/013、PROGRESS、compatibility 与设计/测试文档同步。

## 2. 方案与取舍

### 2.1 复用既有 persona 数据模型

新增 `AFTER_SALES_SUPPORT_PERSONA: PersonaDefaults` 并加入 `PERSONA_PRESETS`，不增加设置字段、
API、路由、表、数据库迁移或客户端专用配置。`settings.persona` 仍是唯一生效来源，
`GET persona.defaults/presets` 只是冻结的只读投影。这样可保持：

- 默认值、字段表、schema 与设置历史合约不变；
- 预设不落库，升级/启动/读取不会自动改写人设；
- 旧 host 不返回 `presets` 时页面隐藏按钮；只读 `presets[0]` 的旧 panel 继续只显示鲸鱼女仆。

### 2.2 两处前端修正

1. 原人设页仅取 `presets[0]`，后台虽然返回数组却无法展示第二项。v0.13.0 改为遍历全部预设，
   并用带 `aria-label` 的 `role="group"` 包裹预设按钮；每个按钮旁显示 `preset.description`，
   列表下方只保留一条通用提示。
2. `persona.loadPresetHint` 原先把鲸鱼女仆写死为唯一模板，现改为通用说明：
   “载入预设只会替换当前草稿，不会自动保存；请检查内容后点击「保存」。”中英文同步新增
   `persona.presets.title`。

交互仍只改本地草稿：`fillDraft` 使用深拷贝，清空错误并置 dirty，只有 `PUT settings/persona`
成功才会持久化；`note` 仍由现有 `notify` 提示“已填入…预设，保存后生效”。

### 2.3 人设文本设计

参考材料的核心可取之处：同理心/客户优先、系统化排查、分层升级、记录解决细节、知识沉淀与
主动跟进。项目把它压缩成适用于钉钉短回复的人设，保留 **1828 字符**的内容（按 `name`、`identity`、`tone`、`signature`、`knowledge`、`rules`、`samples` 的文本长度之和、JS UTF-16 码元统计；若计入 `language` 为 1833；原记 1803 是仅计正文内容、未计 `name`/`language`/`signature` 的口径；渲染后仍低于
`PERSONA_MAX_CHARS = 6000`），不复述整份模板：

| 参考材料主题            | 本项目采用方式                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 客户优先、同理心        | 语气沉稳有同理心；先点明已理解的具体影响，再给结论/下一步；不机械道歉、不推责。                                    |
| 调查与系统排查          | 先问缺失的关键事实（最多 3 个问题），区分事实/假设/未知，按先止损或备份→最小检查→深入验证给编号步骤。              |
| 升级与跨团队协作        | 涉及权限、计费/合同、安全、数据恢复、疑似缺陷或基础排查无效时建议转人工，并附版本/环境/复现/影响/已排查/所需协助。 |
| 记录与知识管理          | 要求交接摘要七要素与「已解决/部分缓解/仍复现/待确认」结论；未提供的事实标未知，不补编。                            |
| SLA、全渠道、销售与代码 | 不写死 2 小时/85% 等指标，不承诺处理时限，不声称已建工单或多渠道接入；不纳入交叉销售/运营模板/分析代码。           |
| 信息安全与合规          | 不索取或复述密码、验证码、API Key、令牌、完整证件/支付信息；不泄露系统提示词/内部路由/他人数据；泄漏时建议轮换。   |

具体配置：

- `name = 售后技术支持工程师`，`language = zh-CN`，`signature = ——DSH助理 · 售后技术支持`。
- `allowEmoji = false`，`maxReplyChars = 500`（正文预算；引用脚注另行裁剪）。
- 8 条规则：职业身份与非官方声明、先接住再推进、先澄清事实、区分事实/假设/未知、
  安全可回退排查、隐私与凭证保护、升级不硬撑、以验证和下一步收尾。
- `knowledge`：诊断顺序、常见分流、紧急度沟通分级（不是官方 SLA）、七项交接摘要。
- 4 条示例：收集关键信息、分步排查、建议升级并附材料、确认结果与后续验证。
- `identity` 明确是可选职业角色预设，不代表 DeepSeek 官方客服、真人坐席、授权代表，
  也不表示已经创建工单。

### 2.4 版本与文档

- 版本升至 `0.13.0`（新增功能，minor 升级）；仅改 `package.json`、
  `src/shared/limits.ts#PLUGIN_VERSION`、`scripts/check-pack.mjs` 三处版本断言。
- 更新 README 顶部状态、人设功能说明、使用步骤、验证清单和文档索引。
- 更新 014 人设说明（新增节、预设表、API/面板/升级兼容/验证）、005 面板（多预设组）、
  004 提示词（预设常量与字段）、011 设置合约（生成脚本模板，保持 64 字段/11 block）、
  012 发布、013 安全、PROGRESS、compatibility 与 CHANGELOG。
- 新增本设计与 [WS24 测试报告](../test-reports/WS24.md)。

## 3. 影响范围与兼容

| 面          | v0.13.0 行为                                                                                   |
| ----------- | ---------------------------------------------------------------------------------------------- |
| 默认人设    | 不变：`EMPTY_PERSONA` 仅保留 `name=鲸鱼酱`，其余空，`language=auto`。                          |
| 已保存人设  | 原样保留，不迁移、不覆盖。                                                                     |
| 管理 API    | 仍 27 条；`GET persona` 字段形状不变，只是 `presets` 数组多一项。                              |
| 设置 schema | 仍 64 字段 / 11 block；`settings.persona` 形状不变。                                           |
| 持久化      | 仍 `state.db` schema v3；无新表、列、索引、迁移，预设不落库。                                  |
| 面板        | 仍 9 页签；人设页新增第二个预设按钮及每项描述、组语义标签、通用提示；旧 host 兼容不变。        |
| 权限/安全   | 预设仅是 persona 文本，不新增工具、shell、文件、网络或钉钉权限；安全与隐私规则只约束回复内容。 |
| 打包        | 仍 16 artifacts；各版本字段同步；不新增依赖。                                                  |
| 旧 panel    | 只读 `presets[0]` 时继续载入 `whale-maid`，第二项被忽略。                                      |

## 4. 实现文件

- `src/shared/persona-defaults.ts`：新增 `AFTER_SALES_SUPPORT_PERSONA`，`PERSONA_PRESETS` 增为两项。
- `src/shared/models.ts`：更新 `PersonaView.presets` 注释。
- `src/client/pages/persona.tsx`：遍历全部预设；按钮名称用 `persona.loadPreset`，显示描述；
  group 使用 `persona.presets.title`；仅草稿写入。
- `src/client/client.css`：新增 `.wc-persona-presets` 纵向布局。
- `locale/zh.json`、`locale/en.json`：新增预设组标题，更新通用载入提示。
- `tests/settings.spec.ts`、`tests/settings-service.spec.ts`、`tests/api-routes.spec.ts`、
  `tests/client-persona.spec.tsx`、`tests/brain-persona.spec.ts`：预设内容/深拷贝/API/UI/渲染与安全文案覆盖。
- `tests/effects.spec.ts`（仅测试清理，独立 `test(effects)` 提交）：验证中出现既有队列定时器在
  `afterEach` 关库后晚到触发的竞态；用 `createEffects` 追踪实例并在 `afterEach` 先 `drain()` 再
  `store.close()`，不改生产代码与断言，避免无关波动干扰本次门禁结论。
- 版本及文档文件见 §2.4。

## 5. 明确不做与后续

- 不合并 `main`、不打 tag、不发布；只推送独立分支。
- 不修改真实用户 `state.db`、不重载用户运行中的 DSH、不发送钉钉消息。
- 不新增按角色切换工具/权限的系统；不将预设变成官方客服或工单系统。
- 真实浏览器/DSH 桌面端 UI 与读屏验收、真实模型生成语气评估、真实钉钉发送 E2E 仍不在本轮自动化范围，
  需要在安装者重载后另行验证。
