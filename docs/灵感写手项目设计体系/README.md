# 灵感写手 · 设计体系

一份可直接落地的设计系统包，提炼自 OpenDesign 项目「自媒体工作台 UI 原型」(`607ac4f4-6251-4211-b4a3-15aa1e5e6358`) 的 11 个真实页面、48KB 生产级 CSS、42 枚图标与完整产品文档。

> **一句话**：安静的编辑式工作台——纸白画布、墨黑行动、单一蓝色、发丝结构、超大刊头、极小等宽注脚；颜色只用来编码状态与渠道。

## Product Overview

灵感写手（Inspiration Writer）是一款面向独立内容创作者的桌面内容工作台应用：a desktop workspace app built for one writer managing many channels. The product helps a creator capture raw ideas, grow them into a master draft through a five-step flow, adapt the same draft to 10 publishing channels, schedule the week, publish, and review receipts. Primary surfaces include 灵感墙 (capture), 内容工作区 (draft), 排期 (weekly calendar), 发布中心 (status machine), and 复盘 (structure-first review). It supports local-first operation, honest degradation when an engine or a channel receipt is unavailable, and paired light/dark themes. The workspace is designed for a 1440px desktop canvas, stays readable down to 720px, and never uses color as the only carrier of meaning.

## Package Contents

| 路径 | 内容 |
|---|---|
| `DESIGN.md` | 完整设计规范：产品语境、颜色、字体、间距、布局、组件、动效、声线、反模式、可访问性、证据映射 |
| `colors_and_type.css` | 全部设计令牌（明/暗成对）+ 基础排版 + 类型角色类 |
| `components.css` | 按钮、表单、卡片、表格、图表、徽章、渠道点、封面、Stepper、时间线、浮层、输入台 |
| `variables.css` | 兼容性别名层：把 `--iw-*` 映射为通用 `--color-*` / `--font-*` / `--space-*` 命名，只 import 不复制值 |
| `brand.json` | 机器可读品牌档案：id、名称、logo 路径、明暗色板、语义角色、字族、声线与兼容文件清单 |
| `theme.json` | 机器可读主题：明暗两态全部颜色角色、语义角色、字阶、间距、圆角、组件尺寸、布局、动效与对比度阈值 |
| `COMPONENTS.md` | 组件状态矩阵、逐组件契约、键盘与可访问性要求、新组件准入清单 |
| `IMPLEMENTATION.md` | 接入顺序、令牌分层、主题启动脚本、页面骨架、常用组合与常见错误 |
| `INTEGRATIONS.md` | OAuth / 发布回执 / SSE / 渠道读数的 UI 契约与演示适配器边界 |
| `fonts/README.md` | 字体回退矩阵、自托管授权边界与中文排版规则；本包不分发字体文件 |
| `assets/brand/README.md` | 品牌资产登记、重建证据与官方原件替换步骤 |
| `kit.html` / `kit.dark.html` | 组件覆盖总览：10 组零件在同一页检查，浅色与深色共用版式，只保留主题差异 |
| `README.md` | 本文件：产品概述、包结构、来源、复用流程与预览清单 |
| `SKILL.md` | 给后续 Agent 的调用说明、硬规则、常用配方与交付前自检 |
| `PROVENANCE.md` | 逐文件证据、归一化清单与资产授权边界 |
| `assets/brand/` | `mark.svg`（28px）、`app-icon.svg`（512px）、`wordmark.svg` |
| `build/` | `icons.svg`（42 枚图标 sprite）、`icons.json`（名称 → 路径数据） |
| `preview/` | 11 张聚焦评审卡 + 索引页，直接加载真实品牌文件与保留的源页面 |
| `ui_kits/app/` | 应用级 UI Kit：灵感墙、内容工作区、排期、发布、复盘，含组件样式与可交互脚本 |
| `context/` | 源项目交接说明与证据索引 |
| `v2/` | **原样保留**的源工程 11 页、`app.css`、`app.js`，作为一手证据与对照 |
| `assets/references/` | 29 张走查参考截图（仅证据，不可商用再分发） |

## Source Context

