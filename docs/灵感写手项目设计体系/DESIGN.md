# 灵感写手 · 编辑部工作台

> Category: Project Design System · Surface: web (desktop-first, 1440px)
> 来源：OpenDesign 项目「自媒体工作台 UI 原型」(`607ac4f4-6251-4211-b4a3-15aa1e5e6358`)
> 一手证据：`v2/assets/app.css`（48KB 令牌与组件）、`v2/assets/app.js`（导航、图标、程序化封面）、`v2/index.html` 等 11 个页面、`PRD.md` / `ARCH.md` / `PLAN.md`、`assets/references/` 29 张参考截图。
> 该体系原生于 **Apple 视觉语言**，但已在真实产品中长成自己的编辑式工作台：纸白、墨黑、单一行动蓝、发丝线、超大刊头、极小等宽注脚。它不是 Apple 官网的复刻，而是一间「安静的个人编辑部」。

---

## 1. Product Context & Visual Theme

### 产品是什么

**灵感写手（Inspiration Writer）** 是给单个自媒体创作者的桌面工作台：灵感墙 → 五步成稿 → 模板与风格 → 渠道定稿 → 排期 → 三通道发布 → 复盘。十平台（小红书 / 抖音 / B站 / 视频号 / 微博 / 公众号 / 知乎 / 掘金 / X / 今日头条）一篇母稿出十份渠道版；数据读不到就写「未归一」，绝不写 0。

它服务于一种具体状态：**一个人、长期写、每天有 6 个灵感和 5 条排期，但不想被工具吼。** 因此界面的情绪不是「高效冲刺」，而是「桌面已经收拾干净，你可以开始写了」。

### 视觉气氛

- **编辑部，不是仪表盘。** 页面先给一句大字（今天有几个灵感、几条排期），再给一条输入框，最后才是卡片墙。数字是主角，控件退后。
- **纸与墨。** 暖白纸面 `#ffffff`、浅灰画布 `#f5f5f7`、墨黑正文 `#1d1d1f`；结构靠 1px 发丝线，不靠阴影堆叠。
- **一处蓝。** `#0071e3` 只负责链接、选中、焦点、进度。主按钮是墨黑，不是蓝色——这是本体系与通用 Apple 页面最明显的分叉。
- **颜色即数据。** 平台色、状态色、时间线作者色都是 5–6px 的小圆点或 10px 的字，不做大面积染色。去掉颜色，文字仍然说清状态。
- **等宽字说机器话。** 计数、日期、引擎名、ID、耗时、`unavailable` 全部走 SF Mono；人话走 SF Pro / 苹方。
- **刊头尺度。** 页面标题 44px、灵感墙刊头 `clamp(30px, 3.2vw, 46px)`、正文 14px、注脚 9–11px。尺度差拉满，中间层很少。
- **深色是重新配色，不是调暗。** 深色下页面底变 `#1d1d1f`、卡片变纯黑、蓝色提亮为 `#2997ff`；每个语义色都有成对值。

### 一句话方向

> **安静的编辑式工作台：纸白画布、墨黑行动、单一蓝色、发丝结构、超大刊头、极小等宽注脚；颜色只用来编码状态与渠道。**

---

## 2. Color

### 2.1 表面与墨色（浅色）

| Token | 值 | 角色 | 证据 |
|---|---|---|---|
| `--iw-bg` | `#ffffff` | 页面、卡片、输入框底 | `app.css` `--bg` |
| `--iw-surface` | `#f5f5f7` | 应用画布、well、分段轨道 | `--surface` |
| `--iw-surface-warm` | `#fbfbfd` | 悬停行、金句卡、安静面板 | `--surface-warm` |
| `--iw-fg` | `#1d1d1f` | 正文、标题、主按钮填充 | `--fg` |
| `--iw-fg-2` | `#424245` | 次级正文 | `--fg-2` |
| `--iw-muted` | `#6e6e73` | 说明、占位；白底 5.07:1 | `--muted` |
| `--iw-meta` | `#6f6f76` | 9–10px 注脚；白底 4.99:1 | 源为 `--meta #86868b`（3.62:1），本包校正 |
| `--iw-border` | `#d2d2d7` | 分区边、非控件边界 | `--border` |
| `--iw-border-soft` | `#e8e8ed` | 卡片边、列表行、卡内细线 | `--border-soft` |
| `--iw-border-control` | `#86868b` | 输入、下拉、开关、次级按钮边界；白底 3.62:1 / 浅灰底 3.33:1 | 本包新增，用于控件非文本对比 |

