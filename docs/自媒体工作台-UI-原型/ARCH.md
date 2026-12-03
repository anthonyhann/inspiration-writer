# 灵感写手 · 技术文档（ARCH）v1.2（与 v2 原型对齐）

> **2026-11-20 首期实现口径**：W1-W12 采用 Electron + React 19 + Hono + Node 24 `node:sqlite`；首发 6 渠道、手机号登录、手动出包，不做云同步/自动发布/剪辑。执行口径见 [../DELIVERY-12W.md](../DELIVERY-12W.md)；本文保留完整架构愿景。
>
> 开发依据。与 [PRD.md](./PRD.md) 配套：PRD 定「做什么/长什么样」，本文档定「怎么实现、约束在哪」。
> 当前状态：M0 已完成（packages/core ops DSL + 时间线，7/7 测试绿）。
> 当前交互原型：[v2/index.html](./v2/index.html)（**14 页，见 §2.2 路由映射**；`assets/references/` 为 open design 参考图）；**设计规范真源**：`../灵感写手项目设计体系/`（DESIGN.md / COMPONENTS.md / IMPLEMENTATION.md / colors_and_type.css 设计令牌 / components.css 组件样式 / theme.json）——前端实现直接接入该体系（令牌分层与主题启动见 IMPLEMENTATION.md），不再自定样式。
> v1.2 变更（吸收原型 v2.1）：**新增剪辑（edit）页**的工程实现设计（§5.8：三轨时间线+AI 导演+MP4 导出）；路由映射 14 页；数据模型/ops/API 补剪辑域；里程碑 M3 并入剪辑页。
> v1.1 变更：鉴权模型改本机账号+会话（含 API）、新增 §2.2 原型页面↔路由映射、数据模型补本机账号表、发布中心 ego 术语对齐。

---

## 1. 总架构

```
pnpm monorepo（Node 24 + TS，原生 type-stripping 跑测试）
├─ apps/server        Hono + SQLite：REST API + 成稿流水线（两遍式）+ 渠道定稿 + 二创流水线
│                      + 采集引擎（赛道/作者源适配器）+ 音视频转写编排 + 发布中心 + 绑定层
├─ apps/web           React 18 + Vite + Tailwind：SPA（PRD §4 全部页面）
│                      + ffmpeg.wasm（前端抽流）+ contenteditable 所见即所得
├─ packages/core      ✅ 已建成：ops DSL + Timeline（纯 TS 无 IO 无依赖）
├─ packages/mcp       MCP server（Streamable HTTP，复用 server 的 service 层）
├─ packages/templates 模板系统：29 风格 token × 8 配色 token + 版式槽位 schema + 渲染器
│                      （HTML 渲染→html-to-image 导出 2x/4x，分页卡片）
├─ packages/channels  渠道特性卡（内置数据+校验器）：data/channels/*.json + check()
├─ packages/adapters  LLM/harness 适配器：API 型四路 + harness 型三路 + 端侧 1.5B 润色路由
└─ packages/collector 采集源适配器（赛道爆文/头条作者）：限速、风控刹车、去重、配图下载
```

**运行形态**：单进程 Node 服务（默认 `127.0.0.1:7380`，端口可配），静态托管 web 构建产物；SQLite 单文件（WAL）；资产文件目录 `data/files/`。所有写操作必须经 `packages/core` 的 `Timeline.apply()`（唯一写入口），持久化=timeline log 逐条落库。

**请求流**：
```
浏览器 ──REST(fetch+SSE)──▶ apps/server ──▶ core.Timeline.apply(ops) ──▶ SQLite(timeline/items/…)
agent ──MCP(Streamable HTTP)──▶ packages/mcp ──▶ 同一 service 层 ──▶ 同一 Timeline
```

## 2. 硬约束（影响 UI 设计与实现的）