本包是 OpenDesign source project「自媒体工作台 UI 原型」的设计体系化结果。Evidence 来自 `context/source-context.md`、根目录 `PRD.md` / `ARCH.md` / `PLAN.md`、`v2/` 下 11 个页面与 `v2/assets/app.css`、`v2/assets/app.js`，以及 `dsh-media-desk-逆向分析报告.md` 与 29 张参考截图。

- **保留的一手证据**：`v2/` 全部原样不动；来源页里真实的令牌、字号、间距、圆角、动效曲线、导航分组、42 枚图标路径、程序化封面种类与文案语气均被提取。
- **重建的 brand assets**：源项目没有 SVG logo、应用图标或字体文件；`assets/brand/` 依据侧栏 `.rail-mark`（蓝底圆角 + 白「灵」）重建，`build/icons.svg` 依据 `app.js` 的 ICONS 映射重建。它们都是 source-derived，而不是 captured 原件。
- **没有字体二进制**：字体使用 SF Pro / PingFang SC / HarmonyOS Sans SC 系统栈，分发包无需也不包含 Web 字体；`fonts/README.md` 记录回退矩阵与自托管边界。
- **linked source 复核**：`/Users/hanqiang/www/github/inspiration-writer` 仍由 `docs/` 与 `packages/core` 组成，没有第二套 UI tokens；复制到本项目的 `v2/assets/app.css` 仍是唯一 CSS 证据。
- **规范化**：`--meta` 由 `#86868b` 校正为 `#6f6f76`（4.99:1）；补 `--iw-font-serif`；新增 `--iw-role-*` 语义层；圆角按角色归并；类名统一加 `iw-` 前缀。细节见 `PROVENANCE.md`。

## Reuse Workflow

1. **Open** `preview/index.html`，先按预览清单逐张 review；颜色、字阶、间距、组件与明暗两态各有一张卡。
2. **Inspect** `DESIGN.md` §1–§9，确认产品语境、令牌语义、组件规则与反模式；组件状态看 `COMPONENTS.md`，接入与主题启动看 `IMPLEMENTATION.md`，真实 OAuth / 回执 / SSE / 读数边界看 `INTEGRATIONS.md`；再看 `PROVENANCE.md` 了解哪些值是源证据、哪些是归一化。
3. **Load** `colors_and_type.css` 与 `components.css` 到新页面；需要工作台骨架时再加载 `ui_kits/app/kit.css` 与 `ui_kits/app/components/*.css`。接入构建或下游工具时使用 `variables.css` / `brand.json` / `theme.json`；它们是同一套值的别名与结构化导出，不另存一份色值。
4. **Start with** `ui_kits/app/index.html`：复制顶栏、灵感墙、编辑器、日历、发布表的组合方式，而不是从空白页重造。
5. **Copy** `assets/brand/` 的品牌文件与 `build/icons.svg` 的图标 symbol；不要从截图裁图，也不要用 emoji 替代功能图标。
6. **Review** 交付前跑一遍 `SKILL.md` 的自检清单：主按钮墨黑、颜色有文字伴随、深色有配对值、焦点可见、720px 无横向溢出。

## Preview Manifest

- `preview/index.html` — 评审入口：11 张卡的索引与推荐顺序。
- `preview/colors-primary.html` — 纸白 / 墨黑 / 信号蓝、语义色、10 个渠道点与明暗令牌表。
- `preview/typography-specimens.html` — 四套字族、80/46/44/21/14px 字阶、mono 与宋体样本。
- `preview/spacing-tokens.html` — 14 级间距、版面节奏、卡片解剖与侧轨宽度。
- `preview/radius-shadows.html` — 7 档圆角、5 级阴影、3 种表面、焦点与动效表。
- `preview/components-buttons.html` — 按钮五种变体、尺寸、图标按钮、chip、badge、平台与状态点。
- `preview/components-data.html` — 统计、发布表（含失败行）、时间线、提示条、空态与周节奏。
- `preview/components-forms.html` — 输入台、输入五态、选择器、分段、开关与登录卡。
- `preview/brand-assets.html` — 直接加载 `mark.svg`、`app-icon.svg`、`wordmark.svg`，含净空与最小尺寸。
- `preview/brand-voice.html` — 刊头文案、三种语气、词汇表、空态 / 确认时刻与反例。
- `preview/surfaces-applied.html` — 用 `iw-*` 重建的灵感墙，并内嵌保留的 `v2/index.html` 作对照。
- `preview/theme-parity.html` — 明暗并排的面板、配对清单与切换模式。
- `kit.html` — 组件覆盖总览（浅色）：10 组，含排版与令牌、按钮、chip/badge、表单、卡片、表格与图表、墙卡、步骤条、浮层、输入台。
- `kit.dark.html` — 同一 10 组版式的深色成对版本，只保留主题差异，用来逐项核对边框、状态色与蓝色。

