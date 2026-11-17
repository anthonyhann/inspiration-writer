# 灵感写手 · 一期方案 v1.1（定稿）

> 2026-11-17 拍板：项目名**灵感写手（Inspiration Writer）**；许可 **FSL-1.1-MIT**；
> M1 主力 LLM **WorkBuddy / 豆包（火山方舟）/ DeepSeek / Codex** 四路；
> 仓库 `~/www/github/inspiration-writer/`（独立新仓，全部自有代码，clean-room，不复制 dsh-media-desk 任何代码/提示词/资产）。
> 一期只出网页版；桌面版工程化、手机版看后期数据与效果。

## 0. clean-room 纪律

- 只借鉴 dsh-media-desk 的架构思想（单写入口、白名单校验、降级链、安全默认），实现全部自写
- 使用 MIT/Apache npm 库不影响自有与商业化；fork 其仓库才会背上永久署名义务——已放弃
- 内部参考报告不入仓库

## 1. 一期范围

**核心链路**：五步创作流程（说清想法→整理内容→助理动手→一起修改→确认交付），左对话右产出，时间线每步可见可回退。

| 模块 | 一期做法 |
|---|---|
| 灵感墙 | 卡片流（文字/链接/图片/金句）+ 收集箱；无限画布后移二期 |
| 内容 | 成稿工作区：标题/正文/封面/配图/分镜，体裁脚本/文章双轨，diff 视图+逐步回退 |
| 排期 | 日历 + 待发队列 + 发布状态机 |
| 复盘 | 手动录入 + CSV + 账号导入数据；趋势/最佳/建议→Skill 规则（读数口径五档内置） |
| 风格 | 风格卡（预设 + 自提炼） |
| 账号管理 | 各平台账号台账：登录态管理（浏览器独立 profile，参考 Easel `~/.easel-browser-profiles/<平台>Profile` 模式）、采数记录、读数口径 |
| Skill 技能 | 写作规则库（proposed→active→exported）+ 导出为 DSH Skill / MCP prompt |
| 模板库 | 30-50 款程序化模板（封面版式/图文排版/分镜骨架）；模板 = 结构化 schema + 渲染器，为二期上千款打地基 |
| 热点雷达 | 公开热榜/RSS 聚合 + 关键词监控 → 一键转选题 |
| **发布中心（一期核心，融入产品）** | 见 §2 |
| LLM 绑定配置 | 多 provider 注册表 + 逐用途绑定 + 降级链（详见 §3） |

## 2. 发布中心（参考 Easel 升级，一期核心）

### 状态机
`draft → ready(待审) → approved(人工审核通过) → publishing → published / failed → 回读数`
- **人工审核闸**：每篇发布前必须用户点「通过」（发布节奏用户拍板，与现有产线纪律一致）
- 发布结果回写排期；读数定时回采（五档口径，多节点先查后采防假增长）

### 三通道
1. **API 自动通道**：Easel 支持的平台（服务常驻 :7860，launchd）——发布中心调 Easel API 编排；Easel 不支持的平台走各家开放接口
2. **ego-lite computer use 通道**（合规敏感平台，如小红书，**2026-11-17 定案：半自动灰度**）：ego-browser 独立 profile 持登录态，computer use 操控真实浏览器把审核通过的物料备料到发布页（填好全部内容与图）；**发布按钮由用户本人点**（机器不碰发布按钮）；每篇先过人工审核闸；遇验证码/登录失效/风控提示即停转人工出包；灰度两周后视风控情况由用户再拍板是否升全自动
3. **人工出包通道（兜底，永远保留）**：出包（稿件+图+指纹清单 sha256）+ 手发指引（包外）+ 确认回执

### 升级点（相对 Easel）
- 发布中心是产品内建模块（不是外部服务依赖）：状态机、审核闸、账号台账、读数回采一体
- ego-lite 通道把「机器零接触」升级为「机器备料+人工点发布」，保留 90% 自动化效率同时守住发布按钮人工红线
- 物料校验闸内建：不含「AI生成/AI辅助生成」字样；平台 AIGC 声明照常勾选
- 全链路落时间线：发布动作本身也是 op，可审计可回溯

