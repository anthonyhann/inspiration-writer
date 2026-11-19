---
name: inspiration-writer-design-system
description: 用「灵感写手 · 编辑部工作台」设计体系构建自媒体工作台、内容管理后台、编辑发布工具或任何需要纸白画布、墨黑行动、单一蓝色、发丝线与等宽注脚的中文桌面 Web 界面。当用户要求「按这个设计系统做」「用灵感写手风格」「编辑部工作台风格」「Apple 风但更克制的内容后台」或需要复用本项目的令牌、组件与文案声线时使用。
user-invocable: true
---

# 灵感写手设计体系 · 使用指南

**What is inside:** 全套 tokens（`colors_and_type.css`，含 `--iw-role-*` 语义层）、通用组件与状态（`components.css`，含图表与 meter）、兼容性别名（`variables.css`）、机器可读品牌与主题（`brand.json` / `theme.json`）、组件状态契约（`COMPONENTS.md`）、接入说明（`IMPLEMENTATION.md`）、OAuth / 回执 / SSE / 读数边界（`INTEGRATIONS.md`）、字体回退边界（`fonts/README.md`）、品牌资产登记（`assets/brand/README.md`）、11 张 preview 评审卡、10 组浅深组件总览（`kit.html` / `kit.dark.html`）、品牌 assets、42 枚 build 图标、可交互 ui kit（`ui_kits/app/`）与证据文档。源项目没有字体文件，字体走系统栈。

**Source context:** 本包从 OpenDesign source project「自媒体工作台 UI 原型」提炼，证据包括 11 个页面、`v2/assets/app.css`、`v2/assets/app.js`、PRD、ARCH 与 29 张走查截图；逐条映射见 `PROVENANCE.md`。

**When to use:** 制作内容工作台 interfaces、编辑器 prototypes、灵感墙 mockups、排期 / 发布后台，或任何需要纸白、墨黑、单一蓝色与编辑部声线的 production UI。不要用于营销落地页或需要摄影主视觉的 artifact。

**How to use:** 先读 `README.md` 与 `DESIGN.md`，再按 `COMPONENTS.md` 的状态表与 `IMPLEMENTATION.md` 的接入顺序工作；真实 OAuth、发布回执、SSE 与渠道读数按 `INTEGRATIONS.md` 的 UI 契约实现；按顺序加载 `colors_and_type.css`、`components.css`（需要通用命名时再加 `variables.css`）；打开 `preview/index.html` 对照，用 `kit.html` / `kit.dark.html` 做 10 组组件覆盖检查；以 `ui_kits/app/index.html` 为组合起点；机器接入读 `brand.json` / `theme.json`；品牌资源从 `assets/brand/` 取，图标从 `build/icons.svg` 取；字体边界见 `fonts/README.md`。

**Design-system highlights:** 纸白底色 + 墨黑行动 + 单一信号蓝；超大刊头与极小 mono 注脚的尺度差；8/12/16/18/20px 圆角角色；发丝线优先、浮层才用阴影；42 枚 16 网格图标；桌面三栏 / 288px 侧轨布局；150–300ms 单一缓动曲线；明暗逐项成对。

## 先读什么

1. `DESIGN.md` — 规范全文。至少读 §1（气氛）、§2（颜色）、§3（字体）、§6（组件）、§8（声线）、§9（反模式）。
2. `colors_and_type.css` — 只改这里的令牌，不散写颜色与阴影；组件优先用 `--iw-role-*`。
3. `components.css` — 优先复用 `.iw-*`，不要重新发明按钮与卡片。
4. `COMPONENTS.md` / `IMPLEMENTATION.md` / `INTEGRATIONS.md` — 状态契约、主题启动、页面骨架、常见错误与真实服务边界。
5. `preview/index.html` — 视觉对照；`kit.html` / `kit.dark.html` — 10 组组件覆盖检查；`ui_kits/app/index.html` — 组合范例。

## 引入方式

```html
<link rel="stylesheet" href="colors_and_type.css">
<link rel="stylesheet" href="components.css">
```

```html
<html lang="zh-CN">            <!-- 浅色 -->
<html lang="zh-CN" data-theme="dark">  <!-- 深色 -->
```

页面骨架：

```html
<body>
  <header class="iw-topbar">…</header>
  <main class="iw-page">
    <div class="iw-page-head">
      <p class="iw-eyebrow">灵感 · Inspiration</p>
      <h1 class="iw-page-title">还有 6 个灵感等你成稿。</h1>
      <p class="iw-page-lead">先记下来，剩下的交给工作台。</p>
    </div>
    <section class="iw-section">…</section>
  </main>
</body>
```

## 八条硬规则

