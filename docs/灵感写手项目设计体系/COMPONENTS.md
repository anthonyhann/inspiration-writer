# 组件使用说明

这份文档回答三个问题：什么时候用哪个组件、每个状态长什么样、写代码时该拿哪个令牌。

组件实现以 `components.css` 为准；视觉证据见 `kit.html` / `kit.dark.html`；完整规范见 `DESIGN.md` §6。

## 1. 状态矩阵

| 组件 | 默认 | 悬停 | 焦点 | 按下 / 选中 | 禁用 | 异常 / 忙碌 |
|---|---|---|---|---|---|---|
| `.iw-btn` | 纸白或墨黑 | 底色加深一档 | 2px 蓝线 + 2px 偏移 | 墨黑再加深 5% | `disabled` / `aria-disabled` 45% | `aria-busy` 72% + `.iw-spinner` |
| `.iw-icon-btn` | 透明 | `--iw-well` | 2px 蓝线 | `aria-pressed` / `.is-on` 用 well 底 | 45% | 不用图标表达错误 |
| `.iw-chip` | 纸白 + 1px 边 | 边变 `--iw-ink-4` | 2px 蓝线 | 选中墨黑填充 | 45% | 不适用 |
| `.iw-btn-link` | 蓝字 600 | 下划线 | 2px 蓝线 | 蓝字 `--iw-accent-active` | 45% | 不适用 |
| `.iw-input` | 控件边 3:1 | 边变 `--iw-ink-4` | 蓝边 + 4px 淡环 | 不适用 | 45% + well 底 | `aria-invalid` 红边 + `.iw-field-error` |
| `.iw-card` | 发丝线 + 3% 阴影 | 仅可点击卡抬升 2px | 卡片内焦点元素 | 不适用 | 不适用 | `--risk` callout / risk row |
| `.iw-wall-card` | 16px 圆角 | 上移 2px | 链接焦点 | 不适用 | 不适用 | 封面加载失败时保留标题区 |
| `.iw-chart-bars` | 墨黑柱 + 9.5px 标签 | 柱体转蓝 | 不适用（非交互） | 不适用 | 不适用 | 零值 3px 柱脚 + 0；缺失写「未归一」 |
| `.iw-menu` | 纸白 + pop | 当前项 well 底 | 焦点项 well 底 | `aria-current` | 45% | 不适用 |
| `.iw-switch` | 控件边轨道 | 轨道加深 | 2px 蓝线 | 选中蓝底 | 45% | 不适用 |

## 2. 按钮

- 高度：`28 / 34 / 40px`，对应 `.iw-btn-sm` / 默认 / `.iw-btn-lg`。
- 一个视口最多一个 `.iw-btn-primary`；主按钮是墨黑，不是蓝色。
- 纯图标按钮必须给 `aria-label`，尺寸 32px；触控场景用透明外扩到 44px。
- 危险动作使用 `.iw-btn-danger`，不要用蓝色按钮配红色文字。
- 忙碌态用 `aria-busy="true"`，并把文案改成「发布中」「保存中」；不要在按钮里放循环动画以外的装饰。

## 3. Chip、Badge、Tag

| 类 | 用途 | 高度 | 关键规则 |
|---|---|---|---|
| `.iw-chip` | 类型筛选、渠道筛选 | 27px | 选中用墨黑填充；可多选时保留 `aria-pressed` |
| `.iw-badge` | 状态：已发布、待审核、失败转人工 | 21px | 前置 5px 点 + 文字；颜色不是唯一信息 |
| `.iw-tag` | 机器标签：`MP4`、`URL`、`sha256` | 自适应 | 9.5px mono，4px 圆角 |
| `.iw-platform` | 渠道名 | 自适应 | 6px 渠道点 + 11px 名称，不出现平台 logo 图片 |
| `.iw-engine` | 引擎与降级 | 自适应 | 10px mono；降级时整块转琥珀 |
| `.iw-state-dot` | 灵感 / 大纲 / 草稿 / 待发 / 已发 | 5–6px | 必须与文字并排；不要单独使用 |

状态色基色只做点和图表。徽章文字使用 `--iw-ok-ink` / `--iw-warn-ink` / `--iw-risk-ink`，不要直接把 `#16a34a` 当 10px 文字色。

## 4. 表单

结构：

```html
<label class="iw-field">
  <span class="iw-field-label">标题 <span class="iw-req">必填</span></span>
  <input class="iw-input" aria-describedby="title-hint">
  <span class="iw-field-hint" id="title-hint">渠道版会自动截断到 20 字。</span>
</label>
```

错误态：

```html
<label class="iw-field">
  <span class="iw-field-label">标题</span>
  <input class="iw-input" aria-invalid="true" aria-describedby="title-error">
  <span class="iw-field-error" id="title-error">标题不能为空。</span>
</label>
```

规则：

- 标签永远在输入框上方，不用 placeholder 代替标签。
- 提示 `.iw-field-hint` 与错误 `.iw-field-error` 不同时出现；出错时用错误替换提示。
- 控件边界使用 `--iw-border-control`，达到 3:1；聚焦用蓝边 + `--iw-focus-ring`。
- 搜索框 30px，内部分段 26px；不要给分段控件再套一层卡片。
- 开关 34×20，选中蓝底；必须配文字标签，不能只靠颜色。

