---
name: vc-web-ai
description: >-
  网页版 AI 生图通道：通过本地 Chrome + CDP 操作 Gemini / ChatGPT 网页版，无需 API Key，按「探测→登录→验证→生图→维护」五阶段引导，未就绪时输出 nextSteps。Use when: generate images with Gemini Nano Banana, generate images with ChatGPT, use free web AI image generation, API is unavailable or too expensive, or the user asks 「用网页版生图」「免 key 生图」. This is the PREFERRED image channel; fall back to vc-imagine (API) only for batch generation or when web login is unavailable.
version: 1.0.0
metadata:
  openclaw:
    homepage: https://github.com/v2camp/v2creator-skills#vc-web-ai
    requires:
      anyBins:
        - bun
        - npx
---

# vc-web-ai：网页版 AI 生图通道

用浏览器自动化操作用户自己的 Gemini / ChatGPT 网页版生成图片，**不需要 API Key**，消耗的是用户已有的网页版额度。

## 第一原则：优先用宿主内置浏览器能力

**动手前先探测宿主（IDE / Agent）是否已有浏览器控制能力。有就用它，本 skill 的 CLI + CDP 只作兜底。**
理由：宿主能力直接复用已登录浏览器，零配置、不启新进程、不受 sandbox 限制；CDP 路线要处理端口、沙箱降级、登录态搬运，踩坑密集。

```
宿主有内置/已连接浏览器工具？ ──有──→ 用它，按终端查具体调用链
        └─没有──→ 宿主支持 MCP？ ──是──→ 装 @playwright/mcp 或 chrome-devtools-mcp
                        └─否──→ 本 skill 的 CLI + CDP 五阶段
```

> **判断前先搜索工具清单**：浏览器工具常是延迟加载的，不在默认列表里。
> 搜 `browser` / `浏览器` / `chrome` / `tab` / `playwright`，不要凭默认清单 absence 就断言不可用。

完整对照表（WorkBuddy / Claude Code / Copilot / Cursor / Cline / Gemini CLI / Devin / TRAE 等）
与各自调用链见 [references/mcp-setup.md](references/mcp-setup.md)。

## 生命周期（仅兜底路径：宿主无浏览器能力时按顺序执行，未就绪时输出 nextSteps）

| 阶段 | 命令 | 成功判据 | 失败时 |
|---|---|---|---|
| 1 能力探测 | `./vc-run vc-web-ai check` | `installed: true`（找到 Chrome） | 装 Chrome，或设 `VC_WEB_AI_CHROME_PATH` |
| 2 登录（一次性） | `./vc-run vc-web-ai login` | 两平台都 `logged_in` | 在弹出窗口内登录后重跑 |
| 3 验证 | `./vc-run vc-web-ai smoke` | 真实产出 1 张图并落盘 | 按 `nextSteps`：额度 / `inspect` / 降级参数 |
| 4 生图 | `./vc-run vc-web-ai generate --prompt "…" --image out.png` | `ok: true` + `file` | 同阶段 3 |
| 5 维护 | `./vc-run vc-web-ai inspect --platform gemini` | 能读到输入框 / 按钮快照 | 按快照更新 `lib/web-ai-browser.ts` 选择器 |

> `smoke --dry-run` 只确认登录态、不消耗额度；`generate --keep-open` 保留窗口便于排查。
> 完整上手与故障处理见 [references/user-guide.md](references/user-guide.md)。

## 使用前准备（按优先级选，先测宿主能力）

| 优先级 | 方式 | 命令 / 入口 | 是否需重新登录 |
|---|---|---|---|
| **1 首选** | 宿主内置 / 已连接浏览器 | 先搜工具清单，再按 [mcp-setup.md](references/mcp-setup.md) 对应终端的调用链操作 | 否 |
| 2 | 宿主 MCP 浏览器 | `npx @playwright/mcp@latest`（`--extension` 复用已登录 Chrome）| 否 |
| 3 | 附加用户自启的 Chrome | 用户跑 `--remote-debugging-port=9333` 启动，本 skill 自动附加 | 否 |
| 4 | 搬运系统 Chrome 登录态 | `./vc-run vc-web-ai login --from-local` | 否 |
| 5 | 专用 profile 手动登录 | `./vc-run vc-web-ai login` | 是 |

**有宿主能力就走第 1 条**：不启新浏览器、不搬 cookie、不受 sandbox 限制。
第 3–5 条只在纯终端、宿主无浏览器能力时用；Chrome 调试端口只能在启动时开启，已运行的 Chrome 无法事后附加。
详见 [references/user-guide.md](references/user-guide.md) 第 2 节。

