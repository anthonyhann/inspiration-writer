<p align="center">
  <img src="./packages/design/assets/mark.svg" width="72" alt="灵感写手" />
</p>

<h1 align="center">灵感写手 · Inspiration Writer</h1>

<p align="center"><b>从一条灵感到可直接发布的图文或口播成稿。</b><br />本地优先的 AI 自媒体创作工作台：灵感、成稿、审稿、排期，一条产线走完。</p>

<p align="center">
  <img alt="version" src="https://img.shields.io/badge/version-0.1.0-111?style=flat-square" />
  <img alt="macOS + Web" src="https://img.shields.io/badge/macOS%20%2B%20Web-desktop-111?style=flat-square" />
  <img alt="Node 24" src="https://img.shields.io/badge/Node.js-24-111?style=flat-square" />
  <a href="./LICENSE"><img alt="FSL-1.1-MIT" src="https://img.shields.io/badge/license-FSL--1.1--MIT-111?style=flat-square" /></a>
  <a href="./README.en.md">English</a>
</p>

> **当前版本 0.1.0**：只做三件事——**灵感 → 内容生产 → 排期**。核心目标不是“让 AI 多写一点”，而是让模型稳定产出**能直接使用的高质量文稿**（图文文章 / 视频口播脚本）。

## 为什么做这个

大多数 AI 写作工具停在“给一个答案”：结构完整、语气顺滑，但拿下来还要重写。真正缺的是：

- 写之前先想清楚：写给谁、解决什么、凭什么信、哪里可能错。
- 写完能自动发现空话、重复、事实越界和 AI 腔。
- 改稿只改坏的那几句，而不是每轮整篇重写、越改越空。
- 模型可以换，数据留在自己电脑，不被某一家 API 锁死。

灵感写手把这条链路做成一个本地工作台：你负责判断，模型负责执行，质量闸门负责拦住不能发的东西。

## 当前版本能做什么

| 模块 | 能力 |
|---|---|
| **灵感** | 一句话/金句/链接/图片/视频快速记录；画布、平铺、列表三种视图；画布拖拽与缩放；收集箱；搜索、类型筛选、排序 |
| **内容** | 看板/表格双视图；按状态筛选；拖拽改状态；进入写稿台 |
| **写稿台** | 文章 / 视频脚本；写作风格；切入角度与重点；指定开头第一句；脚本时长；配图与分镜规划；写作 Skill 开关；SSE 流式生成 |
| **质量系统** | 本地 100 分质检、四维审稿面板、信息密度检查、段落级定向修复；只保留更优版本 |
| **排期** | 月历排期；按渠道筛选；新建排期；拖拽改期；点开回到内容生产 |
| **设置** | 本机 Agent/CLI 扫描；多套远程 API（BYOK）；按「构思 / 写稿 / 校对 / 摘要」绑定模型；写作 Skill 默认值；账号与安全；外观；备份/恢复；更新检查 |

**当前不做**：自动发布、渠道定稿、发布中心、剪辑、复盘、账号台账、模板库、云端同步、MCP server。路线图见下方。

## 内容生产管线

```text
灵感卡 + 体裁 + 风格 + 角度 + 开头 + 时长
        │
        ▼
① 策略策划：读者处境 / 单一判断 / 证据计划 / 反方边界 / 情感曲线
        │
        ▼
② 成稿：事实遍 → 文风遍（流式输出）
        │
        ▼
③ 本地质量闸门：100 分制，85 分通过；事实、空话、AI 腔、平台适配
        │
        ├── 未通过 / 低于阈值
        ▼
④ 多维审稿面板：钩子、口语、新鲜度、结构、证据
        │
        ▼
⑤ 信息密度检查：新信息比例、重复表达、空泛过渡、长句比例、字/秒
        │
        ▼
⑥ 段落级定向修复：原文片段 → 替代片段；唯一命中、拒绝整篇替换
        │
        ▼
⑦ 重新评分；只有排名更高才采用
        │
        ▼
可直接使用的图文 / 口播脚本
```

### 写作方法：一针三证五拍

- **一针**：全文只推一个可反驳、能解释具体现象的核心判断。
- **三证**：场景证据、事实证据、反证与边界同时成立；素材没有的数字、人物、亲历不补。
- **五拍**：钩子 → 张力 → 转折 → 兑现 → 行动；每一拍都必须增加新信息。

