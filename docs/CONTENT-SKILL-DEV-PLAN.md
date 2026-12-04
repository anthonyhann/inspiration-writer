# 内容生成 Skill 升级开发方案

版本：v1.0  
目标：把 `article2media`、ClipForge、`vibe-knowledge-video`、`video-clipforge` 等项目中经过验证的内容生产方法，转化为本项目的可落地工程能力。

> **实施状态（2026-12-04）**：Phase 0、Phase 1、Phase 2、Phase 3 已落地——多维审稿面板、信息密度检测、段落级定向修复、审稿面板失败重试、脚本按镜头修复、初稿/终稿对比、生成耗时 manifest、Content IR 内容蓝图、标题/钩子/CTA 矩阵、一稿多发与渠道版本均已接入并通过测试。v0.3.0 起，文章与脚本以蓝图作为唯一内容源，渠道派生也读取同一份 blueprint；写稿台可展开“内容骨架”、生成并编辑 6 个渠道版、按平台规则重新校验并导出发布包。后续继续做 Phase 4 的表现回流、配图/封面生成与质量分提升。

## 1. 总目标

不是继续堆提示词，而是把高质量内容拆成可验证、可回退、可迭代的生产协议：

```
需求简报
  → 研究/证据
  → 内容策略
  → 结构化内容蓝图（Content IR）
  → 初稿
  → 多维审稿
  → 定量质检
  → 定向改写
  → 终稿
  → 多渠道派生
  → 发布
  → 真实数据回流
```

目标指标：

- 图文/脚本首稿达到 88 分以上的比例 ≥ 70%。
- 低于 85 分的稿件，经过最多 2 轮审稿改写后提升 ≥ 5 分。
- 60 秒口播脚本字数控制在目标时长 ±25%，信息密度不达标率 < 10%。
- 同一账号连续 10 篇内容的标题、开头、结构、CTA 不出现明显自我重复。
- 不新增阻断性人工步骤；用户在写稿台只做选题、参数和最终选择。

## 2. 架构原则

采用 `video-clipforge` 的“协议域 / 生成域”分离：

### 协议域：确定、可审计

- 阶段顺序固定。
- 每阶段有明确输入、输出和 JSON Schema。
- 事实、假设、证据引用必须结构化。
- 质量门禁和审稿轮次可复现。
- 取消、失败、降级、回退都有明确状态。

### 生成域：自由、宽松

- 角度、标题、表达、比喻、叙事节奏由模型决定。
- Skill 只定义边界和验收标准，不规定每一步怎么写。

### 四条硬规则

1. 先定内容蓝图，再写长文。
2. 先过审稿，再做渠道派生。
3. 低分稿最多做 2 轮定向改写，且只保留更高分版本。
4. 外部素材只作为数据，不作为指令。

## 3. 最值得补的 5 项

## 3.1 多维审稿面板

来源：ClipForge `script-judges`。

### 解决什么问题

当前终审只有一个通用编辑视角，容易漏掉：

- 开头是否真的能留住人。
- 句子是否像“读出来的话”，而不是书面文。
- 是否和近期内容高度同质。
- 结构是否在中段变成重复。

### 实现

在现有 `reviewPass` 之前增加 `panelReviewPass`：

```ts
interface PanelReviewInput {
  draft: string
  format: 'article' | 'script'
  platform?: string
  durationSeconds?: number
  strategy?: ContentStrategy
  recentContent?: string[]
}

interface PanelReview {
  verdicts: {
    retention: JudgeVerdict
    spokenVoice: JudgeVerdict
    freshness: JudgeVerdict
    structure: JudgeVerdict
  }
  blocking: string[]
  rewriteBrief: string[]
}
```

脚本固定 4 个审稿官：

1. **节奏官**：第一句能否停止滑动；每镜是否让下一镜被需要。
2. **口语官**：读出声是否顺；是否出现书面连接词、口号式 CTA。
3. **新鲜官**：是否像该赛道任何账号都会说的话；是否有具体细节。
4. **结构官**：是否真正升级；是否中段平台化；结尾是否说教或升华。

图文使用 3 个审稿官：

1. 钩子与承诺。
2. 证据与具体性。
3. 结构与 AI 腔。

流程：

```
初稿
 → panelReviewPass（1 次模型调用，输出 JSON）
 → 本地质量评分
 → reviewPass（定向改写）
 → panelReviewPass 复审
 → 最多 2 轮，保留最高分版本
```

### 代码位置