- 单机本地账号：登录页（登录/注册/找回密码三模式）+ 本机会话；账号邮箱 + 密码，密码用 scrypt 哈希；**MCP 通道仍用本机令牌放 header**（设置页生成/复制），与浏览器会话并存
- 任务在服务端跑（成稿/发布/采数）：页面可关，进度靠 SSE 推送 + 重进页面恢复
- 密钥永不回传前端：绑定配置接口只回显 `sk-…尾4位` + 状态
- 每个生成结果带 `{engine, degraded}` 元数据——UI 必须呈现（PRD §7 来源标签）
- MCP 工具与 REST 共用 service 层，行为完全一致（同 actor 标记：mcp）

### 2.1 鉴权与会话（对齐原型 auth.js 语义）

- 浏览器：登录成功 → 服务端下发会话（HttpOnly cookie `iw_session`）；前端守卫逻辑照抄原型 `v2/assets/auth.js`（未登录访问业务页 → 跳 `login.html?next=…`）
- 密码：本机 scrypt 哈希落 `local_accounts` 表，绝不明文；邮箱验证码由云端 DirectMail 边缘服务发送并签名短时凭证，本地只保存验证结果，不保存验证码
- MCP：独立长令牌（不依赖浏览器会话），设置页可重置

### 2.2 原型页面 ↔ Web 路由映射（14 页）

| 原型 v2 | 路由 | 说明 |
|---|---|---|
| login.html | `/login` | 登录/创建本机账号/重置密码 |
| index.html | `/`（灵感） | 输入台/墙/收集箱/节奏/继续/助手面板 |
| content.html | `/content` | 作品看板/表格 |
| studio.html | `/studio/:itemId` | 写稿台（五步流程主战场） |
| edit.html | `/edit/:itemId` | 剪辑（AI 导演 + 三轨时间线 + MP4 导出） |
| templates.html | `/templates` | 模版库 46 套三型 |
| style.html | `/style` | 风格卡 + 渠道特性卡 |
| schedule.html | `/schedule` | 月历/事件抽屉/待发 |
| publish.html | `/publish` | 四列看板/审核抽屉 |
| review.html | `/review` | 复盘 |
| collect.html | `/collect` | 选题（功能名：选题采集） |
| accounts.html | `/accounts` | 账号台账 |
| skills.html | `/skills` | Skill 能力 |
| settings.html | `/settings` | 本机账号/模型连接/用途绑定/生图/发布/数据 |

导航/顶栏数据结构以 `v2/assets/app.js` 的 `NAV`/`TOPBAR` 为准（含图标 path）；图标集 42 枚已在设计体系登记。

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
hotspots(id PK, source, track, title, heat, url, cover_path, body, author,
      metrics JSON, metrics_tier, fetched_at, dedup_key, keyword,
      risk_paused)                 -- 采集结果统一表（赛道爆文+作者文章）；dedup_key=标题归一哈希
collect_jobs(id PK, kind(track|author), params JSON, status, done/total, per_source JSON, created_at)
fact_cards(id PK, source_item_id, facts JSON, structure JSON, created_at)  -- 二创事实卡
media_jobs(id PK, item_id, kind(video|audio), asset_path, transcript, segments JSON,
      style, status, stage, error, created_at)                            -- 音视频转写
edit_projects(id PK, item_id, timeline JSON, exported_path, export_meta JSON,
      status, created_at, updated_at)   -- 剪辑工程：timeline={tracks:[{kind:video|text|audio,
      clips:[{id, asset?, shot?, text?, start_ms, dur_ms, fx}]}]}，导演指令改此 JSON（走 ops 可撤回）
templates(id PK, style_key, palette_key, kind(shot|layout|cover), slots JSON, builtin, version)
      -- 46 套三型：shot=视频镜头结构 8 / layout=图片版式 7 / cover=封面配图
      -- 29 风格 × 8 配色；style_key∈{杂志,便签,极简线,手账,撞色块,暗夜,报纸,胶片,标签,
      --  奶油,复古,森系,ins,日系,韩系,极简,波普,文艺,轻奢,商务,科技,教育,医疗,财经,法律,美食,旅游,时尚,母婴}
      -- palette_key∈{珊瑚,抹茶,水墨,琥珀,梅子,青石,铁锈,松针}
