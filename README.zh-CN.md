# FinAttest

**证据先于比较。** 一个文件驱动、用于验证标准化财务数据方法的原型。

[English](README.md) | **简体中文**

FinAttest 是一个小型静态应用，只把一个窄问题讲清楚：

> 标准化 EBITDA 能否追溯到已报告输入？来源冲突时能否被拦下？比较两家发行人时，能否不隐藏它们之间的差异？

它不是生产级数据服务，而是一个分阶段计划的第一个纵向切片：四个合成发行人集团、一个可审计的工作底稿、零后台服务。OCR 适配层是一个独立、默认关闭、需要显式启用的 CLI 边界，不会把识别文本写入证据包。

![FinAttest 中文界面](docs/images/overview-zh-CN.png)

## 原型验证了什么

| 合成发行人 | 场景 | 结果 |
|---|---|---|
| **Meridian Critical Minerals** | 四条上市记录，IFRS，美元矿业集团。Form 20-F 与年报一致；ASX 申报副本字节完全相同，不能算第三来源。 | **9.72 亿美元 EBITDA · A 级。** 一个事件、一个发行人；两份有效观测，重复副本被跳过。 |
| **Cedar & Finch Foods** | 美国通用会计准则、美元、按功能列报的食品制造商。客户返利更正改变了 2025 财年比较数据。 | **9.57 亿美元 EBITDA · B 级。** 修订前 9.41 亿美元，修订后 9.57 亿美元；更早的快照隐藏后续版本。 |
| **Kanso Marketplace** | 日本会计准则、日元、三月财年、按性质列报、净额收入。业绩快报与年报的经营利润不一致。 | **需复核。** 21,800 对 21,600 日元百万（相差 0.92%，超过 0.5% 容忍度）；EBITDA 被阻断，按性质列报的毛利率为“不适用”。 |
| **Aurelia Bank** | IFRS、英镑、银行。 | **“不适用”。** 本版本不为银行定义企业式 EBITDA；不回答就是正确结果。 |

默认对比 Meridian 与 Cedar & Finch 的 EBITDA，结论是 **“谨慎比较”**，并附五项提示：会计基础、租赁会计、费用列报、财年期间和单一来源证据。原型不调整任何一方数值，也不伪造确定性。

界面里可以：

- 在 EBITDA、EBITDA 利润率和毛利率之间切换；
- 任选两家发行人对比，查看每一个提示或阻断项；
- 打开工作底稿，逐项查看公式、已报告事实、校验门槛、来源摘录和证据等级；
- 把时点切回 2026-03-01，观察后续修订消失、原始 EBITDA 被还原；
- 在公式沙盒里修改定义，仍沿用同一套受限解析器和证据门槛；
- 用页头的 **EN / 中文** 实时切换整站语言，选择会被记住；
- 打开页头的 **项目说明**，了解为什么做这个项目、现在有什么、以后按什么门槛发展。

## 项目说明页

页头的 **项目说明 / About** 会打开一个独立的双语说明页 `#about`（含 `#about-why`、`#about-now`、`#about-next`、`#about-join`），面向上手者和合作方回答三个问题：

- **为什么做：** 同一个财务名称可能掩盖不同的算法；一张干净的表格可能仍是错误的比较；没有证据链的置信度只是表演。
- **现在如何：** 已经交付的原型、可直接进入工作底稿的四个证明案例、诚实的已知边界，以及测试与浏览器验证结果。
- **以后怎么走：** P0–P4 的时间投入、过关条件，以及门槛失败时收缩或停下的硬规则。

说明页上的案例卡片可以直接跳回对应发行人的工作底稿；页头会在“说明页导航”和“工作台控件”之间切换。

![中文项目说明页](docs/images/about-overview-zh-CN.png)

[English project story screenshot](docs/images/about-overview.png)

## 快速开始

需要 **Node.js 22.12 或更新版本**。

```bash
npm install
npm run dev         # http://127.0.0.1:4173
npm run verify      # 校验数据文件并打印计算摘要
npm test            # 规则、OCR、双语词条测试
npm run ocr:example # 先验证 OCR 默认关闭零调用，再运行本地模拟示例
npm run ocr         # 可选 OCR CLI；默认配置会打印 DISABLED
npm run build       # 类型检查并构建到 dist/
npm run smoke       # 可选：Chrome/Edge 双语浏览器检查与 axe 无障碍审计
```

`npm run check` 会一次完成数据校验、单元测试、OCR 示例和构建。`npm run smoke -- --capture` 还会重新生成文档截图。

## 双语支持

- 默认跟随浏览器语言；用户也可以随时在页头点击 **EN / 中文**，选择会写入 `localStorage`。
- 静态界面、发行人背景、科目定义、公式描述、引擎返回的消息、可比性标记、校验详情、日期和免责声明均已本地化。
- 规范 ID、公式表达式、金额和申报原文摘录不翻译、不改写，保证结果可以复现。
- 中文数据覆盖层位于 [`data/locales/zh-CN.json`](data/locales/zh-CN.json)，新增发行人时不需要修改组件文案；英文仍以原始数据文件为准。
- 词条和动态消息集中在 [`src/i18n/messages.ts`](src/i18n/messages.ts)，测试会检查中英文键集合完整一致。

