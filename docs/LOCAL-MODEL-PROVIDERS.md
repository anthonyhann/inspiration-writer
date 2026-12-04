# 本地模型接入方案

> 目标：设置页同时支持 **BYOK API 直连** 和 **使用电脑上已登录的本机 CLI / 网关**。  
> 原则：不读取、不复制 CLI 的 Keychain 或登录令牌；不把“能选”当成“能调通”。

## 1. 两种接入模式

```text
设置 › 模型与绑定
├─ API 直连 (BYOK)
│  └─ OpenAI 兼容：DeepSeek / 豆包 / 自定义
└─ 本机 CLI
   ├─ Magpie 本机网关（HTTP，OpenAI 兼容）
   ├─ Codex CLI（本机订阅）
   ├─ Claude Code CLI（本机订阅）
   └─ 自定义 CLI（stdin → stdout）

Multica：检测到，但它是 agent 调度器，不是模型 completion API。
```

图片模型是独立配置：设置 › 模型连接 › 图片模型（BYOK）。它调用 OpenAI 兼容
`/images/generations`，不占用文字模型配档；生成文件写本机
`data/files/generated/`。详见 [图片模型接入](./IMAGE-GENERATION.md)。

### API 直连

- 设置页只保留一套「自定义 OpenAI 兼容」配置，不再为 DeepSeek / 豆包各建一条通道。
- 用户填写 Base URL、模型名、API Key；DeepSeek / 火山方舟 / OpenAI 只作为快速填入示例。
- Key 写入 `data/secrets.json`，权限 `0600`。
- 走现有 `OpenAiCompatibleAdapter`，支持 `/chat/completions` 流式。
- 自动修正常见端点：`ark.cn-beijing.volces.com/api/plan` → `/api/plan/v3`，
  `/api/coding` → `/api/coding/v3`，DeepSeek / OpenAI 根域名 → `/v1`。
- 测试连接失败时展示 HTTP 状态、服务端错误信息和端点提示，不再只显示 `HTTP 401`。

### Magpie 本机网关

Magpie 会把 Codex、Claude Code、OpenCode 等已登录 CLI 统一暴露成 OpenAI 兼容网关。

- 默认地址：`http://127.0.0.1:3425/v1`
- 发现文件：`~/.config/magpie/gateway.json`
- 模型发现：`GET /v1/models`
- 本地默认不需要 Key；如果网关开了 Key，再填“网关 Key”
- 写稿、渠道定稿都走同一个网关；不读取 Magpie 保存的登录令牌

### Codex CLI

使用用户已经登录的 Codex：

```bash
codex exec --json \
  --skip-git-repo-check \
  --sandbox read-only \
  --ephemeral \
  -m <可选模型> -
```

- 工作目录：每次新建的空临时目录
- 只读沙箱，不加载仓库上下文
- prompt 从 stdin 进入
- 解析 JSONL 中的 `item.completed / agent_message`
- 真实模型调用在点击成稿时发生；设置页检查只跑 `--version`

### Claude Code CLI

```bash
claude -p \
  --output-format json \
  --no-session-persistence \
  --tools "" \
  --model <可选模型>
```

- `--tools ""` 关掉全部内置工具，但保留用户设置里的 Magpie / 登录配置（`--restricted` 会忽略这些设置，不能用于此场景）
- prompt 从 stdin 进入
- 解析 JSON 的 `result`，兼容 Claude Code 2.x 输出的数组事件格式
- 当 Claude Code 指向本机 Magpie（`127.0.0.1:3425`）且没有显式模型时，自动传入 `group/cheap-first`，避免继承无效的 `unrecognized_model` 别名
- 不读取 OAuth/Keychain；CLI 自己维护登录态

### 自定义 CLI

契约：**prompt 从 stdin 进入，正文从 stdout 返回**。

- 命令必须是可执行文件或 PATH 中可找到的程序
- 参数按空格拆分，最多 20 个
- 工作目录是空临时目录
- 如命令需要把 prompt 放进参数，可使用 `{prompt}` 占位符
- 自定义命令的安全责任由用户承担，设置页会明确提示

### Multica

Multica 是“本地 agent 运行时 + 任务调度器”，不是模型 completion 服务。当前 CLI 没有 `multica run "prompt"` 这类非交互成稿子命令。

因此：

- 检测到 Multica 时显示“不可直连”
- 不把 Multica 的 agent 任务伪装成模型调用
- 推荐路径：用 Magpie 接管底层 Codex/Claude 模型，或直接选 Codex / Claude CLI
- 后续如需 Multica Agent，需要单独接它的 Chat/Task API，而不是混进模型 provider