keywords(id PK, word, enabled)

-- 发布与系统
publish_jobs(id PK, item_id, platform, channel(easel|ego|manual), status,
      approved_at, scheduled_at, attempt, result JSON, link, error, created_at)
providers(id PK, route(workbuddy|doubao|deepseek|codex|hermes|grok|image),
      kind(api|harness), config JSON, state, last_test_at)
bindings(usage PK, chain JSON)   -- 用途→降级链（有序 route 数组）
local_accounts(email PK, password_hash, created_at, updated_at)  -- 本机邮箱账号；scrypt 哈希（MCP 令牌另存 settings）
settings(key PK, value)          -- 导出目录、Easel 地址、ego 路径、令牌、封面下载默认开关等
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

采集与二创域（M2）：
```
run_collect {kind: track|author, params}  # 启动采集任务（后台）
to_idea {hotspotIds[]}                    # 选中条目转灵感卡（带来源）
to_recreate {hotspotId, channel?}         # 送去二创：拆事实卡→生成新稿
export_selection {hotspotIds[], format: csv|json|markdown}
polish_local {draftId}                    # 端侧 1.5B 润色（可回退，落时间线）
transcribe_media {itemId, style, prompt?} # 音视频转文档任务

剪辑域（M3）：
import_script_to_edit {itemId}            # 写稿台分镜 → 剪辑时间线（一键铺轨）
director_edit {itemId, instruction}       # AI 导演指令 → 时间线 ops（改镜/改字幕/调时长/动效；每步可撤回）
update_clip {itemId, clipId, text?|fx?|dur_ms?|start_ms?}  # 人工改片段（拖动/点选动效，落时间线）
export_video {itemId, size, withCover}    # MP4 导出（含封面），产物挂排期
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
| image-edit | OpenAI Images 兼容 | `/v1/images/edits`（图生图） | 参考图风格化：给参考图→同风格新设计 |
| agnes | Agnes 免费生图预设 | 官方端点 | 免费通道；限额/降级到 image |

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

### 5.4 爆款二创流水线（M2）

```
爆文(采集入库) → 事实卡拆解（LLM：facts/structure 结构化，原文表达不进 fact_cards）
  → 新稿生成：提示词只含 事实卡 + 风格卡 + 渠道特性卡 —— 原文全文不进提示词（机制性防句式残留）
  → 残留检测：新稿 vs 原文 4-gram 重叠率（本地计算，零成本）；>5% 标红提示（不拦截）
  → 端侧润色（可选，见 5.5）→ 两遍式后续流程照常（渠道定稿/发布）
```
- 事实卡是独立资产（fact_cards 表）：同一条爆文可多次二创、可人工增删事实
- 降级链挂「改稿」用途；拆解失败→如实报错，不降级成复制原文（**绝不 fallback 到抄原文**）

### 5.5 端侧 1.5B 润色路由（M2）

- 形态：**本机推理服务**（优先 Ollama，兼容 llama.cpp server；模型如 Qwen 系列 1.5B 级）
- 适配器：`packages/adapters/local-llm.ts`（OpenAI 兼容 localhost 端点，标记 route=local）
- 用途限定：**只绑定「润色」用途**（降机械化表达），不进写稿链（质量不够）
- 设置页：端点地址 + 模型名 + 健康检查（未跑起→开关置灰+启动指引）；润色前后对照展示，可回退（落时间线）
- 成本语义：零云端额度；执行照常带 engine=local-xxx 标签（诚实呈现）

### 5.6 降级链

默认链（设置页可改）：
```
写稿   : workbuddy → deepseek → codex → 结构草稿(本地)
改稿   : workbuddy → deepseek → grok → 本地规则
标题/分镜/摘要 : deepseek → workbuddy
成稿(harness优先) : codex → hermes → grok → 写稿链
生图   : image → 纯文字封面(本地)
```
每次调用结果带 route 与 degraded 标记落库（productions.engine / receipts）。

### 5.7 剪辑页（edit，M3）

**核心机制：导演指令 = 时间线 ops（复用工程式改稿内核）**
```
写稿台分镜(production.shots) → import_script_to_edit：每镜一 clip（画面引用分镜图/生成视频片段，
  字幕轨=口播 voice，音频轨=旁白/BGM 位）
