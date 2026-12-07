---
name: vc-publish-xhs
description: 发布到小红书并做基础运营，优先用 xiaohongshu-mcp（本地 :18060），回退 Chrome CDP。按「安装→配置→验证→选题→发布→互动→统计→维护」八阶段引导，未就绪时输出 nextSteps。支持图文/视频、定时、@用户、商品绑定、选题搜索、评论互动与近 7 天数据。当用户要求「发小红书」「发红书」「publish to XHS」「小红书数据」「小红书运营」时使用。
version: 1.4.1
---

# 发布到小红书（Publish to Xiaohongshu）

按下面的生命周期顺序执行，每步都有命令和成功判据；未就绪时输出 `nextSteps`。

## 风险提示（必读）

- 依赖 **xiaohongshu-mcp（第三方开源）** 或薯格（第三方商业），**均非小红书官方接口**。
- 风险：账号风控、Cookie 失效、接口变更、内容合规；发布内容与账号安全由用户负责。

## 凭据与登录态

Cookie 与 token **不入库**，放用户级目录 `~/.v2creator/credentials/xhs-cookies.json`（或 `$V2CREATOR_CREDENTIALS_DIR`），启动 MCP 时用 `COOKIES_PATH` 指向它。规范见 [docs/credentials.md](../../docs/credentials.md)。

## 生命周期

| 阶段 | 命令 | 成功判据 | 失败时 |
|---|---|---|---|
| 1 安装 | `./vc-run vc-publish-xhs check` | `installed: true` | 按 `nextSteps` 启动 MCP |
| 2 配置 | `get_login_qrcode` 扫码 | `reachable: true` | 确认 `:18060` 进程 |
| 3 验证 | `./vc-run vc-publish-xhs smoke` | `authenticated: true` | 扫码后重跑 |
| 4 选题 | `search_feeds` / `list_feeds` | 拿到候选笔记 | 换关键词或看首页 |
| 5 发布 | `publish_content` / `publish_with_video` | 返回笔记链接 | 降 CDP 或手动 |
| 6 互动 | `post_comment_to_feed` / `reply_comment_in_feed` / `like_feed` | 评论或回复成功 | 先确认登录态 |
| 7 统计 | `./vc-run vc-publish-xhs stats` / `get_note_stats` | `metrics` 非空 | 看 `limitations` |
| 8 维护 | `check_login_status` / `get_login_qrcode` / `delete_cookies` | 登录态有效 | 重新扫码 |

> 发布细节见 [references/mcp-integration.md](references/mcp-integration.md)；发布前先过 `vc-content-review`。

## Progressive Disclosure

- [references/mcp-integration.md](references/mcp-integration.md) — MCP 工具、参数、定时、故障排查
- [references/cdp-guide.md](references/cdp-guide.md) — CDP 架构与选择器
- [references/posting-guide.md](references/posting-guide.md) — 笔记组成规则与登录流程
- [references/preferences.md](references/preferences.md) — 环境变量与发布行为

## 扩展支持

通过环境变量自定义 Chrome Profile 与浏览器路径（`SC_CHROME_PROFILE_DIR` / `XHS_BROWSER_CHROME_PATH` 等）；详见 [references/preferences.md](references/preferences.md)。
