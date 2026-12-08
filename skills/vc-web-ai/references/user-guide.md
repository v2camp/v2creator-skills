# vc-web-ai 上手引导

面向使用者的完整流程：怎么一次配好、每天怎么用、坏了怎么修。
所有结论都来自本机实测（macOS 26 / Chrome 158 / 2026-12-08），不是文档推演。

---

## 1. 它是什么，为什么不用 API Key

浏览器自动化直接操作**你自己的** Gemini / ChatGPT 网页版：点输入框、输入提示词、按回车、把生成结果抓成文件。
花的是你已有的网页版额度，不需要申请 API Key，也不产生按张计费。

代价是：依赖网页 UI 结构，平台改版就要跟着改选择器；生成图默认带平台水印。

---

## 2. 四种接入方式（先选一种）

| 方式 | 怎么接 | 要不要重新登录 | 备注 |
|---|---|---|---|
| **A. 宿主内置 / 已连接浏览器（首选）** | 先搜工具清单，按终端查具体调用链 | 不用（就是你已登录的 Chrome） | 零配置、不启新浏览器、不搬 cookie；**本机已跑通，见下** |
| **B. 宿主 MCP 浏览器** | 装 `@playwright/mcp`（`--extension` 复用登录态）或 `chrome-devtools-mcp` | 不用 | 各终端 MCP 配置见 [mcp-setup.md](mcp-setup.md) 第 3 节 |
| **C. 附加你自己启动的 Chrome** | 你自己跑一次带端口的启动命令（见下） | 不用（用你默认 profile） | 需重启一次 Chrome，且调试端口只在启动时生效 |
| **D. 专用 profile + 搬运登录态** | `./vc-run vc-web-ai login --from-local` | 不用（从你的 Chrome 复制 cookie） | 只复制 google/openai/chatgpt 三个站点的 cookie |
| **E. 专用 profile + 手动登录** | `./vc-run vc-web-ai login` | 要（在空 profile 里登一次） | 最隔离，但多一次登录 |

> **2026-11/12 调研结论**：绝大多数主流 Agent 都有内置或插件化浏览器能力，差异只在「内置程度」和「是否复用已登录会话」。
> Claude Code（`--chrome` / Playwright MCP）、Copilot（Agent Browser / Chrome 扩展）、Cursor、Cline、Gemini CLI、Codex、Devin、Antigravity 都有；
> TRAE 以 Web 预览为主、MCP 规划中；Aider 完全没有。逐终端调用链见 [mcp-setup.md](mcp-setup.md) 第 2 节。
>
> **判断「宿主没有浏览器工具」前先搜索工具清单**——浏览器工具常是延迟加载的，不在默认列表里。
> 本机曾凭默认清单没有就误判不可用，绕了一大圈才发现工具一直在。
>
> **选 A 还是 CLI？** 只要宿主有浏览器控制能力就走 A——它绕开下面 C/D/E 所有麻烦（调试端口、cookie 搬运、sandbox 降级）。
> 本 skill 的 `check`/`login`/`smoke` CLI 是给**纯终端、宿主无浏览器能力**时兜底用的。

### A：宿主浏览器连接器（首选，2026-12-08 实测跑通）

**前提**：WorkBuddy 设置 → Agent → 浏览器控制 → Chrome 扩展显示「已连接」（扩展 ID `ajnnogdfpilbhkeggdjlcokgglijmdde`）。

AI 侧的操作序列（无需用户跑任何命令）：

```
browsers_list                 → 找到 type=extension 的 Chrome（browser_id=2）
user_open_tabs(browser_id)    → 列出已开标签，找到/新建 Gemini 标签
tabs_claim(browser_id, tab_id)→ 接管标签（不 claim 不能截图/操作）
dom_cua_get_visible_dom       → 读 DOM，定位输入框
dom_cua_type / cua_execute    → 输入提示词、点发送
tab_screenshot                → 观察生成状态（网络慢时多轮询几次）
点击下载按钮                  → 图片落到 ~/Downloads
```

实测结果：用已登录的 Chrome 打开 Gemini，输入提示词并生成 1024×1024 红圆图，
一键下载得到 `Gemini_Generated_Image_6u9hyd6u9hyd6u9h.jpeg`（210KB）。
全程未启动新浏览器、未复制 cookie、未重新登录。

**踩坑（实测）**：
- 标签 ID 会变：上一轮的 `tab_id=10` 下一轮可能是 `1`，旧 ID 直接报 `tab does not exist`。
  每轮都先 `user_open_tabs` 重新发现，再 `tabs_claim`。
- 下载可能被浏览器判为「未确认」而卡在 `.crdownload`（本次另有一个 15MB 文件卡住），
  但主图本身已正常落盘；以 `Gemini_Generated_Image_*.jpeg` 为准。
