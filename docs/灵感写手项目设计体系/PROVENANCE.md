# 来源与规范化记录

## 源项目

| 项 | 值 |
|---|---|
| 项目名 | 自媒体工作台 UI 原型 |
| 项目 ID | `607ac4f4-6251-4211-b4a3-15aa1e5e6358` |
| 产品 | 灵感写手 · Inspiration Writer |
| 类型 | 静态高保真原型（localStorage，无后端） |
| 页面数 | 11（首页、内容、收集、复盘、排期、发布、账号、模版库、Skill、风格、设置） |
| 绑定设计体系 | Apple（源项目创建时选择）；本包将其在真实产品中的落地形态完整提炼，而非复刻 apple.com |

## 一手证据

| 文件 | 提供了什么 |
|---|---|
| `v2/assets/app.css`（48KB） | 全部颜色 / 字体 / 间距 / 圆角 / 阴影令牌；按钮、卡片、表单、表格、浮层、墙卡、Stepper、时间线、封面、响应式断点的实测值 |
| `v2/assets/app.js`（47KB） | 导航分组与计数、42 枚图标的路径数据、程序化封面 `cover()` / `art()` 的 7+6 种图型、主题切换、命令面板 |
| `v2/index.html`（62KB） | 首页刊头、输入台、类型 chips、瀑布流墙、右侧收集箱与本周节奏、空态文案 |
| `v2/content.html` / `collect.html` / `review.html` | 内容列表、收集箱、复盘视图与文案 |
| `v2/schedule.html` / `publish.html` | 排期日历、发布状态机、统计条、失败转人工流程 |
| `v2/accounts.html` / `templates.html` / `skills.html` / `style.html` / `settings.html` / `login.html` | 账号卡、模板集合、Skill 能力、风格选择、设置表单、登录页 |
| `PRD.md`（26KB） | 产品目标、十平台、五步成稿、发布状态机、数据口径、声线 |
| `ARCH.md`（22KB） | 技术架构、SSE、本地存储、渠道适配、降级策略 |
| `PLAN.md`（9KB） | 页面清单、渠道矩阵、状态机、里程碑 |
| `assets/references/*.png` + `drawing-*.png` | 29 张走查截图；仅用于比对布局与视觉，不进入交付资产 |

> `v2/` 目录在本包中**原样保留**，可直接打开 `v2/index.html` 查看源原型；`preview/surfaces-applied.html` 也以 iframe 加载它作为真实对照。

## 映射到本包

| 本包文件 | 来源 |
|---|---|
| `colors_and_type.css` | `app.css` `:root`（6–72 行）、dark（107–142 行）、base（145–183 行）、排版工具类；字阶与角色字号来自各页面实测 |
| `components.css` | `app.css` `.btn`（494+）、`.card`（604+）、forms（700+）、table（780+）、overlays（800+）、`.wall-card`（1066）、`.stepper`（1101）、`.composer`、`.timeline` |
| `build/icons.svg` / `icons.json` | `app.js` `ICONS` 映射；16 网格、1.35 描边、round cap/join |
| `assets/brand/mark.svg` | `app.css` `.rail-mark`：28px 蓝底圆角方块 + 白「灵」 |
| `assets/brand/app-icon.svg` | 同上标记的 512px 重绘 |
| `assets/brand/wordmark.svg` | 标记 + 产品名 + `INSPIRATION WRITER` |
| `preview/*` | `DESIGN.md` 的视觉化；`surfaces-applied.html` 直接加载 `../v2/index.html` |
| `kit.html` / `kit.dark.html` | 组件覆盖总览；直接复用 `components.css` 与令牌，10 组共用同一版式，明暗只保留主题差异 |
| `variables.css` | `colors_and_type.css` 的别名层；只做命名映射，不复制或改写值 |
| `brand.json` / `theme.json` | 从令牌与 DESIGN.md 导出的机器可读档案；色值、字族、间距、圆角与动效仍以 CSS 为唯一真源 |
| `COMPONENTS.md` | 从 `components.css` 与各页面状态归纳的组件契约；不新增视觉值 |
| `IMPLEMENTATION.md` | 接入顺序、主题启动、页面骨架与常见错误；描述现有令牌，不新增视觉值 |
| `INTEGRATIONS.md` | 源项目缺失的 OAuth / 回执 / SSE / 读数 UI 契约；明确不伪造真实服务 |
| `assets/brand/README.md` | 品牌标记的重建证据、授权边界与官方原件替换流程 |
| `fonts/README.md` | 源项目无字体二进制这一事实的回退矩阵与授权边界说明 |
| `ui_kits/app/*` | 以 `v2/index.html`、`content.html`、`schedule.html`、`publish.html` 为结构依据的应用级重组 |

