# 图片模型接入（BYOK）

## 能力

写稿台支持两类图片：

- **封面**：根据标题、核心判断、视觉风格和画幅生成封面底图，标题仍由产品单独叠加。
- **配图**：根据策划案的 `images[].prompt`、图注、视觉风格和画幅生成正文配图。

图片模型是独立于文字模型的 BYOK 配置。未配置图片模型时，封面和配图仍使用本地 SVG 变体，并支持 PNG/SVG 导出。

## 配置

设置 → 模型连接 → 图片模型（BYOK）：

- Base URL，例如 `https://api.openai.com/v1`
- 图片模型名，例如供应商控制台给出的 image model / endpoint
- API Key
- 尺寸（选填）；留空时按画幅自动选择 `1536x1024` 或 `1024x1536`

Key 只写本机 `data/secrets.json`（0600），接口只返回掩码。

## 协议

服务端调用：

```http
POST <baseUrl>/images/generations
Authorization: Bearer <key>
Content-Type: application/json

{
  "model": "<image-model>",
  "prompt": "...",
  "n": 1,
  "size": "1536x1024",
  "response_format": "b64_json"
}
```

兼容两种返回：

- `data[0].b64_json`
- `data[0].url`

如果供应商不支持 `response_format`，服务端会在 HTTP 400 时自动去掉该字段重试。

## 本地保存

- 图片文件写入 `data/files/generated/`
- 记录写入本机 SQLite `generated_images` 表
- 前端通过 `/files/generated/*` 读取
- 生成后刷新页面仍能看到 AI 封面和配图

## API

```http
GET  /api/image-provider
PUT  /api/image-provider
POST /api/image-provider/test
GET  /api/images/:itemId
POST /api/images/generate
```

`POST /api/images/generate` 输入：

```json
{
  "itemId": "it_...",
  "productionId": "prd_...",
  "kind": "cover | image",
  "index": 0,
  "prompt": "英文或中文画面描述",
  "caption": "图注",
  "aspectRatio": "16:9"
}
```

## 供应商注意事项

- 不同供应商的图片模型名、尺寸限制和计费方式不同，以控制台为准。
- 产品只负责生成和落盘，不代做平台 AIGC 声明。
- 图片提示词会自动追加“无文字、无水印、无 logo”，但供应商仍可能生成文字，发布前需要人工检查。
- 当前不做图生图、局部重绘、多图一致性控制；这些是后续能力。