## 核心原则

1. **宿主能力优先，再考虑自己起浏览器**：先搜工具清单，别凭默认列表 absence 就断言不可用。
2. **外部浏览器 > 内置浏览器**：内置浏览器（Electron 内嵌 Chromium）通常**不走系统代理**，海外站点访问可能 403；优先用宿主提供的外部浏览器桥接（Chrome 扩展），复用用户已配置代理、已登录的 Chrome。
3. **先探测再动手**：走 CLI 时先跑 `check`，不要假设 Chrome、登录态、端口可用。
4. **让用户自己登录**：不自动登录、不提取 Cookie；用户在已登录浏览器里操作最稳。
5. **页面驱动**：每步先读 DOM 状态再操作，不硬编码易变的类名。
6. **耐心等待但别用 wait_for**：生图通常 10–40 秒。Chrome 扩展桥接下 `browser_wait_for` 有 ~30s 硬限，超过就用 **轮询 while + `await setTimeout`** pattern（见各平台详细指南）。
7. **不伪造结果**：拿不到图就如实报失败并给下一步，绝不编造「已生成」。

## 平台差异

| 平台 | 入口 | 图片模型 | 发送方式 | 等待策略 | 下载路径 | 备注 |
|---|---|---|---|---|---|---|
| Gemini | `https://gemini.google.com/app` | Nano Banana / Imagen | Enter 键即可 | `browser_wait_for` 稳定 | 直链 / 右键保存 | 免费额度较高，中文提示词可用 |
| ChatGPT | `https://chatgpt.com/` | DALL-E 3 | **DOM 点 `aria-label="发送"` 按钮**（Enter 可能被 React 吞） | **轮询 while**（wait_for ~30s 硬限） | 大图 → 全屏 dialog → "下载"按钮 | blob URL；免费版 20-40s；文件名是中文描述 |

> **详细操作与踩坑见**：[chatgpt-image-generation.md](references/chatgpt-image-generation.md)、[gemini-image-generation.md](references/gemini-image-generation.md)

## 提示词建议

- 从 [vc-styles 风格库](../vc-styles/references/catalog.md) 选风格，直接复用其 Example Prompt。
- Gemini 用英文提示词效果更稳；ChatGPT 中英文均可。
- 明确风格、尺寸、背景；一次不满意就重跑或改提示词。

## 与 API 通道的分工

| 场景 | 用哪个 |
|---|---|
| 日常单图 / 少量图，想零成本 | **本 skill**（网页版） |
| 批量（3 张以上）、需要参考图一致性、无人值守 | [vc-imagine](../vc-imagine/SKILL.md)（API） |
| 网页版未登录且用户不想登录 | 回退 `vc-imagine` |

## 环境变量

| 变量 | 作用 | 默认 |
|---|---|---|
| `VC_WEB_AI_PROFILE_DIR` | 专用 Chrome profile 目录 | `~/Library/Application Support/v2creator/chrome-profile`（macOS） |
| `VC_WEB_AI_DEBUG_PORT` | CDP 调试端口 | `9333` |
| `VC_WEB_AI_CHROME_PATH` | 指定 Chrome 可执行文件 | 自动探测 |
| `VC_WEB_AI_CHROME_ARGS` | 覆盖启动参数（空格分隔） | `--disable-gpu --disable-gpu-sandbox` |

## 风险提示

- 操作的是**官方网页版**，不是第三方接口；不发凭据、不外传 Cookie，登录态只存在本机专用 profile。
- 自动化可能违反平台条款；生成内容默认带平台水印，商用前自行确认。
- 宿主若禁止 Chrome 子进程建 sandbox，本 skill 会自动降级为 `--no-sandbox` 启动（详见 user-guide「降级模式」）；这是本机安全性上的让步，仅对专用 profile 生效。

## Progressive Disclosure

- [references/user-guide.md](references/user-guide.md) - **上手引导、故障排查、已验证结论**
- [references/browser-tips.md](references/browser-tips.md) - 浏览器自动化技巧
- [references/gemini-image-generation.md](references/gemini-image-generation.md) - Gemini 生图细节
- [references/chatgpt-image-generation.md](references/chatgpt-image-generation.md) - ChatGPT 生图细节
- [references/troubleshooting.md](references/troubleshooting.md) - 常见问题
- [references/mcp-setup.md](references/mcp-setup.md) - **宿主浏览器能力对照、各终端具体调用链、MCP 配置（动手前先读）**

## See Also

- 完整视觉风格库 → [vc-styles](../vc-styles/SKILL.md)
- API 生图（批量 / 参考图）→ [vc-imagine](../vc-imagine/SKILL.md)
