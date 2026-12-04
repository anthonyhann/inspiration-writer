# 灵感写手 · 邮箱验证码接入方案

> 版本：v0.2（2026-12-04）
> 状态：**本地版已实现**；云端 auth-edge / Ed25519 短时凭证仍未实现。
> 当前基线：注册需要 6 位邮箱验证码；挑战存本机 SQLite；Provider 支持 `console`（开发）、SMTP、Resend；发信密钥通过环境变量注入。本文保留云端方案的长期设计。

## 0. 已实现（v0.2）

- `POST /api/auth/email/send`：生成 6 位验证码，10 分钟有效，60 秒重发限制，每小时 5 次、每天 20 次。
- `POST /api/auth/register`：必须带 `challengeId` + `code`，验证成功后才创建本机账号。
- 验证码只存 scrypt 哈希 + 随机 salt；成功后立即消费，最多尝试 5 次。
- 注册页：发送按钮、60 秒倒计时、6 位输入框、开发模式自动填入、错误/过期/限流提示。
- 找回密码：同一验证码挑战 + 新密码；重置后所有旧会话失效并创建当前设备新会话。
- Provider：`console`（本地开发）、`smtp`（阿里云 DirectMail SMTP / 企业邮箱 / Resend SMTP）、`resend`（HTTP API）。
- 环境变量见 `.env.example`；`pnpm dev` 自动读取根目录 `.env`，macOS 打包版读取 `~/Library/Application Support/灵感写手/.env`，也支持 `IW_ENV_FILE`。
- 打包版默认 `NODE_ENV=production` 并禁用 console；仅本地测试可显式 `IW_ALLOW_CONSOLE_EMAIL=1`，不要公开分发。
- 尚未实现：云端 auth-edge、Ed25519 短时凭证、临时邮箱黑名单、IP 维度限流。

## 1. 结论

**生产环境首选：阿里云邮件推送 DirectMail + 云端验证码边缘服务。**

原因：

- 国内收件箱（QQ 邮箱、163、企业微信邮箱）通常比海外服务更稳，适合首发中文创作者。
- DirectMail 单发 API 支持 100 请求/秒；每个主账号有 2,000 封一次性免费额度、每日 200 封免费额度；超出后按 USD 0.29 / 1,000 封计费。首轮公测足够。
- 不需要把 AccessKey 放进桌面端。云端服务持有密钥、生成验证码并签短时凭证；本机只负责验证签名和创建本机账号。
- 相比短信，邮件服务不需要短信签名/模板审核链；但仍需要阿里云账号实名校验、发信域名归属验证、SPF/MX 和 DKIM 配置。

**开发/应急备选：Resend。**

- API 简单，免费 3,000 封/月、100 封/天，适合海外测试与域名已托管在 Cloudflare 的场景。
- 中国大陆邮箱送达率和到达时间需要实测，不作为首发主通道。

**不作为首发首选：Amazon SES。**

- 价格低，但新账号默认在 sandbox：只能发给已验证地址，200 封/天、1 封/秒；申请 production access 通常要等待审核，不适合作为当前最短路径。

## 2. 为什么不能由桌面端直接发邮件

Electron 安装包里的任何 AccessKey/API Key 都能被提取。若桌面端直接调用 DirectMail/Resend：

- 发信密钥会随安装包公开，可能被盗刷；
- 无法可靠限制同一邮箱/IP 的发送频率；
- 无法在客户端做可信的验证码校验；
- 邮件模板和退订/投诉处理难以集中管理。

因此采用：

```text
桌面端 Web UI
  → 本机 Hono（127.0.0.1）
    → 云端 auth-edge（HTTPS）
      → DirectMail API
```

云端只处理：

- 邮箱验证码挑战；
- 发信频率与风控；
- 发信服务密钥；
- 邮箱验证通过的短时签名凭证。

云端不处理：

