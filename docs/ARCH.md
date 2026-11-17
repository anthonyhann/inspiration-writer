# 灵感写手 · 技术文档（ARCH）v1.0

> 开发依据。与 [PRD.md](./PRD.md) 配套：PRD 定「做什么/长什么样」，本文档定「怎么实现、约束在哪」。
> 当前状态：M0 已完成（packages/core ops DSL + 时间线，7/7 测试绿）。

---

## 1. 总架构

```
pnpm monorepo（Node 24 + TS，原生 type-stripping 跑测试）
├─ apps/server        Hono + SQLite：REST API + 成稿流水线 + 渠道定稿流水线 + 发布中心 + 热点聚合 + 绑定层
├─ apps/web           React 18 + Vite + Tailwind：SPA（PRD §4 全部页面）
├─ packages/core      ✅ 已建成：ops DSL + Timeline（纯 TS 无 IO 无依赖）
├─ packages/mcp       MCP server（Streamable HTTP，复用 server 的 service 层）
├─ packages/templates 模板 schema（JSON）+ 渲染器（HTML→screenshot/canvas）
├─ packages/channels  渠道特性卡（内置数据+校验器）：data/channels/*.json + check()
└─ packages/adapters  LLM/harness 六路适配器（见 §5）
```

**运行形态**：单进程 Node 服务（默认 `127.0.0.1:7380`，端口可配），静态托管 web 构建产物；SQLite 单文件（WAL）；资产文件目录 `data/files/`。所有写操作必须经 `packages/core` 的 `Timeline.apply()`（唯一写入口），持久化=timeline log 逐条落库。

**请求流**：
```
浏览器 ──REST(fetch+SSE)──▶ apps/server ──▶ core.Timeline.apply(ops) ──▶ SQLite(timeline/items/…)
agent ──MCP(Streamable HTTP)──▶ packages/mcp ──▶ 同一 service 层 ──▶ 同一 Timeline
```

## 2. 硬约束（影响 UI 设计的）

- 单机单用户：无登录体系，本机令牌放 header（设置页生成/复制）
- 任务在服务端跑（成稿/发布/采数）：页面可关，进度靠 SSE 推送 + 重进页面恢复
- 密钥永不回传前端：绑定配置接口只回显 `sk-…尾4位` + 状态
- 每个生成结果带 `{engine, degraded}` 元数据——UI 必须呈现（PRD §7 来源标签）
- MCP 工具与 REST 共用 service 层，行为完全一致（同 actor 标记：mcp）

## 3. 数据模型（SQLite）

```sql
-- 核心内容域（与 core.State 对齐，Timeline 为唯一写入方）
items(id TEXT PK, kind, title, body, tags JSON, status, platform, scheduled_at, url,
      created_at, updated_at)
productions(item_id PK, status, format, title, cover_text, article, plan JSON,
      engine, degraded, saved_path, saved_hashes JSON, started_at, finished_at)
channel_drafts(id PK, item_id, channel, title, body, cta, status, check_result JSON,
      engine, degraded, edited, saved_path, created_at, updated_at)  -- 渠道版：与母稿同级的可编辑对象
channel_profiles(channel PK, display_name, tone JSON, language, hooks JSON,
      cta_rules JSON, format_rules JSON, redlines JSON, builtin, version)  -- 特性卡（内置+可编辑）
timeline(seq INTEGER PK, id, at, actor, label, ops JSON, receipts JSON,
      state_after_hash)          -- append-only，审计与回放
undo(seq PK, label, before JSON, after JSON)   -- 与 timeline.seq 对应，上限 100

-- 资产域
assets(id PK, item_id, kind(cover|figure|shot|upload), path, prompt, engine, status, error)
accounts(id PK, platform, handle, nickname, avatar, followers, login_state,
      profile_dir, last_check_at, note)
metrics(id PK, item_id, platform, at, views, likes, comments, shares, saves,
      tier TEXT, external_id)    -- tier=读数口径五档，external_id 判导入去重
skills(id PK, name, rule, source, status, created_at)
styles(id PK, name, category, card JSON, reference, source, created_at)
templates(id PK, name, category, platform, schema JSON, thumb, builtin)
hotspots(id PK, source, title, heat, url, fetched_at, keyword)
keywords(id PK, word, enabled)

-- 发布与系统
publish_jobs(id PK, item_id, platform, channel(easel|ego|manual), status,
      approved_at, scheduled_at, attempt, result JSON, link, error, created_at)
providers(id PK, route(workbuddy|doubao|deepseek|codex|hermes|grok|image),
      kind(api|harness), config JSON, state, last_test_at)
bindings(usage PK, chain JSON)   -- 用途→降级链（有序 route 数组）
settings(key PK, value)          -- 导出目录、Easel 地址、ego 路径、令牌等
```

