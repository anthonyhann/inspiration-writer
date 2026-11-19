# 字体交付说明

本目录有意为空。源项目没有附带 Web 字体文件，设计体系也不分发字体二进制。

## 为什么没有字体文件

- 源 `v2/assets/app.css` 只声明系统字体栈，没有 `@font-face`。
- SF Pro / SF Mono 属于 Apple 系统字体，不能在公开项目中再分发。
- 苹方、HarmonyOS Sans、MiSans、微软雅黑、宋体都由操作系统或厂商提供，授权不随本项目转移。
- 保留系统栈可以让原型离线打开，也避免首屏出现字体闪烁。

## 回退矩阵

| 角色 | 第一选择 | macOS | Windows | Linux / 其他 |
|---|---|---|---|---|
| 刊头 / 标题 | `--iw-font-display` | SF Pro Display → PingFang SC | Microsoft YaHei → system-ui | Noto Sans SC → system-ui |
| 正文 / UI | `--iw-font-body` | SF Pro Text → PingFang SC | Microsoft YaHei → system-ui | Noto Sans SC → system-ui |
| 等宽 / 数据 | `--iw-font-mono` | SF Mono → Menlo | Consolas | JetBrains Mono → ui-monospace |
| 引文 / 封面 | `--iw-font-serif` | Songti SC | 宋体 / SimSun | Noto Serif SC → Georgia |

完整栈见 `colors_and_type.css` 的 `--iw-font-*`，机器可读版本见 `brand.json` 与 `theme.json`。

## 如果你要自托管字体

1. 先确认字体授权允许 Web 嵌入与再分发。
2. 只提供必要的字重：正文 400/500，标题 600/700，数字 600/800。
3. 使用 `font-display: swap`，并把 `@font-face` 放在 `colors_and_type.css` 之前。
4. 不要把字体文件命名为 `SF-Pro-*` 或 `SF-Mono-*` 后随包发布；这不会改变授权。
5. 自托管后仍然保留系统回退栈，避免加载失败时掉到无衬线默认字体。

## 排版注意事项

- 中文标题行高不低于 1.3；80px 刊头用 1.2，44px 标题用 1.3。
- 中文正文不加负字距；负字距只用于纯拉丁展示字。
- 9.5–11px 的 mono 注脚必须使用 `--iw-meta` / `--iw-ink-4`，不要使用低对比灰。
- 数字统一 `font-variant-numeric: tabular-nums`，金额与单位不断行。
