# 公众号 MCP 集成

> **合规提示（先读）**：下面列出的 MCP Server **全部为第三方项目，非微信官方**。启用后 AppID/Secret 会交给本地第三方进程，存在凭据与数据风险。合规要求高时，请用本 skill 的官方 API 路径（`wechat-api`），**不要把 MCP 作为默认通道**。

微信公众号发布已有多款 MCP Server。相比 API / Chrome CDP 脚本，MCP 方式由 AI 助手直接调用工具完成「素材上传 → 草稿 → 发布」，不受公众号后台 DOM 改版影响。

> 调研时间：2026-12-07。MCP 生态仍在变化，工具名以连接后的 `tools/list` 为准。

## 选型

| MCP Server | 运行方式 | 认证 | 特点 | 适用 |
|---|---|---|---|---|
| **gzh-mcp**（onlyoasis） | Python / uv，stdio | AppID + AppSecret + IP 白名单 | 有 `GZH_MCP_ALLOW_PUBLISH` 发布开关；返回 `publish_id` 可轮询终态 | **推荐**：需要严谨发布状态与发布闸门 |
| **wechat-mp-mcp-server**（xihe-lab） | Node.js ≥18 / npx | AppID + AppSecret（或用 `wechat_auth_configure` 动态写入 SQLite） | 素材、草稿、发布一条链，配置最简 | 通用场景、快速上手 |
| **wechatmp-publish-mcp** | Python / uvx | 本地浏览器 Profile + HTTP Token | 驱动公众号后台保存/发布草稿，不依赖 API 凭证 | 只有后台登录态、没有 API 凭证 |
| **redcao-mcp** | Node.js / npx | AppID + AppSecret | 起草→排版→草稿→发布；按内容哈希幂等，避免重复草稿 | 与写作流水线深度集成 |

通用配置形态（把 command/args/env 换成所选 Server 的官方说明）：

```json
{
  "mcpServers": {
    "wechat-mp": {
      "command": "npx",
      "args": ["-y", "@xihe-lab/wechat-mp-mcp-server@latest"],
      "env": {
        "WECHAT_APP_ID": "<你的 AppID>",
        "WECHAT_APP_SECRET": "<你的 AppSecret>"
      }
    }
  }
}
```

gzh-mcp 需显式打开发布闸门才会真正群发：

```json
{ "mcpServers": { "gzh-mcp": { "env": { "GZH_MCP_ALLOW_PUBLISH": "1" } } } }
```

> 不要默认打开自动发布。公开发布不可逆，默认应只创建草稿。

## 发布流程（MCP 通用路径）

1. **检查凭据**：`check_credentials`（若有）确认 AppID/Secret 与 IP 白名单有效。
2. **上传封面**：`upload_cover_image(cover.png)` → 得到 `thumb_media_id`。
3. **上传正文图**：`upload_content_image(a.png)` … → 得到微信图片 URL，替换正文中的 `src`。
4. **创建草稿**：`create_draft([{title, content, thumb_media_id, digest}])` → 返回 `media_id`。
5. **人工确认**：让用户在公众号后台/手机预览草稿。**这是默认终点**。
6. **提交发布**（用户明确确认后）：`publish_draft(media_id, confirm=true)` → 返回 `publish_id`。
7. **确认终态**：`get_publish_status(publish_id)` 轮询；`0` 成功 / `1` 发布中 / `2` 原创失败 / `3` 常规失败 / `4` 审核不通过 / `5,6` 成功后被删或封禁。

server 通常无状态：`media_id → publish_id` 映射由调用方记录，事后用 `list_published` 对账。

### 从本 skill 的 Markdown 出发

- 先把 `.md` 按 `references/article-workflow.md` 的规则整理（正文内链转文末引用、图片为本地路径）。
- MCP 只负责「素材上传 + 草稿 + 发布」，**排版仍走本 skill 的转换约定**；不要把排版职责交给 MCP，除非用户明确要求用 MCP 自带的排版工具。
- `wechat-api` / `wechat-article` 脚本可作为 MCP 不可用时的等效降级，两者输出应与 MCP 草稿一致。

## 已知限制

| 项 | 限制 |
|---|---|
| 标题 | ≤ 32 字符 |
| 摘要 | 官方 ≤128 字符，保守按 ≤120 |
| 正文 | < 2 万字符 |
| 正文图片 | jpg/png 且严格小于 1MB |
| 封面 | jpg/png/gif/bmp，≤10MB |
| 文件路径 | `file_path` 指 MCP server 所在主机的本地文件；server 与客户端须同机，不支持远程部署 |
| 发布语义 | 异步：拿到 `publish_id` 不等于发布成功，以终态为准 |

## 故障排查

- **IP 白名单错误**：在公众号后台「开发 → 基本配置」把本机出口 IP 加入白名单。
- **凭据错误**：确认 AppID/Secret 无误，或改用 `wechat_auth_configure` 重新写入。
- **图片上传失败**：检查格式与大小（正文图 <1MB），封面与正文图走不同工具。
- **服务连不上**：确认 MCP 客户端配置已加载、Node ≥18 或 uv 可用；重启客户端后再试。
- **草稿重复**：检查是否重复调用创建草稿；redcao-mcp 用内容哈希做幂等，其余需调用方自行去重。

## 降级策略

```
MCP 不可用 / 凭据缺失
    → ./vc-run vc-publish-wechat wechat-api <file.md>（有 API 凭证时）
    → ./vc-run vc-publish-wechat wechat-article --markdown <file.md>（CDP）
    → 生成 PUBLISH-MANUAL.md 供手动发布
```