> **规范化说明**：源文件把 `--meta` 定为 `#86868b`，但它实际很少用于正文（`--ink-4` 映射到 `--muted`）。本包将最小的等宽注脚统一到 `#6f6f76`，保证 4.5:1 以上；`#86868b` 只保留在黑色侧栏上（约 5.0:1）。

### 2.2 行动蓝

| Token | 浅色 | 深色 | 用途 |
|---|---|---|---|
| `--iw-accent` | `#0071e3` | `#2997ff` | 焦点环、选中、进度、开关 |
| `--iw-accent-hover` | `#0077ed` | `#47a8ff` | 链接悬停 |
| `--iw-accent-active` | `#0066cc` | `#47a8ff` | 链接按下；深色 6.66:1 |
| `--iw-link` | `#0066cc` | `#2997ff` | 正文链接；浅灰 `#f5f5f7` 上 5.11:1 / 深色 5.58:1 |
| `--iw-accent-on` | `#ffffff` | `#000000` | 蓝底上的字 |

**硬规则**：蓝色不做大面积背景，不做主按钮填充，不做标题。主按钮 = 墨黑填充 + 纸白字。

### 2.3 状态编码

| 语义 | 基色 | 文字色（浅 / 深） | 表达 |
|---|---|---|---|
| 成功 / 已发 / 已批准 | `#16a34a` | `oklch(.47 .12 152)` / `oklch(.78 .12 152)` | 小圆点 + 文字，淡彩井 11% |
| 注意 / 待审 / 降级 | `#eab308` | `oklch(.5 .11 72)` / `oklch(.84 .1 80)` | 淡彩井 15% |
| 风险 / 失败 / 阻塞 | `#dc2626` | `oklch(.5 .17 27)` / `oklch(.78 .14 27)` | 淡彩井 10% |

徽章公式：`background: color-mix(in oklab, 基色 10–15%, panel)`；文字用成对的 `*-ink`，不用基色本身。

### 2.4 渠道编码（只做 6px 圆点）

| 渠道 | Token | 值 |
|---|---|---|
| 小红书 | `--iw-p-xhs` | `oklch(.6 .17 22)` |
| 抖音 | `--iw-p-douyin` | `oklch(.34 .02 280)` |
| B站 | `--iw-p-bili` | `oklch(.66 .14 240)` |
| 公众号 / 视频号 | `--iw-p-wechat` / `--iw-p-video` | `oklch(.6 .12 158)` |
| 微博 | `--iw-p-weibo` | `oklch(.64 .16 42)` |
| 知乎 | `--iw-p-zhihu` | `oklch(.55 .13 250)` |
| 掘金 | `--iw-p-juejin` | `oklch(.55 .12 268)` |
| X | `--iw-p-x` | `oklch(.36 .02 280)` |
| 今日头条 | `--iw-p-toutiao` | `oklch(.58 .17 26)` |
| 视频号 | `--iw-p-sph` | `oklch(.62 .13 175)` |

**禁止**：用平台色做卡片背景、按钮、标题。平台色只出现在 `.iw-platform::before` 的 6px 点与图表系列里。

### 2.5 时间线作者编码

`ui` 蓝 `oklch(.53 .16 255)` · `chat` 紫 `oklch(.5 .12 305)` · `mcp` 绿 `oklch(.5 .1 155)` · `publish` 橙 `oklch(.6 .13 65)` · `system` 中性灰。时间线的点是审计线索，不是装饰。

### 2.6 侧栏

侧栏在明暗两态都是纯黑 `#000000`：`--iw-rail` / `--iw-rail-line #262629` / `--iw-rail-ink #f5f5f7` / 次级 `#86868b` / 激活白底黑字。它是一条「装订线」，把工作台与页面分开。

### 2.7 深色成对值

| Token | 深色 |
|---|---|
| `--iw-bg` | `#1d1d1f` |
| `--iw-surface` | `#000000` |
| `--iw-surface-warm` | `#26262a` |
| `--iw-fg` | `#f5f5f7` |
| `--iw-fg-2` | `#d2d2d7` |
| `--iw-muted` | `#a1a1a6` |
| `--iw-meta` | `#8e8e93` |
| `--iw-border` | `#3a3a3c` |
| `--iw-border-soft` | `#2c2c2e` |
| `--iw-border-control` | `#6e6e73` |
| `--iw-accent` | `#2997ff` |
| `--iw-accent-active` | `#47a8ff` |