![中文工作底稿](docs/images/working-paper-zh-CN.png)

## OCR：可配置，默认关闭

- 默认配置文件是 [`data/ocr-config.json`](data/ocr-config.json)，其中 `enabled: false`。关闭时，适配层在读取文件、解析密钥、校验地址或调用 `fetch` 之前就返回 `DISABLED`。
- 启用示例是 [`data/ocr-config.example.json`](data/ocr-config.example.json)：`enabled: true`、`http-json` 协议、本地地址、超时、尝试次数、重试延迟、语言提示和 `minConfidence` 都可以配置。
- API Key 只通过 `apiKeyEnv` 指定的环境变量读取，不写入 JSON，也不会进入静态前端。
- 运行 `npm run ocr:example` 会启动本地模拟 OCR 服务，并用 [`examples/ocr/sample-scan.png`](examples/ocr/sample-scan.png) 走完真实 HTTP 传输流程：高置信度返回 `OK`，低置信度返回 `NEEDS_REVIEW`。
- 静态工作台不会调用 OCR；任何 OCR 文本都是不可信输入，不会写入事实、观测、公式或证据包，也不会绕过证据门槛。

完整字段、HTTP 请求/响应约定、环境变量覆盖、错误码和边界见 [OCR 中文指南](docs/OCR.zh-CN.md)（[English](docs/OCR.md)）。

## 代码结构

| 路径 | 作用 |
|---|---|
| [`data/`](data/) | 唯一数据源：清单、科目表、公司、报告事件、申报、事实、公式、校验规则。 |
| [`data/locales/zh-CN.json`](data/locales/zh-CN.json) | 中文语境覆盖：发行人背景、科目、公式、规则、时点标签和修订说明。 |
| [`data/ocr-config.json`](data/ocr-config.json)、[`data/ocr-config.example.json`](data/ocr-config.example.json) | OCR 默认关闭配置与启用示例。 |
| [`src/core/`](src/core/) | 纯 TypeScript 领域引擎：数据校验、公式解析、证据、计算、比较、格式化，以及可选 OCR 适配层。 |
| [`src/i18n/`](src/i18n/) | 中英文词条、语言上下文、数据本地化函数。 |
| [`src/i18n/story.ts`](src/i18n/story.ts) | 双语项目说明文案：为什么、现状、路线图阶段、参与方式和结束原则。 |
| [`src/components/ProjectStory.tsx`](src/components/ProjectStory.tsx) | 独立的 `#about` 说明页：状态档案、证明案例、分阶段路线图与参与入口。 |
| [`src/components/`](src/components/) | 决策视图、可比性视角、工作底稿、公式沙盒、方法与边界。 |
| [`scripts/verify-data.ts`](scripts/verify-data.ts) | 数据完整性和两个时点快照的命令行输出。 |
| [`scripts/ocr.ts`](scripts/ocr.ts)、[`scripts/ocr-example.ts`](scripts/ocr-example.ts) | 可选 OCR CLI 与本地模拟桥接示例。 |
| [`scripts/smoke.mjs`](scripts/smoke.mjs) | 对构建产物运行浏览器、双语、响应式与无障碍检查。 |
| [`docs/PLAN.md`](docs/PLAN.md) · [中文](docs/PLAN.zh-CN.md) | 重构后的单人可执行计划 v3：对 v2 的复盘、假设、门槛、阶段与风险。 |
| [`docs/DATA_GUIDE.md`](docs/DATA_GUIDE.md) | 数据契约、证据规则、公式语言和扩展方式（英文）。 |
| [`docs/VALIDATION.md`](docs/VALIDATION.md) | 实际运行记录、通过项和边界（英文）。 |

## 当前边界

本仓库是合成样例上的方法验证，不验证真实申报的准确率，也不代表产品需求或法律许可已经成立。当前**不包含**：

- 真实发行人数据、文档采集、PDF 解析、OCR 入库、XBRL 接入、翻译或自动科目映射；
- 汇率换算、TTM/自然年化、资产负债表时点、完整报表、附注、分部或同业统计；
- 银行、保险、REIT 的完整模板或 IFRS 18 过渡逻辑；
- 统计意义上的置信度或经校准的概率；
- 账号、复核工作流、商业 API、SLA、计费或来源再分发授权；
- 把 OCR 文本自动转换为事实或绕过证据门槛的路径。

原型证明的是：这些窄规则在合成样例上按描述工作。真实需求、付费意愿、真实申报准确率、运营成本和授权，都是 [`docs/PLAN.zh-CN.md`](docs/PLAN.zh-CN.md) 中下一阶段的验证门槛。

## 部署与状态

仓库包含 GitHub Actions 的 CI 与 GitHub Pages 部署配置。推送后，在 GitHub 仓库 **Settings → Pages** 中选择 **GitHub Actions**，即可把 `dist/` 作为静态站点发布；Vite 使用相对资源路径，因此无需配置子路径。

**v0.1.0 — 验证原型。** 数据包中的所有公司、申报、摘录和数字均为合成内容，不构成投资建议。项目尚未选择开源许可证；接受外部贡献或商业分发前需要先确定。
