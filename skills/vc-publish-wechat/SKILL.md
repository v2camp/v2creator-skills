---
name: vc-publish-wechat
description: 发布内容到微信公众号（WeChat Official Account），优先通过公众号 MCP（gzh-mcp / wechat-mp-mcp-server / wechatmp-publish-mcp）上传素材并创建草稿，人工确认后再发布；未配置 MCP 时降级到 API 或 Chrome CDP。支持文章（文章）与贴图/图文（最多 9 图）。可直接传入 .md 文件，Markdown→HTML 转换在内部完成，无需先调用 vc-convert-markdown-to-html；Markdown 文章默认把普通外链转为文末引用。当用户提到「发布公众号」「post to wechat」「微信公众号」「贴图/图文/文章」「公众号 MCP」时使用。
version: 1.57.0
---

# 发布到微信公众号（Publish to WeChat Official Account）

## 发布方式优先级

`公众号 MCP` → `wechat-api` → `wechat-article / wechat-browser（CDP）` → `PUBLISH-MANUAL.md`

- **MCP（首选）**：AI 助手直接调用工具完成「上传封面/正文图 → 创建草稿 → 人工确认 → 发布」，工具清单、配置与草稿确认策略见 [references/mcp-integration.md](references/mcp-integration.md)。**公开发布默认停在草稿，由人确认后再发**。
- **API / CDP 降级**：沿用下列 `./vc-run` 脚本。

## Intents

- **文章发布**：发布 Markdown 或纯文本为文章，也支持高级场景直接给 HTML
- **贴图/图文发布**：最多 9 张图的短内容（贴图/图文）
- **多账号**：管理并切换多个公众号
- **手动兜底**：API、MCP 与浏览器都失败时生成 `PUBLISH-MANUAL.md`

## Usage

所有脚本通过 `./vc-run vc-publish-wechat <script>` 调用：

```bash
# 文章 via API（推荐）——直接传 .md，内部自动转 HTML
./vc-run vc-publish-wechat wechat-api <file.md> --theme default

# 文章 via 浏览器——直接传 .md，内部自动转 HTML
./vc-run vc-publish-wechat wechat-article --markdown <file.md>

# 贴图/图文
./vc-run vc-publish-wechat wechat-browser --markdown <file.md> --images ./images/

# 检查环境
./vc-run vc-publish-wechat check-permissions
```

> **注意**：调用本 skill 前不要用 `vc-convert-markdown-to-html` 预转换。直接传 `.md`，内部转换会正确处理图片上传（API 上传 vs 浏览器粘贴）与公众号排版。

## Progressive Disclosure

- [references/mcp-integration.md](references/mcp-integration.md) — **公众号 MCP 工具、配置、草稿→发布流程与人工确认点（首选加载）**
- [references/article-workflow.md](references/article-workflow.md) — 文章发布分步流程
- [references/image-text-posting.md](references/image-text-posting.md) — 贴图/图文细节
- [references/preferences.md](references/preferences.md) — EXTEND.md 与配置
- [references/multi-account.md](references/multi-account.md) — 多账号支持
- [references/technical-details.md](references/technical-details.md) — 排障与方案对比
- [references/config/first-time-setup.md](references/config/first-time-setup.md) — 首次配置引导
- [references/chrome-setup.md](references/chrome-setup.md) — Chrome CDP 配置

## 扩展支持

通过 EXTEND.md 自定义主题、账号与默认选项；加载顺序见 [references/preferences.md](references/preferences.md)。