1. **主按钮墨黑，不是蓝色。** `.iw-btn-primary` 用 `--iw-role-action` 填充；蓝色只给链接、焦点、选中、进度。
2. **标题先回答数字。** 每个页面第一行是「还有 N 个…」「本周 N 条…」，不是「欢迎回来」。
3. **颜色必须配文字。** 渠道用 `.iw-platform`（6px 点 + 名称），状态用徽章或 `.iw-state-dot` + 文字；禁止仅靠颜色区分。
4. **正文 ≥ 12px，注脚 ≥ 9.5px，且注脚走 mono。** 中文正文不加负字距。
5. **发丝线优先。** 工作台卡片 = 1px `--iw-border-soft` + `--iw-elev-card`；只有浮层用 `--iw-elev-pop`。
6. **明暗成对。** 新增任何颜色必须同时给 `--iw-*` 深色值；不能只改背景。
7. **先角色，后原始值。** 组件规则用 `--iw-role-*`；只有角色表缺项时才回到色板补角色，不在组件里写 `#`。
8. **状态不是装饰。** 按钮、输入、徽章、浮层必须覆盖 `COMPONENTS.md` 的默认 / 悬停 / 焦点 / 禁用 / 忙碌 / 错误；漏一个就不算完成。

## 常用配方

### 页面标题区

```html
<div class="iw-page-head">
  <p class="iw-eyebrow">内容 · Content</p>
  <h1 class="iw-page-title">14 条内容，3 条等你确认。</h1>
  <p class="iw-page-lead">母稿在这里完成，渠道版在发布中心定稿。</p>
</div>
```

### 输入台

```html
<form class="iw-composer">
  <div class="iw-composer-top">
    <button class="iw-composer-tab" aria-selected="true">文字</button>
    <button class="iw-composer-tab">金句</button>
    <button class="iw-composer-tab">链接</button>
  </div>
  <div class="iw-composer-row">
    <textarea rows="1" placeholder="记下一个灵感，或贴一个链接"></textarea>
    <button class="iw-composer-send" aria-label="记下来">→</button>
  </div>
  <div class="iw-composer-foot">
    <span class="iw-composer-hint">⌘ ↵ 记下来</span>
  </div>
</form>
```

### 卡片 + 统计

```html
<article class="iw-card">
  <header class="iw-card-hd">
    <h3>本周节奏</h3>
    <span class="iw-meta">6 条已发</span>
    <div class="right"><button class="iw-icon-btn" aria-label="更多">⋯</button></div>
  </header>
  <div class="iw-card-bd">…</div>
</article>

<div class="iw-stat">
  <div class="k">本周新增灵感</div>
  <div class="v">26 <small>条</small></div>
  <div class="f"><span class="iw-delta-up">+8</span> 较上周</div>
</div>
```

### 数据表

```html
<table class="iw-table">
  <thead><tr><th>标题</th><th>渠道</th><th>状态</th><th>时间</th></tr></thead>
  <tbody>
    <tr>
      <td><span class="t-title">AI 剪辑的第三次浪潮</span></td>
      <td><span class="iw-platform iw-platform--bili">B站</span></td>
      <td><span class="iw-badge iw-badge--ok">已发布</span></td>
      <td><span class="iw-mono">11-17 20:00</span></td>
    </tr>
  </tbody>
</table>
```

### 五步流程

```html
<nav class="iw-stepper" aria-label="创作流程">
  <button class="iw-step is-done"><span class="n">1</span>说清想法</button>
  <span class="iw-step-sep"></span>
  <button class="iw-step" aria-current="step"><span class="n">2</span>整理</button>
  …
</nav>
```

### 封面（程序化，不用摄影）

```html
<figure class="iw-cover iw-cover--4x3">
  <svg viewBox="0 0 400 300" role="img" aria-label="封面：黄昏网格">
    <rect width="400" height="300" fill="#1d1d1f"/>
    …
  </svg>
</figure>
```

封面只用于内容；UI 装饰不用抽象插画。

## 写文案

- 刊头：`还有 6 个灵感等你成稿，5 条内容排在本周，慢慢来。`
- 空态：`没有符合条件的灵感。按 ⌘N 记一条，或换个类型。`
- 降级：`引擎降级 · deepseek → doubao`、`读数 unavailable，24h 后回采`。
- 禁：`—` 占位、发明数据、感叹号堆热情、emoji 当图标、把半自动写成全自动。

完整词汇表见 `DESIGN.md` §8。

## 不要做

- 蓝色主按钮、蓝色大面积背景、紫色渐变。
- 平台色铺卡片底、状态只靠颜色。
- 24px+ 圆角用在表格 / 工具条；卡片叠厚重阴影。
- Inter / Roboto 做展示字；中文负字距。
- 在 `.od-skills/` 或组件文件里硬编码颜色；令牌只应出现在 `colors_and_type.css`。

## 交付前自检

- [ ] 颜色全部来自 `--iw-*`，且深色有对应值。
- [ ] 主按钮是墨黑；蓝色仅信号。
- [ ] 标题先给数字；空态有指令。
- [ ] 正文 14px、注脚 mono 且 ≥ 9.5px。
- [ ] 每个状态有文字，不只颜色。
- [ ] 键盘焦点可见；`prefers-reduced-motion` 生效。
- [ ] 100% 缩放与 720px 宽下无横向溢出。