实现位于 `colors_and_type.css` 的 `html[data-theme="dark"]` 与 `[data-theme="dark"]`；每个组件必须逐状态验证，不能只换 `--bg`。

### 2.8 语义令牌角色

原始色板回答「这个值是什么」，角色令牌回答「它在这里做什么」。产品代码优先使用角色；角色在明暗两态自动解析，组件规则不需要复制。

| 角色组 | Token | 用途 |
|---|---|---|
| 表面 | `--iw-role-surface-page` / `--iw-role-surface-panel` / `--iw-role-surface-well` / `--iw-role-surface-quiet` | 页面、卡片、well、安静面板四层表面 |
| 文字 | `--iw-role-text-primary` / `--iw-role-text-secondary` / `--iw-role-text-tertiary` / `--iw-role-text-meta` | 正文、次级、说明、9.5px 注脚 |
| 行动 | `--iw-role-action` / `--iw-role-action-ink` / `--iw-role-signal` | 主按钮填充与字色、信号蓝 |
| 控件 | `--iw-role-control-border` / `--iw-role-focus` / `--iw-role-selection` / `--iw-role-overlay` / `--iw-role-disabled-opacity` | 输入边界、焦点、选区、遮罩、禁用 |
| 状态 | `--iw-role-state-ok` / `warn` / `risk` / `info` + `*-surface` | 徽章文字与淡彩底，成对出现 |

规则：

- 新增组件先用角色；角色表里没有合适项时，先补角色，再在组件里使用，不要在组件里直接写 `#`。
- `variables.css` 把这些角色再映射为 `--color-*` / `--font-*`，供不熟悉 `--iw-*` 的团队使用；它不是第二套值。
- `theme.json` 的 `semanticRoles` 与 `components` 记录同一组角色和控件尺寸，供机器读取。
- 原始渠道色、作者色、状态基色只允许出现在数据点、图表和淡彩公式里。

---

## 3. Typography

### 3.1 字族

| 角色 | Token | 栈 |
|---|---|---|
| 刊头 / 标题 | `--iw-font-title` | `"SF Pro Display", "SF Pro Icons", "Helvetica Neue", Helvetica, "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Noto Sans SC", "Microsoft YaHei", -apple-system, system-ui, sans-serif` |
| 正文 / UI | `--iw-font-ui` | `"SF Pro Text", "SF Pro Icons", "Helvetica Neue", Helvetica, "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Noto Sans SC", "Microsoft YaHei", -apple-system, system-ui, sans-serif` |
| 等宽 / 机器事实 | `--iw-font-mono` | `"SF Mono", ui-monospace, "JetBrains Mono", Menlo, Monaco, Consolas, monospace` |
| 引文 / 封面衬线 | `--iw-font-serif` | `"Songti SC", "Noto Serif SC", "Source Han Serif SC", Georgia, serif` |

**关键**：CJK 必须排在 `sans-serif` 之前。源文件已如此；若自行拼接字族，不要把 `--font-body`（以 `sans-serif` 结尾）直接接 `--font-cjk`，否则中文回退永远不命中。
**字体文件**：源项目未提供 Web 字体文件，全部使用系统栈，保持离线可用。`fonts/README.md` 记录 macOS / Windows / Linux 的回退矩阵、自托管授权边界与排版注意事项；本包不分发字体二进制。

### 3.2 字阶

| Token | 值 | 用途 |
|---|---|---|
| `--iw-text-4xl` | 80px | 营销级刊头（工作台内少用） |
| `--iw-text-3xl` | 56px | 封面 / 大屏标题 |
| `--iw-text-2xl` | 40px | 二级展示 |
| `--iw-text-xl` | 28px | 面板大数字 |
| `--iw-text-lg` | 21px | 引文卡、次级标题 |
| `--iw-text-base` | 17px | 长文阅读 / 编辑器正文 |
| `--iw-text-sm` | 14px | 应用正文 |
| `--iw-text-xs` | 12px | 表格、按钮、说明 |
| `--iw-text-label` | 11.5px | 字段标签、卡脚 |
| `--iw-text-mono` | 11px | 表格数字、ID |
| `--iw-text-micro` | 9.5px | 等宽注脚、计数 |

角色字号（源页面实测）：页面 `h1` 44px / 1.04 / `-0.03em`；灵感 Hero `clamp(30px, 3.2vw, 46px)` / 1.42 / `-0.035em`；墙卡标题 14.5px；引文卡 19px 宋体；统计值 24px / 600。

### 3.3 行高与字距

