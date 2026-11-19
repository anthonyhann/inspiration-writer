# 复用实现说明

这份说明给真正要把「灵感写手」接进产品的人。它不重复设计规范，只讲文件顺序、令牌分层、主题启动和常见坑。

## 1. 最小接入

```html
<link rel="stylesheet" href="colors_and_type.css">
<link rel="stylesheet" href="components.css">
```

需要通用命名时再加：

```html
<link rel="stylesheet" href="variables.css">
```

加载顺序不能反：`variables.css` 会 `@import` 规范令牌；`components.css` 依赖令牌。不要同时加载 `v2/assets/app.css` 和 `components.css` 到同一个作用域，源样式没有 `iw-` 前缀。

不需要构建步骤，也不需要 JavaScript 才能显示页面。

## 2. 令牌分层

```
原始色板        --iw-bg / --iw-fg / --iw-accent / --iw-p-*
   ↓
语义角色        --iw-role-surface-page / --iw-role-text-primary / --iw-role-action
   ↓
兼容别名        --color-background / --color-text-primary / --color-action
   ↓
组件            .iw-btn / .iw-card / .iw-input / .iw-table
```

产品代码优先使用角色令牌：

| 场景 | 用 | 不要用 |
|---|---|---|
| 页面底 | `--iw-role-surface-page` | `#fff` |
| 卡片底 | `--iw-role-surface-panel` | `--iw-bg` 直接写死 |
| 主文字 | `--iw-role-text-primary` | `#1d1d1f` |
| 次级文字 | `--iw-role-text-secondary` | `#424245` |
| 注脚 | `--iw-role-text-meta` | `#86868b` |
| 主按钮 | `--iw-role-action` + `--iw-role-action-ink` | 蓝色填充 |
| 焦点 | `--iw-role-focus` | 自定义 outline 色 |
| 状态底 | `--iw-role-state-*-surface` | 透明度手调 |
| 控件边 | `--iw-role-control-border` | `--iw-border-soft` |

新增颜色时先问：它是原始色板、语义角色，还是某个组件的一次性值？只有前两层可以进入 `colors_and_type.css`。

## 3. 主题启动

主题切换用 `data-theme`，不要复制一套 CSS：

```html
<script>
  (function () {
    try {
      var saved = localStorage.getItem('iw-theme');
      var dark = saved
        ? saved === 'dark'
        : window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    } catch (error) {
      document.documentElement.setAttribute('data-theme', 'light');
    }
  })();
</script>
```

放在 `<head>` 里、样式表之前，避免首屏闪白。服务端渲染时直接在 `<html data-theme="dark">` 上输出，客户端只负责切换。

切换后需要同步：

- `localStorage` 键：`iw-theme`，与 `theme.json` 的 `modeSwitch.persistKey` 一致；`ui_kits/app` 也写该键，并兼容读取旧键 `iw-kit-theme`。
- `<meta name="theme-color">`：浅色 `#ffffff`，深色 `#1d1d1f`。
- 图表、封面等运行时生成的 SVG：用 `var(--iw-*)` 填色，不要在 JS 里写死颜色。

## 4. 页面骨架

```html
<body>
  <header class="iw-topbar">
    <a class="iw-brand" href="/">灵感写手</a>
    <nav class="iw-nav" aria-label="主导航">...</nav>
  </header>
  <main class="iw-page">
    <div class="iw-page-head">
      <p class="iw-eyebrow">灵感 · Inspiration</p>
      <h1 class="iw-page-title">还有 6 个灵感等你成稿。</h1>
      <p class="iw-page-lead">先记下来，剩下的交给工作台。</p>
    </div>
    <section class="iw-section">...</section>
  </main>
</body>
```

`ui_kits/app/kit.css` 提供应用壳、三栏布局、日历、编辑器和命令面板。只做一张设置页时，不需要加载整个 ui kit。

## 5. 常用组合

### 状态徽章

```html
<span class="iw-badge iw-badge--ok">已发布</span>
<span class="iw-badge iw-badge--warn">待审核</span>
<span class="iw-badge iw-badge--risk">失败转人工</span>
```

状态文案必须来自产品状态机，不要用「成功」概括「已发布」。

### 渠道

