# 更新日志

## 3.11.0 - 2026-12-08

### 新增

- **`vc-web-ai` 从 prompt 驱动升级为可执行通道**：新增 `check` / `login` / `smoke` / `generate` / `inspect` 五个子命令，与四个发布 skill 同一套「阶段 + 成功判据 + 失败下一步」写法（五阶段：探测 → 登录 → 验证 → 生图 → 维护）。
- **`scripts/lib/web-ai-checks.ts`**：`checkWebAi` / `smokeWebAi` 复用 `PlatformCheck` / `SmokeResult` 结构（`Platform` 增加 `gemini` / `chatgpt`），未就绪时输出可执行的 `nextSteps`；配 13 项假依赖测试。
- **`skills/vc-web-ai/scripts/lib/web-ai-browser.ts`**：基于 `vc-chrome-cdp` 的浏览器驱动，含专用 profile 管理、登录态探测、提示词输入、图片响应体抓取（`Network.getResponseBody`）与 DOM 抓取兜底。
- **`references/user-guide.md`**：面向用户的上手引导与故障排查表，含「降级模式」安全说明与 UI 改版的维护步骤。

### 修复

- **宿主禁止 Chrome 子进程建 sandbox 时 renderer 假死**：表现为 `Page.navigate` 正常、`Page.enable` / `Runtime.evaluate` 全部超时（日志 `sandbox initialization failed: Operation not permitted`）。`openBrowser` 现在先探 renderer，不通则自动用 `--no-sandbox --in-process-gpu` 重启并打印降级告警。
- **中文界面下登录态误判**：旧判定只认 `Sign in`，Gemini 已登录页与未登录页都可能带输入框，会把未登录误判为已登录。改为同时识别「登录 / 登录即可保存活动记录 / Log in / Sign up」，以上下文文本为准。

## 3.10.0 - 2026-12-07

### 新增

- **四个发布 skill 新增 `stats` 子命令**：统一输出 `account / period / metrics / limitations / nextSteps`。小红书取创作者中心近 7 天与账号互动；抖音统计作品与点赞/评论/分享；公众号调 `user/get` 与 `datacube`；飞书递归统计空间/文档/目录。
- **`platform-stats.ts` 与 5 项 fixture 测试**：覆盖四平台解析与失败分支。

### 变更

- **发布 skill 统一「八阶段生命周期」**：安装 `check` → 配置 → 验证 `smoke` → 选题 → 发布 → 互动 → 统计 `stats` → 维护。每个阶段在 SKILL.md 里都有命令、成功判据、失败下一步。
- **只保留一张能力表**：去掉“运营”这个虚阶段，选题/互动/维护与统计并列；平台不支持的阶段明确标“未开放 API”。
- **公众号优先级回正**：官方 API 为首选，第三方 MCP 仅可选；`stats` 遇 `48001` 时给出"去后台查看"的指引而非报错。
- **补充公众号官方能力矩阵** `references/official-capabilities.md`：确认官方无公众号 CLI / MCP；个人主体自 2025-07 起被回收 `freepublish` 等接口权限；开发密钥迁至微信开发者平台。

## 3.9.0 - 2026-12-07

### 新增

- **四个 skill 新增 `smoke` 子命令**：真实只读连通检查（飞书列知识库、抖音列作品），无账号/未安装时输出 `skipped` 并 exit 0，不伪装通过。
- **未就绪时输出 `nextSteps` 配置指引**：`check` / `smoke` 会打印「装 CLI、放凭据、加白名单、重跑」的具体步骤，不再只报 skipped。
- **抖音官方 CLI 实机验证**：`douyin-open-cli v1.0.12` 安装、扫码登录成功（`logged_in: true`）、`video list` 只读通过，smoke 返回 `authenticated: true`。
- **小红书 MCP 实机打通**：走 SSH clone 源码，用本机 Go 编译官方 v2.8.0（未走第三方镜像），启动 `:18060`，扫码登录成功；`smoke` 通过 MCP `check_login_status` 返回 `authenticated: true`。
- **`smokeXhs` 真实确认登录态**：新增 MCP JSON-RPC 调用（initialize → tools/call），不再只探端口。
- **`smokeWechat` 真实验证凭据与白名单**：调用官方 token 接口；`40164` 时自动解析出口 IP，并提示加 `/24` 网段（官方支持）。
- **公众号实机验证**：凭据 + IP 白名单生效，`smoke` 返回 `authenticated: true`（已取得 access_token）。
- **smoke fixture 测试**：`platform-checks.test.ts` 增至 14 项，覆盖飞书/抖音 smoke 的成功与跳过分支。

### 修复