## 2. 代码结构

```text
packages/shared
  ProviderConfig / ProviderInput / LocalRuntimeInfo

packages/adapters
  createAdapter()
    ├─ OpenAiCompatibleAdapter（API / Magpie）
    ├─ CliAdapter（Codex / Claude / 自定义）
    └─ MockAdapter（结构草稿）

apps/server
  local-runtimes.ts
    ├─ 检测 Magpie gateway.json + /v1/models
    ├─ 检测 codex / claude / multica 可执行文件
    └─ 检查本机命令与网关
  secrets.ts
    ├─ 兼容旧版扁平 BYOK secrets.json
    └─ 新增 local mode、runtime、command、args

apps/web
  Settings › 模型与绑定
    ├─ API 直连 / 本机 CLI 双模式
    ├─ 本机运行时选择
    ├─ Magpie 模型 datalist
    ├─ 自定义命令
    └─ 通道台账（动态状态）
```

## 3. 配置与降级

### 用途绑定

设置页的「用途绑定」按节点保存，不共用一条只读配置：

```json
{
  "modelRoutes": {
    "outline": "magpie",
    "write": "claude",
    "proofread": "current",
    "summary": "current"
  }
}
```

- `outline`：两遍式成稿的第 1 遍（事实、标题、配图/分镜规划）。
- `write`：第 2 遍正文，以及 6 个渠道版定稿。
- `proofread` / `summary`：当前只持久化，接入对应节点后生效；不假装已执行。
- `current`：跟随「模型与绑定」里当前生效的 BYOK / 本机配置。
- `magpie` / `codex` / `claude`：使用检测到的本机网关或 CLI。
- `custom`：仅在当前 provider 已保存为自定义 CLI 时可用。

用途绑定在修改当下写入本机 SQLite；切换运行时不改用户已选的节点路由。某个路由运行时不可用（例如 Codex 未安装）时，生成任务回退当前 provider，并在任务上标记 `degraded=true`；如果当前 provider 也未配置，再落到结构草稿。

`secrets.json` 兼容旧格式：

```json
{
  "mode": "local",
  "transport": "api",
  "runtime": "magpie",
  "baseUrl": "http://127.0.0.1:3425/v1",
  "model": "group/cheap-first",
  "apiKey": ""
}
```

CLI：

```json
{
  "mode": "local",
  "transport": "cli",
  "runtime": "codex",
  "command": "/Users/me/.nvm/versions/node/.../bin/codex",
  "model": "",
  "args": []
}
```

执行顺序（每个用途独立）：

```text
用途绑定的路由
  → 不可用/未安装
  → 当前 provider
  → 失败/超时
  → MockAdapter 结构草稿
  → 页面明确标注「已降级」
```

不会把 CLI 失败写成成功；路由回退与结构草稿都会在产出元数据里标记 `degraded`。

计费边界：**BYOK API、本机 CLI、Magpie 与结构草稿都不消耗 3 次试用**；用户使用的是自己的 Key 或本机订阅。额度预留给未来的官方托管模型。

## 4. 安全边界

- 不读取 Codex/Claude/Magpie 的 Keychain、OAuth token、auth.json
- CLI 在空临时目录运行，结束后删除
- Codex 只读沙箱；Claude 使用 `--tools ""` 关闭内置工具
- 子进程不经过 shell，命令与参数分开传给 `spawn`
- 输出有上限，错误只保留尾部摘要
- 自定义 CLI 明确提示“以当前用户权限运行，风险自负”
- Magpie 网关仅访问本机 loopback 地址

## 5. 验收清单

- [x] 设置页可切换 API / 本机 CLI
- [x] 自动检测 Magpie、Codex、Claude、Multica、自定义
- [x] Magpie 读取真实 `/v1/models`，默认选 `group/cheap-first`
- [x] Multica 明确标为不可直连
- [x] 本机 CLI 保存绝对命令路径
- [x] 生产链走 `createAdapter()`，不绕过两遍式成稿
- [x] 用途绑定可编辑、即时保存，并按大纲/写稿节点分别解析
- [x] 路由不可用时回退当前连接并标记降级
- [x] 原有 BYOK 配置自动兼容
- [x] 命令/网关检查不调用真实模型
- [ ] 下一阶段：Magpie Key 权限细分、CLI 模型列表、Multica Chat API