- 刊头 `1.05`；Hero `1.42`；正文 `1.47–1.5`；长文 `1.8`。
- 展示字距 `-0.03em`；标题 `-0.02em`；卡标题 `-0.01em`。
- 等宽字距 `+0.02em`；全大写 mono 标签 `+0.06em`–`+0.12em`。
- **中文负字距只允许落在纯拉丁大标题或数字上**，中文正文保持 0，避免「挤」。

### 3.4 数字

所有计数、金额、日期、进度用 `font-variant-numeric: tabular-nums`；大数字 `font-weight: 800`（Hero 内 `.num`），普通统计 600。数字与单位之间不断行。

### 3.5 排版交付规则

- **三档字重**：400 读、500 强调、600 宣布；700 只给展示标题，800 只给大数字。不要在同一屏堆四种以上字重。
- **行宽**：正文 `max-width: 65ch`；长文编辑器 65–75 字符；移动端 35–60 字符。
- **对齐**：正文左对齐，不用 `text-align: justify`；数字列右对齐，等宽。
- **中文**：标题行高 ≥1.3，正文 1.7–1.8，tracking 0；中文标题不使用负字距。
- **英文**：展示字可用 `-0.03em`；全大写 mono 标签必须 `0.06em`–`0.1em`。
- **下限**：正文 14px（密集 UI）或 17px（阅读），注脚 9.5px；低于 9.5px 只能用于非关键装饰。
- **断行**：金额、单位、版本号用 `white-space: nowrap`；标题避免最后一行只剩 1–2 个字。

---

## 4. Spacing

### 4.1 基准

4px 基准，密集 UI 允许 2px 微步（6 / 10 / 14px 在源文件中大量出现）：

`2 · 4 · 6 · 8 · 10 · 12 · 14 · 16 · 20 · 24 · 32 · 48 · 64 · 96`

### 4.2 版面节奏（实测）

| 位置 | 值 |
|---|---|
| 顶栏高 | 64px |
| 页面内边距 | `34px 40px 96px`（桌面）/ `28px 28px 80px`（≤1240）/ `22px 18px 72px`（≤980） |
| 内容最大宽 | 1440px |
| Hero 最大宽 | 1080px |
| 输入台最大宽 | 900px |
| 墙卡间距 | 14px |
| 卡片圆角 | 16px（墙卡）/ 18px（面板）/ 20px（输入台） |
| 卡片头 / 身 | `12px 14px` / `14px` |
| 区块标题间距 | 上 26px、下 12px |
| 列表行 | 10px 垂直，1px 分隔线 |
| 表格单元 | `10px 12px` |
| 大区块（营销页） | 100 / 64 / 40px |

### 4.3 圆角

| Token | 值 | 用途 |
|---|---|---|
| `--iw-radius-xs` | 4px | mono 标签、引擎 chip |
| `--iw-radius-sm` | 8px | 输入框、导航项、callout |
| `--iw-radius-md` | 12px | 封面、菜单、well |
| `--iw-radius-card` | 16px | 灵感墙卡 |
| `--iw-radius-lg` | 18px | 面板、弹窗、卡片 |
| `--iw-radius-xl` | 20px | 输入台 |
| `--iw-radius-pill` | 980px | 按钮、chip、徽章、开关 |

### 4.4 层级

`flat`（默认）→ `ring`（1px 描边）→ `card`（0 1px 2px 3%）→ `raised`（0 1px 2px + 0 16px 36px 6%）→ `pop`（0 24px 64px 16%）→ `float`（0 16px 40px 12%）。
**先发丝线，后阴影。** 工作台内的卡片默认只有 `card`；只有浮层、拖拽、抽屉允许 `pop`。

---

## 5. Layout & Composition

### 5.1 应用壳

```
┌ topbar 64px ─ 品牌 · 胶囊导航 · 命令 · 主题 · 头像 ┐
│ page（滚动）                                        │
│   page-head（44px 标题 + lead + 右侧操作）           │
│   section-head（14px 标题 + mono 计数 + 右侧）       │
│   content grid                                      │
└─────────────────────────────────────────────────────┘
```

- 顶栏 `position: sticky; top: 0`，半透明纸面 + `backdrop-filter: saturate(1.45) blur(18px)` + 1px 底线。
- 导航是一枚胶囊轨道（`--iw-surface` 底，3px 内边距），当前项墨黑填充、纸白字；不是下划线 tab。
- 侧栏（rail）存在于源工程但默认 `display: none`；桌面以顶栏为主。需要长导航时可启用 248px 黑色装订线，≤1240px 收成 76px 图标轨。
- 页面滚动发生在 `.page` 内，顶栏固定；页面底部预留 96px，避免最后一张卡贴边。

