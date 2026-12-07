---
name: vc-publish-xhs
description: 发布图文笔记到小红书（小红书 / RedNote / XHS），优先通过 xiaohongshu-mcp（本地 HTTP :18060）调用 publish_content，也支持薯格 MCP 桌面端的合规预审与定时发布；MCP 不可用时降级到 Chrome CDP 脚本，仍失败则生成手动发布手册。当用户要求「发小红书」「发红书」「publish to XHS」「MCP 发小红书」，或手上有 vc-xhs-images 产出待发布时使用。
version: 1.3.0
---

# 发布到小红书（Publish to Xiaohongshu）

通过 xiaohongshu-mcp（首选）或 Chrome CDP 自动化发布图文笔记。

## 发布方式优先级

`xiaohongshu-mcp` → 薯格 MCP（可选，定时/预审） → Chrome CDP 脚本 → 手动发布手册

- **MCP（首选）**：AI 助手直接调用工具，无本地脚本。工具列表与完整参数见 [references/mcp-integration.md](references/mcp-integration.md)。发布前先 `check_login_status`，未登录则 `get_login_qrcode` 扫码。
- **CDP 降级**：MCP 不可用时运行 `./vc-run vc-publish-xhs xhs-post --title "标题" --caption "正文" --image img1.png --image img2.png`。
- 两种方式都失败时生成 `PUBLISH-MANUAL.md` 供手动发布。

## Intents

- **图文/视频发布**：发布图片+文案笔记，可选封面、话题标签、@用户、定时、可见范围、带货商品
- **登录态管理**：检查状态、扫码登录、重置 cookies
- **CDP 降级**：MCP 不可用时通过 Chrome 自动化发布
- **草稿预览**：预览模式人工确认后发布

## Progressive Disclosure

- [references/mcp-integration.md](references/mcp-integration.md) — **MCP 工具清单、publish_content 完整 Schema、定时发布、故障排查（首选加载）**
- [references/cdp-guide.md](references/cdp-guide.md) — CDP 架构、选择器参考、完整操作步骤
- [references/posting-guide.md](references/posting-guide.md) — 笔记组成规则、首次登录流程
- [references/preferences.md](references/preferences.md) — EXTEND.md 配置、默认标签、Chrome Profile 路径

## 扩展支持

通过环境变量自定义 Chrome Profile 与浏览器路径（`SC_CHROME_PROFILE_DIR` / `XHS_BROWSER_CHROME_PATH` 等）；详见 [references/preferences.md](references/preferences.md)。
