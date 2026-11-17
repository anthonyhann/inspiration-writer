# 灵感写手 · Inspiration Writer

> 从一句灵感到成稿、出图、排期、发布——**独立的多 harness 自媒体创作工作站**。

不依附任何单一 agent 工具：单机网页版服务，浏览器直接用；任意 MCP-capable agent
（DeepSeek Harness / opencode / Codex / Claude Code / Kimi Code / MiniMax Code…）配一条
MCP URL 即可嵌入操作。内容即工程：每一步修改都是确定的操作记录，落在时间线上，看得见、回得去。

## 核心理念

1. **一站式代码式生产**——把内容当可读的代码和结构化数据：编辑像工程师改代码，只改该改的地方；时间线上每步亮出来，一句话改回来
2. **五步创作流程**——说清想法 → 整理内容 → 助理动手（文字/配图/模板排版）→ 一起修改（时间线可见、可回退）→ 确认交付
3. **本地优先**——数据在本机 SQLite，无云端依赖；密钥隔离存储
4. **多 harness 嵌入**——MCP 是公共底座（工具/数据层），浏览器 UI 面向人，两层解耦
5. **模型自选**——LLM 绑定配置：WorkBuddy / 豆包（火山方舟）/ DeepSeek / OpenAI 兼容 / Anthropic 兼容，逐用途绑定（写稿/改稿/生图/摘要）

## 模块

灵感墙 · 内容（成稿工作区）· 排期 · 复盘 · 风格 · **账号管理** · **Skill 技能** · **模板库** · **热点雷达** · **发布中心** · **LLM 绑定配置**

发布中心三通道：Easel API 自动（支持的平台）→ ego-lite 浏览器 computer use 半自动（合规敏感平台：机器备料到发布页，发布按钮由用户本人点，遇风控即停转人工）→ 人工出包兜底（包+手发指引+回执，永远保留）。

## 快速开始（M0 骨架）

```bash
pnpm install
pnpm test     # 内核：ops DSL + 时间线，node:test 原生 TS
```

## 许可

FSL-1.1-MIT（[LICENSE](./LICENSE)）：source-available，禁竞品商用；发布两年后自动转 MIT。

## 文档

- [一期方案](./docs/PLAN.md) —— 范围、架构、里程碑、风险
