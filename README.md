<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/hero-dark.webp">
  <img src="./docs/assets/readme/hero-light.webp" alt="灵感写手工作台：无限画布、11 条演示灵感、AI 成稿、审稿面板与排期" width="100%">
</picture>

<h1>灵感写手 · Inspiration Writer</h1>

<p><b>把一条灵感，变成能直接发的图文或口播成稿。</b></p>

<p>本地优先的 AI 自媒体工作台 · 灵感 → 成稿 → 审稿 → 排期</p>

<p>
  <img alt="version" src="https://img.shields.io/badge/version-0.4.0-111?style=flat-square" />
  <a href="https://github.com/anthonyhann/inspiration-writer/releases/latest"><img alt="download macOS" src="https://img.shields.io/badge/download-macOS-111?style=flat-square" /></a>
  <a href="https://github.com/anthonyhann/inspiration-writer/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/anthonyhann/inspiration-writer/actions/workflows/ci.yml/badge.svg?branch=main" /></a>
  <a href="https://github.com/anthonyhann/inspiration-writer/releases/latest"><img alt="release" src="https://img.shields.io/github/v/release/anthonyhann/inspiration-writer?style=flat-square&color=111&label=release" /></a>
  <a href="./LICENSE"><img alt="license" src="https://img.shields.io/badge/license-FSL--1.1--MIT-111?style=flat-square" /></a>
  <a href="./README.en.md">English</a>
</p>

<p>
  <a href="#-动效预览">动效预览</a> ·
  <a href="#-30-秒上手">30 秒上手</a> ·
  <a href="#-它是怎么工作的">工作流</a> ·
  <a href="#-质量与实测">质量实测</a> ·
  <a href="#-界面与动效">界面与动效</a> ·
  <a href="#-下载与发布">下载</a>
</p>

</div>

> **v0.4.0**：只做三件事——**灵感 → 内容生产 → 排期**。目标不是让 AI 多写一点，而是让模型产出**能直接使用的高质量文稿**（图文文章 / 视频口播脚本）。本版补上 **AI 图片模型、表现回流、两轮质量冲刺和 85+ 质量校准**。

## 🎬 动效预览

<table>
<tr>
<td width="50%">
  <img src="./docs/assets/readme/inspiration-canvas.gif" alt="灵感画布：拖动卡片、缩放画布、切换平铺视图" width="100%">
  <br>
  <sub><b>灵感画布</b> · 拖拽卡片 / 缩放 / 切平铺；演示库 11 条灵感</sub>
</td>
<td width="50%">
  <img src="./docs/assets/readme/studio-generate.gif" alt="写稿台：填写角度和开头，点击生成，流式成稿并出现质量面板" width="100%">
  <br>
  <sub><b>写稿台</b> · 角度 + 开头 → 流式成稿 → 质量面板</sub>
</td>
</tr>
</table>

<img src="./docs/assets/readme/schedule-drag.gif" alt="排期：把 12 月 4 日的公众号内容拖到 12 月 9 日，出现排期已更新提示" width="100%">

<sub><b>排期</b> · 12/4 → 12/9 拖拽改期；状态仍在内容生产里推进</sub>

<details>
<summary>看成稿结果：标题、封面、正文、配图与质量面板</summary>
<br>
<img src="./docs/assets/readme/studio-result.webp" alt="成稿结果：标题、封面、正文、配图与质量面板" width="100%">
</details>

## 为什么做这个

大多数 AI 写作工具停在“给一个答案”：结构完整、语气顺滑，但拿下来还要重写。真正缺的是：

- 写之前先想清楚：写给谁、解决什么、凭什么信、哪里可能错。
- 写完能自动发现空话、重复、事实越界和 AI 腔。
- 改稿只改坏的那几句，而不是每轮整篇重写、越改越空。
- 模型可以换，数据留在自己电脑，不被某一家 API 锁死。

灵感写手把这条链路做成一个本地工作台：你负责判断，模型负责执行，质量闸门负责拦住不能发的东西。

## 🚀 30 秒上手

### 1. 下载 macOS 版