## Core Principles

1. **先给数字，再给控件。** 标题回答「今天有几个灵感、几条排期」，输入台紧随其后，卡片墙最后。
2. **蓝色只做信号。** 链接、焦点、选中、进度；主按钮永远墨黑。
3. **颜色即数据。** 渠道色是 6px 圆点，状态色是 5px 点 + 文字；去掉颜色仍然可读。
4. **发丝线优先于阴影。** 工作台卡片只有 3% 阴影；浮层才允许 16%–24%。
5. **等宽字说机器话。** 计数、日期、引擎、ID、耗时走 SF Mono；9.5px 是常态。
6. **明暗成对设计。** 每一个语义色、每一张卡、每一个输入态都有两套值。
7. **诚实降级。** 读数缺失写「未归一」，引擎降级写「deepseek → doubao」，失败写「转人工」。

## Token Cheatsheet

```css
:root {
  --iw-bg: #ffffff;
  --iw-surface: #f5f5f7;
  --iw-fg: #1d1d1f;
  --iw-muted: #6e6e73;
  --iw-border: #d2d2d7;
  --iw-accent: #0071e3;      /* 只做信号 */
  --iw-ink: #1d1d1f;         /* 主按钮填充 */
  --iw-radius-lg: 18px;
  --iw-font-ui: "SF Pro Text", ..., "PingFang SC", ...;
  --iw-font-mono: "SF Mono", ui-monospace, ...;

  /* 组件优先消费角色层，不直接消费原始色 */
  --iw-role-surface-page: var(--iw-bg);
  --iw-role-text-primary: var(--iw-fg);
  --iw-role-action: var(--iw-ink);
  --iw-role-action-ink: var(--iw-panel);
  --iw-role-signal: var(--iw-accent);
  --iw-role-control-border: var(--iw-border-control);
  --iw-role-state-ok: var(--iw-ok-ink);
  --iw-role-state-risk: var(--iw-risk-ink);
}
```

完整变量、深色值、字阶、间距、动效见 `colors_and_type.css`；语义与用法见 `DESIGN.md` §2–§7；组件状态见 `COMPONENTS.md`，接入顺序见 `IMPLEMENTATION.md`。

## Normalization Notes

- **保留**：`v2/` 下所有页面与资源原样不动；色彩、字号、间距、圆角、动效曲线、导航分组、42 枚图标、程序化封面种类、文案语气均取自源文件。
- **规范化**：`--meta` 由 `#86868b` 校正为 `#6f6f76`（4.99:1）；补 `--iw-font-serif`；新增 `--iw-border-control`（浅 `#86868b` / 深 `#6e6e73`）让输入与次级按钮边界达到 3:1；深色 `--iw-accent-active` 改为 `#47a8ff`，避免小字蓝色在深底上掉到 3.9:1；新增 `--iw-role-*` 语义层，组件规则优先消费角色；圆角按角色归并；类名统一加 `iw-` 前缀避免与源 CSS 冲突。
- **实现说明**：`COMPONENTS.md`、`IMPLEMENTATION.md`、`fonts/README.md` 补齐状态契约、接入顺序、主题启动与字体回退边界；它们描述现有令牌，不引入第二套视觉语言。
- **未提供**：源项目无 Web 字体文件、无 SVG logo / 应用图标原件；品牌 SVG 是重建件，字体走完整系统栈。

逐条证据见 `PROVENANCE.md`。

## Quality Gate

```sh
"$OD_NODE_BIN" "$OD_BIN" tools connectors design-system-package-audit --path . --fail-on-warnings
```

生成完成后运行；该命令应报告无 error、无 warning。若某项因源证据缺失无法修复，应在交付说明中写明，而不是声称通过。