- **抖音凭证有效期描述纠偏**：原文档写“约两周”，实测 `auth login --complete` 返回 `expires_at` 约 6 小时；改为以 `expires_at` 为准，禁止假设长期有效。

## 3.8.0 - 2026-12-07

### 新增

- **平台检查适配器 `scripts/lib/platform-checks.ts`**：统一输出 `platform / tool / vendor / risk / installed / authenticated / reachable / riskNote`，依赖注入（exec / probe / readFile），可离线用 fake 测试。
- **四个 skill 新增 `check` 子命令**：`./vc-run <skill> check` 输出 JSON 到 stdout、风险提示到 stderr，退出码 0（可用）/ 1（缺安装或配置）。
- **fixture 测试 `scripts/lib/platform-checks.test.ts`**：10 项，覆盖四平台可用/缺失分支与风险字段完整性。

### 变更

- **公众号发布优先级修正为合规优先**：`官方 API → CDP → 第三方 MCP（可选）`。第三方 MCP 会把 AppID/Secret 交给本地进程，默认不作首选。
- **全链路风险提示**：四个 `SKILL.md` 增加「风险提示」节；公众号 MCP 参考文档加合规警告；`README.md` 新增「发布通道与合规风险」矩阵；仓库根 `AGENTS.md` 发布区同步。
- **小红书明确标注高风险**：`xiaohongshu-mcp` 与薯格均为第三方、非官方接口，check 输出 `risk: high`。

## 3.7.1 - 2026-12-07

### 修复（发布 skill 审查反馈）

- **`vc-publish-xhs`**
  - help 命令名 `note` → `xhs-post`，与真实脚本一致；`cdp-guide.md` / `posting-guide.md` 同步去掉多余 `note` 参数
  - 删除未实现的 EXTEND.md 配置承诺（`DEFAULT_TAGS` / `DEFAULT_LOCATION` / `DRAFT_MODE`），只保留真实支持的环境变量
  - `--check` 不再引用不存在的 `check-paste-permissions.ts`，改为复用 `findChromeExecutable` 并在检查后退出
  - `--tag` 上限统一为 10，超出截断并提示
- **`vc-publish-wechat`**
  - `wechat-api` 遇到未知 `--foo` 参数时输出 warning，不再静默吞掉 value
  - `check-permissions` 移除过时的 bun 检查（运行器已支持 tsx）
- **`vc-run`**
  - 运行时选择改为 bun → 本地 tsx → `npx -y bun`，无 bun 时不再卡在交互确认
- **`vc-publish-douyin`**
  - 发布流程新增「命令校正」步骤，首次使用先读 `-h`，避免文档 flag 与版本不符
- **测试**
  - 新增 `scripts/lib/publish-skills.test.ts`（19 项），覆盖 frontmatter、文档链接、wechat dry-run 与参数校验、xhs help/check/配置一致性、vc-run 运行时、feishu 子命令、douyin URL

## 3.7.0 - 2026-12-07

### 新增

- **新 skill `vc-publish-feishu`**（v1.0.0）：发布到飞书知识库 / 云文档。优先 `lark-cli` Shortcuts（`docs +create --doc-format markdown`、`docs +media-insert`、`wiki +node-list` / `+move`），降级 `larksuiteoapi/lark-mcp`；含落点选择、图片占位补图、返回值解析与 EXTEND.md 配置。
- **新 skill `vc-publish-douyin`**（v1.0.0）：通过抖音开放平台 2026-12-03 上线的官方 `douyin-open-cli` 投稿到个人账号。含官方安装脚本、非阻塞扫码（`auth login --begin/--complete`）、视频/封面上传、`--dry-run` → 用户确认 → `--yes` 硬闸门。明确不使用模拟点击类灰色自动化。

### 变更

- **`vc-publish-xhs` 1.2.0 → 1.3.0**：MCP 参数补齐新版 `at_users` / `schedule_at` / `is_original` / `visibility` / `products`，标注版本差异；新增薯格 MCP 桌面端（合规预审 + 定时排期 + 两级权限）作为可选增强。
- **`vc-publish-wechat` 1.56.1 → 1.57.0**：新增「MCP 优先」路径与 `references/mcp-integration.md`，覆盖 gzh-mcp / wechat-mp-mcp-server / wechatmp-publish-mcp / redcao-mcp；强化「创建草稿 → 人工确认 → 发布」闸门，保留 API / CDP 降级。
- **文档同步**：`README.md`、`skills/README.md`、仓库根 `AGENTS.md` 的发布 skill 清单与触发词；skill 总数 15 → 17。

## 3.6.0 - 2026-09-25

### 新增（vc-writer 写作能力升级）

