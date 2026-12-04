# 灵感写手 · 本地开发与运维手册

## 1. 本地开发

```bash
pnpm install
pnpm dev          # 本地 Hono :7380 + Vite :5173
pnpm dev:desktop  # 另开终端；Electron 加载 Vite
pnpm test         # core/server/channels
pnpm typecheck    # 全仓类型检查
pnpm build        # web/desktop 构建
```

开发登录：注册邮箱 + 至少 8 位密码 + 6 位邮箱验证码。默认 `IW_EMAIL_PROVIDER=console`，验证码会填入注册输入框并输出到服务端日志；配置 SMTP / Resend 后真实发信。账号、密码哈希和会话只在本机。

试用：首次登录自动发放 3 次；设置页可兑换邀请码 `IW-BETA`（本机开发码，+3 次）。当前 BYOK API、本机 CLI、Magpie 与结构草稿都不消耗；额度预留给未来的官方托管模型。

## 1.1 模型连接（BYOK）

- 设置 → 模型与绑定 → 文字模型（BYOK）。
- DeepSeek：`https://api.deepseek.com/v1` + `deepseek-chat`；也可填任意 OpenAI 兼容端点。
- Key 写入 `apps/server/data/secrets.json`（Electron 为 `userData/data/secrets.json`），权限 600，UI 只回显尾 4 位。
- 测试连接会发一个很小的真实请求；保存后写稿台“两遍式成稿”立即生效。
- 事实遍输出 JSON 事实卡/大纲；文风遍走 SSE token；BYOK / 本机 CLI 成稿不扣试用，失败回落本地结构草稿。

## 1.2 渠道定稿与出包

- 写稿台 → 渠道定稿 → 生成 6 个渠道版。
- 每个渠道可改标题/正文/CTA/标签；保存后重新跑校验闸。
- `✗` 阻塞出包；`⚠` 只提示，不自动改写。
- 出包目录默认 `~/Documents/灵感写手`，可在设置 → 发布与导出修改。
- 包内：`master.md`、`channels/*.md`、`manifest.json`、`SHA256SUMS.txt`、`publish-checklist.md`。

## 1.3 排期与发布

- 渠道抽屉 →「送去发布中心」为通过校验的渠道创建发布任务。
- 发布中心四列：待审核 → 已批准/待出包 → 已发布 → 失败/转人工。
- 审核抽屉可退回或通过；通过后可出包，再回填发布链接。
- 排期页可用「新建排期」或拖拽事件改期；任务仍以发布中心审核闸为准。

## 1.4 备份、恢复与更新

- 设置 → 数据 → 立即备份；备份写入 `data/backups/<timestamp>/`，含 SQLite、密钥文件、files 与 manifest。
- 设置 → 数据 → 恢复；恢复会覆盖当前本机数据并刷新页面。恢复前建议先手动备份。
- 首次登录会显示四步引导；关闭后写入 `iw.onboarded`，可在浏览器/应用存储中清除以重看。
- 桌面安装包：设置 → 关于 → 检查更新；签名/公证流程见 `docs/RELEASE.md`。

数据目录：`apps/server/data/app.sqlite`（`pnpm --filter @iw/server dev`）或 Electron `userData/data/app.sqlite`。删除对应目录会重置示例数据。

## 1.5 邮箱验证码

```bash
cp .env.example .env
```

- `IW_EMAIL_PROVIDER=console`：仅本地开发，验证码写入服务端日志并在开发模式下填入注册输入框。
- `IW_EMAIL_PROVIDER=smtp`：配置 `IW_SMTP_HOST`、`IW_SMTP_PORT`、`IW_SMTP_SECURE`、`IW_SMTP_USER`、`IW_SMTP_PASS`、`IW_EMAIL_FROM`。
- `IW_EMAIL_PROVIDER=resend`：配置 `RESEND_API_KEY`、`IW_EMAIL_FROM`。
- `pnpm dev` 自动读取根目录 `.env`；桌面版可用 `IW_ENV_FILE=/absolute/path/.env`。
- macOS 打包版默认读取 `~/Library/Application Support/灵感写手/.env`；也可用 `IW_ENV_FILE` 覆盖。
- 生产环境禁止 console；未配置时注册页会明确报错。
- 仅本地测试打包版时，可在 `.env` 显式设置 `IW_ALLOW_CONSOLE_EMAIL=1`；不要公开分发这种配置。
- 限流：同邮箱 60 秒重发、每小时 5 次、每天 20 次；同一挑战最多错 5 次；验证码 10 分钟有效。
- 忘记密码：登录页 →「忘记密码？」→ 邮箱验证码 + 新密码；重置后所有旧会话失效，并自动登录当前设备。