打开 [GitHub Releases](https://github.com/anthonyhann/inspiration-writer/releases/latest)，按芯片选择：

| 文件 | 适合 |
|---|---|
| `InspirationWriter-0.4.0-arm64.dmg` | Apple Silicon（M1/M2/M3/M4） |
| `InspirationWriter-0.4.0-x64.dmg` | Intel Mac |
| `InspirationWriter-0.4.0-*.zip` | 自动更新包；普通安装优先用 DMG |
| `SHA256SUMS.txt` | 下载后校验 |

> 当前安装包默认**未签名**。首次打开如果被 Gatekeeper 拦住，请右键 App →「打开」。Apple Developer 签名/公证接入后会自动切换为正常双击安装。

### 2. 从源码跑

```bash
pnpm install
pnpm dev          # Hono :7380 + Vite :5173
pnpm dev:desktop  # 另开终端，Electron 加载 Vite
```

打开 `http://localhost:5173`，注册一个本机账号：邮箱 + 至少 8 位密码 + 6 位邮箱验证码。默认是本地开发模式（`IW_EMAIL_PROVIDER=console`），验证码会填入输入框并输出到服务端日志；配置 SMTP / Resend 后会真实发信。账号与内容仍只保存在本机。

### 3. 配置邮箱验证码

```bash
cp .env.example .env

# 开发模式：验证码显示在输入框/服务端日志
IW_EMAIL_PROVIDER=console

# 真实发信：二选一
# SMTP（阿里云 DirectMail SMTP、企业邮箱、Resend SMTP 均可）
IW_EMAIL_PROVIDER=smtp
IW_SMTP_HOST=smtp.example.com
IW_SMTP_PORT=465
IW_SMTP_SECURE=true
IW_SMTP_USER=no-reply@example.com
IW_SMTP_PASS=your-smtp-password
IW_EMAIL_FROM="灵感写手 <no-reply@example.com>"

# 或 Resend
IW_EMAIL_PROVIDER=resend
RESEND_API_KEY=re_xxx
IW_EMAIL_FROM="灵感写手 <no-reply@example.com>"
```

`pnpm dev` 会自动读取仓库根目录 `.env`；macOS 桌面版会读取 `~/Library/Application Support/灵感写手/.env`，也可用 `IW_ENV_FILE=/absolute/path/.env` 指定。生产环境默认禁用 `console` Provider；未配置时注册页会明确提示，不会假装发送成功。仅本地测试打包版时，可在该 `.env` 里显式设置 `IW_ALLOW_CONSOLE_EMAIL=1`，不要用于公开分发。

### 4. 给 AI Agent 的安装口令

把下面这句直接粘给 Codex / Claude Code / Cursor / Qwen Code：

> 请克隆 `https://github.com/anthonyhann/inspiration-writer`，阅读 README 的 Quickstart，安装依赖并运行 `pnpm dev`；然后用浏览器打开 `http://localhost:5173`，告诉我如何注册第一个本机账号。

## ✨ 它能做什么

按你的动作组织，而不是按技术模块：

| 你说 | 它做 | 你得到 |
|---|---|---|
| “先记一下：……” | 记成灵感卡，可拖进画布 | 一条不会丢的素材 |
| “把这条写成公众号文章” | 选体裁、风格、角度、开头、时长 | 可编辑的成稿 |
| “这段太空了 / 开头不够狠” | 审稿面板 + 密度检查 + 段落级 patch | 只改坏句子的修订稿 |
| “排到下周四晚上” | 拖拽进月历 | 一条排期 |
| “用我自己的模型” | 本机 CLI 扫描 + 多套 BYOK | 自己的账号与额度 |
| “我忘了密码” | 邮箱验证码重置；其他设备强制退出 | 一个可登录的新密码 |

**当前不做**：自动发布、渠道定稿、发布中心、剪辑、复盘、账号台账、模板库、云端同步、MCP server。路线图见下方。

## 🧭 界面与动效

UI 第一真源是 [`docs/自媒体工作台-UI-原型/v2/`](./docs/自媒体工作台-UI-原型/v2/)。React 只负责数据和交互接线，不重新设计页面骨架。

| 维度 | 规则 |
|---|---|
| **布局** | 1440×900 主画布；顶部四导航（灵感 / 内容 / 排期 / 设置）；灵感页画布优先；写稿台左设置、中成稿、右配图；排期日历 + 右侧待发栏 |
| **间距** | 4 / 8 / 12 / 16 / 20 / 24 / 32 / 48 px 令牌，不写魔法数字 |
| **圆角** | 面板 18px，卡片 12px，按钮按尺寸分级 |
| **动效时长** | hover 150ms；面板/抽屉/提示 220ms；统一 `cubic-bezier(.28, 0, .22, 1)` |
| **动效属性** | 优先 `transform` / `opacity`，避免触发布局重排 |
| **画布** | 指针捕获 + 相机 transform；卡片位置落 SQLite，重启后恢复 |
| **流式成稿** | SSE token 填充；进度条只前进不倒退，完成后停在质量面板 |
| **排期** | 原生 drag/drop，落位后高亮并提示“排期已更新” |
| **减少动效** | 设置页开关 + `prefers-reduced-motion` + `html[data-motion="reduced"]` 三重生效 |
| **响应式** | 桌面最小 980px；720px 下无横向溢出，看板/表格可横向滚动 |

动效不是装饰：它只用来解释“刚刚发生了什么”。如果动效不能帮助理解状态变化，就不加。

## 🔁 它是怎么工作的

```mermaid
flowchart LR
  A[灵感卡] --> B[策略策划]
  B --> C[事实遍]
  C --> K[Content IR 内容蓝图]
  K --> D[文风遍]
  D --> E{质量闸门 85 分}
  E -->|通过| F[可发布稿]
  F --> L[一稿多发 · 6 个渠道版]
  E -->|未通过| G[四维审稿面板]
  G --> H[信息密度检查]
  H --> I[段落级定向修复]
  I --> J[重新评分]
  J --> E
```

### 写作方法：一针三证五拍

- **一针**：全文只推一个可反驳、能解释具体现象的核心判断。
- **三证**：场景证据、事实证据、反证与边界同时成立；素材没有的数字、人物、亲历不补。
- **五拍**：钩子 → 张力 → 转折 → 兑现 → 行动；每一拍都必须增加新信息。

内置 **14 条写作 Skill**，覆盖结构、开头、文风、画面与质检。Skill 不是展示标签，而是直接进入策划与成稿提示词的可执行约束。

## 📈 质量与实测

### 我们怎么测

- 测试日期：2026-12-04
- 选题：**为什么你装了 20 个 AI 工具，工作还是没变快**
- 对照：同一个 Claude Code CLI，单次直出 vs 工作台完整链路
- 样本量：1 个选题 × 2 个体裁（图文 / 60 秒脚本）。**这是方向性实测，不是榜单。**

| 格式 | 工作台产品内质量 | 公平分 | 本机 Agent 公平分 | 盲评 |
| --- | ---: | ---: | ---: | --- |
| 图文文章 | **92（passed）** | 84 | 80 | 独立评审 429，未完成 |
| 60 秒脚本 | **92（passed）** | 84 | 81 | 独立评审 429，未完成 |

**结论要诚实说清楚：**

- 产品内质量闸门已经通过 85 分；公平 A/B 分 84，仍比本机 Agent 高 4/3 分，但距离公平 85 还差 1 分。
- 优势来自 Content IR、两轮定向修复、标题/钩子候选和事实纪律清洗。
- 短板是公平分校准、独立评审稳定性和真实多模型样本量。
- 下一阶段优先做：Codex 脚本路径优化、更多真实回流样本、多模型重复实验，而不是继续堆审稿轮次。

多模型复测：Claude 下工作台公平分 84/84 vs Agent 80/81；Codex 下 80/81 vs Agent 78/83（脚本被 Agent 反超）。详见 [多模型复测](./docs/CONTENT-AB-MULTIMODEL-2026-12-05.md)。

复现：`pnpm benchmark:content` · 原始记录：[A/B 实测结果](./docs/CONTENT-AB-RESULTS-2026-12-04.md) · 方法：[内容质量标准](./docs/CONTENT-QUALITY-SYSTEM.md)

## 🧠 模型连接

设置 → 模型连接支持两类运行时：

### 本机 Agent / CLI 自动扫描

| 类型 | 支持 |
|---|---|
| 本机网关 | Magpie（读取 `~/.config/magpie/gateway.json`，默认 `127.0.0.1:3425/v1`） |
| CLI | Codex CLI、Claude Code CLI、Qwen Code CLI、Cursor Agent CLI |
| 本地推理 | Ollama、LM Studio、llama.cpp |
| 自定义 | stdin → stdout 的本机命令 |
| 调度器 | Multica 会被识别，但不作为模型直连 |

会如实显示“可用 / 未启动 / 未安装 / 需 Key / 不可直连”，不做虚假“已连接”。

### 远程 API（多套 BYOK）

- 可保存多套配置：名称 + Base URL + 模型 + API Key。
- 支持 OpenAI 兼容端点；火山方舟、DeepSeek、OpenAI 等常见地址会自动补齐版本路径。
- Key 只写本机 `data/secrets.json`（0600 权限），接口只回显掩码。
- 可按「构思 / 大纲」「写稿」「校对」「摘要 / 选题」分别绑定不同运行时或 API 配档。

图片模型单独配置：Base URL + 图片模型名 + Key，调用 OpenAI 兼容 `/images/generations`。生成的封面和配图保存在本机 `data/files/generated/`，刷新后仍可继续使用；未配置时继续使用本地 SVG 变体。

模型不可用时，系统会降级为本地结构草稿，并在成稿上明确标记 **已降级**，不假装成功。

更多：[本机模型与 CLI 接入](./docs/LOCAL-MODEL-PROVIDERS.md)。

## 🔒 数据与隐私

- 内容、账号、会话、排期、时间线都在本机 SQLite。
- 密码使用 scrypt 哈希；会话保存在本机。
- 注册验证码只用于校验邮箱真实性；邮件服务不接触内容、密码和模型密钥。
- API Key 只写本机 600 权限文件，不进入前端、不进入日志。
- 备份、导出都在本机完成，不上传云端。
- 当前版本没有遥测、没有云同步、没有官方托管额度依赖；使用自己的模型账号或本机 CLI。

数据目录：

- Web 开发：`apps/server/data/`
- 桌面版：Electron `userData/data/`

## 🏗 架构

```text
apps/
  desktop/   Electron 主进程；生产时启动本地 server 并托管 Web
  server/    Hono + SQLite；REST + SSE；唯一写入口
  web/       React 19 + Vite；原型对齐的交互层
  landing/   静态介绍/预约页
packages/
  core/      ops DSL + Timeline；纯 TS，无 IO
  shared/    领域类型、质量评分、密度检查、patch、写作 Skill
  adapters/  OpenAI 兼容 / 本机 CLI / Mock 适配器与提示词
  channels/  渠道特性卡与校验闸
  design/    设计令牌、组件样式、品牌 mark
scripts/
  ab-content-benchmark.mjs   工作台 vs 本机 Agent 的可复现 A/B
  ab-content-multimodel.mjs  多本机模型 A/B 编排
```

核心纪律：

1. **单一写入口**：所有内容变更走 ops DSL，落时间线，可回退。
2. **模型输出白名单**：未知 op、未知字段、越界值拒绝落库。
3. **事实与表达分离**：策划、事实卡、正文分层；素材没有的东西不补。
4. **只保留更优版本**：审稿与修复后的稿子重新评分，排名不升不替换。
5. **本地优先**：密钥、内容、备份都不出本机。

## 📦 下载与发布

- 下载页：[GitHub Releases](https://github.com/anthonyhann/inspiration-writer/releases/latest)
- 发布流程：推送 `v*` tag → GitHub Actions 在 macOS runner 构建 DMG + ZIP → 上传 `latest-mac.yml`、`SHA256SUMS.txt` → 自动创建/更新 Release。
- 手动打包：`pnpm release:mac`（未签名）或 `pnpm release:mac:signed`（需要 Apple Developer 证书）。
- 版本校验：`pnpm release:check v0.4.0`。

更新包需要 `zip` + `latest-mac.yml`；未签名包不建议直接开启自动更新，等签名/公证接入后再放量。

## ⚠️ 什么时候别用它

- 你要的是**一键自动发布到十个平台**：当前只做到排期，不做自动发布。
- 你要的是**团队协作 / 云端同步**：当前是单机本地优先，账号和数据只在这台电脑。
- 你不愿配置模型或本机 CLI：当前不提供官方托管额度，需要自备 API Key 或已登录的 CLI。
- 你要的是**长视频剪辑 / 分镜成片**：当前只做脚本与分镜规划，剪辑在路线图里。

## 🗺 路线图

| 阶段 | 重点 |
|---|---|
| **v0.1.x** | 稳定当前链路；面板 JSON 失败重试；脚本按镜修复；初稿/终稿对比与生成 manifest |
| **v0.2** | Content IR 内容蓝图；标题/钩子/CTA 矩阵；写稿台内容骨架；生成可靠性 |
| **v0.3** | 一稿多发与渠道定稿；6 平台校验；发布包导出 |
| **v0.4** | AI 图片模型（BYOK）；本地封面/配图与 PNG/SVG 导出；表现回流；两轮质量冲刺与 85+ 校准 |
| **后续** | 剪辑/分镜、复盘、账号台账、模板库、MCP / 多 harness、Windows、可选云同步 |

## 📚 文档

- [聚焦版范围](./docs/FOCUSED-SCOPE.md) —— 当前版本到底做什么、不做什么
- [内容质量标准](./docs/CONTENT-QUALITY-SYSTEM.md) —— 一针三证五拍、评分维度、工程实现
- [内容 A/B 实测（2026-12-04）](./docs/CONTENT-AB-RESULTS-2026-12-04.md) —— 产品内质量、公平分、限制与下一轮修正
- [多模型 A/B（2026-12-05）](./docs/CONTENT-AB-MULTIMODEL-2026-12-05.md) —— Claude / Codex 的分体裁结果与限制
- [内容 Skill 开发方案](./docs/CONTENT-SKILL-DEV-PLAN.md) —— 后续能力吸收与开发计划
- [竞对与商业化拆解](./docs/COMPETITIVE-ANALYSIS.md) —— dsh-media-desk / bozhufarm 的能力边界
- [本机模型与 CLI 接入](./docs/LOCAL-MODEL-PROVIDERS.md)
- [图片模型接入（BYOK）](./docs/IMAGE-GENERATION.md)
- [运维手册](./docs/RUNBOOK.md) —— 本地开发、服务器、备份与故障
- [macOS 发布](./docs/RELEASE.md) —— 打包、签名、公证、更新
- [前端原型对齐规约](./docs/FRONTEND-FIDELITY.md) —— UI 第一真源与改造边界
- [长期愿景与完整范围](./docs/自媒体工作台-UI-原型/PLAN.md) —— 14 页原型与后续模块
- [llms.txt](./llms.txt) —— 给 AI Agent 的项目摘要与安装口令

## 🤝 开源与许可

- 许可：**FSL-1.1-MIT**（[LICENSE](./LICENSE)）。source-available，禁止将本项目用于竞争性商业产品；每个版本发布两年后自动转为 MIT。
- 贡献：见 [CONTRIBUTING.md](./CONTRIBUTING.md)。
- 行为准则：见 [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)。
- 安全策略：见 [SECURITY.md](./SECURITY.md)。
- 变更记录：见 [CHANGELOG.md](./CHANGELOG.md)。

### 关于作者

这个项目由一位每天要发内容的独立开发者维护。先解决自己的写作流程，再把它开源：**你负责判断，模型负责执行，质量闸门负责拦住不能发的东西。**

如果它帮你省下一次重写，欢迎 Star、提 Issue 或提交 PR。

### Clean-room 说明

本项目是独立实现。`dsh-media-desk`（MIT）只作为架构思想与功能规格参考；`moka`、`dbskill` 等只作为产品规格参照。代码、提示词原文、视觉资产不复制。使用 MIT/Apache 依赖不改变本项目自身许可。
