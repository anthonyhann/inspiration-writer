# 灵感写手 · 工作台 UI Kit

一个可直接打开的桌面端工作台示例，用设计体系的真实令牌与组件拼出五个视图：
灵感墙、内容工作区、排期、发布、复盘。

## Files

```
ui_kits/app/
├── index.html            # App 入口：五个视图 + SVG sprite + 命令面板 / 抽屉
├── kit.css               # 工作台骨架与视图级布局
├── kit.js                # 视图切换、记录、筛选、排期、发布、主题
├── README.md
└── components/
    ├── shell.css         # App shell 的焦点与窄屏增量
    ├── cards.css         # PreviewCard（灵感卡）入场与空态
    └── editor.css        # 编辑器滚动、渠道行与侧栏增量
```

打开 `index.html` 即可，无需构建、无依赖、无后端。建议从入口进入，不要单独打开某个视图；`#content`、`#schedule`、`#publish`、`#review` 可直接定位。

上游依赖（按相对路径引用，不要复制）：

- `../../colors_and_type.css` — 令牌、字体栈、基础元素
- `../../components.css` — 通用按钮、卡片、表格、表单、封面、步骤条、时间线
- `../../variables.css` — 可选；需要 `--color-*` / `--space-*` 等通用命名时加载
- `../../COMPONENTS.md` — 组件状态契约与新增组件准入清单
- `../../IMPLEMENTATION.md` — 接入顺序、主题启动、页面骨架与常见错误
- `../../kit.html` / `../../kit.dark.html` — 10 组组件覆盖检查页，改 kit 前先对照明暗两态

## Usage

1. **Create** 新页面时，按顺序 import：`colors_and_type.css` → `components.css` → `kit.css` → `components/*.css`。
2. **Copy** 所需骨架（`.app-top`、`.app-page`、`.view`、`.wall-layout`、`.workbench`、`.sched-layout`），或只取通用组件。
3. **Compose** 页面：顶栏导航 + 页面标题 + 主卡 + 侧轨；宽度上限 1440，页面留白 34 / 40 / 96。
4. **Reuse** 图标：从 `index.html` 顶部 sprite 复制 `<symbol>`，保持 16 网格、1.35 描边、圆头。
5. **Build** 新状态时只扩展 `components/*.css`，不要改写 `kit.css` 的骨架规则。

## Design Notes

- **App shell**：64px sticky 顶栏，纸白半透明 + 背景模糊；导航用文字按钮与 `aria-current`，不用侧栏。
- **Composer**：最大 900px、20px 圆角；五种记录类型（文字 / 金句 / 链接 / 图片 / 视频），`⌘↵` 提交。
- **PreviewCard**：灵感卡 16px 圆角、14 / 15 内边距、悬停上浮 2px；程序化 SVG 封面只用于内容。
- **Editor**：286px 文档列 + 母稿编辑区 + 238px 发布检查；五步 Stepper 可点击回退。
- **Layout & tokens**：所有 colors、typography、spacing、radius 都来自 `--iw-*`；深色由 `html[data-theme="dark"]` 成对切换。
- **Source basis**：结构提炼自保留的源项目 `v2/`（11 页、10 渠道、五步写作流）；布局映射见 `../../PROVENANCE.md`。

## 可交互范围

| 位置 | 行为 |
| --- | --- |
| 顶栏 | 五个视图切换；`⌘K` / `Ctrl K` 命令面板；明暗切换写入本地 |
| 灵感 | 五种记录类型、`⌘↵` 提交；新卡进入灵感墙并带入场动效；类型筛选；空状态 |
| 内容 | 文档切换与搜索；五步流程；正文实时字数；渠道检查 |
| 排期 | 日期选择更新摘要；周五 20:00 空位；队列「排期」跳到日历 |
| 发布 | 状态筛选；停止发布回到待审核；失败行打开转人工抽屉；重新授权仅演示状态 |
| 复盘 | 静态示例图表与三条结构建议 |
| 全局 | `Esc` 关闭浮层；`⌘N` 回到灵感输入 |

## 示例边界

- 数据是演示数据，不接真实渠道，不发送任何请求；「回执」「发布中」「阅读数」均为示例文案。
- 只有主题偏好写入 `localStorage`（键 `iw-theme`，与 `theme.json` / `IMPLEMENTATION.md` 一致）；旧键 `iw-kit-theme` 仍可读取；新灵感刷新后不保留。
- 抽屉里的「重新授权」只把失败行改回待审核，不发生真实授权。
- 按 1440 设计；1240 / 1100 / 980 / 760 有断点，窄屏可读，但不是完整移动端产品。
