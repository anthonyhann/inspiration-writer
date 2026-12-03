# 安全策略 · Security Policy

## 支持版本

| 版本 | 支持 |
|---|---|
| 0.1.x | ✅ 安全修复 |
| < 0.1 | ❌ |

## 报告安全问题

请不要在公开 Issue 中披露安全问题。优先使用 GitHub 的 **Private vulnerability reporting / Security Advisory**：

1. 打开仓库的 **Security** 标签页。
2. 选择 **Report a vulnerability**。
3. 提供影响版本、复现步骤、影响范围和建议修复方向。

如果无法使用私密报告，请通过维护者 GitHub 主页所列的非公开联系方式联系，并注明“安全报告”。

## 重点关注

- API Key、会话令牌、本机密钥文件泄漏
- 认证绕过、越权访问、路径穿越
- SSRF、任意文件读写、命令注入
- 模型输出导致的 XSS、Markdown/HTML 注入
- 备份/恢复、导入导出中的隐私泄漏
- 本机 CLI 调用的参数注入与工作目录逃逸

## 设计约定

- 密钥只写本机 600 权限文件，UI 只回显掩码。
- 所有内容变更走 ops DSL 白名单。
- 本机服务默认绑定 `127.0.0.1`。
- 不收集遥测，不上传内容。
- 模型不可用时降级并标记，不伪造成功。

## English

Please report vulnerabilities privately via GitHub Security Advisories or the maintainer's non-public contact. Do not open a public issue with exploit details. We prioritize credential leaks, auth bypass, path traversal, SSRF, command injection, XSS, and privacy leaks in backup/import/export.