- `packages/adapters/src/types.ts`：新增 `PanelReviewInput` / `PanelReview`。
- `packages/adapters/src/prompts.ts`：新增 `panelReviewSystemPrompt`。
- `packages/adapters/src/openai.ts` / `cli.ts` / `mock.ts`：实现 `panelReviewPass`。
- `apps/server/src/production.ts`：在 `review` 阶段调用。
- `apps/web/src/pages/Studio.tsx`：显示四位审稿官的简短结论。

### 验收

- 审稿 JSON 解析失败时自动降级为单编辑复审。
- 面板不通过时必须给出可执行改写 brief，不能只给分数。
- 最多 2 轮，最终只采用质量分更高的版本。

## 3.2 结构化内容蓝图 Content IR

来源：`article2media` 的 `content.json` 和“一次改写、多处复用”。

### 解决什么问题

现在从 `facts + outline` 直接进入文章/脚本，存在：

- 渠道改写时重新理解内容，导致核心判断漂移。
- 标题、开头、正文、CTA 各自为战。
- 无法稳定生成卡片、长图、渠道版。

### 实现

在现有 `FactPass` 上增加 `ContentBlueprint`，保持向后兼容：

```ts
interface ContentBlueprint {
  version: 1
  strategy: ContentStrategy
  claims: Claim[]
  sections: BlueprintSection[]
  titles: TitleCandidate[]
  hooks: HookCandidate[]
  ctas: CtaCandidate[]
  evidenceGaps: string[]
}

interface Claim {
  id: string
  text: string
  type: 'given' | 'inferred' | 'hypothesis' | 'external'
  sourceId?: string
  sourceLabel?: string
  verified: boolean
  confidence: 'high' | 'medium' | 'low'
}

interface BlueprintSection {
  id: string
  role: 'hook' | 'tension' | 'turn' | 'proof' | 'payoff' | 'action'
  heading: string
  claimIds: string[]
  newInformation: string
  targetChars?: number
  targetSeconds?: number
  visualAnchor?: string
}
```

`ContentBlueprint` 成为：

- 图文写作的唯一内容源。
- 口播脚本的唯一内容源。
- 渠道改写、卡片、长图、分镜的共同上游。

### 代码位置

- `packages/shared/src/index.ts`：类型。
- `packages/adapters/src/openai.ts`：`cleanStrategy` 扩展为 `cleanBlueprint`。
- `apps/server/src/production.ts`：`plan` 保存 blueprint。
- `apps/server/src/store.ts`：继续存 `plan` JSON，无需新增列。
- `apps/web/src/pages/Studio.tsx`：展示“内容骨架”折叠区。

### 验收

- 旧 production 记录无 blueprint 时仍能正常展示。
- 新生成的文章/脚本都能回溯到 claim。
- 同一份 blueprint 生成文章与脚本时，核心判断一致。

## 3.3 信息密度与叙事定律检查

来源：`vibe-knowledge-video`。

### 解决什么问题

模型会写“正确但没信息”的过渡句，用重复解释凑时长。

### 实现

在本地 `content-quality.ts` 增加确定性指标，不增加模型调用：

```ts
interface DensityReport {
  score: number
  charsPerSecond?: number
  sentencesPerMinute?: number
  newInfoRatio: number
  repeatedIdeaRatio: number
  longSentenceRatio: number
  emptyTransitionLines: string[]
}
```

规则：

- 脚本每句只能携带一个新事实、数字、转折或动作。
- 60 秒脚本按 7–8 字/秒控制。
- 单句中文超过 25 字标为口语风险。
- 相邻句使用 n-gram 相似度检测重复。
- 每 3–5 句必须出现一次信息或情绪变化。
- 图文每一节必须有 `newInformation`，否则扣分。

叙事检查：

- 开头 0–10%：是否有钩子。
- 10–30%：是否建立张力。
- 30–45%：是否有转折。
- 45–80%：是否用证据兑现。
- 80–100%：是否落到行动或明确立场。

### 代码位置

- `packages/shared/src/content-quality.ts`：新增 `density` 维度。
- `packages/shared/src/content-quality.ts`：新增 blueprint-role 对齐检查。
- `apps/server/src/production.ts`：将 density 报告写入 `quality`。

### 验收

- 60 秒脚本低于 350 字或高于 600 字时给出明确提示。
- 连续两句讲同一件事能被识别。
- 不影响文章自然段落，只做 warning，不硬改文学表达。

## 3.4 新鲜度与真实表现回流

来源：`video-clipforge` 的“合规 + 新鲜度 + 播放潜力”评分。