AI 导演：指令（「第2镜推近」「第3镜换开场」「字幕跟镜头」）→ LLM 结构化为时间线 ops
  → edit_projects.timeline JSON 就地修改（走 Timeline.apply，actor=director，每步可撤回/重做）
人工：拖动片段改时长/点选加动效/字幕编辑 → update_clip ops（actor=ui）
预览：前端按 timeline JSON 渲染（ffmpeg.wasm 拉片段帧 + 字幕叠加），试听 3 秒
导出：服务端 ffmpeg 合成 MP4（1080p 等尺寸，见 export_meta）+ 封面帧导出 → 产物挂排期
```
- 动效两层：clip.fx（transform/滤镜，导出时 ffmpeg filter）+ 代码动画（Canvas 渲染帧序列，会新增一镜）
- 素材库=本地图库（采集下载+上传）+ 分镜生成图；拖入走 update_clip
- 降级链：导演 LLM 不可用→时间线只接受人工操作（照常可用）；导出 ffmpeg 不可用→提示装本地 ffmpeg 并保留工程
- 撤销语义与写稿台一致（三方合并：撤销导演改镜不抹掉之后的人工调时长）

### 5.8 模板系统与音视频管线（M3）

**模板系统（packages/templates）**
- 数据：`styles/29 种风格 token`（版式/字体/装饰/留白特征）+ `palettes/8 套配色 token`（前景/背景/强调/分隔），组合 232 种；分页卡片槽位（封面卡/内容卡/结尾卡）
- 渲染：React 组件树（槽位 schema 驱动）→ DOM；导出 html-to-image（2x/4x）；段落与卡片拖拽排序（dnd）
- 编辑：渲染结果 contenteditable，改动映射回条目字段（走 ops 落时间线）
- 许可边界：**moka 无 LICENSE（ARR），仅作功能规格参照**，模板 CSS/视觉全部自研

**音视频转文档（apps/web + server）**
```
上传(≤250MB) → 前端 ffmpeg.wasm 抽音频(降采样 16k) → ASR（云端 ASR API 或本地 whisper.cpp，设置可选）
  → 字幕段落(segments) → LLM 整理成目标风格(自定义 prompt) → 文档条目落写稿台
  → 智能截图：按字幕时间戳前端 ffmpeg.wasm 截帧，插到正文对应位置（无需视觉模型）
  → 字幕导出(SRT)；转写文本挂条目，对话可二次问答