## 2. 目录

```
apps/desktop   Electron 主进程，生产时启动本地 server 并托管 web
apps/server    Hono + SQLite，唯一写入口 core.Timeline
apps/web       React 19 + Vite + 设计体系
packages/core  ops DSL + Timeline
packages/design 设计令牌/组件 CSS
packages/channels 6 渠道特性卡 + 校验闸
packages/shared API/领域类型
```

## 3. 服务器（W2 起）

- 阿里云 ECS 2C4G / Ubuntu 24.04 / Docker Compose。
- 容器：`caddy`（HTTPS + 静态页 + 反代）、`api`（Hono 云端身份/试用/事件）、`backup`（每日 SQLite 备份到 OSS）。
- 环境变量：`PORT`、`IW_DATA_DIR`、`IW_STATIC_DIR`、`ALIYUN_DM_ACCESS_KEY_ID`、`ALIYUN_DM_ACCESS_KEY_SECRET`、`ALIYUN_DM_ACCOUNT_NAME`、`AUTH_ED25519_PRIVATE_KEY`、`PII_KEY`、`TRIAL_UPSTREAM_KEY`、`TRIAL_DAILY_BUDGET`。
- 只开 80/443/SSH；SSH 密钥登录；fail2ban；Caddy 自动 HTTPS。
- 管理后台 `admin.<domain>`：Basic Auth + IP 白名单。

## 4. 备份与恢复

```bash
# 每日
sqlite3 data/app.sqlite ".backup '/backup/app-$(date +%F).sqlite'"
ossutil cp /backup/app-$(date +%F).sqlite oss://<bucket>/iw/backup/

# 恢复
systemctl stop iw-api
cp /backup/app-YYYY-MM-DD.sqlite data/app.sqlite
systemctl start iw-api
```

保留 30 天；每月做一次恢复演练；迁移前必须先备份。

## 5. 发布

- Web：`pnpm --filter @iw/web build` → `apps/web/dist`。
- Server：`pnpm --filter @iw/server build`（W2 起补 build 脚本）→ Docker 镜像 → ACR。
- Desktop：`pnpm --filter @iw/web build && pnpm --filter @iw/desktop build` → `electron-builder --mac`。
- 签名/公证：Apple Developer 证书就绪后，`electron-builder` + `@electron/notarize`；未就绪只发白名单未签名包。

## 6. 故障处理

| 现象 | 处理 |
|---|---|
| 本地端口占用 | `lsof -i :7380`；或设置 `PORT=0` 用随机端口 |
| 登录 401 | 检查 cookie/`iw_session`；确认邮箱是否已在本机注册、密码是否正确 |
| SQLite 锁 | 确认只有一个 server 进程；WAL 模式；关闭 Electron 旧实例 |
| 模型 429 | 退避重试；切换降级链；提示 BYOK |
| 导出失败 | 检查目录权限/磁盘；同名目录自动 `-v2`；外改冲突先备份 |
| 验证码发送失败 | 检查 `.env` 的 `IW_EMAIL_PROVIDER` 与 SMTP/Resend 配置；本地开发可先用 `console` |
| 验证码错误/过期 | 10 分钟有效、最多错 5 次；重新发送后再试 |
| Apple 证书未下 | 未签名白名单包；公测签名后再放量 |

## 7. W0 清单

- [ ] 注册域名并提交 ICP（企业/个体户）
- [ ] 开通阿里云邮件推送 DirectMail，准备发信子域并提交 DKIM
- [ ] 申请 Apple Developer（$99/年）
- [ ] 落地页 + waitlist + UTM
- [ ] 首个竖屏演示视频 + 3 条切片
- [ ] 建 GitHub 私有仓库/CI（公测前转 source-available）
- [ ] 冻结 V1 范围与 13-20 周 backlog
