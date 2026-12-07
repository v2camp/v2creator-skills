# 飞书 MCP 配置

CLI 不可用、或宿主环境只提供标准 MCP 协议时使用。优先复用宿主已连接的飞书 MCP，不要重复配置。

## 官方 MCP：larksuiteoapi/lark-mcp

包名：`larksuiteoapi/lark-mcp`，仓库：`https://github.com/larksuite/lark-openapi-mcp`。要求 Node.js ≥18、npx。

```json
{
  "mcpServers": {
    "lark-mcp": {
      "command": "npx",
      "args": [
        "-y", "larksuiteoapi/lark-mcp@latest", "mcp",
        "--app-id", "<App ID>",
        "--app-secret", "<App Secret>",
        "--token-mode", "tenant_access_token",
        "--tools",
        "preset.default,wiki.v2.spaceNode.create,wiki.v2.spaceNode.moveDocsToWiki,docx.v1.documentBlockChildren.create,docx.v1.documentBlock.patch"
      ]
    }
  }
}
```

- `--token-mode` 可用 `tenant_access_token`（应用身份）或 `user_access_token`（用户身份）。**发布内容通常用 user 身份**，文档归属与权限更自然。
- `--tools` 用逗号分隔工具名；`preset.default` 是默认工具集。按最少必要原则追加 Wiki / Docx 工具。
- 社区还有基于 OAuth 的 `lark-mcp`（`create_doc` / `update_doc` / `search_wiki` / `get_doc_content`），可按需选用；工具名以 `tools/list` 为准。

## 应用权限（ minimal 集）

在飞书开放平台为应用开通：

| 权限 | 用途 |
|---|---|
| `docx:document` | 创建/编辑云文档 |
| `docx:document:readonly` | 读取文档 |
| `wiki:wiki` | 创建/移动知识库节点 |
| `wiki:wiki:readonly` | 列出空间与节点 |
| `search:docs:read` | 按标题搜索已有文档（去重） |

## MCP 发布流程

1. `space_list` / `node_list` 定位目标空间与父节点。
2. 搜索同名文档，避免重复创建。
3. 创建文档：`create_doc`（Markdown 内容）或 `docx.v1.documentBlockChildren.create`（分块写入）。
4. 如需进知识库：`wiki.v2.spaceNode.moveDocsToWiki` 或 `wiki.v2.spaceNode.create` 指定父节点。
5. 返回文档 URL，写入发布记录。

> MCP 方式对图片支持不一：优先用 CLI 的 `docs +media-insert` 补图；纯 MCP 场景下把图片先转成公开 URL 再写入正文。

## 故障排查

- **401 / 凭据错误**：核对 App ID/Secret；确认 `--token-mode` 与身份一致。
- **工具不存在**：检查 `--tools` 是否包含对应工具名，或 `tools/list` 中的实际命名。
- **无权限写 Wiki**：给应用开通 `wiki:wiki` 并把应用添加为知识库成员；或在飞书端把文档手动移入。
- **Node 版本过低**：升级到 Node.js ≥18（推荐 v22）。

## 安全

- App Secret 只写入本地 MCP 配置或环境变量，不提交到仓库。
- 不要在公开渠道分享带 user token 的 MCP 配置；用完的临时授权及时撤销。
