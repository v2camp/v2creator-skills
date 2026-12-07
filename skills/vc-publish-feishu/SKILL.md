---
name: vc-publish-feishu
description: 发布内容到飞书知识库（Wiki）或云文档（Docx），优先使用飞书官方 lark-cli Shortcuts（docs +create / wiki +node-list / docs +media-insert），未安装 CLI 时可用 larksuiteoapi/lark-mcp 等标准 MCP Server。支持 Markdown 直接导入、写入指定知识库空间或父节点、插入本地图片，并返回可分享文档链接。当用户要求「发飞书」「发布到飞书知识库」「同步到飞书文档」「feishu publish」时使用。
version: 1.0.0
metadata:
  openclaw:
    homepage: https://github.com/v2camp/v2creator-skills#vc-publish-feishu
    requires:
      anyBins:
        - lark-cli
        - npx
---

# 发布到飞书（Publish to Feishu / Lark）

通过飞书官方 CLI 或 MCP 把 Markdown 内容发布为飞书云文档，可写入知识库指定节点。

## 发布方式优先级

`lark-cli（首选）` → `lark-mcp（标准 MCP）` → 手动创建

- **CLI（首选）**：Shortcuts 封装度高、省 token，支持 `--dry-run` 预览；命令与参数见 [references/cli-guide.md](references/cli-guide.md)。
- **MCP**：AI 助手所在环境若已连接飞书 MCP，可直接复用；配置见 [references/mcp-setup.md](references/mcp-setup.md)。
- 两种方式都不可用时，产出 `PUBLISH-MANUAL.md` 供手动粘贴。

## Intents

- **发布到知识库**：定位 Wiki 空间/父节点 → 创建文档 → 插入图片 → 返回链接
- **发布到云文档**：写入个人文档库（my_library），不进知识库
- **图片处理**：本地图片走 `docs +media-insert`，Markdown 内链先转占位再补图
- **失败降级**：CLI → MCP → 手动手册

## Progressive Disclosure

- [references/publish-workflow.md](references/publish-workflow.md) — **端到端发布流程、目录约定、图片处理、返回值解析（先读）**
- [references/cli-guide.md](references/cli-guide.md) — lark-cli Shortcuts 完整命令与参数
- [references/mcp-setup.md](references/mcp-setup.md) — lark-mcp 配置、工具清单与权限范围

## 扩展支持

通过 EXTEND.md 自定义默认知识库空间、父节点、身份（user/bot）与标签；配置方式见 [references/publish-workflow.md](references/publish-workflow.md)。
