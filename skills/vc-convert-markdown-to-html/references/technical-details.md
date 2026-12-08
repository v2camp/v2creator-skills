# 技术细节：输出契约与冲突处理

## 1. 标准输出（stdout）

成功时向 stdout 打印一份 JSON，供下游（`vc-publish-wechat`）直接消费：

```json
{
  "title": "链路自检样例",
  "author": "",
  "summary": "首段摘要……",
  "htmlPath": "/abs/path/article.html",
  "backupPath": "/abs/path/article.html.bak-20261207214100",
  "contentImages": [
    {
      "alt": "示意图",
      "originalPath": "./shot.png",
      "placeholder": "MDTOHTMLIMGPH_1",
      "localPath": "/abs/path/shot.png"
    }
  ]
}
```

字段说明：

| 字段 | 含义 |
|---|---|
| `title` / `author` / `summary` | 从 frontmatter 或首个标题/首段推导；缺省为空串 |
| `htmlPath` | 生成的 HTML 绝对路径 |
| `backupPath` | 仅当目标 HTML 已存在时出现，旧文件被重命名到此路径 |
| `contentImages` | 正文内图片清单，见下节 |

## 2. 正文图片占位符机制

正文 `<img>` 的 `src` 会被替换为占位符 `MDTOHTMLIMGPH_<n>`，真实路径写到同标签的
`data-local-path` 属性中，并在 JSON 的 `contentImages` 里回传。

```html
<img src="MDTOHTMLIMGPH_1" data-local-path="/abs/path/shot.png" style="...">
```

发布到公众号时必须先上传本地图片、把 `MDTOHTMLIMGPH_<n>` 换成微信返回的 `cdn_url`；
`vc-publish-wechat` 的图片处理脚本（`wechat-image-processor.ts`）负责这一步。
若直接把 HTML 粘进公众号编辑器，会出现裂图——占位符不是真实 URL。

## 3. 输出文件冲突

目标 HTML 已存在时不覆盖、不询问，而是先把旧文件重命名为
`{name}.html.bak-YYYYMMDDHHMMSS`，再写入新文件，并在 JSON 的 `backupPath` 返回备份路径。
同一秒内重复运行会得到同名备份（后一次失败），需要保留多版本时请自行改名。

## 4. 主题与配色枚举（来自 `--help`）

- `--theme`：`default` | `grace` | `modern` | `simple`
- `--color`：`blue` `green` `vermilion` `yellow` `purple` `sky` `rose` `olive`
  `black` `gray` `pink` `red` `orange`，或直接给十六进制值（如 `#576b95`）
- `--font-family`：`sans` | `serif` | `serif-cjk` | `mono`，或任意 CSS 值
- `--font-size`：`14px`–`18px`
- `--legend`：`title-alt` | `alt-title` | `title` | `alt` | `none`

本 skill **不读取** `EXTEND.md`；配色与主题只来自命令行参数与上表。
需要固定一套品牌样式时，把参数写进 `vc-pipeline` 的调用约定，而不是新建配置文件。