- 用户密码；
- 灵感、成稿、排期、发布内容；
- 模型密钥；
- 本地 SQLite 数据。

## 3. 候选服务对比

| 服务 | 免费额度 | 生产门槛 | 国内送达 | 适合度 |
|---|---:|---|---|---|
| 阿里云 DirectMail | 2,000 封一次性；200 封/天 | 账号实名、发信域名验证、SPF/MX、DKIM 申请 | 首选 | **主通道** |
| Resend | 3,000 封/月；100 封/天 | 验证自有域名；测试地址只能发测试收件人 | 需实测 | 海外/备用 |
| Amazon SES | 按量，约 $0.10/1,000 封 | 新账号 sandbox；申请 production access | 需实测 | 第二阶段 |
| SendGrid | 视套餐 | 发信域名/发送者验证 | 需实测 | 不优先 |
| 自建 SMTP | 服务器成本 | 端口 25、IP 信誉、退信处理 | 很难保证 | 不推荐 |

官方依据：

- DirectMail 发送方式与 API 速率：<https://www.alibabacloud.com/help/en/direct-mail/getting-started/three-mail-sending-methods>
- DirectMail 配额与免费额度：<https://www.alibabacloud.com/help/en/direct-mail/product-overview/limits>
- DirectMail 计费：<https://www.alibabacloud.com/help/en/direct-mail/billing-methods>
- DirectMail 发信域名与 DKIM：<https://help.aliyun.com/en/direct-mail/domain-name-configuration-faqs.md>
- DirectMail SingleSendMail API：<https://www.alibabacloud.com/help/en/direct-mail/api-dm-2015-11-23-singlesendmail>
- Resend 价格与额度：<https://resend.com/pricing>、<https://resend.com/docs/knowledge-base/account-quotas-and-limits>
- Resend Node.js 发送：<https://resend.com/docs/send-with-nodejs>
- AWS SES sandbox/生产权限：<https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html>

## 4. 发信域名准备

建议使用独立二级子域，避免验证码邮件影响主域邮箱：

```text
发信域名：notice.inspirationwriter.com
发信地址：灵感写手 <no-reply@notice.inspirationwriter.com>
回复地址：support@inspirationwriter.com
```

DirectMail 需要配置：

1. 域名归属 TXT；
2. SPF；
3. MX；
4. DKIM：向 DirectMail 申请公钥，官方文档标注约 1–3 个工作日；
5. DMARC：先 `p=none` 观察，再切 `quarantine`；
6. 控制台创建发信地址并验证。

上线前检查：

```bash
dig +short TXT notice.inspirationwriter.com
dig +short MX notice.inspirationwriter.com
dig +short TXT default._domainkey.notice.inspirationwriter.com
dig +short TXT _dmarc.notice.inspirationwriter.com
```

不要开启邮件点击追踪链接，验证码邮件不需要追踪，也会增加域名/备案复杂度。

## 5. 云端服务设计

建议新增 `apps/auth-edge`（Hono + SQLite，单实例足够）：

```text
POST /v1/email/challenges
  body: { email, purpose: "register" | "reset_password", deviceId }
  202:  { challengeId, expiresIn: 600, retryAfter: 60 }

POST /v1/email/challenges/:id/verify
  body: { code, deviceId }
  200:  { verificationToken, expiresIn: 120 }

GET /v1/health
```

### 5.1 验证码挑战

- 6 位数字，使用 `crypto.randomInt` 生成；
- 10 分钟有效；
- 只存 HMAC 后的验证码，不存明文；
- 新验证码发出时，旧 challenge 立即失效；
- 最多尝试 5 次；
- 验证成功后 challenge 立即消费，不可再次验证；
- 验证成功后签发 120 秒 Ed25519/JWT 凭证：

