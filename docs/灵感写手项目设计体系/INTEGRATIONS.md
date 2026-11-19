# 集成边界与演示契约

这份文档补齐原型没有覆盖的部分：OAuth、流式生成、发布回执与渠道读数。它定义 **UI 需要的状态与字段**，不提供真实 OAuth、网络请求或渠道凭证。

`ui_kits/app/` 仍是 localStorage 演示；不要把示例回执当成真实发布结果。

## 1. 账号连接（OAuth）

账号卡必须能表达五种状态，且每种都有文字，不只靠颜色：

| 状态 | UI 文案 | 行为 |
|---|---|---|
| `disconnected` | 未连接 | 显示「连接」按钮 |
| `connecting` | 正在连接… | 禁用按钮，显示 `aria-busy` |
| `connected` | 已连接 · 到期 12 天 | 显示「重新授权」与「断开」 |
| `expired` | 授权已过期 | 显示「重新授权」，排期入口提示阻塞 |
| `error` | 连接失败 · 原因 | 显示「重试」与帮助链接 |

字段至少包含：`channel`、`accountName`、`avatarUrl`、`status`、`expiresAt`、`scopes`、`lastCheckedAt`。**永远不要在 UI、日志或 localStorage 中显示 access token / refresh token。**

建议适配器：

```ts
type AccountState = 'disconnected' | 'connecting' | 'connected' | 'expired' | 'error';

interface AccountAdapter {
  list(): Promise<Account[]>;
  connect(channel: ChannelId): Promise<Account>;
  reauthorize(channel: ChannelId): Promise<Account>;
  disconnect(channel: ChannelId): Promise<void>;
}
```

演示实现应返回固定的 `connected` 账号，并在 600ms 后 resolve，用来检查加载态与禁用态；失败路径用显式「模拟失败」按钮，不要在正常流程里随机报错。

## 2. 发布状态机

发布中心必须按固定顺序显示：

```
待审核 → 已批准 → 发布中 → 已发布
                         ↘ 失败转人工
```

规则：

- 「已发布」只能由真实回执触发；没有回执时显示「发布中」或「待回执」。
- 「失败转人工」必须给出渠道、失败阶段、可读原因与下一步；不要只显示「失败」。
- 重试前保持幂等键 `publishId`；同一母稿 + 渠道 + 版本只生成一个发布任务。
- 转人工抽屉需要显示：目标渠道、账号、内容版本、失败时间、最后一次回执、操作人。
- 停止发布后回到「待审核」，并保留审计记录；不要删除行。

回执字段建议：

```ts
interface PublishReceipt {
  publishId: string;
  channel: ChannelId;
  status: 'pending' | 'published' | 'failed';
  url?: string;
  publishedAt?: string;
  receiptId?: string;
  engine?: string;
  failure?: { stage: string; code: string; message: string; retryable: boolean };
  fetchedAt: string;
}
```

`url` 缺失时不要伪造「查看」链接；`publishedAt` 缺失时显示「待回执」。

## 3. 流式生成（SSE）

写作助手的流式状态只映射到四个 UI 层：

| 事件 | UI |
|---|---|
| `step` | 五步条推进 / 当前步说明 |
| `token` | 编辑器追加文本，保持滚动锚点 |
| `patch` | 时间线新增一条 diff，可回退 |
| `receipt` | 发布中心更新回执，不弹全屏提示 |
| `error` | 当前步骤内联错误 + 重试；不丢失已生成内容 |
| `done` | 结束忙碌态，写入可回退检查点 |

连接断开时：保留已生成文本；状态标为「已断开 · 可重试」；重试使用最后一个 `checkpointId`。不要自动无限重连。

## 4. 渠道读数

读数必须区分「0」与「读不到」：

```ts
interface ChannelMetric {
  channel: ChannelId;
  status: 'ok' | 'pending' | 'unavailable';
  impressions?: number;
  reads?: number;
  likes?: number;
  saves?: number;
  comments?: number;
  shares?: number;
  fetchedAt?: string;
}
```

- `status: 'ok'` 才能画趋势；`pending` 显示「24h 后回采」；`unavailable` 显示「未归一」。
- 不能把 `undefined` 当 0 参与平均值、增长率或图表基线。
- 每张图表必须标注口径与采集时间；示例数据标「示例」。
- 没有连续 7 天 `ok` 数据时，不画「7 天趋势」，只显示单点或空态。

## 5. 与 UI Kit 的对应

| 界面 | 现在 | 接入真实服务时替换 |
|---|---|---|
| `ui_kits/app/index.html` 账号区 | 静态账号卡 | `AccountAdapter` |
| 发布表 | 示例状态与回执 | `PublishReceipt` + 轮询 / webhook |
| 复盘柱图 | 示例数据 | `ChannelMetric[]`，`ok` 才画 |
| 编辑器 | 本地文本 | `step` / `token` / `patch` SSE |
| 命令面板「发布」 | toast 演示 | 创建发布任务并跳到发布中心 |

## 6. 验收清单

- [ ] 未连接、连接中、已连接、过期、失败五态都能在 UI 中看到。
- [ ] token 不出现在 DOM、日志、错误信息或 localStorage。
- [ ] 没有回执时不会显示「已发布」或伪造链接。
- [ ] 失败转人工能看到阶段、原因、重试与审计记录。
- [ ] SSE 断开后已生成文本保留，重试从检查点继续。
- [ ] 读数为 `unavailable` 时显示「未归一」，不参与图表。
- [ ] 示例数据均有「示例」标识。
- [ ] 真实接入后重新检查明暗两态、720px 与键盘焦点。

## 7. 不包含

- 真实 OAuth 回调、token 刷新、渠道签名。
- 真实发布接口、webhook 验签、回执重放。
- 平台数据 API、采集频率与合规审批。
- 任何渠道凭证、密钥或生产环境地址。

这些属于产品后端与渠道接入层，不应由设计体系包伪造。
