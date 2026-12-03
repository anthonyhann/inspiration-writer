# 贡献指南 · Contributing

感谢你愿意参与灵感写手。这个项目首先服务一个很具体的目标：**让 AI 稳定产出能直接使用的图文和口播成稿**。提交前请先确认你的改动服务于这个目标，而不是增加一个新的展示模块。

## 开发环境

- Node.js >= 24
- pnpm 11.28.5
- macOS 13+ 或 Linux

```bash
pnpm install
pnpm dev
pnpm test
pnpm typecheck
pnpm build
```

桌面开发：

```bash
pnpm dev:desktop
```

## 分支与提交

- 分支：`feat/<topic>`、`fix/<topic>`、`docs/<topic>`、`chore/<topic>`。
- 提交信息使用 Conventional Commits：`feat: ...`、`fix: ...`、`docs: ...`、`test: ...`、`chore: ...`。
- 一个 PR 只解决一件事；避免把 UI 改版、重构和功能修复混在一起。

## 代码边界

- 内容变更统一走 `packages/core` 的 ops DSL；不要绕过时间线直接改状态。
- 模型输出必须经过现有解析、白名单与质量闸门；不要信任自由文本。
- 新增模型适配器放在 `packages/adapters`，不要写进页面组件。
- 新增写作规则优先做成可执行 Skill，而不是只改一段提示词。
- UI 以 `docs/自媒体工作台-UI-原型/v2/` 为第一真源；不要因为个人审美改导航、卡片结构、间距或动效曲线。
- 不在代码或文档里提交真实 API Key、账号、内容数据或本机隐私路径。

## 测试要求

- 涉及核心逻辑：补 `node:test` 单测。
- 涉及提示词/解析：至少覆盖正常输入、坏 JSON、缺失字段和越界输入。
- 涉及质量评分：补一个高分稿与一个低分稿的对照。
- PR 合并前必须通过 `pnpm test`、`pnpm typecheck`、`pnpm build`。

## PR 检查清单

- [ ] 说明要解决的问题，而不只是描述改了哪些文件
- [ ] 有可复现步骤或测试
- [ ] 没有提交密钥、SQLite、备份、`benchmark-output/` 或构建产物
- [ ] 没有复制竞对代码、提示词原文或视觉资产
- [ ] 文档与行为一致；未实现能力明确标注“规划中”
- [ ] 同意以 FSL-1.1-MIT 许可贡献本次改动

## Clean-room 纪律

本项目采用独立实现。以下内容**不能**直接复制进仓库：

- `dsh-media-desk` 的代码、提示词、资产（MIT，但我们选择不 fork）
- `dbskill` 的内容与提示词（All Rights Reserved）
- `moka` 的模板 CSS/视觉（无 LICENSE，默认 ARR）

可以借鉴架构思想与功能规格，但实现、文案、视觉必须自写。

## 报告问题

- 功能缺陷：使用 GitHub Issue，附复现步骤、期望行为、实际行为、系统版本。
- 安全问题：不要公开 Issue，见 [SECURITY.md](./SECURITY.md)。

## English

Contributions are welcome. Keep changes focused on the core goal: reliable, publish-ready Chinese content. Use Conventional Commits, add tests for core logic, run `pnpm test`, `pnpm typecheck`, and `pnpm build` before opening a PR, and never commit secrets or user data. By contributing, you agree to license your changes under FSL-1.1-MIT.