对照外部优秀写作 skill 的可迁移机制（口吻规格、技法库、改写对照、四层质检），**不移植任何单一作者人格**：

- **`references/voice.md` 口吻规格**：七维口吻档案（价值观/读者关系/判断句型/转场口癖/情绪标点/绝对禁区/开头收尾签名）+ 通用 AI 味禁区 + 示例档案（few-shot，可替换）
- **`references/writing-qc.md` 四层写作质检**：L1 硬性规则 → L2 风格 → L3 内容 → L4 可读性终审 + 报告模板；与 `vc-content-review` 划清边界（文风结构 vs 发布合规）
- **`references/craft.md` 技法库**：亲自下场、人物画像、知识随手掏、升番、回环、对立面承认等 12 条可选技法，按文类取 2–4 种
- **`references/rewrite-examples.md` 改写对照**：6 组「AI 初稿 → 人工改写 → 差异点」（求职/职场域 few-shot）

### 变更

- **`references/stages.md` 修复并写全**：消除「See original SKILL.md」断链；补 Outline/Draft schema、验收标准、与兄弟 skill 边界表
- **`SKILL.md`**：触发词加厚（含模糊「帮我写 / 用我的风格写」）；新增「角色边界」（经历与核心判断必须由人提供，禁止编造）；挂接新 references；CLI 说明改为「以 prompt 驱动为准」
- **`prompts/*`**：outline/draft 均挂 voice 与 stages；draft 跑 writing-qc，并对照 rewrite-examples
- **vc-writer `version` 0.3.0 → 0.4.0**

## 3.5.0 - 2026-07-18

### 新增
- **新 skill `vc-styles`**（Tool Wrapper 模式）：统一图像风格库，为所有生图/配图 skill 提供标准化的视觉风格定义
  - 收录 **49 种视觉风格**，覆盖技法/媒介、情绪/氛围、设计范式、特殊/创意、漫画专用五大分类
  - 从 git 历史恢复了 v3.2.0 重构中删除的 infographic（20种）、comic（5种艺术风格）、slide-deck（4种独有风格）的风格定义
  - 统一了所有风格文件格式：Atmosphere → Color Palette → Visual Elements → Style Rules → Example Prompt → Best For
  - 提供 `references/catalog.md` 风格总目录，含分类索引和场景推荐表
  - 遵循 Skill 设计最佳实践：SKILL.md 作为"索引+执行协议"，具体风格定义按需从 references/styles/ 加载

### 变更
- **所有视觉类 skill 添加 vc-styles 引用**：vc-article-illustrator、vc-cover-image、vc-xhs-images、vc-imagine、vc-web-ai 均在文档中指向统一风格库
- **marketplace.json 注册 vc-styles**，总 skill 数从 14 增至 15
- **vc-web-ai 生图指南更新**：补充 ChatGPT contenteditable 输入框的正确操作方式（execCommand）、分享浮层下载路径、快速参考 JS 片段，大幅降低浏览器自动化摩擦

### 架构改进
- 采用 Tool Wrapper 设计模式：风格定义作为共享资产集中管理，上层 skill（Generator/Pipeline）按需引用
- 消除风格定义的重复维护：未来新增/修改风格只需更新 vc-styles 一处
- 渐进式加载：Agent 先看到 SKILL.md 索引，需要时再加载具体风格文件，不浪费上下文

### IDE 兼容性改进
- **文档去品牌化**：将文档中 AI 助手代称从"Claude"统一改为"AI 助手"，消除对特定 IDE 的品牌依赖
- **多 IDE 安装说明**：README 提供 TRAE / Claude Code / Cursor 三种安装方式
- **`.claude-plugin/` 明确定位为兼容层**：不再作为唯一安装方式，TRAE 通过 `.agents/skills/` 自动扫描加载
- **新增 `docs/ide-compatibility.md`**：详细说明各 IDE 的支持情况、Skill 加载方式、MCP 配置方法
- **SKILL.md 命名规范扩展**：skill name 字段禁止包含 "trae"/"cursor" 等 IDE 名，文档要求 IDE 中立
- **`CLAUDE.md` 更新**：标题改为"AI 开发指南"，明确说明文件名遵循 Claude Code 约定但内容面向所有 AI IDE

## 3.4.0 - 2026-07-18

### 破坏性变更
- **移除 `vc-gemini-web`**：基于反向工程的 Gemini Web API skill 因维护成本过高被移除，替换为更可靠的浏览器自动化方案。
- **生图引擎优先级调整**：网页 AI（`vc-web-ai`）现在是所有图片生成的**默认首选**。API 方式（`vc-imagine`）降为次选。
- **混元 DashScope 从自动 fallback 中移除**：由于生图效果不佳，DashScope 不再作为自动 fallback 选项。用户仍可通过 `--provider dashscope` 主动指定使用。