## 4. ops DSL（core 已实现 v0，M1 扩展）

已实现：`add_item / update_item / delete_item / set_status / schedule_item / set_format / add_skill / update_skill / delete_skill / set_style`——全部白名单字段+截断+枚举校验。

M1 扩展（发布中心与账号域）：
```
review_publish {id, pass, note?}          # 审核闸：唯一把发布任务推向 approved 的 op
retry_publish {id, channel?} / fallback_manual {id}
record_login {accountId, state} / refresh_account {accountId}
add_metric {itemId, platform, tier, date, views, …}
adopt_skill {id}                           # 提案→生效
```

渠道定稿域（M2）：
```
gen_channel_drafts {itemId, channels[]}   # 启动渠道版生成（后台任务）
update_channel_draft {id, title?, body?, cta?}   # 人工改渠道版（落时间线）
regen_channel_draft {id} / delete_channel_draft {id}
check_channel_draft {id}                  # 跑校验闸（格式+合规+红线）
```
发布动作本身是 op（actor=publish）：**审核通过、备料开始、就绪、转人工、回写成功**各一条——时间线可完整审计一次发布。发布任务（publish_jobs）挂 channel_draft 而非母稿。

## 5. LLM / Harness 绑定层（六路）⭐

两类形态、统一接口。调用方只看到 `call(usage, {system, user, stream, schema?})`，绑定层查 `bindings[usage]` 的降级链逐路尝试，返回 `{text, route, engine, degraded, notice?}`。

### 5.1 API 网关型（LLM provider）

| route | 协议 | 端点/认证 | 备注 |
|---|---|---|---|
| workbuddy | OpenAI 兼容 | 本机 WorkBuddy 网关 + 登录态凭据 | 非官方接口，上游收紧风险→降级链兜底；积分倍率展示进设置卡 |
| doubao | **Anthropic 兼容** | 火山方舟（Doubao-Seed-Code 系列） | x-ar headers 照 Anthropic 规范 |
| deepseek | OpenAI 兼容 | 官方 API，用户自填 key | |
| image | OpenAI Images 兼容 | `/v1/images/generations` | 429 退避重试（6s/14s×2）；相对 URL 候选拼接 |

适配器实现：`packages/adapters/openai-compat.ts` / `anthropic-compat.ts`（SSE 流式解析→统一 text-delta 事件）。

### 5.2 harness 执行器型（成稿/改稿的「执行引擎」）

| route | 启动方式 | 流式 | 输出 | 认证 |
|---|---|---|---|---|
| codex | `codex exec --json [--output-schema]`（子进程 JSONL） | thread.*/item.* 事件 | 最终消息+结构化 | ChatGPT 登录态 / API key |
| **hermes** | `hermes chat -q`（无头）或 `hermes acp`（ACP stdio JSON-RPC，M2 起） | ACP 消息事件 | 会话文本 | 本地模型/自带 provider |
| **grok** | `grok -p <prompt> --output-format streaming-json`（子进程 JSONL；官方文档明示可集成进其它应用） | 流式 JSON 帧 | 最终结果 | XAI_API_KEY / SuperGrok 登录态 |

统一封装 `HarnessRunner`：
```ts
interface HarnessRunner {
  route: 'codex' | 'hermes' | 'grok'
  run(task: HarnessTask, signal): AsyncIterable<HarnessEvent>
  // task: { system, user, workspace?: string, schema?: JSONSchema }
  // event: { type:'text-delta'|'tool-use'|'done'|'error', … }
  healthcheck(): Promise<{ ok: boolean; detail: string }>
}
```
- 子进程管理：`spawn`+超时+abort；`--output-schema` 约束 JSON（codex/grok 均支持）
- 健康检查进设置页「测试」按钮；CLI 缺失→该路置灰+安装指引链接
- harness 用于**长文成稿与工程式改稿**（它们自带工具循环），短任务（标题/摘要）仍走 API 型（快、便宜）
- 二期通用化：`opencode serve` HTTP API、`kimi web` REST、Claude Agent SDK 同接口接入

### 5.3 渠道定稿流水线