### 5.2 首页 / 灵感墙

- Hero + 输入台 + 最近封面条 + 类型 chips + 瀑布流墙（3 列）+ 右侧 288px 栏（收集箱、 本周节奏、今天继续）。
- ≤1240px：墙 3 列不变、右栏 264px；≤980px：右栏落到内容下方两列；≤600px：单列。
- 墙卡允许打破统一高度：封面 4:3 / 3:2 / 1:1 / 16:9 / 5:2，金句卡无封面，深色字卡是节奏重音——一屏不超过 2 张深色卡。
- 封面是**程序化 SVG 编辑插画**（mesh / dusk / grid / contour / waves / type / riso），不是摄影。它们只属于内容封面，不属于 UI 装饰。

### 5.3 内容工作区

- 顶部五步 stepper 50px：说清想法 → 整理 → 助理动手 → 一起修改 → 确认交付；当前步墨黑圆点，已完成步淡墨。
- 左编辑区 + 右时间线（diff / 逐步回退）。编辑区用 `contenteditable`，正文 17px / 1.8，行宽 65–75 字符。
- 渠道校验闸固定在右侧或底部：✓ / ⚠ / ✗；✗ 阻塞出包。

### 5.4 数据页

- 统计条 4 列（≤900px 两列），值 24px / 600，脚注 11px。
- 表格：表头 10.5px 等宽灰、行 12.5px、斑马纹不用，悬停 `panel-2`；风险行 4% 红。
- 排期：7 列月历，单元最小高 96px，今天用 2px 墨线而非色块。
- 发布中心：状态机横向五段，当前段墨黑；失败段红色并「转人工」按钮。

### 5.5 响应式断点

`1240px`（侧栏折叠 / 右栏收窄）· `980px`（右栏下落 / 4 列变 2 列 / 页面内边距缩小）· `720px`（全部单列 / 隐藏装饰性 demo chip）· `600px`（墙单列）。点击目标最小 44×44px（视觉 32px 时用透明外扩）。

---

## 6. Components

### 6.1 按钮

| 类型 | 样式 | 用途 |
|---|---|---|
| Primary | 墨黑底、纸白字、pill、高 34 | 每个视口最多 1 个 |
| Secondary | 纸白底、1px 边、墨字 | 次级动作 |
| Ghost | 透明、灰字、悬停 well | 工具条 |
| Danger | 红底白字 | 删除、终止 |
| Link | 蓝字 600、悬停下划线 | 行内跳转 |

尺寸：sm 28 / 默认 34 / lg 40；图标按钮 32 圆形；禁用 45% 透明。**主按钮不是蓝色。**

### 6.2 Chip / Badge / Tag / Platform / Engine

- Chip：27px 高、pill、1px 边；选中墨黑填充。用于类型、筛选、渠道。
- Badge：21px 高、10.5px / 600、前置 5px 点；ok / warn / risk / accent / ink / mono 六态。
- Tag：4px 圆角、9.5px mono、浅边；用于 `MP4` / `URL` / `sha256` 等机器标签。
- Platform：6px 渠道点 + 11px 名称，不出现平台 logo 图片。
- Engine：10px mono、4px 圆角、前置 5px 状态点；降级时整块变琥珀色。

### 6.3 卡片与统计

`.iw-card`：18px 圆角、1px `border-soft`、3% 阴影；头部 12/14、分隔线、右下工具；身体 14。`.iw-stat`：14/16 内边距，标签 11.5px、值 24px / 600、脚注 11px。

### 6.4 表单

输入 32px 高、8px 圆角、1px 边；悬停边变 `ink-4`；聚焦蓝边 + 4px 12% 蓝环。文本域最小 76px，行高 1.6。下拉用 CSS 三角，不用原生箭头。开关 34×20，选中蓝。搜索框 30px，带 13px 放大镜与 `esc` 键提示。分段控件 2px 内衬，选中墨黑。

### 6.5 表格

`width: 100%`、`border-collapse`；表头粘顶、`panel-2` 底、10.5px 灰；行 12.5px；风险行 4% 红；选中行 5% 蓝。数字列右对齐、等宽。

### 6.6 导航与浮层

