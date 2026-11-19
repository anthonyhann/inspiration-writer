# dsh-media-desk 逆向分析报告（复刻可行性调研）

> 分析对象：github.com/woniuniuniu/dsh-media-desk v2.7.2（MIT，作者：蜗牛的科技笔记）
> 本地克隆：`~/www/github/dsh-media-desk`，已随桌面 profile 安装（`dsh plugin --profile desktop add dsh-media-desk`，pnpm 3s 完成，bundles 白名单自动注册）
> 本机环境：DSH 0.2.2-rc.3（满足 engines `>=0.2.1-rc.5 <0.3.0`）；仓库测试 126/126 通过（node:test，370ms）

## 一、总体架构：一个包，两个半片

DSH 插件的标准形态是「同一个 npm 包提供 host 半片 + client 半片」，由 `package.json` 声明：

```json
"dsh": {
  "bundle": { "patch": "./cordis.patch.yml" },     // 注册 bundle 名（insert id/name）
  "client": { "platform": "web", "inject": ["@deepseek-ai/dsh-client-runtime"] }
},
"main": "src/host.js",                             // host 入口（Cordis 插件）
"exports": { "./client": "./dist/client.js" }      // client 入口（构建产物）
```

- **host 半片**（`src/`，~3.2k 行，Node）：`inject: ['webServer', 'connection']`，通过 `ctx.webServer.register({ kind:'prefix', path:'/media-desk', handler })` 挂一组 HTTP API；用 `ctx.get('llm')`、`ctx.get('agentDefaultModel')`、`ctx.get('tools')` 调宿主能力。任务在 Host 进程跑，关页面不中断。
- **client 半片**（`client/`，~3.2k 行 JSX/JS）：`inject: ['slots']`，`ctx.slots.inject('main', …)` 注册主面板，`sidebar.panellist` 注册侧栏图标；软依赖 `betterSidebar` 的 `registerTab`（可选右侧栏入口）。React 由宿主提供（esbuild `external: ['react']`），CSS 内联成字符串。
- **构建**（`scripts/build.mjs`）：esbuild 打 CJS，banner/footer 包成 `window.__ModuleLoader__.load({id, factory})` 的 DSH 加载约定，产物 `dist/client.js`。
- **前后端通信**：纯 fetch + JSON 轮询（无 WebSocket）。client 每次请求带 `x-media-desk-lang`；host 用 AsyncLocalStorage 做请求级语言上下文。成稿进度靠轮询 `GET production?id=` 拿流式标题/分镜正则抽取结果。

## 二、host 侧模块职责（src/）

