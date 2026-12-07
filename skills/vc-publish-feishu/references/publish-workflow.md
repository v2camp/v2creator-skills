# 飞书发布工作流

## 前置：通道探测

按顺序探测，命中即用，不重复配置：

```bash
command -v lark-cli >/dev/null && echo "cli available"
```

1. **宿主已提供 lark-cli / 飞书技能包**：直接使用 CLI 路径（本 skill 首选）。
2. **宿主已连接飞书 MCP**：走 MCP 路径，见 [mcp-setup.md](mcp-setup.md)。
3. **都没有**：引导安装 lark-cli 或配置 lark-mcp，用户确认后再继续。

身份建议显式 `--as user`（以用户身份创建，文档归属正确）；仅在明确需要应用身份时用 `--as bot`。

## 端到端流程

### 1. 确定落点

发布到知识库时，先定位目标空间与父节点：

```bash
lark-cli wiki +space-list --as user
lark-cli wiki +node-list --as user --space-id <space_id>
```

- 目标空间 / 父节点来自 EXTEND.md 配置；未配置时用 `AskUserQuestion` 让用户选。
- 不进知识库时，省略 `--parent-token`，文档落到个人文档库（`my_library`）。

### 2. 准备内容

- 若上游是 `vc-writer` / `vc-pipeline`，取 `.super/{项目}/draft/content.md` 或 `posts/{项目}/content.md`。
- Markdown 直接作为 `--content` 传入；多行内容用 `@file` 避免 shell 转义损坏：

```bash
lark-cli docs +create --as user \
  --doc-format markdown \
  --title "文章标题" \
  --content @./posts/示例/content.md \
  --parent-token <wiki_node_token_or_folder_token>
```

- `--title` 会作为 `<title>` 前置到正文，优先级高于正文内的一级标题；若正文已含 `# 标题`，可省略 `--title`。
- 写入前可加 `--dry-run` 预览请求体。

### 3. 处理图片

Markdown 里的本地图片路径不会自动上传为飞书图片资源。两种做法：

- **做法 A（推荐）**：把正文中的图片行替换为占位标记（如 `<!--IMG:cover-->`），文档创建后再用 `docs +media-insert` 按顺序插入，最后清理占位标记（可用 `docs +update`）。
- **做法 B**：先把图片上传到公开可访问图床，再以 Markdown 图片 URL 导入（需用户同意第三方图床）。

插入本地图片：

```bash
lark-cli docs +media-insert --as user \
  --doc <document_url_or_id> \
  --file @./posts/示例/images/cover.png \
  --caption "封面" --align center
```

> 图片 >20MB 时 CLI 自动切 multipart 上传。`--from-clipboard` 可从系统剪贴板取图。

### 4. 解析返回值并交付

`docs +create` 成功返回：

```json
{
  "ok": true,
  "data": {
    "document": {
      "document_id": "docx_token",
      "url": "https://xxx.feishu.cn/docx/docx_token",
      "new_blocks": []
    }
  }
}
```

- 提取 `data.document.url` 作为最终交付链接。
- 把链接写回 `.super/{项目}/publish/feishu.json`，字段建议：`url`、`document_id`、`space_id`、`parent_token`、`published_at`。
- 告知用户文档已创建，并附上链接。

### 5. 已有文档更新

不要重建文档：用 `docs +update` 在原 `document_id` 上编辑，避免产生多份副本与评论丢失。

## EXTEND.md 配置

加载顺序（命中即止）：

```bash
test -f .v2creator/vc-publish-feishu/EXTEND.md && echo "project"
test -f "${XDG_CONFIG_HOME:-$HOME/.config}/v2creator/vc-publish-feishu/EXTEND.md" && echo "xdg"
test -f "$HOME/.v2creator/vc-publish-feishu/EXTEND.md" && echo "user"
```

支持字段：

```yaml
default_space_id: ""      # 默认知识库 space_id
default_parent_token: ""  # 默认父节点 token
identity: user            # user | bot
upload_images: true       # 是否执行 media-insert
```

未配置时让用户选择落点，不擅自写入个人文档库。

## 故障排查

| 症状 | 处理 |
|---|---|
| `lark-cli: command not found` | CLI 未装或不在 PATH；按宿主指引安装，或改用 MCP 路径 |
| 401 / token 失效 | 以 `--as user` 重新授权；应用身份需检查 App 权限 |
| 403 / 无权限写入节点 | 确认用户对目标知识库有编辑权限；换空间或申请授权 |
| 图片插入失败 | 检查本地路径、图片格式与大小；用 `--dry-run` 预览 |
| 文档出现在个人库而非知识库 | 漏传 `--parent-token`；补 `wiki +move --obj-token <docx_token> --obj-type docx --target-space-id <id>` |
| 创建出重复文档 | 改用 `docs +update`；发布前先查目标节点是否已有同标题文档 |

## 降级

```
CLI 失败 → MCP 路径（若已配置）→ 生成 PUBLISH-MANUAL.md（含标题、正文、图片清单、目标知识库）
```