```html
<span class="iw-platform iw-platform--xhs">小红书</span>
<span class="iw-platform iw-platform--wechat">公众号</span>
```

渠道色只出现在 6px 点；不要给整行或整张卡染渠道色。

### 数据表

```html
<div style="overflow-x:auto">
  <table class="iw-table">
    <thead><tr><th>标题</th><th>渠道</th><th>状态</th><th>引擎</th></tr></thead>
    <tbody>
      <tr><td><span class="t-title">周四直播的复盘</span></td><td>小红书</td><td><span class="iw-badge iw-badge--ok">已发布</span></td><td><span class="iw-mono">deepseek-v3</span></td></tr>
    </tbody>
  </table>
</div>
```

数字列右对齐，标题列左对齐；失败行加 `class="is-risk"`。

### 空态

```html
<div class="iw-empty">
  <b>没有符合条件的灵感。</b>
  <span>按 ⌘N 记一条，或换个类型。</span>
  <button class="iw-btn iw-btn-secondary iw-btn-sm">清空筛选</button>
</div>
```

空态必须给下一步动作，不要只写「暂无数据」。

## 6. 明暗主题检查

逐项检查，不要只换背景：

1. 页面底、卡片底、well 底是否是三档不同的表面。
2. 正文、次级文字、注脚是否分别达到 4.5:1。
3. 边框是否仍然可见；控件边界是否达到 3:1。
4. 蓝色是否换成了深色值 `#2997ff`，而不是继续用 `#0071e3`。
5. 状态徽章的底色与 ink 是否成对；文字是否仍然可读。
6. 阴影是否换成深色更深的透明度，而不是保留浅色阴影。
7. 图表系列、封面 SVG、时间线作者点是否都跟着主题走。
8. 图片与深色底的边界是否需要 1px 描边或内衬。

## 7. 服务端与静态站点

- 静态站点：按 §3 的脚本在 `<head>` 里设置主题即可。
- SSR：从 cookie 或用户设置解析主题，直接输出 `data-theme`；不要让客户端在 hydration 后改主题，否则会闪。
- 多主题并存：只在容器上放 `data-theme`，不要给每个组件单独覆盖颜色。
- 打印：用 `@media print` 强制浅色纸面，隐藏导航与浮层；本包的 kit 页已经这样做。

## 8. 常见错误

| 错误 | 后果 | 修正 |
|---|---|---|
| 主按钮用蓝色 | 与链接、焦点争夺注意力 | 用 `.iw-btn-primary`，蓝色只做信号 |
| 注脚用 `#86868b` | 9.5px 文字低于 4.5:1 | 用 `--iw-meta` / `--iw-ink-4` |
| 渠道色铺满卡片 | 颜色不再是数据编码 | 只保留 6px 点 |
| 深色只改背景 | 边框、蓝色、阴影全部失真 | 用成对令牌逐项检查 |
| 输入框只写 placeholder | 表单不可访问 | 加 `.iw-field-label` |
| 每个区块都套卡片 | 页面变成卡片堆 | 用发丝线分区，卡片只给独立对象 |
| 动画动 width/height | 布局抖动、掉帧 | 只动 transform / opacity |
| 中文标题用负字距 | 字形挤在一起 | 中文 tracking 归零，行高 ≥1.3 |

## 9. 交付前自检

- [ ] 页面只加载 `colors_and_type.css` + `components.css`（需要时再加 `variables.css`）。
- [ ] 没有直接写十六进制颜色、阴影、圆角或字体族。
- [ ] 主按钮是墨黑，一个视口最多一个。
- [ ] 所有状态都有文字，不只靠颜色。
- [ ] 明暗两态都打开过，边框与蓝色没有失踪。
- [ ] 720px 宽度没有横向溢出；表格可横向滚动。
- [ ] 键盘可以到达所有交互元素，焦点可见。
- [ ] `prefers-reduced-motion` 下没有持续动画。
- [ ] 机器接入读取 `brand.json` / `theme.json`，没有另建一套色值。
- [ ] 包审计通过：`design-system-package-audit --path . --fail-on-warnings`。

更细的组件状态与代码片段见 `COMPONENTS.md`；规范与反模式见 `DESIGN.md`。