### 新增
- **新 skill `vc-web-ai`**：通过浏览器自动化使用 Gemini/ChatGPT 网页版生图，无需 API Key
  - 零代码、零维护 — 依赖 IDE 内置浏览器 MCP（如 TRAE 的 `integrated_browser`）或 `@playwright/mcp`
  - 同时支持 Gemini（Nano Banana / Imagen）和 ChatGPT（DALL-E）网页生图
  - 优先级探测：优先使用 IDE 内置浏览器工具，不存在时再安装 @playwright/mcp 作为备选
  - 包含完整的双平台操作指南、浏览器自动化技巧、MCP 配置指南和故障排查文档
  - 经过真实场景测试验证：Gemini 和 ChatGPT 生图成功率 100%
- **统一图片生成优先级策略**：新增 `docs/image-generation-priority.md`，为所有视觉类 skill 定义标准的引擎选择策略
- **更新所有图片生成约定**：`vc-xhs-images`、`vc-cover-image`、`vc-article-illustrator` 均遵循新的优先级顺序

### 变更
- **图片生成策略**：网页 AI（免费、浏览器方式）现在是所有视觉 skill 的首选；API 方式仅用于批量生成、参考图、或网页方式不可用时
- **vc-imagine provider 自动选择顺序调整**：新顺序为 Google → OpenAI → Azure → OpenRouter → Replicate → Seedream → MiniMax → Jimeng（DashScope 已从自动检测中移除）
- **vc-imagine 版本升级至 1.57.0**：更新描述说明其次要定位；大多数场景优先使用 vc-web-ai
- **零额外依赖**：在 TRAE 等内置浏览器 MCP 的 IDE 中开箱即用
- **维护成本大幅降低**：不再需要维护 Cookie 提取、SNlM0e token 解析、签名逻辑等反向工程代码

## 3.3.0 - 2026-07-17

### 破坏性变更
- **vc-writeflow → vc-writer**：重命名以更简洁。移除 X/Twitter 平台支持，仅保留 xhs 和 wechat。
- **vc-xhs-pipeline → vc-pipeline**：从小红书专属升级为双平台通用编排器，同时支持小红书和微信公众号。
- **统一命名规范**：
  - `vc-post-to-wechat` → `vc-publish-wechat`（publish-{平台} 模式）
  - `vc-post-to-xhs` → `vc-publish-xhs`（publish-{平台} 模式）
  - `vc-markdown-to-html` → `vc-convert-markdown-to-html`（convert-{from}-to-{to} 模式）
- **发布前硬闸门**：两个平台的流水线在发布前都强制执行 review 阶段：
  - `vc-content-review`（合规+事实核查+链接健康）— critical 级别问题阻塞发布
  - `vc-compress-image`（WebP 压缩）— 图片必须压缩后才能发布
  - `vc-format-markdown`（仅公众号）— 发布前必须排版格式化
- **公众号流水线**（5 阶段）：mining → writing → visuals（封面+配图）→ review（排版+审核+压缩）→ publishing
- **小红书流水线**（5 阶段）：mining → writing → imaging → review（审核+压缩）→ publishing
- 状态文件 schema 升级至 v4.0.0：新增 platform 字段、平台差异化阶段数组、review 阶段产物
- 新增文件：`references/hard-gates.md`、`references/platforms/xhs.md`、`references/platforms/wechat.md`
- 移除 vc-content-review 中的 X/Twitter 红线规则文件（x-redlines.md）
- CLI 参数：`--platform` / `-p` 接受 `xhs`（默认）或 `wechat`

## 3.2.0 - 2026-07-17

### 破坏性变更
- **聚焦两大核心平台：小红书 + 微信公众号**。移除 7 个平台专属和低使用频率的 skill：
  - `vc-post-to-x` — X/Twitter 发布（非目标平台）
  - `vc-post-to-weibo` — 微博发布（非目标平台）
  - `vc-markdown-to-thread` — X 推文串转换（仅服务于 vc-post-to-x）
  - `vc-multi-publish` — 多平台一键分发（仅 2 个平台，各有独立流水线）
  - `vc-slide-deck` — 幻灯片/PPT 生成（与小红书+公众号内容形态不匹配）
  - `vc-comic` — 知识漫画生成（非核心内容形式）
  - `vc-infographic` — 单张信息图生成（已由 vc-xhs-images 和 vc-article-illustrator 覆盖）

