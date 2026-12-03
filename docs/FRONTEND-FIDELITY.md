# 前端原型对齐规约

## 第一真源

`docs/自媒体工作台-UI-原型/v2/` 是前端排版、组件、间距、交互和动效的第一真源。

- `apps/web/src/styles/prototype.css` 直接来自 `v2/assets/app.css`。
- `apps/web/src/styles/prototype-pages.css` 由 `v2/*.html` 的页面级 `<style>` 提取。
- React 组件只负责数据与交互接线，不重新设计页面骨架。
- 不允许因为“个人审美”改导航位置、卡片结构、间距、字号、圆角、颜色或动效曲线。

## 允许的改动

- 修复原型中的 CSS 冲突（例如 `publish` 的 `.board` 覆盖 `content` 的 `.board`）。
- 把静态示例数据换成真实 API 数据。
- 增加空态、错误态、加载态，但必须沿用原型的 `.empty` / `.callout` / `.toast` 语言。
- 为未实现能力加明确的“规划中”标记，不用假数据冒充完成。

## 每页交付检查

1. 1440×900 下与原型截图逐项对照：顶部导航、页面标题、主内容宽度、右栏、卡片间距。
2. 明暗两态都打开；边框、状态色、渠道点、蓝色信号不能失踪。
3. 720px 下无横向溢出；看板/表格可横向滚动。
4. 键盘焦点可见；`prefers-reduced-motion` 下不持续动画。
5. 页面级 CSS 冲突必须写 scoped override，并在代码里注明原因。

## 当前页面对照

当前聚焦版只保留 5 个业务路由 + 登录页；原型中的渠道定稿、发布、复盘、模板库、剪辑等页面属于长期愿景，未进入构建。

| 页面 | 原型 | React 实现 |
|---|---|---|
| 登录 | `v2/login.html` | `apps/web/src/pages/Login.tsx` |
| 灵感 | `v2/index.html` | `apps/web/src/pages/Home.tsx` |
| 内容 | `v2/content.html` | `apps/web/src/pages/Content.tsx` |
| 写稿台 | `v2/studio.html` | `apps/web/src/pages/Studio.tsx` |
| 排期 | `v2/schedule.html` | `apps/web/src/pages/Schedule.tsx` |
| 设置 | `v2/settings.html` | `apps/web/src/pages/Settings.tsx` |

历史页面（`style` / `templates` / `publish` / `review` / `collect` / `accounts` / `skills` / `edit`）不进入当前构建；恢复前必须先更新范围文档与验收标准。