- 顶栏胶囊导航：32px 高、12.5px、当前项墨黑。
- 账户菜单：218px、14px 圆角、`pop` 阴影、6px 内衬。
- 抽屉：右侧 520px（`min(520px, 94vw)`），头 15/18、脚 12/18，滑入 220ms。
- 模态：480px、18px 圆角、居中，`pop`。
- 命令面板：620px、顶部 11vh、输入 15px、分组 mono 标签、列表 380px 滚动。
- Toast：底部居中、墨黑 pill、纸白字，最多 76vw。

### 6.7 产品专属组件

| 组件 | 规格 | 说明 |
|---|---|---|
| 灵感输入台 | 900px、20px 圆角、聚焦蓝环 | 五个类型 tab + 文本域 + 发送圆钮 + 渠道下拉 |
| 灵感墙卡 | 16px 圆角、14/15 内边距、悬停 -2px | 封面 + kicker + 标题 + 摘要 + mono 脚注 |
| 封面 | 5 种比例、SVG 程序化 | mesh / dusk / grid / contour / waves / type / riso |
| 五步 Stepper | 50px 高、19px 圆点 | 当前步墨黑、完成步淡墨 |
| 时间线 | 8px 作者点 + 3px 光环 | ui / chat / mcp / publish / system |
| 收集箱 | 虚线拖拽区 12px 圆角 | 拖入后「3 秒整理成卡」 |
| 本周节奏 | 7 柱、48–52px 高 | 已发墨黑、计划 13% 墨 |
| 状态点 | 5–6px | 灵感灰 / 大纲黄 / 草稿蓝 / 待发紫 / 已发绿 |
| 图表与 meter | 柱宽 ≤34px、meter 高 6px | 单系列只用墨黑；图表日期 ≥9.5px；零值保留 3px 柱脚；缺失写「未归一」 |

### 6.8 图标

16×16 网格、1.35 stroke、round cap/join、无填充。共 42 枚，源自 `v2/assets/app.js` 的 `ICONS` 映射；完整 sprite 在 `build/icons.svg`，路径数据在 `build/icons.json`。禁止混入第二套图标或 emoji。

### 6.9 品牌资产

`assets/brand/mark.svg`（28px 蓝底「灵」）、`app-icon.svg`（512px）、`wordmark.svg`。品牌标记来自源工程 `.rail-mark`：蓝底圆角方块 + 白字「灵」，这是源文件里唯一真实存在的品牌标记，不是新造 logo。

### 6.10 状态契约

完整的逐状态表、代码片段与键盘规则见 `COMPONENTS.md`。这里只保留准入标准：

| 组件 | 必须覆盖 | 关键属性 |
|---|---|---|
| 按钮 | 默认、悬停、焦点、按下、禁用、忙碌 | `disabled` / `aria-disabled` / `aria-busy` |
| 输入 | 默认、悬停、聚焦、禁用、错误 | `aria-invalid` + `aria-describedby` + `.iw-field-error` |
| 状态徽章 | 成功、待审、失败、信息 | 文字 + 点；`--iw-role-state-*-surface` |
| 卡片 | 静态、可点击、风险 | 可点击才抬升；风险用 callout / risk row |
| 浮层 | 打开、关闭、焦点陷阱、Esc | `role="dialog"` / `aria-modal` / `--iw-z-*` |
| 表格 | 默认、悬停、风险行、空表 | `<th>` / `overflow-x` / `tr.is-risk` |

新增组件前先回答：它是否只是已有组件的换皮？用了哪些角色令牌？明暗两态是否都验证？键盘和焦点是否可用？720px 是否溢出？有没有引入源证据之外的颜色、阴影、圆角或字体？任何一项答不上来，就先不要加。

---

## 7. Motion & Interaction

| Token | 值 | 用途 |
|---|---|---|
| `--iw-motion-fast` | 150ms | 悬停、颜色、开关、菜单出现 |
| `--iw-motion-base` | 220ms | 卡片抬升、抽屉、模态、toast |
| `--iw-motion-slow` | 300ms | 大面积展开（少用） |
| `--iw-ease-standard` | `cubic-bezier(.28, 0, .22, 1)` | 全局唯一缓动族 |

规则：
- 卡片悬停 `translateY(-2px)` + 18px 36px 8% 阴影，220ms；离开同速。不做缩放。
- 抽屉从右滑入 24px + 透明度 0.6→1；模态从 48% 到 50% + 淡入；菜单 -3px 下滑。
- 列表项 stagger 30–50ms，仅在首屏进入时；工作台内不做循环动画。
- 进度/流式输出用 1.5s 呼吸点；不用骨架屏闪烁。
- `prefers-reduced-motion: reduce` 下全部动画降到 0.01ms。
- 焦点环：`0 0 0 4px color-mix(in oklab, accent, transparent 65%)`；键盘焦点用 2px 实线蓝。
- 不用弹跳、不用弹簧、不用视差。