内置 **14 条写作 Skill**，覆盖结构、开头、文风、画面与质检。Skill 不是展示标签，而是直接进入策划与成稿提示词的可执行约束。

## 质量与 A/B 实测

- 测试日期：2026-12-03
- 选题：**为什么你装了 20 个 AI 工具，工作还是没变快**
- 对照：同一个 Claude Code CLI，单次直出 vs 工作台完整链路
- 盲评：本地 Qwen Code CLI 随机盲评

| 格式 | 工作台公平分 | 本地 Agent | 盲评 工作台 / Agent | 工作台耗时 | Agent 耗时 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 图文文章 | 82（内部 89） | 81 | **8.7 / 8.6** | 151.8s | 28.5s |
| 60 秒脚本 | 74（内部 83） | 70 | **8.8 / 7.6** | 214.4s | 19.9s |

**结论要诚实说清楚：**

- 工作台在两个体裁上都领先，但公平质量分还没有达到 85 分目标，不能宣称“稳定高质量”。
- 优势主要在具体性、信息密度、结构和审稿发现能力。
- 短板是速度、审稿面板 JSON 稳定性，以及脚本仍按段落而不是按镜头修复。
- 下一阶段优先做：面板失败重试、脚本按镜修复、可信度/钩子优先修复，而不是继续堆审稿轮次。

完整方法与复现实验：

- [内容质量标准：一针三证五拍](./docs/CONTENT-QUALITY-SYSTEM.md)
- [内容创作 A/B 实测结果](./docs/CONTENT-AB-RESULTS-2026-12-03.md)
- [内容 Skill 开发方案](./docs/CONTENT-SKILL-DEV-PLAN.md)

复现命令：

```bash
pnpm benchmark:content
```

> 基准脚本会调用本机已登录的 Agent，可能产生费用与较长等待；结果写入 `benchmark-output/`，该目录不提交。

## 快速开始

### 环境

- macOS 13+ / Linux（开发）
- Node.js >= 24
- pnpm 11.28.5（仓库 `packageManager` 已锁定）

### 开发

```bash
pnpm install
pnpm dev          # Hono :7380 + Vite :5173
pnpm dev:desktop  # 另开终端，Electron 加载 Vite
```

打开 `http://localhost:5173`，注册一个本机账号：任意有效邮箱 + 至少 8 位密码。邮箱只作本机账号标识，当前不发送验证码；账号与内容都只保存在本机。

### 验证与构建

```bash
pnpm test         # core / adapters / channels / server
pnpm typecheck    # 全仓类型检查
pnpm build        # Web + Electron 主进程
```

当前验收基线：**59 个单测全部通过**，`typecheck` 与 `build` 通过。

### 桌面版

```bash
pnpm --filter @iw/web build
pnpm --filter @iw/desktop build
pnpm --filter @iw/desktop start
```

打包、签名、公证与更新源配置见 [docs/RELEASE.md](./docs/RELEASE.md)。签名/公证需要 Apple Developer 账号；更新检查入口已接，正式发布前需要替换 `build.publish` 的地址。

## 模型连接

设置 → 模型连接支持两类运行时：

### 1. 本机 Agent / CLI 自动扫描

| 类型 | 支持 |
|---|---|
| 本机网关 | Magpie（读取 `~/.config/magpie/gateway.json`，默认 `127.0.0.1:3425/v1`） |
| CLI | Codex CLI、Claude Code CLI、Qwen Code CLI、Cursor Agent CLI |
| 本地推理 | Ollama、LM Studio、llama.cpp |
| 自定义 | stdin → stdout 的本机命令 |
| 调度器 | Multica 会被识别，但不作为模型直连 |

会如实显示“可用 / 未启动 / 未安装 / 需 Key / 不可直连”，不做虚假“已连接”。

### 2. 远程 API（多套 BYOK）

- 可保存多套配置：名称 + Base URL + 模型 + API Key。
- 支持 OpenAI 兼容端点；火山方舟、DeepSeek、OpenAI 等常见地址会自动补齐版本路径。
- Key 只写本机 `data/secrets.json`（0600 权限），接口只回显掩码。
- 可按「构思 / 大纲」「写稿」「校对」「摘要 / 选题」分别绑定不同运行时或 API 配档。