## 规范化清单（相对源文件的差异）

1. **`--meta` 对比度校正**：源值 `#86868b` 在白底仅 3.62:1。本包将最小的等宽注脚统一为 `#6f6f76`（4.99:1）；`#86868b` 只保留在黑色侧栏（约 5.0:1）。源 `v2/assets/app.css` 未改动。
2. **补 `--iw-font-serif`**：源文件在引文卡与封面里直接写 `"Songti SC"`，未 token 化；本包补为正式令牌，字族不变。
3. **圆角归并**：源文件存在 7 / 9 / 10 / 14 / 24px 等一次性值，本包按角色归并为 4 / 8 / 12 / 16 / 18 / 20 / 980px；视觉差 ≤ 2px，不改变气质。
4. **类名前缀**：统一 `iw-`，避免与保留的 `v2/assets/app.css` 在同一页面加载时冲突。
5. **新增令牌，不新增语言**：`--iw-rail-*`、`--iw-actor-*`、`--iw-p-*`、`--iw-space-2-5` 等均为源文件已有值的命名化，不引入源文件没有的颜色或字体。
6. **控件边界校正**：新增 `--iw-border-control`（浅 `#86868b` / 深 `#6e6e73`），把输入、下拉、开关与次级按钮从 1.5:1 的 `--border-soft` 提升到 ≥3:1；色值来自源文件已有中性色。
7. **深色链接校正**：`--iw-accent-active` 深色由 `#0077ed` 改为源文件已存在的 `#47a8ff`（3.9:1 → 6.66:1）；浅色保持 `#0066cc`。`--iw-link` 深色单独保持 `#2997ff`（5.58:1）。
8. **深色**：其余完全沿用源 `html[data-theme="dark"]` 的成对值；未自创深色或新色相。
9. **语义角色层**：新增 `--iw-role-*`，把表面、文字、行动、控件、状态从原始色板中分离；角色只引用已有令牌，不新增色相。`variables.css`、`brand.json`、`theme.json` 同步导出同一组角色。
10. **实现文档与明暗套件**：新增 `COMPONENTS.md`、`IMPLEMENTATION.md`、`fonts/README.md`；`kit.dark.html` 同步到与 `kit.html` 相同的 10 组版式，只保留 8 处主题差异。
11. **来源复核**：重新测量 linked source（`/Users/hanqiang/www/github/inspiration-writer`），仍为 `docs/` 与 `packages/core`，未发现第二套 UI tokens；复制到本项目的 `v2/assets/app.css` 仍是唯一 CSS 证据。
12. **图表基元抽取**：把 `ui_kits/app` 复盘页的私有柱图样式提升为 `components.css` 的 `.iw-chart-bars` / `.iw-chart-bar` / `.iw-chart-legend` / `.iw-meter`；标签从 8px 提升到 9.5px，新增 `.is-zero`、`role="img"` 与完整 `aria-label`。不改视觉语言，只补齐复用与可读性。
13. **浏览器抽查**：用本地静态服务在 1440px 与 720px 下检查 `preview/index.html`、`kit.html`、`kit.dark.html`、`ui_kits/app/index.html`；无页面级横向溢出，揭示并修复了图表 8px 标签。

## 资产与授权

- **品牌标记**：源项目未提供 SVG logo / 应用图标文件；本包依据源 CSS 中唯一真实存在的 `.rail-mark`（蓝底圆角方块 + 白「灵」）重建为矢量。它不代表任何第三方注册商标。
- **字体**：源项目未附带字体文件。本包只声明系统字体栈（SF Pro / 苹方 / HarmonyOS Sans / MiSans / 微软雅黑 / SF Mono / 宋体），不下载、不再分发字体；回退矩阵与自托管授权边界见 `fonts/README.md`。
- **参考截图**：`assets/references/` 与根目录 `drawing-*.png` 是设计走查证据，可能包含第三方界面元素；**不得作为品牌资产或商用素材再分发**。本包未在界面中引用它们。
- **程序化封面**：`v2/assets/app.js` 中的 cover / art 生成逻辑属于源项目；本包的封面示例为同风格的独立 SVG 片段，用于演示比例与气质。

## 未验证事项

- 真实渠道发布回执、OAuth、SSE 流式生成、平台读数采集未在原型中实现，本包不声称其可用。
- 10 个平台的品牌色为源 CSS 的 oklch 编码，用于 6px 状态点；未使用各平台官方 logo 资产。
- 排期 / 发布数据为示例数据；界面中出现的数字（6 个灵感、5 条排期、26 条新增）来自源页面文案或示例标注，不应视为真实运营指标。