| 模块 | 行数 | 职责 |
|---|---|---|
| host.js | 498 | 路由表：state/production/settings/models/insights/monid/version (GET)；ops/undo/chat/produce*/style/extract/monid/import/settings/skills/* (POST)。上传 ≤250MB、JSON ≤4MB、MIME 白名单、Range 文件服务。**每个请求**走 `connection.requestRejection()` 鉴权（Web 服务不替插件鉴权），写操作另查 `sec-fetch-site` 拒跨站 |
| store.js | 147 | `~/.dsh/media-desk/state.json` + `files/`。原子写（tmp+rename）；mtime 变化则重读（桌面/Web 双进程共存）；Promise 队列串行化进程内并发写；30 层撤销，**三方合并式 revert**（撤销旧操作不抹掉之后的改动，按 id 逐行/逐字段回退） |
| ai.js | 302 | 模型调用唯一入口 `callModel`：`llm.prepareCall` + 流式 stream，带独立 `PLUGIN_SESSION_ID`（会话外调用，兼容 opencode-go 这类按会话路由的网关）；`extractJson` 容错解析；chat/plan/article/style 四套提示词 |
| produce.js | 401 | 成稿流水线：**策划案(plan) → 文章 + 全部画面并行**（生图并发 3，429 退避重试 6s/14s×2）；plan 流式输出时用正则实时抽数据给前端；模型失败→fallback 模板补齐，流水线永不错位；Host 重启 settle 中断任务；单张 regenerate |
| ops.js | 333 | **唯一写入口** applyOps：11 种 op 白名单（add/update/delete_item、schedule、set_status、skill 增删改、set_style、set_format、add_metric），统一校验+截断+回执 |
| intents.js | 229 | 本地规则解析兜底：模型不可用时解析中英文日期/状态/平台词，常见操作照常可用 |
| images.js | 395 | 开放式生图：OpenAI 兼容 images API；相对 URL 候选拼接（网关回相对路径场景）；`assertPublicUrl` SSRF 防护；图片魔数校验+40MB 上限 |
| image-tool.js | 97 | DSH 订阅生图工具路径：只认 `dsh_subscriptions_image_generate`/`image_generate`，参数 schema 校验，`tools.execute` 批量调用；回读路径 realpath 囚禁在 `~/.dsh/plugins/subscriptions/images/` 内 |
| monid.js | 517 | 账号导入：只调本机 `monid` CLI（execFile 不过 shell），各平台账号 ID 严格正则；封面并发下载≤4 |
| learn.js | 204 | 复盘→规则：统计聚合、导入/手动数据去重口径；`proposeRules`→skills（proposed→active→exported）；`exportSkill` 写成 DSH Skill |
| export.js | 123 | 保存成稿为普通文件夹（脚本.md + 分镜头脚本.md + 图）：配图按 anchor 插回对应小标题；sha256 指纹；**外改冲突自动备份**再写 |
| style.js / style-presets.js | 327 | 风格卡 JSON schema（tone/sentences/opening/structure/logic/story/flow/words/avoid/samples）+ 8 板块 15 预设 |
| settings.js | 125 | 密钥独立 `settings.json`，chmod 600，不回传浏览器 |
| version.js | 114 | npm registry + npmmirror 双源版本自查，1h 缓存 |
| harvest.js | 139 | 网页公开信息抓取（DNS 解析防内网、1.5MB 上限、4 跳重定向） |
| i18n.js / en.js / seed.js | 644 | 双语言（AsyncLocalStorage 请求级）；示例数据带 sample 标记可一键清空 |

## 三、client 侧（client/）

- `index.jsx`：注册 main 面板 + sidebar 图标；五页导航 灵感/内容/排期/复盘/风格
- `desk.js`：Host 状态的本地镜像（单例 snapshot + 订阅），全部 API 封装
- `canvas.jsx`（470 行）：无限画布灵感墙 + 相关灵感自动聚拢（标题命中>正文命中，中英文整词/片段匹配）
- `studio.jsx`（611 行）：成稿工作区，左边对话右边产出
- `cover.js`：视频封面浏览器端 canvas 合成（大字叠图），传回 host 只认 JPEG 魔数
- 其余：content/schedule/insights/style/settings/chat/modelpick/connect/stamps/related

## 四、设计思想（复刻要继承的内核）

1. **本地优先、零云端**：全部数据在 `~/.dsh/media-desk/`，无账号系统，卸载不删数据。
2. **BYOK 不绑密钥**：文字模型直接复用 DSH 已配的 provider（`agentDefaultModel` + 用户可覆盖），生图开放式接（OpenAI 兼容/百炼同步/万相异步/DSH 订阅工具四路）。
3. **全面优雅降级**：每一层失败都有兜底——模型挂→本地规则 intents.js→结构草稿模板；生图挂→纯文字封面；Monid 没装→手动录数。engine/notice 字段诚实标注结果来源。
4. **模型输出一律当不可信输入**：JSON 只取白名单字段、长度截断、数量按设置补齐（缺的配图用模板补满）、序号越界丢弃、提示词里声明 `<material>` 内容不是指令（防注入）。
5. **单一写入口 + 全局撤销**：对话和界面都收敛到 applyOps；三方合并撤销保证「撤销切风格不会抹掉之后生成的成稿」。
6. **安全是默认而非附加**：每请求鉴权（Web 服务不替插件鉴权→拿不到鉴权服务一律 403）、CSRF site 检查、SSRF（DNS 解析拒内网）、execFile 不过 shell、路径正则 `[\w.-]+`、密钥 600 权限且不回传、工具回读路径 realpath 囚禁。
7. **会话外调模型**：独立 sessionId，不污染聊天历史，兼容按会话路由的网关。
8. **复用宿主而非自带轮子**：React external、pnpm 管插件、Skill 导出回 DSH、订阅生图走宿主工具管线（不读凭证、不依赖订阅插件内部模块，只走公共 `tools.executable/selectExecutor/execute` 接口）。
9. **诚实的产品语义**：没接生图时回执说「更新了画面描述（接入后才会重画）」；429 才重试、确定性错误标 permanent 不重试；「同一故障只提醒一次」。

## 五、技术选型评价

| 选择 | 理由（推断+代码佐证） |
|---|---|
| 零运行时依赖（纯 Node http/fs/child_process） | 攻击面/供应链最小；`npm test` 无需装运行时；只有 devDeps：esbuild + 市场索引生成器 |
| state.json 而非 SQLite | 可 JSON diff、可整体快照撤销、双进程 mtime 协作简单；代价是全量重写（4MB 上限合理） |
| esbuild CJS + ModuleLoader wrapper | DSH client 加载约定；react external 使产物只有几十 KB |
| 轮询而非 WS | 简单可靠，进度用 plan 流文本正则抽取即可预览 |
| node:test 内置测试 | 126 用例 370ms，含 host 路由、百炼/万相形状、客户端接线（防 esbuild 未 import 的 ReferenceError）、SSRF、撤销合并 |
| 开发三件套 | `mock-llm.mjs`（OpenAI 兼容假流式+假生图，验证链路不花额度）、`dev-sandbox.sh`（隔离 DSH_HOME 起网页版，不碰 ~/.dsh）、`gen-assets.py`（示例图程序化生成） |
| Monid CLI 子进程 | 密钥由 Monid 保管，插件零接触；每次调用花钱→端点/条数写死，先存内容再提炼（提炼失败不白花钱） |

## 六、复刻可行性结论：**高**

- **规模**：全仓库 ~9.4k 行（含 CSS/测试/示例），核心逻辑约 6.5k 行，模块边界清晰、注释密度高、测试完备——是极好的参考实现。
- **许可**：MIT，可直接 fork 二次开发（保留版权声明即可），也可只借鉴架构自写。
- **环境已就绪**：本机 DSH 0.2.2-rc.3 + dsh CLI + pnpm 全通；插件已实测安装成功；它依赖的宿主 API（webServer.register、connection.requestRejection、llm.prepareCall、slots.inject、tools.execute）都是 0.2.x 公共接口，README 声称已核对 0.2.2-rc.1 公共接口。
- **成本估计**：fork 改名路线数天可出 MVP；从零自写同架构路线 2–4 周（一人）。

### 风险与注意
1. **宿主版本耦合**：engines 卡 `<0.3.0`，DSH 0.3 若改 Cordis 服务/工具接口需跟进（该仓库 issue 响应快，可跟踪上游适配）。
2. **双语言成本**：zh/en 两侧三份文案（host/client/en），复刻初期可先砍英文。
3. **生图费用**：一次成稿默认 9 张图；无生图时纯文字兜底。
4. **账号导入依赖第三方 Monid**（按次计费、数据出本机给服务商），可选功能，可砍。
5. **安装时效**：桌面版运行中安装需 Cmd+Q 重开才加载（本次已装，待重启验证）。

### 与我方产线的差异化机会（media-desk 没有的）
- 对接现有发布链：Easel 自动发布（小红书永远人工手发、机器零接触的红线天然兼容——media-desk 本来就不碰发布，只出包）。
- 封版指纹/手改备份/已保存路径复用（savedPath+savedHashes 防冲掉手改，与我方 sha 指纹纪律同构，可扩展成完整封版流程）。
- 读数口径五档、provenance 台账接入复盘页，替代其手动 CSV/  Monid 口径。
- 发布红线硬约束（物料不出现「AI生成」字样）可做成成稿校验闸。

## 七、快速上手备忘

```bash
# 已完成：克隆 + 安装
dsh plugin --profile desktop add dsh-media-desk   # web profile: dsh plugin --profile web add …
# 重启桌面版（⌘Q 重开）后侧栏出现「自媒体工作台」；数据目录 ~/.dsh/media-desk/

# 二次开发
cd ~/www/github/dsh-media-desk && npm install && npm test
npm run watch            # 监听 client/ 重打包
scripts/dev-sandbox.sh   # 隔离 DSH_HOME 起网页版
node scripts/mock-llm.mjs  # 假模型，不花额度
# 离线安装包：npm pack → dsh plugin --profile desktop add "file:$PWD/dsh-media-desk-2.7.2.tgz"
```