### 精简后
- **剩余 14 个 skill**，全部直接服务于小红书 + 公众号内容生产链路
- 小红书链路：vc-content-mining → vc-writeflow → vc-xhs-images → vc-post-to-xhs（或 vc-xhs-pipeline 一键走完）
- 公众号链路：vc-content-mining → vc-writeflow → vc-markdown-to-html → vc-post-to-wechat（配 vc-cover-image + vc-article-illustrator 做视觉）

## 3.1.0 - 2026-07-17

### 破坏性变更
- **移除 6 个非核心 skill**：`idea-radar`、`post-analytics`、`translate`、`x-to-markdown`、`yt-transcript`、`url-to-markdown` — 与核心内容创作发布无直接关联
- **全部 21 个剩余 skill 统一使用 `vc-` 前缀**，与 super-creator 品牌命名空间保持一致：
  - `article-illustrator` → `vc-article-illustrator`
  - `comic` → `vc-comic`
  - `compress-image` → `vc-compress-image`
  - `content-mining` → `vc-content-mining`
  - `content-review` → `vc-content-review`
  - `cover-image` → `vc-cover-image`
  - `format-markdown` → `vc-format-markdown`
  - `gemini-web` → `vc-gemini-web`
  - `imagine` → `vc-imagine`
  - `infographic` → `vc-infographic`
  - `markdown-to-html` → `vc-markdown-to-html`
  - `markdown-to-thread` → `vc-markdown-to-thread`
  - `multi-publish` → `vc-multi-publish`
  - `post-to-wechat` → `vc-post-to-wechat`
  - `post-to-weibo` → `vc-post-to-weibo`
  - `post-to-x` → `vc-post-to-x`
  - `post-to-xhs` → `vc-post-to-xhs`
  - `slide-deck` → `vc-slide-deck`
  - `writeflow` → `vc-writeflow`
  - `xhs-images` → `vc-xhs-images`
  - `xhs-pipeline` → `vc-xhs-pipeline`

### 流水线变更
- 内容流水线从 8 阶段精简为 6 阶段（移除 idea-radar 发现和 post-analytics 数据回收）
- 从 pipeline 文档中移除"X URL 转换 Skill 选择指南"章节

### 说明
- 用户配置目录 `.super-creator/<skill-name>/` 保持不变（使用短名称，用户更友好）
- `screenshots/` 资源目录已移除（原风格截图目录，无实际引用）
- 所有文档和引用已同步更新

## 3.0.1 - 2026-05-13

### 变更
- 重命名 skill 目录 `xiaohongshu-images` → `xhs-images`，与项目整体命名风格保持一致
- 重命名 skill 目录 `youtube-transcript` → `yt-transcript`，统一使用缩写命名
- 同步更新所有交叉引用（docs、scripts、marketplace.json，共 33 个文件）

### 运维
- 新增 `docs/release.md` — 标准化发布流程文档
- 新增 `docs/operations/version-management.md` — 版本策略及一致性检查说明
- 新增 `.githooks/pre-commit` — 每次 commit 前自动执行版本一致性检查

## 3.0.0 - 2026-05-12

### 重大架构重构
- **意图导向路由器 (Intent-based Router)**：重构全部 24 个 skill，遵循“意图优先”设计。
- **语义化命令行 (`vc-run`)**：在项目根目录引入统一入口。Agent 现在通过 `./vc-run <skill> <script>` 调用，无需手动解析路径。
- **渐进式披露 (Progressive Disclosure)**：
  - 将所有 `SKILL.md` 瘦身至 30 行以内（仅保留核心意图和常用命令）。
  - 将超过 10,000 行的技术细节、参数表和工作流迁移至各 skill 目录下的 `references/` 文件夹。
- **自愈环境 (Self-healing Environment)**：
  - 在自动化脚本中集成了 CDP 端口冲突自动清理（自动杀掉残留 Chrome 进程）。
  - 统一支持 `--check` 参数，实现一键环境自检。

## 2.1.0 - 2026-04-29

### 变更
- 品牌重塑完成：统一使用 `super-creator` 品牌
- 所有 skill 添加 `vc-` 前缀
- 重命名 workspace 包为 `vc-md`、`vc-fetch`、`vc-chrome-cdp`
- 运行时配置目录统一为 `.super-creator/`
- 环境变量前缀统一为 `SC_*`

### 维护
- 升级了 6 个技能（slide-deck, infographic, article-illustrator, cover-image, xhs-images, comic）中的 101 个设计参考文件
- 为设计风格增加了 `## 氛围`（Atmosphere）叙述和 `### 避免`（Avoid）反模式
- 增加了 `## 示例提示词`（Example Prompt）以便直接生成图像