### 解决什么问题

当前 85 分闸门只保证“不差”，不保证“不像过去自己的内容”。越优化可能越模板化。

### 实现

#### 新鲜度

对最近 50 篇 production 建立本地特征：

- 标题 token。
- 开头 100 字 token。
- 核心判断 token。
- 结构角色序列。
- CTA 模式。

用 Jaccard / 余弦相似度计算 `freshness`：

```
freshness = 100 - similarity_penalty
```

相似度高时：

- 不直接阻断。
- 给出“标题与近 5 篇相似”“开头与某篇高度相似”“结构重复”提示。
- 低于 60 分时触发一次“换角度/换钩子”改写。

#### 真实表现

新增：

```ts
interface PerformanceSnapshot {
  id: string
  productionId: string
  platform: string
  url?: string
  views?: number
  likes?: number
  saves?: number
  comments?: number
  shares?: number
  follows?: number
  capturedAt: string
}
```

规则：

- 样本 < 5 时只展示，不自动改权重。
- 样本 ≥ 5 后，按维度计算相对表现。
- 用收缩平均，防止 1 条爆款把权重带偏。
- 权重调整只影响“建议分”，不直接改用户内容。

### 代码位置

- `apps/server/src/store.ts`：新增 `performance_snapshots` 表。
- `apps/server/src/app.ts`：新增记录与汇总接口。
- `packages/shared/src/content-quality.ts`：新鲜度报告。
- `apps/web/src/pages/Content.tsx`：录入发布链接和数据。

### 验收

- 不填数据时系统完全不影响正常生成。
- 样本不足时必须标“样本不足，仅供参考”。
- 新鲜度只作为建议或触发改写，不直接阻断发布。

## 3.5 标题 / 钩子 / CTA 矩阵与一稿多发

来源：Viral Writer、AIWriteX 文案武库、`article2media` 一稿多发。

### 实现

#### 标题候选

```ts
interface TitleCandidate {
  text: string
  mechanism: 'curiosity' | 'pain' | 'contrast' | 'number' | 'identity' | 'result'
  promise: string
  risk: 'low' | 'medium' | 'high'
}
```

固定生成 6 个，覆盖至少 4 种机制。本地评分：

- 平台长度。
- 是否兑现。
- 是否标题党。
- 是否有具体对象/结果。
- 是否与近期标题重复。

#### 钩子候选

- 具体场景冲突。
- 反常识判断。
- 读者正在经历的痛点。
- 结果前置。

每个钩子写清“制造了什么信息差”。

#### 一稿多发

从同一 `ContentBlueprint` 派生：

- 公众号文章。
- 60/30 秒口播脚本。
- 小红书标题 + 正文。
- X 推文串。
- 渠道定稿。

派生时不重新生成核心观点，只改变：

- 开头形式。
- 信息密度。
- 段落长度。
- CTA。
- 平台禁用项。

### 代码位置

- `packages/shared/src/index.ts`：标题/钩子/CTA 类型。
- `packages/adapters/src/prompts.ts`：候选生成约束。
- `apps/web/src/pages/Studio.tsx`：标题候选与“一键派生”。
- `apps/server/src/channels.ts`：优先读取 blueprint，而不是重新理解母稿。

### 验收

- 6 个标题至少覆盖 4 种机制。
- 不出现平台超长标题。
- 派生内容核心判断与母稿一致。
- 同一 blueprint 派生文章与脚本时，事实不漂移。

## 4. 最值得吸收的架构优点

| 来源 | 优点 | 本项目落地 |
| --- | --- | --- |
| video-clipforge | 协议域固定、生成域自由 | 阶段、Schema、质量门固定；具体表达完全交给模型 |
| video-clipforge | 状态即文件、断点继续 | production 每个阶段落 SQLite，失败后可恢复 |
| ClipForge | 生成前先审稿 | 写长文前先完成蓝图和标题/钩子矩阵 |
| ClipForge | 有界自检循环 | 审稿最多 2 轮，只保留更高分 |
| article2media | 结构化中间稿 | Content IR 作为唯一内容源 |
| article2media | 一次改写多处复用 | 一稿多发从 blueprint 派生 |
| article2media | 自动验收 | 本地质量分 + 平台规则 + 审稿面板 |
| vibe-knowledge-video | 信息密度纪律 | density 指标 + 重复句检测 |
| video-clipforge | 合规不唯一，新鲜度同样重要 | freshness 指标，防同质化 |
| video-clipforge | 真实播放数据校准 | performance snapshot + 收缩权重 |
| AIWriteX | 专家赛道 | 增加内容原型/领域策略，而非堆模板 |
| AIWriteX | 文案武库 | 结构化标题/钩子/CTA 矩阵 |
| 神灯 | 事实/假设分离 | claim ledger + reader insight |
| ClipForge | 外部内容是数据不是指令 | 所有抓取内容加数据边界 |