```json
{
  "iss": "auth.inspirationwriter.com",
  "aud": "inspiration-writer-local",
  "sub": "邮箱 HMAC",
  "email": "user@example.com",
  "purpose": "register",
  "jti": "chal_xxx",
  "iat": 1760000000,
  "exp": 1760000120
}
```

桌面端只内置公钥；私钥只在云端。

### 5.2 云端数据

```sql
email_challenges(
  id TEXT PRIMARY KEY,
  email_hmac TEXT NOT NULL,
  email_cipher TEXT NOT NULL,       -- AES-GCM，短时保存，便于重发/审计
  purpose TEXT NOT NULL,
  code_hmac TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  request_ip_hmac TEXT,
  device_id TEXT
);

email_send_events(
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  email_hmac TEXT NOT NULL,
  request_ip_hmac TEXT,
  device_id TEXT,
  provider TEXT NOT NULL,
  provider_message_id TEXT,
  status TEXT NOT NULL,
  error_code TEXT
);
```

挑战记录 24 小时后清理；发送事件保留 30 天，不含明文邮箱、验证码或正文。

## 6. 限流与风控

首版最低要求：

- 同一邮箱：60 秒内不能重发；每小时最多 5 次；每天最多 20 次；
- 同一 deviceId：每小时最多 10 次；
- 同一公网 IP：每小时最多 30 次；
- 全局：每天 500 次验证码邮件上限，超过后返回“稍后再试”并告警；
- 同一 challenge：5 次错误后锁定；
- 错误提示统一为“验证码无效或已过期”，不透露邮箱是否已注册；
- 生产环境禁止固定验证码；
- 开发环境允许 `ConsoleEmailProvider` 把验证码写进服务端日志，但只在 `NODE_ENV !== "production"` 且显式设置 `IW_EMAIL_PROVIDER=console` 时启用。

邮箱格式只做基础 RFC 校验和长度限制；不发信给明显的一次性邮箱域名（首版可先维护 20–50 个常见临时邮箱域名黑名单）。

## 7. 本地服务与前端改造

### 7.1 本机 BFF

新增接口：

```text
POST /api/auth/email/send
  { email, purpose, deviceId }
  → 云端创建 challenge

POST /api/auth/register
  { email, password, challengeId, code, remember, deviceId, deviceName }
  → 本机调用云端 verify
  → 验证通过后才创建 local_accounts 与 session

POST /api/auth/reset-password
  { email, newPassword, challengeId, code, deviceId }
  → 云端 verify
  → 本机更新 password_hash，注销其他会话
```

登录仍然只要求邮箱 + 密码；不要每次登录都发验证码。

### 7.2 本机数据

`local_accounts` 增加：

```sql
email_verified_at TEXT
verification_provider TEXT
verification_jti TEXT
```

`verification_jti` 用于本地防重放：同一个云端验证凭证只能注册/重置一次。

### 7.3 UI

注册页增加：

- 邮箱验证码输入框（6 位数字，`autocomplete="one-time-code"`）；
- “发送验证码”按钮；
- 60 秒倒计时；
- 发送成功后提示“验证码已发送，10 分钟内有效”；
- 错误态区分：发送失败、验证码错误、验证码过期、频率限制；
- 不伪造“已发送”状态，邮件服务失败必须显式提示。

找回密码流程复用同一验证码挑战；验证成功后允许设置新密码。若用户从未在本机创建账号，则提示“本机没有这个账号”。

## 8. 邮件服务适配器

```ts
interface EmailProvider {
  sendVerification(input: {
    to: string
    code: string
    expiresMinutes: number
    challengeId: string
  }): Promise<{ providerMessageId: string }>
}
```

实现：

- `AliyunDirectMailProvider`：DirectMail `SingleSendMail` API；
- `ResendProvider`：备用/海外测试；
- `ConsoleEmailProvider`：仅本地开发。

环境变量：