```
- 参考实现：AI-Media2Doc（MIT，github.com/hanshuaikang/AI-Media2Doc）管线思路可合法借鉴（ffmpeg.wasm 前端化、字幕驱动截图），代码自写
- ASR 降级：云端 ASR 不可用→提示切本地 whisper（未装则置灰）

## 6. REST API（apps/server）

```
POST /api/auth/login|register|reset    本机账号会话（HttpOnly cookie iw_session；守卫行为对齐 v2/assets/auth.js）
POST /api/auth/logout                  退出会话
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
GET  /api/hotspots?track=&author=&sort=&page=   采集结果分页/排序（含 metrics_tier 口径标注）
POST /api/collect/run | /api/collect/export     启动采集（后台）| 批量导出 csv/json/markdown
POST /api/hotspots/to-idea | /to-recreate       送创作 | 送二创（事实卡→新稿，SSE 进度）
POST /api/media/transcribe                      音视频转文档（前端 ffmpeg.wasm 抽流→ASR→LLM 风格化）
GET  /api/media/:id | /api/media/:id/subtitle   转写状态 | 字幕导出
POST /api/polish/:draftId                       端侧润色（前后对照+回退）
POST /api/edit/:itemId/import-script           写稿台分镜导入剪辑
POST /api/edit/:itemId/director                AI 导演指令（SSE 流式；指令→时间线 ops，可撤回）
GET  /api/edit/:itemId | POST /api/edit/:itemId/export  剪辑工程与导出（MP4+封面，服务端 ffmpeg）
GET  /api/accounts/:id/metrics                  读数（含 tier 口径标注）
POST /api/publish/:jobId/review | /retry | /fallback
GET  /api/publish/:jobId                        ego 备料进度
POST /api/upload                图片/视频（MIME 白名单，≤250MB）
```

> **选题采集 Lite 已实装（2026-11-24）**：`GET /api/collect/candidates`、`GET /api/collect/logs`、`POST /api/collect/run`、`POST /api/collect/import`、`POST /api/collect/send`（送现有 `add_item` 灵感卡）、`DELETE /api/collect/candidates`。公开源为 HN Algolia / Product Hunt Atom / Dev.to；手动 URL 只抓公开 HTML 元数据并逐步校验 DNS、私网 IP 与重定向。表：`topic_candidates`（`title_key` 唯一）、`collect_runs`、`collect_logs`。导出在 Web 端完成，不含正文。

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
  → computer-use 驱动：打开平台编辑器 → 填标题/正文 → 传图 → **备料完成，浏览器停在预览页**（服务端不碰最后一步）
  → 状态 ready + UI 提示「ego-lite 备料完成 · 浏览器停在预览页 · 你点最后一下」（原型文案口径）
  → 用户在 ego 窗口本人完成最终动作（服务端不点最后一步）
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
| M1 | server+web 骨架、**两遍式**成稿文字闭环（写作参数/SSE 进度/contenteditable）、时间线三方合并+diff UI、发布中心骨架（状态机+人工出包） | 3 周 |
| M2 | **采集引擎**（18 赛道+头条作者，风控刹车/去重/配图下载）、**二创流水线**（事实卡+残留检测）、**端侧润色**、生图（含图生图+Agnes） | 3 周 |
| M3 | **渠道定稿**（十平台特性卡+校验闸）、**模板系统**（46 套三型+分页卡片+2x/4x 导出）、**剪辑页**（三轨时间线+AI 导演+MP4 导出）、ego-lite 半自动+Easel 发布通道、**音视频转文档**（ffmpeg.wasm+ASR+智能截图） | 3.5 周 |
| M4 | 排期/复盘/账号/Skill 导出、MCP server、harness 三执行器（codex/hermes/grok）、打磨、FSL 开源发布 | 3 周 |

harness 执行器（codex/hermes/grok）排 M3：先以 API 型四路跑通产品闭环，harness 型做「成稿引擎升级」。若 UI 设计先行完成，M1 可与 UI 产出并行。

## 12. 风险登记

| 风险 | 对策 |
|---|---|
| WorkBuddy 非官方接口收紧 | 降级链（deepseek/codex 兜底）；设置页展示积分倍率 |
| 各 harness CLI 输出格式漂移 | adapters 层 fixture 录制+版本 pin；健康检查 |
| ego-lite 风控（300012 前科） | 半自动灰度；即停转人工；两周数据决策 |
| codex/grok 需要 OpenAI Responses/自有登录态 | 健康检查置灰+指引；不作为默认链头 |
| MCP Apps UI 碎片化 | 不依赖：UI 只面向浏览器，agent 得纯文本结果 |
| **moka 无 LICENSE（默认保留所有权利）** | 29 风格/8 配色只作功能规格参照；模板 CSS/视觉**全部自研**，不复制其任何代码与设计文件 |
| 采集合规与风控 | 只采公开页；风控即刹车（源级）；配图下载 SSRF 防护；遵守 robots；不碰登录态内容 |
| 采集接口脆弱（页面改版/反爬） | collector 适配器层隔离+源级状态独立标注；失败不阻塞其他源 |
| 端侧 1.5B 资源占用 | 润色为短任务按需调用；Ollama 缺失时置灰跳过不阻塞 |
