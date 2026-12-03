# 落地页

静态单页，直接部署到 OSS/CDN 或任意静态托管即可。

- 本地预览：在仓库根目录运行 `python3 -m http.server 8080 -d apps/landing`，打开 `http://localhost:8080`。
- 生产：把 `window.IW_WAITLIST_ENDPOINT` 设置为云端 waitlist API（例如 `https://api.<domain>/v1/waitlist`）。
- 未设置 endpoint 时，表单只写入本机 `localStorage`，页面会明确说明“本机演示”，不会伪装成云端提交。
- macOS 下载链接目前是占位；正式发布时替换为 OSS/CDN 的 `.dmg` 地址。
