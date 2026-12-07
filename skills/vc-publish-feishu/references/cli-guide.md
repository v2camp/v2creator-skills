# lark-cli 命令参考

全部命令可用 `--help` 查看最新参数；写操作支持 `--dry-run` 预览、`--as user|bot` 指定身份。

## 创建文档

```bash
lark-cli docs +create --as user \
  --doc-format markdown \
  --title "标题" \
  --content @./content.md \
  --parent-token <folder_token_or_wiki_node_token>
```

| 参数 | 说明 |
|---|---|
| `--doc-format` | `xml`（默认，DocxXML 富文本）或 `markdown`（导入纯 Markdown） |
| `--content` | 正文；支持 `@file` 与 `-`（stdin）。多行内容优先 `@file` |
| `--title` | 文档标题；提供时 CLI 会前置 `<title>`，优先级高于正文标题 |
| `--parent-token` | 父文件夹 token 或 Wiki 节点 token；与 `--parent-position` 互斥 |
| `--parent-position` | 如 `my_library`；与 `--parent-token` 互斥 |
| `--reference-map` | 保留/回放 `document.reference_map`；普通写入应把结构直接写进正文 |

返回：`ok`、`data.document.document_id`、`data.document.url`、`data.document.new_blocks`。

## 插入本地图片 / 文件

```bash
lark-cli docs +media-insert --as user \
  --doc <document_url_or_id> \
  --file @./images/cover.png \
  --type image --caption "封面" --align center --width 800
```

| 参数 | 说明 |
|---|---|
| `--doc` | 文档 URL 或 document_id |
| `--file` | 本地文件路径；>20MB 自动 multipart 上传 |
| `--type` | `image`（默认）或 `file` |
| `--from-clipboard` | 从系统剪贴板读图（Linux 需 xclip/xsel/wl-paste） |
| `--caption` / `--align` / `--width` / `--height` | 图片说明、对齐、尺寸；宽高只填一个时另一个按比例计算 |
| `--file-view` | 仅 `--type=file`：`card`（默认）/ `preview` / `inline` |

## 更新文档

编辑/润色/重组已有文档用 `docs +update`，不要新建副本。先读对应 skill 参考：

```bash
lark-cli skills read lark-doc/references/lark-doc-update.md
```

## 知识库定位与移动

```bash
# 列出可访问的知识库空间
lark-cli wiki +space-list --as user

# 列出空间下的节点
lark-cli wiki +node-list --as user --space-id <space_id>

# 查看节点详情（支持 URL / node_token / obj_token）
lark-cli wiki +node-get --as user --node-token <token>

# 在知识库中新建节点
lark-cli wiki +node-create --as user \
  --space-id <space_id> --title "新文档" --obj-type docx

# 把已有云文档移入知识库
lark-cli wiki +move --as user \
  --obj-token <docx_token> --obj-type docx --target-space-id <space_id>

# 在知识库内移动节点
lark-cli wiki +move --as user \
  --node-token <node_token> --target-parent-token <parent_node_token>
```

`wiki +move` 无权限时可用 `--apply` 提交移动申请；长任务会轮询并在超时后返回 `drive +task_result` 跟进命令。

## 写作前必读

用 CLI 生成结构化文档内容前，先读对应参考，避免格式错误：

```bash
lark-cli skills read lark-doc/references/lark-doc-md.md       # Markdown 语法规则
lark-cli skills read lark-doc/references/lark-doc-style.md    # 写作原则
lark-cli skills read lark-doc/references/lark-doc-create.md   # 创建命令细节
```

纯 Markdown 导入（`--doc-format markdown`）时至少需要读 `lark-doc-md.md` 与 `lark-doc-create.md`。
