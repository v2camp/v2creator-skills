---
name: vc-publish-feishu
description: 发布到飞书知识库或云文档并做基础运营，优先用飞书官方 lark-cli，降级 larksuiteoapi/lark-mcp。按「安装→配置→验证→选题→发布→互动→统计→维护」八阶段引导，未就绪时输出 nextSteps。支持 Markdown 导入、写入指定 Wiki 节点、插入本地图片、递归统计空间/文档数。当用户要求「发飞书」「发布到飞书知识库」「同步到飞书文档」「飞书数据」时使用。
version: 1.1.1
metadata:
  openclaw:
    homepage: https://github.com/v2camp/v2creator-skills#vc-publish-feishu
    requires:
      anyBins:
        - lark-cli
        - npx
---

# 发布到飞书（Publish to Feishu / Lark）

按下面的生命周期顺序执行，每步都有命令和成功判据；未就绪时输出 `nextSteps`。

## 风险提示（必读）

- 依赖 **lark-cli / larksuiteoapi/lark-mcp（均为飞书官方）**，风险低。
- 应用 scope 最小化：只申请 `docx:document`、`wiki:wiki` 等发布必需权限，避免过度授权。

## 凭据与登录态

凭据由宿主 / `lark-cli` 自管，不在项目内；如需本地 token，放 `~/.v2creator/credentials/`。规范见 [docs/credentials.md](../../docs/credentials.md)。

## 生命周期

| 阶段 | 命令 | 成功判据 | 失败时 |
|---|---|---|---|
| 1 安装 | `./vc-run vc-publish-feishu check` | `installed: true` | 按 `nextSteps` 装 lark-cli |
| 2 配置 | 复用宿主已连接的飞书能力 | `check` 识别到 CLI | 配置 lark-mcp 替代 |
| 3 验证 | `./vc-run vc-publish-feishu smoke` | `authenticated: true` | `lark-cli auth status` |
| 4 选题 | `wiki +node-list` / `docs +fetch` | 找到系列缺口 | 换空间或标题 |
| 5 发布 | `docs +create` / `docs +update` | 返回文档 URL | 降 MCP 或手动 |
| 6 互动 | 不在本 skill，走 `lark-drive` | — | — |
| 7 统计 | `./vc-run vc-publish-feishu stats` | `metrics` 非空 | 看 `limitations` |
| 8 维护 | `lark-cli auth status` | 授权与 scope 有效 | 重新授权 |

> 发布时用 `--parent-token` 指定知识库节点；图片走 `docs +media-insert`。完整命令见 [references/publish-workflow.md](references/publish-workflow.md)。

## Progressive Disclosure

- [references/publish-workflow.md](references/publish-workflow.md) — 端到端流程、图片处理、返回值解析
- [references/cli-guide.md](references/cli-guide.md) — lark-cli Shortcuts 完整命令
- [references/mcp-setup.md](references/mcp-setup.md) — lark-mcp 配置与权限范围

## 扩展支持

通过 EXTEND.md 自定义默认知识库空间、父节点、身份（user/bot）与标签；配置方式见 [references/publish-workflow.md](references/publish-workflow.md)。