## 5. 卡片、统计、提示

- `.iw-card`：18px 圆角、1px `--iw-border-soft`、3% 阴影；头部 12/14，身体 14。
- `.iw-stat`：标签 11.5px，值 24px / 600，脚注 11px；数字统一 `tabular-nums`。
- `.iw-callout`：用于解释、警告、风险；左侧不画彩色竖条，用底色与图标区分。
- `.iw-empty`：虚线框 + 一句下一步动作；不要用插画填空。
- 可点击卡片才做 hover 抬升；静态信息卡不要动。

## 6. 表格与图表

- 表头 `<th>`，10.5px mono 灰，粘顶，`--iw-panel-2` 底。
- 行高 12.5px，数字列右对齐，内容列左对齐。
- 失败行加 `tr.is-risk`，用 4% 红底；不要在单元格里再套红色卡片。
- 表格横向溢出时外层给 `overflow-x: auto`，不要压缩列宽到文字换行。
- 发布状态必须显示「待审核 / 已批准 / 发布中 / 已发布 / 失败转人工」，不要只写「成功」。

### 6.1 图表与 meter

| 类 | 用途 | 关键规则 |
|---|---|---|
| `.iw-chart-bars` | 7 天发布量、单系列趋势 | 柱宽最多 34px；只用一个墨黑系列，悬停才转蓝 |
| `.iw-chart-bar` | 单根柱 | `b` 是数值，`i` 是柱体，`span` 是日期；零值加 `.is-zero` |
| `.iw-chart-legend` | 图例与口径 | 图例文字 10.5px；口径行靠右，不写「同比/环比」空话 |
| `.iw-meter` | 单渠道完成度、配额 | 高 6px；默认墨黑，强调态才用 `--iw-accent` |

- 图表文字下限 9.5px（日期与图例）；数值 10.5px，必须 `tabular-nums`。
- 柱图只编码一个变量；不要把发布量、阅读量、收藏量塞进同一组柱。
- 零值保留 3px 柱脚并标「0」，不要直接消失；读不到写「未归一」。
- 图表必须有 `role="img"` + 一句完整 `aria-label`（含每个数据点），或提供等价数据表。
- 示例数据必须标注「示例」；没有真实回执时不要画成完整趋势。
- 图表颜色只来自 `--iw-ink` / `--iw-line` / `--iw-accent`，不新增第二套系列色。

## 7. 墙卡与封面

- 墙卡是内容入口，不是数据卡；标题 14.5px，脚注 mono 9.5px。
- 封面比例：4:3、3:2、16:9、1:1、5:2；内容图必须完整显示，装饰性 hero 才允许 `object-fit: cover`。
- 一屏最多 2 张深色字卡，避免节奏过重。
- 封面用程序化 SVG 或真实内容图，不用摄影占位图；空封面保留标题区，不要灰框。

## 8. 五步条与时间线

- `.iw-stepper` 高 50px，圆点 19px；当前步 `aria-current="step"`，完成步 `.is-done`。
- 五步文案固定：说清想法 → 整理 → 助理动手 → 一起修改 → 确认交付。
- `.iw-timeline` 用 8px 作者点 + 3px 光环；作者色见 `--iw-actor-*`。
- 时间线是审计线索，不是装饰；每条要有作者、动作、时间，缺一项就不要画点。

## 9. 浮层与反馈

| 组件 | 宽度 | 关键规则 |
|---|---|---|
| 菜单 `.iw-menu` | 218px | 6px 内衬；当前项 well 底；`Esc` 关闭 |
| 抽屉 `.iw-drawer` | `min(520px, 94vw)` | 焦点陷阱；右侧滑入 220ms |
| 模态 | 480px | 居中；`role="dialog"` + `aria-modal="true"` |
| 命令面板 | 620px | 顶部 11vh；输入 15px；分组 mono 标签 |
| Toast `.iw-toast` | 最大 76vw | 墨黑 pill；`role="status"`；4 秒自动消失 |

浮层才允许 `--iw-elev-pop`；工作台卡片只用 `--iw-elev-card`。

## 10. 输入台

- 最大 900px，20px 圆角；聚焦时才出现蓝边与淡环。
- 五个类型 tab：文字 / 金句 / 链接 / 图片 / 视频；当前 tab 墨黑填充。
- 发送键 36px 圆形，默认墨黑；悬停可变蓝，但主按钮规则仍适用于页面级动作。
- 空态文案保留下一步动作：`按 ⌘N 记一条，或换个类型。`

## 11. 新组件准入清单

新增组件前先回答：

1. 它解决的是已有组件无法表达的状态，还是只是换了一种外观？
2. 它用了哪些 `--iw-role-*`？有没有直接写十六进制？
3. 明暗两态是否都检查过边框、文字、状态色？
4. 键盘能否到达、焦点是否可见、是否有可访问名称？
5. 720px 宽度是否会横向溢出？
6. 是否新增了没有源证据的阴影、渐变、圆角或字体？

六个问题里有任何一个答不上来，就先不要加组件。
