---
name: vc-publish-douyin
description: 通过抖音开放平台官方 CLI（douyin-open-cli）把本地视频发布到抖音个人账号，支持封面上传、标题/描述/话题标签、--dry-run 预览与 --yes 确认发布，并提供 Agent 非阻塞扫码授权流程。当用户要求「发抖音」「发布视频到抖音」「douyin publish」「抖音 CLI 投稿」时使用。仅支持抖音个人账号，不支持企业号；不使用模拟点击等灰色自动化。
version: 1.0.0
metadata:
  openclaw:
    homepage: https://github.com/v2camp/v2creator-skills#vc-publish-douyin
    requires:
      anyBins:
        - douyin-open-cli
        - curl
---

# 发布到抖音（Publish to Douyin）

通过**抖音开放平台官方 CLI** 投稿，这是官方授权通道；不使用模拟点击/爬虫式自动化，避免风控红线。

## 发布方式优先级

`douyin-open-cli（官方）` → 手动在创作者中心发布

- CLI 未安装时，向用户展示官方安装命令并**征得同意后**安装；不要把安装脚本 URL 直接静默执行。
- 登录态有效期约两周，账号活跃时自动续期；失效时重新扫码。
- 所有写入命令默认要求用户确认并显式传 `--yes`，先用 `--dry-run` 预览。

## Intents

- **视频投稿**：上传视频 + 封面 → 生成标题/描述/话题 → 用户确认 → 发布
- **扫码授权**：常规 `auth login`，或 Agent 用 `auth login --begin` / `--complete` 非阻塞流程
- **作品查询**：`video list` / `get` / `text` / `parse` 用于复盘与选题
- **评论互动**：`comment list` / `reply-list` / `create` / `reply`（同样需确认）
- **安装与更新**：`install.sh` / `install.ps1`、`self update`

## Progressive Disclosure

- [references/publish-workflow.md](references/publish-workflow.md) — **端到端投稿流程、确认闸门、目录约定、故障排查（先读）**
- [references/cli-guide.md](references/cli-guide.md) — 官方安装、扫码登录、video/comment/search 命令与参数

## 扩展支持

通过 EXTEND.md 自定义默认账号、话题标签、封面策略与是否自动确认；配置方式见 [references/publish-workflow.md](references/publish-workflow.md)。

## 边界

仅支持个人账号；企业号暂不支持。CLI 支持 macOS / Linux / Windows（Intel/AMD 与 ARM64），Windows 自升级需重新安装。