```
输入：母稿(production.article/title) + 渠道特性卡(channel_profiles) + 风格卡 + Skill 规则
  → 绑定层 call('channel_draft', …)：每渠道独立生成（标题/正文/开头/CTA 按特性卡重写）
  → normalize：字段白名单+截断（继承 core 纪律）
  → 渠道校验闸 packages/channels check()：
      格式类（标题字数/开头形态/段落）— 规则代码可判
      合规类（禁外链平台 URL 正则、CTA 规则词表、「AI生成」字样）— 规则代码可判
      语气/表达类 — 不可自动判，标 ⚠ 建议人工复核
  → 渠道版入库，UI 呈现三态清单
```

**特性卡来源与许可边界（重要）**：
- 支持渠道（10，用户 2026-11-17 定案）：小红书 / 抖音 / B站 / 微信视频号 / 微博 / 公众号 / 知乎 / 掘金 / 推特 X / 今日头条；**特性卡缺失的渠道一律回落内置「通用中文社媒」默认卡（generic-zh）**，流程不中断、UI 标注「通用卡生成」
- 内置特性卡 v1 = **用户自有《平台分发特性速查表》（2026-11-11，源自 Easel 画像）的结构化提炼**（覆盖：小红书/抖音/B站/公众号/知乎/X）——自有资产，可内置可商用
- 微信视频号/微博/掘金/今日头条特性卡为初建（速查表未覆盖，按平台公开规则整理，上线按数据校准）
- **dbskill（dontbesilent，All Rights Reserved）内容一律不内置**：其知识包/skill 文本不进产品代码与提示词。产品能力与它的交集（风险检查、说人话、公众号排版）自研实现；dbskill 已装在用户改稿岗环境，后续可作为**外部 skill 可选对接**（运行时调用，不打包不依赖不训练）
- 特性卡可编辑（风格页），编辑走 ops 落时间线

### 5.4 降级链

默认链（设置页可改）：
```
写稿   : workbuddy → deepseek → codex → 结构草稿(本地)
改稿   : workbuddy → deepseek → grok → 本地规则
标题/分镜/摘要 : deepseek → workbuddy
成稿(harness优先) : codex → hermes → grok → 写稿链
生图   : image → 纯文字封面(本地)
```
每次调用结果带 route 与 degraded 标记落库（productions.engine / receipts）。

## 6. REST API（apps/server）

```
GET  /api/state                 快照（items+skills+styles+…）
GET  /api/timeline?after=seq    时间线增量（SSE: /api/events 全局事件流）
POST /api/ops                   {label, ops, undoable} → receipts/errors
POST /api/undo
POST /api/chat                  {message, itemId?} → 绑定层跑对话改稿（流式 SSE）
POST /api/produce               {itemId, withImages} → 启动成稿任务
GET  /api/produce/:id           任务进度（含每图状态）
POST /api/produce/:id/cancel | /regen
POST /api/produce/:id/save      出包（sha256 清单；返回路径）
GET/POST /api/bindings | /api/providers/:route/test
GET  /api/hotspots | POST /api/hotspots/to-idea
GET  /api/accounts/:id/metrics  读数（含 tier 口径标注）
POST /api/publish/:jobId/review | /retry | /fallback
GET  /api/publish/:jobId        ego 备料进度
POST /api/upload                图片/视频（MIME 白名单，≤250MB）
```
安全基线（继承已验证模式自研实现）：每请求校验本机令牌；写操作拒跨站（`sec-fetch-site`）；JSON ≤4MB；外链抓取 DNS 解析拒内网（SSRF）；文件名白名单正则。

## 7. MCP server（packages/mcp）

Streamable HTTP，单端点 `/mcp`（Bearer=本机令牌）。工具=ops 的薄封装+读接口：

| 工具 | 说明 |
|---|---|
| `iw_list_items(filter?)` | 灵感/内容列表 |
| `iw_add_item(kind,title,body,tags)` | 记灵感 |
| `iw_produce(itemId, withImages?)` | 一键成稿（后台任务，返回 jobId+进度查询工具） |
| `iw_revise(itemId, instructions)` | 对话改稿（走 chat 绑定链） |
| `iw_schedule(itemId, at, platform)` | 排期 |
| `iw_read_state / iw_read_timeline` | 读状态与时间线 |
| `iw_skills_add / iw_skills_list` | 规则沉淀 |