---

## 8. Voice & Brand

### 声线

短、准、口语化，不喊口号；数字先行；承认不确定；不用 emoji 当图标；不用感叹号堆热情。

### 8.1 声线落地

- **先给事实**：第一行回答「今天有几个灵感、几条排期、几条待审」，不写「欢迎回来」。
- **用产品词**：灵感、成稿、母稿、渠道版、未归一、一起修改、确认交付；不用「素材」「内容资产」「一键生成」。
- **诚实降级**：读数缺失写「未归一」，引擎降级写「deepseek → doubao」，发布失败写「失败转人工」。
- **一句话一个动作**：空态、错误、确认都给出下一步，不堆三句解释。
- **标点克制**：每行至多一个中点分隔；不用 em dash 占位；不用感叹号制造热情。

`brand.json` 的 `voice.lexicon` 与 `voice.examples` 是同一套词的机器可读版本。改文案时先改那里，再同步到页面与 `preview/brand-voice.html`。

### 词汇表

| 用 | 不用 |
|---|---|
| 灵感、成稿、母稿、渠道版 | 素材、稿件、内容资产（作为 UI 词） |
| 烧了多少 / 花了多少 | 消耗金额（书面） |
| 未归一 / 读不到 | `—` 占位、0 |
| 待审核、已批准、发布中、已发布、失败转人工 | 发布成功（未回执时） |
| 一起修改、确认交付 | 一键生成、自动完成 |
| 「慢慢来」「先记下来」 | 「立刻提升 10 倍」 |

### 文案配方

- 刊头：`还有 6 个灵感等你成稿，5 条内容排在本周，慢慢来。`
- 副文：`先记下来，剩下的交给工作台。今天有 2 条停在「一起修改」，周五 20:00 还空着。`
- 空态：`没有符合条件的灵感。按 ⌘N 记一条，或换个类型。`
- 诚实降级：`引擎降级 · deepseek → doubao`；`读数 unavailable，24h 后回采`。
- 元数据：`2026 · 11 月 17 日 · 周二 · 连续记录 14 天`（中点分隔，不用 em dash）。

### 品牌边界

无摄影、无人物插画、无 3D 吉祥物。图形语言 = 程序化封面 + 图标 + 数据点。品牌标记只有一个「灵」字方块。

---

## 9. Anti-patterns

**颜色**
- 蓝色主按钮 / 蓝色大面积背景 / 蓝色标题。
- 紫色渐变 wash；任何 UI 层渐变（封面插画除外）。
- 暖米色 / 奶油色作为默认页面底（本体系默认冷白 `#ffffff` 与浅灰 `#f5f5f7`）。
- 平台色做卡片底色；状态只用颜色不配文字。
- 深色模式只换背景不换边框 / 蓝色 / 阴影。

**版式**
- Inter / Roboto / Arial 做展示字（正文可用系统栈）。
- 中文正文负字距；9px 以下正文。
- 所有卡片同一高度、同一比例；一屏超过 2 张深色卡。
- 标题旁必配图标；一个视口多个 Primary 按钮。

**组件**
- 24px+ 大圆角用在密集数据表 / 工具条。
- 卡片左侧彩色竖条 callout。
- 悬停文字变浅灰（应加深或加底色）。
- 每个卡片都叠 `pop` 阴影；用阴影替代分隔线。
- emoji 当功能图标；混用填充与描边图标。
- 手绘 SVG 人物 / 场景做装饰。

**内容**
- 发明数据（「10× 更快」「99.9% 可用」）；示例数据不标「示例」。
- 用 `—` 占位金额 / 读数；读不到写 0。
- 把「渠道版」写成「一稿多发」；把「半自动发布」写成「全自动」。
- 二创时把原文塞进提示词（产品机制上就禁止）。

---

## 10. Accessibility