- 网络慢时生成 + 下载都可能等几十秒，用截图/DOM 轮询确认状态，不要急着重发。

### B：附加你自己的 Chrome（没有浏览器连接器时的次选）

```bash
# 1) 退出当前 Chrome（会把窗口一起关掉）
osascript -e 'quit app "Google Chrome"'
# 2) 带调试端口重新启动，仍用你默认 profile —— 登录态原样带过来
open -na "Google Chrome" --args --remote-debugging-port=9333
```

然后告诉我，我直接附加到 9333 端口操作，不再启动任何新浏览器。

> 想完全不动日常 Chrome，就用独立 profile 起：
> ```bash
> "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
>   --remote-debugging-port=9333 \
>   --user-data-dir="$HOME/Library/Application Support/v2creator/chrome-profile"
> ```
> 这条在你的终端里跑，renderer 正常；同一个窗口顺手登录即可。

### C：搬运登录态（已验证）

```bash
./vc-run vc-web-ai login --from-local --platform gemini --timeout 15
```

它会：终止专用 profile 的旧实例 → 复制系统 Chrome 的 `Local State`（cookie 加密密钥）→
用 `sqlite3` 只把 `google.com` / `openai.com` / `chatgpt.com` 三个域的 cookie 复制进来 → 探测登录态。
本机实测导入了 104 条 cookie，直接得到 `logged_in`，不需要重新登录。

---

## 3. 三步上手（CLI 兜底路径，只需做一次）

```bash
cd skills/v2creator-skills

# ① 探测：有没有 Chrome、profile 是否初始化
./vc-run vc-web-ai check

# ② 登录：打开专用 Chrome 窗口，你在窗口里扫码/登录
./vc-run vc-web-ai login

# ③ 验证：真的生成一张图（会消耗 1 次额度）
./vc-run vc-web-ai smoke
```

三步都通了，之后直接进第 3 节。

### 阶段 ① `check` 读到什么

| 输出字段 | 含义 | 不满足时 |
|---|---|---|
| `installed` | 找到 Chrome 可执行文件 | 装 Chrome，或 `export VC_WEB_AI_CHROME_PATH=...` |
| `reachable` | 专用 profile 已初始化 | 跑 `login` |
| `authenticated` | 登录态（只有在线探测时才不是 `unknown`） | 跑 `login` 或 `smoke` |

`check` 只在**已有**调试端口时做在线探测，不会为此启动浏览器，所以它很便宜，可以随时跑。

### 阶段 ② `login` 做了什么

1. 用独立 profile 启动 Chrome（默认 `~/Library/Application Support/v2creator/chrome-profile`），**不碰你日常浏览器的登录态**；
2. 自动打开 Gemini 和 ChatGPT 两个标签页；
3. 每 10 秒轮询一次登录态，全部 `logged_in` 即退出，最长等 `--timeout` 秒（默认 300）。

登录态写在专用 profile 里，下次直接复用。想换账号就删掉该目录重跑 `login`。

```bash
./vc-run vc-web-ai login --platform gemini --timeout 600   # 只处理一个平台、多等一会儿
```

### 阶段 ③ `smoke` 验证什么

真实走一遍「输入提示词 → 等待生成 → 抓取图片 → 落盘」，产物打印在 stderr（默认系统临时目录下的 `v2creator-web-ai-smoke/`）。
只想确认登录态、不想花额度：`./vc-run vc-web-ai smoke --dry-run`。

---

## 4. 日常生图

```bash
# 默认 Gemini
./vc-run vc-web-ai generate --prompt "a flat red circle on white, minimal" --image out/cover.png

# 指定平台 / 放宽超时 / 保留窗口排查
./vc-run vc-web-ai generate --platform chatgpt --prompt "..." --image out/x.png --timeout 240 --keep-open
```

提示词建议直接从 [vc-styles 风格库](../../vc-styles/references/catalog.md) 取 Example Prompt；
Gemini 英文提示词更稳，ChatGPT 中英文都行。

要批量出图（3 张以上）、要参考图风格一致、要无人值守，改用 [vc-imagine](../../vc-imagine/SKILL.md)（API 通道）。

---

## 5. 故障排查