模型不可用时，系统会降级为本地结构草稿，并在成稿上明确标记 **已降级**，不假装成功。

更多说明：[本机模型与 CLI 接入](./docs/LOCAL-MODEL-PROVIDERS.md)。

## 数据与隐私

- 内容、账号、会话、排期、时间线都在本机 SQLite。
- 密码使用 scrypt 哈希；会话保存在本机。
- API Key 只写本机 600 权限文件，不进入前端、不进入日志。
- 备份、导出都在本机完成，不上传云端。
- 当前版本没有遥测、没有云同步、没有官方托管额度依赖；使用自己的模型账号或本机 CLI。

数据目录：

- Web 开发：`apps/server/data/`
- 桌面版：Electron `userData/data/`

## 架构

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
```

核心纪律：

1. **单一写入口**：所有内容变更走 ops DSL，落时间线，可回退。
2. **模型输出白名单**：未知 op、未知字段、越界值拒绝落库。
3. **事实与表达分离**：策划、事实卡、正文分层；素材没有的东西不补。
4. **只保留更优版本**：审稿与修复后的稿子重新评分，排名不升不替换。
5. **本地优先**：密钥、内容、备份都不出本机。

## 常用命令

| 命令 | 作用 |
|---|---|
| `pnpm dev` | 本地 server + web |
| `pnpm dev:desktop` | Electron 开发模式 |
| `pnpm test` | 全部单测 |
| `pnpm typecheck` | 全仓类型检查 |
| `pnpm build` | Web + Electron 构建 |
| `pnpm benchmark:content` | 内容质量 A/B 基准 |
| `pnpm --filter @iw/desktop dist:mac:unsigned` | 未签名 macOS 包（内部测试） |

## 文档

- [聚焦版范围](./docs/FOCUSED-SCOPE.md) —— 当前版本到底做什么、不做什么
- [内容质量标准](./docs/CONTENT-QUALITY-SYSTEM.md) —— 一针三证五拍、评分维度、工程实现
- [内容 A/B 实测](./docs/CONTENT-AB-RESULTS-2026-12-03.md) —— 方法、结果、限制与下一轮修正
- [内容 Skill 开发方案](./docs/CONTENT-SKILL-DEV-PLAN.md) —— 后续能力吸收与开发计划
- [竞对与商业化拆解](./docs/COMPETITIVE-ANALYSIS.md) —— dsh-media-desk / bozhufarm 的能力边界
- [本机模型与 CLI 接入](./docs/LOCAL-MODEL-PROVIDERS.md)
- [运维手册](./docs/RUNBOOK.md) —— 本地开发、服务器、备份与故障
- [macOS 发布](./docs/RELEASE.md) —— 打包、签名、公证、更新
- [前端原型对齐规约](./docs/FRONTEND-FIDELITY.md) —— UI 第一真源与改造边界
- [长期愿景与完整范围](./docs/自媒体工作台-UI-原型/PLAN.md) —— 14 页原型与后续模块

## 路线图

| 阶段 | 重点 |
|---|---|
| **v0.1.x** | 稳定当前链路；面板 JSON 失败重试；脚本按镜修复；质量分与可信度守门 |
| **v0.2** | 配图/封面生成与图片设置；更细的模型路由；内容版本对比；质量分进入 85+ |
| **v0.3** | 渠道定稿、校验闸、排期与手动发布闭环；导出包 |
| **后续** | 剪辑/分镜、复盘、账号台账、模板库、MCP / 多 harness、Windows、可选云同步 |

## 开源与许可

- 许可：**FSL-1.1-MIT**（[LICENSE](./LICENSE)）。source-available，禁止将本项目用于竞争性商业产品；每个版本发布两年后自动转为 MIT。
- 贡献：见 [CONTRIBUTING.md](./CONTRIBUTING.md)。
- 行为准则：见 [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)。
- 安全策略：见 [SECURITY.md](./SECURITY.md)。
- 变更记录：见 [CHANGELOG.md](./CHANGELOG.md)。

### Clean-room 说明

本项目是独立实现。`dsh-media-desk`（MIT）只作为架构思想与功能规格参考；`moka`、`dbskill` 等只作为产品规格参照。代码、提示词原文、视觉资产不复制。使用 MIT/Apache 依赖不改变本项目自身许可。

如果这个项目对你有用，欢迎 Star、提 Issue 或提交 PR。