### 风险登记（诚实）
- 小红书 11-02 error_code=300012 风控前科在案；真实浏览器+拟人节奏降低检出概率但不等于零风险——灰度两周的数据是唯一可信依据
- 失败兜底：任何通道异常 → 自动降级到人工出包通道，发布不中断

## 3. LLM 绑定配置（一期四路）

| 通道 | 形态 | 用途 |
|---|---|---|
| WorkBuddy | OpenAI 兼容网关（本机登录态/账号池） | 写稿/改稿主力 |
| 豆包 | 火山方舟 Doubao-Seed-Code（Anthropic 兼容端点） | 写稿/改稿 |
| DeepSeek | OpenAI 兼容官方 API（或经 DSH 配置的 provider） | 写稿/改稿/摘要 |
| Codex | harness 执行器（codex exec --json / app-server），作为「成稿执行引擎」而非纯 LLM | 长文成稿/工程式改稿 |

设计：provider 注册表（协议 adapter：openai-compat / anthropic-compat）+ 逐用途绑定（写稿、改稿、标题、分镜、热点摘要、生图）+ 每路独立降级链（挂了换下一路，回执标明来源）。Codex 通道是「harness 绑定」的第一块，验证后 M3 扩展为通用 harness 执行器（opencode serve / kimi web / Claude Agent SDK）。

## 4. 架构

```
pnpm monorepo
├─ apps/server        Node 24 + TS + Hono：REST API（会话 token）+ 成稿流水线（任务在服务端，
│                      轮询/SSE 进度）+ 发布中心 + 热点聚合 + LLM provider 层
├─ apps/web           React + Vite + Tailwind（PWA-ready 响应式）：五步工作区 + 时间线组件
├─ packages/core      ops DSL + 时间线 + 回退（纯 TS 无 IO 无依赖，100% 单测）✅ M0 已起步
├─ packages/mcp       MCP server（Streamable HTTP）：一份服务全部 agent（六家官方支持已核实）
└─ packages/templates 模板 schema + 渲染器
```

数据：SQLite（WAL）+ files/ 资产目录。时间线 append-only ops log 落库（回放/审计天然支持）。

MCP 端点 agent 侧配置落点（调研已核实）：DSH `cordis.patch.yml`、Claude Code `claude mcp add --transport http`、Codex `~/.codex/config.toml [mcp_servers.*]`、opencode `opencode mcp add --url`、Kimi `~/.kimi-code/mcp.json`、MiniMax `~/.minimax/mcp.json`。

## 5. 里程碑（一人全职）

| 阶段 | 内容 | 时长 | 状态 |
|---|---|---|---|
| M0 | 仓库 + ops DSL/时间线内核（纯 TS+单测） | 1-2 周 | ✅ 已起步（7/7 测试绿） |
| M1 | server+web 骨架；灵感→成稿文字闭环（LLM 绑定四路、降级链、五步工作区、时间线回退）；发布中心骨架（状态机+人工出包通道） | 3 周 | |
| M2 | ego-lite computer use 发布通道（含人工审核闸）+ Easel API 通道 + 生图 + 模板 30 款 | 2-3 周 | |
| M3 | 排期/复盘/账号台账 + Skill 导出 + MCP server + Codex harness 执行器 | 2-3 周 | |
| M4 | 热点雷达 + 打磨 + FSL 开源发布 | 2 周 | |

发布中心提前至 M1 骨架、M2 通道齐备（用户 2026-11-17 定调：发布中心是产品核心功能而非后置模块）。

## 6. 风险与对策

1. ego-lite 自动化发布风控（§2 风险登记）——三通道兜底，任何异常降级人工出包
2. 各 harness 接口漂移——MCP 公共底座先行，专属 adapter 后置
3. 热点数据源合规——只用公开热榜/RSS
4. 模板产能——程序化模板系统 + 二期众包
5. WorkBuddy 非官方接口收紧风险——降级链有 DeepSeek/豆包兜底

## 7. 二期/三期展望（仅记不做）

- 桌面版：Tauri 壳 + 工程化（时间线编辑器高级形态：diff/分支/对比）
- 手机版：PWA 对话式创作（与桌面共用 server）
- 无限画布灵感墙、众包模板市场、通用 harness 执行器矩阵