| 症状 | 原因 | 处置 |
|---|---|---|
| `check` 说「profile 尚未初始化」 | 还没跑过 `login` | 跑 `./vc-run vc-web-ai login` |
| `login` 说窗口没打开 / Chrome 立刻退出 | 宿主禁止子进程建 sandbox | 属于降级模式场景，见第 6 节；`login` 会自动重试降级参数 |
| 一直 `logged_out` | 窗口里没真正登录完，或登错账号 | 在窗口内完成登录（确认右上角出现头像），再等下一轮轮询 |
| `未找到输入框（页面结构可能已变更）` | 平台改版，选择器失效 | `./vc-run vc-web-ai inspect --platform gemini` 看快照，按第 7 节更新选择器 |
| `未在 Ns 内产出图片` | 当日额度用尽 / 提示词被拒 / 网络慢 | 先跑 `--dry-run` 确认登录态；放宽 `--timeout`；换平台试 |
| `检测到图片元素，但取不到图片数据` | 响应体已释放或跨域 | 直接重跑一次（脚本会自动回退到 DOM 抓取） |
| 拿到的图是旧图 | 复用了已有标签页 | 重跑 `generate`（会开新标签），或在窗口里新开对话 |

---

## 6. 降级模式（`--no-sandbox`）

某些宿主（含本会话所在的 WorkBuddy 沙箱环境）禁止 Chrome 子进程创建自己的 sandbox，日志里是：

```
sandbox initialization failed: Operation not permitted
aperitif: Failed to initialize sandbox
```

表现很有欺骗性——**浏览器级命令正常，renderer 全部假死**：
`Page.navigate` 200ms 返回，`Page.enable` / `Runtime.evaluate` 全部超时。看起来像脚本 bug，其实是 Chrome 的渲染进程没能起来。

`openBrowser` 会自动探一次 renderer（`Runtime.evaluate("1+1")`），不通就终止并用
`--no-sandbox --in-process-gpu` 重启，日志会打印「降级为 --no-sandbox 重启」。

**安全含义**：`--no-sandbox` 关掉的是 Chrome 自己的渲染进程沙箱，属于安全性让步。
它只作用于本技能专用的 profile（不装扩展、不逛第三方站点、只访问 google.com / chatgpt.com），
但仍应知道这是让步，不是默认配置。若你的环境本来能正常起 renderer，本技能不会降级。

手动覆盖：

```bash
export VC_WEB_AI_CHROME_ARGS="--disable-gpu --disable-gpu-sandbox"          # 强制不用 --no-sandbox
export VC_WEB_AI_CHROME_ARGS="--no-sandbox --in-process-gpu --disable-gpu"  # 强制降级
```

---

## 7. UI 改版后怎么修（维护）

```bash
./vc-run vc-web-ai inspect --platform gemini   # 打印 url / 可编辑元素坐标 / 按钮清单 / 首屏文本
```

- 输入框选择器：`lib/web-ai-browser.ts` 里的 `PICK_COMPOSER`（默认取「最靠下的可见 contenteditable」）；
- 登录判定：`LOGIN_PROBE`（Gemini 认「登录 / 登录即可保存活动记录 / Sign in」，ChatGPT 认「Log in / Sign up / 登录 / 注册」）；
- 发送兜底：`CLICK_SEND`（按 `aria-label` / `data-testid` 含 send|发送|submit 的按钮）；
- 取图兜底：`DOM_IMAGE_FALLBACK`（页面内最大的 `naturalWidth ≥ 200` 的图片）。

改完跑 `./vc-run vc-web-ai smoke --dry-run` 与 `npm test`，再 `npm run check:docs`。

---

## 8. 本机已验证记录（2026-12-08）

| 环节 | 结论 |
|---|---|
| `check` | Chrome 158.0.8127.108 被识别；profile 未初始化时正确给出 `login` 指引 |
| Chrome 启动 | 系统禁止子进程建 sandbox，renderer 假死；自动降级 `--no-sandbox` 后 `Page.enable` 2ms 返回 |
| 页面加载 | `inspect` 能打开 `https://gemini.google.com/app`，读到标题、2 个可编辑元素、21 个按钮 |
| 登录判定 | 未登录页含「登录」「登录即可保存活动记录」→ 正确判为 `logged_out` |
| 登录态搬运 | `--from-local` 从系统 Chrome 导入 104 条 cookie → `logged_in`（无需重新登录） |
| 生图 | Gemini 真实产出图片；取回文件按「响应体 → DOM fetch → 下载按钮 → 截图裁剪」四级兜底 |
| **浏览器连接器（方式 A）** | 扩展连上已登录 Chrome → 标签 claim → 输入提示词 → 生成 1024×1024 图 → 下载落盘（210KB），全程零配置、零新浏览器 |

---

## 9. 与其它通道的边界

| 通道 | 适用 |
|---|---|
| `vc-web-ai`（本 skill） | 单图 / 少量图、零成本、用自己账号 |
| `vc-imagine` | 批量、参考图一致、无人值守、有 API Key |
| `vc-cover-image` / `vc-article-illustrator` / `vc-xhs-images` | 业务编排层，出图委托上面两者 |