```text
IW_EMAIL_PROVIDER=aliyun-directmail
ALIYUN_DM_ACCESS_KEY_ID=
ALIYUN_DM_ACCESS_KEY_SECRET=
ALIYUN_DM_REGION=cn-hangzhou
ALIYUN_DM_ACCOUNT_NAME=no-reply@notice.inspirationwriter.com
ALIYUN_DM_FROM_ALIAS=灵感写手
AUTH_ED25519_PRIVATE_KEY=
IW_AUTH_API_BASE=https://auth.inspirationwriter.com

# 本机只持有公钥
IW_AUTH_ED25519_PUBLIC_KEY=
```

邮件模板：

```text
主题：[灵感写手] 邮箱验证码 123456
正文：验证码 10 分钟内有效。如非本人操作，请忽略这封邮件。
```

HTML 和纯文本双版本；不包含用户内容、模型 Key 或本地路径。

## 9. 失败与降级

- DirectMail 失败：返回可读错误，客户端允许用户稍后重试；不写“验证成功”。
- 云端不可用：注册/找回密码暂停，已有账号的登录、写稿、导出不受影响。
- 邮件延迟：使用 10 分钟有效期；页面提供重新发送，但受 60 秒冷却。
- 供应商限流：指数退避并记录请求 ID；不要无限重试。
- 退信/投诉：记录 provider message ID；后续接 DirectMail 统计接口或 webhook。

## 10. 测试与验收

### 自动化测试

- 验证码格式、过期、错误次数、一次性消费；
- 同一邮箱/IP/device 的限流；
- 生产环境禁用固定验证码；
- JWT 签名、audience、purpose、过期时间；
- 本地防重放 `verification_jti`；
- DirectMail provider 用 mock HTTP 测试请求体与错误映射；
- E2E：发送验证码 → 注册 → 登录 → 退出 → 重新登录；找回密码 → 旧密码失效。

### 真实送达测试

至少覆盖：

- QQ 邮箱；
- 163 邮箱；
- Gmail；
- Outlook；
- 一个企业域名邮箱。

验收门槛：

- 验证码邮件 10 分钟内到达可用邮箱；
- 同一 challenge 只能成功一次；
- 60 秒内重复点击不会重复发信；
- 连续错误 5 次后锁定；
- 日志、安装包和前端源码中不存在 DirectMail AccessKey；
- provider 故障时不出现假成功。

## 11. 实施顺序与工期

| 阶段 | 工作 | 预计 |
|---|---|---:|
| P0 | 确认域名/主体，开通 DirectMail，创建发信域名，提交 DKIM | 0.5 天 + 等待 1–3 工作日 |
| P1 | `auth-edge` 骨架、challenge 表、ConsoleProvider、JWT | 1 天 |
| P2 | DirectMail adapter、邮件模板、限流、日志 | 1–1.5 天 |
| P3 | 本机 BFF、注册/找回密码流程、前端验证码 UI | 1–1.5 天 |
| P4 | 安全测试、E2E、真实邮箱送达、部署与监控 | 1 天 |

**工程总工期约 5–6 个工作日**，外加 DirectMail 域名/DKIM 审核等待。

## 12. 上线前置清单

- [ ] 选定域名并完成 DNS 控制权确认；
- [ ] 开通阿里云 DirectMail，确认账号实名要求；
- [ ] 创建 `notice.<domain>` 发信域名；
- [ ] 配置 TXT/SPF/MX/DKIM/DMARC；
- [ ] 申请 DKIM 公钥并完成解析；
- [ ] 创建 `no-reply@notice.<domain>`；
- [ ] 配置云端 ECS/HTTPS/域名；
- [ ] 配置 DirectMail AccessKey 到云端环境变量，不进入桌面包；
- [ ] 设置每日预算/额度告警；
- [ ] 运行 QQ/163/Gmail/Outlook 送达测试；
- [ ] 完成验证码错误、过期、重放、限流测试；
- [ ] 更新隐私文案：云端仅处理邮箱验证码，不保存内容。