- 正文对比 ≥ 4.5:1；大字号 / 图标 / 关键图形 ≥ 3:1。`--iw-meta` 已校正至 4.99:1；输入、下拉、开关与次级按钮边界使用 `--iw-border-control`（浅 `#86868b` 白底 3.62:1 / 浅灰底 3.33:1；深 `#6e6e73` 深底 3.32:1）。
- 蓝色文字只在大面积白底或黑底上使用：`--iw-accent` 白底 4.70:1，浅灰 `--iw-surface` 上改用 `--iw-link #0066cc`（5.11:1）；深色 `--iw-accent #2997ff` 5.58:1，`--iw-accent-active #47a8ff` 6.66:1。
- 状态基色 `#16a34a` / `#eab308` / `#dc2626` 只作圆点与图表系列，不直接承载小字；徽章文字使用成对 `*-ink`（6.1–12.5:1）。
- 焦点可见：2px 蓝实线 + 4px 淡蓝环；不允许 `outline: none` 后不补。
- 所有图标按钮有 `aria-label`；装饰 SVG `aria-hidden="true"`。
- 状态不靠颜色单独表达：点 + 文字；图表系列配直接标签。
- 表格表头 `<th>`；抽屉 / 模态焦点陷阱与 `Esc` 关闭；toast `role="status"`。
- 触控目标 ≥ 44px（32px 视觉 + 透明外扩）；`prefers-reduced-motion` 全局降级。
- 深浅两态逐组件检查：卡片、输入、菜单、表格、徽章、图表。

---

## 11. Evidence Map & Normalization

| 结论 | 证据 |
|---|---|
| 令牌总表 | `v2/assets/app.css` `:root` / `html[data-theme="dark"]` |
| 导航分组与计数 | `v2/assets/app.js` `NAV`（创作 / 运营 / 资产 / 系统） |
| 图标语言 | `v2/assets/app.js` `ICONS`（42 枚，16 网格，1.35 描边） |
| 程序化封面 | `v2/assets/app.js` `cover()` / `art()`（mesh / dusk / grid / contour / waves / type / riso） |
| Hero 与输入台 | `v2/index.html` `.home-hero` / `.composer` |
| 墙卡与列表切换 | `v2/index.html` `.wall` / `.wall-card` + `app.css` `.wall-card` |
| 五步流程 | `app.css` `.stepper` / `.step`；`PRD.md` §内容 |
| 发布状态机 | `PLAN.md` §2；`PRD.md` 发布中心 |
| 十平台与渠道卡 | `PLAN.md` §4；`app.css` `--p-*` |
| 文案声线 | `v2/index.html` Hero / 空态 / 收集箱；`PRD.md` |
| 参考截图 | `assets/references/*.png`、`drawing-*.png`（证据，不作品牌资产） |

**规范化（相对源文件的改动）**
1. `--meta` 从 `#86868b` 校正为 `#6f6f76`（4.99:1）；`#86868b` 保留在黑侧栏，并复用为 `--iw-border-control`。
2. 新增 `--iw-font-serif`（源文件在引文卡 / 封面中直接写 `"Songti SC"`，未 token 化）。
3. 圆角统一为 4 / 8 / 12 / 16 / 18 / 20 / pill；源文件另有 7 / 9 / 10 / 14 / 24 等一次性值，按角色归并。
4. 组件类统一加 `iw-` 前缀，避免与保留的 `v2/assets/app.css` 冲突。
5. 新增 `--iw-border-control`（浅 `#86868b` / 深 `#6e6e73`）让控件边界达到 3:1；深色 `--iw-accent-active` 采用源已有的 `#47a8ff`，提升链接可读性。两者都是已有源值的角色化，不引入新色相。
6. 新增 `variables.css` / `brand.json` / `theme.json` 作为兼容与机器读取层，新增 `kit.html` / `kit.dark.html` 作为组件覆盖检查页；颜色、字号、间距的唯一真源仍是 `colors_and_type.css`。
7. 新增 `--iw-role-*` 语义层：把表面、文字、行动、控件、状态从原始色板中分离；组件规则优先消费角色，明暗切换不需要改组件。
8. 新增 `COMPONENTS.md`（状态矩阵与准入清单）、`IMPLEMENTATION.md`（接入顺序、主题启动、常见错误）与 `fonts/README.md`（系统栈回退矩阵与自托管边界）；这些是实现说明，不新增视觉语言。
9. 同步 `kit.dark.html` 到与 `kit.html` 相同的 10 组版式，只保留主题差异，确保明暗套件可逐项对照。
10. 未新增任何源文件不存在的品牌色、字体文件、摄影或插画。

**未提供 / 未验证**
- 源项目无 Web 字体文件、无 SVG logo 原件、无应用图标原件；本包按源 CSS 的「灵」字标记重建 SVG，并保留完整系统字体栈。
- 源项目为原型（localStorage、无后端）；真实发布回执、SSE 流式、真实渠道读数未在本包验证。
- 29 张 `assets/references/` 截图来自参考项目走查，仅作视觉证据，**不得作为商用品牌资产再分发**。
