---
name: vc-publish-wechat
description: 发布到微信公众号并做基础运营，优先走官方 API（AppID/Secret + IP 白名单），第三方 MCP 仅作可选。按「安装→配置→验证→选题→发布→互动→统计→维护」八阶段引导，未就绪时输出 nextSteps。支持文章与贴图/图文，Markdown 直接传入自动转 HTML。当用户提到「发布公众号」「post to wechat」「微信公众号」「贴图/图文」「公众号数据」时使用。
version: 1.58.1
---

# 发布到微信公众号（Publish to WeChat Official Account）

按下面的生命周期顺序执行，每步都有命令和成功判据；未就绪时输出 `nextSteps`。

## 风险提示（必读）

- **首选官方 API**：`wechat-api` 直连 `api.weixin.qq.com`，凭据不经过第三方进程，风险低。
- **第三方 MCP 均有风险**：gzh-mcp / wechat-mp-mcp-server / wechatmp-publish-mcp / redcao-mcp 为社区封装，会把 AppID/Secret 交给本地第三方进程；默认不作为首选。
- **公开群发不可逆**：默认只创建草稿，人工确认后才发布。

## 凭据与登录态

AppID/Secret **不入库**，放 `~/.v2creator/credentials/wechat.env`（或 `$V2CREATOR_CREDENTIALS_DIR`），目录 700、文件 600。规范见 [docs/credentials.md](../../docs/credentials.md)。

## 生命周期

| 阶段 | 命令 | 成功判据 | 失败时 |
|---|---|---|---|
| 1 安装 | `./vc-run vc-publish-wechat check` | `installed: true` | 按 `nextSteps` 写凭据 |
| 2 配置 | 后台拿 AppID/Secret + 加 IP 白名单 | `check` 识别到凭据 | 40164 时按提示加 IP 或 `/24` |
| 3 验证 | `./vc-run vc-publish-wechat smoke` | `authenticated: true` | 按 `nextSteps` 修凭据/白名单 |
| 4 选题 | 平台未开放 API（外部工具） | — | 无 |
| 5 发布 | `./vc-run vc-publish-wechat wechat-api <file.md>` | 返回 `media_id`（草稿） | 降 CDP 或手动 |
| 6 互动 | 平台未开放 API（个人号，后台操作） | — | 无 |
| 7 统计 | `./vc-run vc-publish-wechat stats` | `metrics` 非空 | 48001 时去后台看 |
| 8 维护 | `check` / `smoke` | 凭据与白名单有效 | 按 `nextSteps` 修 |

> 直接传 `.md`，内部自动转 HTML；不要先用 `vc-convert-markdown-to-html` 预转换。贴图/图文用 `wechat-browser --markdown <file.md> --images ./images/`。个人订阅号常见 `48001`：统计与用户管理接口未开放，不影响草稿发布（如 `draft/add` 有权限）。
>
> **官方通道现状**：微信**没有公众号 CLI，也没有官方公众号 MCP**；开发密钥在微信开发者平台（`developers.weixin.qq.com/platform`），不在 mp 老「基本配置」。个人订阅号实测 **`draft/add` 可用**（能自动到草稿箱），但 `freepublish`、群发、统计、用户管理均 48001。详见 [references/official-capabilities.md](references/official-capabilities.md)。

## Progressive Disclosure

- [references/official-capabilities.md](references/official-capabilities.md) — **官方能力矩阵、个人号限制、第三方 CLI/MCP 清单**
- [references/mcp-integration.md](references/mcp-integration.md) — 第三方 MCP 工具与合规警告
- [references/article-workflow.md](references/article-workflow.md) — 文章发布分步流程
- [references/image-text-posting.md](references/image-text-posting.md) — 贴图/图文细节
- [references/preferences.md](references/preferences.md) — EXTEND.md 与配置
- [references/multi-account.md](references/multi-account.md) — 多账号支持
- [references/technical-details.md](references/technical-details.md) — 排障与方案对比
- [references/config/first-time-setup.md](references/config/first-time-setup.md) — 首次配置引导
- [references/chrome-setup.md](references/chrome-setup.md) — Chrome CDP 配置

## 扩展支持

通过 EXTEND.md 自定义主题、账号与默认选项；加载顺序见 [references/preferences.md](references/preferences.md)。