agent 侧配置落点（六家官方文档已核实）：DSH `cordis.patch.yml`；Claude Code `claude mcp add --transport http`；Codex `~/.codex/config.toml [mcp_servers.iw]`；opencode `opencode mcp add --url`；Kimi `~/.kimi-code/mcp.json`；MiniMax `~/.minimax/mcp.json`；Hermes `config.yaml mcp_servers`；Grok Build `~/.grok/config.toml`。

## 8. 发布中心实现

**状态机**（publish_jobs.status）：`pending_review → approved → preparing(仅 ego) → ready(仅 ego) → publishing → published | failed → manual`。

**Easel 通道**：POST Easel REST（默认 `http://127.0.0.1:7860`，launchd 常驻）；发布前逐篇置「人工审核发布」位。Easel 不可达→自动转 manual 通道+出包。

**ego-lite 半自动通道**（合规敏感平台）：
```
review_publish(op) → approved
  → spawn ego-browser（独立 profile: data/browser-profiles/<platform>/）
  → computer-use 驱动：打开发布页 → 填标题/正文 → 传图 → 等待
  → 状态 ready + UI「已就绪，请在浏览器中确认发布」
  → 用户在 ego 窗口本人点平台发布按钮（服务端不点）
  → 检测发布成功（页面状态轮询）→ published；验证码/风控/登录失效 → manual + 出包指引
```
- 拟人节奏：操作间随机延迟（1.5–4s），滚动/输入分步
- 全过程 op 留痕（actor=publish）；**服务端永不触发「提交」动作**（红线）
- 灰度评估：记录每次备料耗时/失败类型，两周数据供升级决策

**人工出包通道**：`~/Documents/灵感写手/<标题>/`——稿件.md（配图按锚点插回）+ 分镜表 + 图 + `SHA256SUMS.txt`；外改冲突自动备份（对比上次保存指纹）。

**读数回采**：发布后 24h/72h/7d 定时任务；**多节点先查后采**（查最近记录，避免重复采集判假增长）；每条 metric 带 tier 口径；读不到写 unavailable，**绝不写 0**。

## 9. 时间线与回退（core M1 迭代）

- 现 M0：整态快照 undo（之后有覆盖改动则拒绝）
- M1：**逐字段三方合并**（before/after/current）：撤销「改标题」不抹掉之后生成的成稿——按 id 逐行、按字段递归回退；数组按 id 匹配恢复删除行到原位
- 时间线 UI 的 diff 摘要：op 级生成（`旧文→新文` 短截取），落 `receipts`

## 10. 测试策略

- `packages/core`：单测 100%（ops 白名单/截断/枚举、时间线、三方合并——最高优先级，护城河）
- `packages/adapters`：各家协议形状用录制的 fixture mock（不花额度）；429 退避、相对 URL、SSE 解析
- server：集成测试（临时 SQLite + mock 绑定层）覆盖 API 表层鉴权/SSRF/大小限
- harness runner：用假 CLI 脚本（`test/fake-hermes` 等）验证 JSONL 解析与超时
- 发布状态机：全路径单测（含 ego 备料失败转人工）

## 11. 里程碑（更新）

| 阶段 | 内容 | 时长 |
|---|---|---|
| M0 ✅ | 仓库+core 内核 | 已完成 |
| M1 | server+web 骨架、成稿文字闭环、时间线三方合并+diff UI、发布中心骨架（状态机+人工出包） | 3 周 |
| M2 | ego-lite 半自动通道、Easel 通道、生图、模板 30 款 | 2-3 周 |
| M3 | 排期/复盘/账号/Skill 导出、MCP server、**harness 三执行器（codex/hermes/grok）** | 2-3 周 |
| M4 | 热点雷达、打磨、FSL 开源发布 | 2 周 |

harness 执行器（codex/hermes/grok）排 M3：先以 API 型四路跑通产品闭环，harness 型做「成稿引擎升级」。若 UI 设计先行完成，M1 可与 UI 产出并行。

## 12. 风险登记

| 风险 | 对策 |
|---|---|
| WorkBuddy 非官方接口收紧 | 降级链（deepseek/codex 兜底）；设置页展示积分倍率 |
| 各 harness CLI 输出格式漂移 | adapters 层 fixture 录制+版本 pin；健康检查 |
| ego-lite 风控（300012 前科） | 半自动灰度；即停转人工；两周数据决策 |
| codex/grok 需要 OpenAI Responses/自有登录态 | 健康检查置灰+指引；不作为默认链头 |
| MCP Apps UI 碎片化 | 不依赖：UI 只面向浏览器，agent 得纯文本结果 |