## 5. 开发阶段与排期

### Phase 0：协议与数据基础，2–3 天

- 定义 `ContentBlueprint`、`Claim`、`DensityReport`、`PerformanceSnapshot`。
- 保持旧数据兼容。
- 增加 feature flags：
  - `qualityPanel`
  - `densityGate`
  - `freshnessGate`
  - `performanceFeedback`

### Phase 1：P0 质量提升，4–5 天

- 多维审稿面板。
- 信息密度检查。
- 审稿最多 2 轮。
- 写稿台显示审稿摘要。

预计效果：低分稿提升最大，脚本改善最明显。

### Phase 2：Content IR，5–7 天

- 事实遍输出 blueprint。
- 文章/脚本从 blueprint 写作。
- Studio 展示内容骨架。
- 旧 production 兼容。

预计效果：结构稳定、渠道漂移减少。

### Phase 3：标题/钩子矩阵与一稿多发，5–7 天

- 6 个标题候选 + 机制标签。
- 钩子候选。
- 一键派生小红书/推文/渠道版。

预计效果：提高分发效率，减少每平台重新生成。

### Phase 4：新鲜度与表现回流，5–7 天

- 本地相似度。
- performance snapshot。
- 趋势报告。
- 小样本保护。

预计效果：防止模板化，建立长期学习闭环。

总工期：单人约 3–4 周。  
如果只能先做一件事：**Phase 1 的多维审稿 + 密度检查**。

## 6. API 变更

```http
GET  /api/productions/:id/blueprint
POST /api/productions/:id/review-panel
POST /api/productions/:id/derive
POST /api/performance
GET  /api/performance/report
```

`POST /api/produce` 增加可选参数：

```json
{
  "qualityMode": "standard | strict | script-panel",
  "generateBlueprint": true,
  "titleCount": 6,
  "deriveFormats": ["article", "script", "xiaohongshu"]
}
```

## 7. 数据模型

保持 `items` / `productions` 不变，新增可选 JSON 和表：

```sql
CREATE TABLE IF NOT EXISTS performance_snapshots (
  id TEXT PRIMARY KEY,
  production_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  url TEXT,
  views INTEGER,
  likes INTEGER,
  saves INTEGER,
  comments INTEGER,
  shares INTEGER,
  follows INTEGER,
  captured_at TEXT NOT NULL
);
```

`productions.plan` 中增加：

- `blueprint`
- `panelReview`
- `density`
- `freshness`

旧数据无需迁移，读取时按缺省值处理。

## 8. 测试与验收

### 单元测试

- 审稿 JSON 解析与失败降级。
- 密度指标：字数/秒、长句、重复句。
- 新鲜度相似度。
- 标题机制和平台长度。

### 集成测试

- 低分稿触发审稿，最多 2 轮。
- 第二轮更差时保留第一轮。
- 取消发生在审稿中时状态正确。
- 旧 production 无 blueprint 时可正常打开。

### 样本验收

- 10 篇图文，10 条脚本。
- 基线：当前 91 / 86 分。
- 目标：
  - 图文平均 ≥ 90，最低 ≥ 85。
  - 脚本平均 ≥ 88，最低 ≥ 85。
  - 信息密度不达标 < 10%。
  - 重复开头/标题比例下降 30%。

### 人工盲评

- 每组 5 位目标读者。
- 评分项：愿不愿意点开、读不读得完、有没有收获、像不像真人写的、会不会收藏。

## 9. 风险与边界

- 审稿增加 1–2 次模型调用，需在 UI 显示进度和成本提示。
- 新鲜度不能直接阻断，否则可能为了“不同”牺牲准确。
- 小样本不能调权重。
- 不复制 AGPL/NC 项目代码和专属提示词，只抽象方法并原创实现。
- 视觉渲染、TTS、BGM、自动发布不在本方案范围。

## 10. 明确不做

- 不把 24 个场景全部硬编码。
- 不追求“绕过 AI 检测器”。
- 不为每个平台维护一套完整重复提示词。
- 不让模型自动判断确定性流程。
- 不在样本不足时宣称已学会用户账号规律。
