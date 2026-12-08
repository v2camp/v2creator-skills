---
name: vc-publish-douyin
description: 通过抖音官方 CLI（douyin-open-cli）做抖音数据运营与发布准备。按「安装→配置→验证→选题→发布→互动→统计→维护」八阶段引导，未就绪时输出 nextSteps。**投稿/评论/搜索能力取决于 CLI 发行渠道，`check` 的 capabilities 会如实报告**；实测当前渠道为只读，此时出具文案与封面素材、发布改走网页后台。当用户要求「发抖音」「douyin publish」「抖音数据」「抖音运营」时使用。仅支持个人账号。
version: 1.1.1
metadata:
  openclaw:
    homepage: https://github.com/v2camp/v2creator-skills#vc-publish-douyin
    requires:
      anyBins:
        - douyin-open-cli
        - curl
---

# 发布到抖音（Publish to Douyin）

按下面的生命周期顺序执行，每步都有命令和成功判据；未就绪时输出 `nextSteps`。

## 风险提示（必读）

- 使用 **douyin-open-cli（抖音官方）**，风险低；不使用模拟点击或第三方爬虫。
- 授权后可读取作品、评论、搜索历史等账号数据；坚持最小授权，发布前必须人工确认。
- 登录态以 `auth login --complete` 返回的 `expires_at` 为准（v1.0.12 实测约 6 小时）。

## 凭据与登录态

登录态由 `douyin-open-cli` 自管（`~/.config/douyin-open-cli/`），不在项目内；不要把 token 写入仓库。规范见 [docs/credentials.md](../../docs/credentials.md)。

## 生命周期

| 阶段 | 命令 | 成功判据 | 失败时 |
|---|---|---|---|
| 1 安装 | `./vc-run vc-publish-douyin check` | `installed: true` | 按 `nextSteps` 跑官方 install.sh |
| 2 配置 | `auth login --begin` → 扫码 → `--complete` | `logged_in: true` | 重新扫码 |
| 3 验证 | `./vc-run vc-publish-douyin smoke` | `authenticated: true` | 重新登录 |
| 4 选题 | `search all / video / users`（需 CLI 暴露 `search`） | 拿到候选选题 | 无则改用 `video list` 做自有内容复盘 |
| 5 发布 | `video upload` → `upload-image` → `publish`（需 CLI 暴露 `publish`） | 返回作品 ID | 无则改走网页后台 |
| 6 互动 | `comment list` / `reply-list` / `reply`（需 CLI 暴露 `comment`） | 回复成功 | 无则后台手动处理 |
| 7 统计 | `./vc-run vc-publish-douyin stats` / `video list` | `metrics` 非空 | 看 `limitations` |
| 8 维护 | `auth status` / `auth login --begin` | 登录态有效 | 重新扫码 |

> **能力闸门（先跑 `check`）**：`check` 会执行 `douyin-open-cli --help` 并输出 `capabilities: { publish, interaction, search }`。
> 官方宣传 37 条命令，但发行包与授权档位不同，实测存在**只读版**（只有 `auth` / `video list|get|text|parse` / `user` / `self`）。
> 任一能力为 `false` 时**不要反复试命令**：直接告知用户该发行包只读，发布改走抖音创作服务平台网页后台，
> 本 skill 退化为「选题素材 + 文案 + 数据复盘」。
>
> 发布先 `--dry-run` 预览，用户确认后再加 `--yes`；完整流程与确认闸门见 [references/publish-workflow.md](references/publish-workflow.md)。

## Progressive Disclosure

- [references/publish-workflow.md](references/publish-workflow.md) — 端到端投稿、确认闸门、排障
- [references/cli-guide.md](references/cli-guide.md) — 安装、扫码、video/comment/search 命令

## 扩展支持

通过 EXTEND.md 自定义默认账号、话题标签、封面策略与是否自动确认；配置方式见 [references/publish-workflow.md](references/publish-workflow.md)。

## 边界

仅支持个人账号；企业号暂不支持。CLI 支持 macOS / Linux / Windows（Intel/AMD 与 ARM64），Windows 自升级需重新安装。

**发行包能力差异（实测结论）**：官方随装的 Skill 文档只列 `auth` / `video list|text|parse` / `user favorites` / `self` / `help`，
并写明「当前是实验性客户端，**能否访问由服务端渠道、应用权限和用户授权决定**」。
第三方教程里的 37 条命令属于其它渠道口径，不能当作本机承诺。
因此 `check` 会探测 `--help` 输出 `capabilities`；三者任一为 false 时按「只读」处理：
出具选题素材、文案、封面与数据复盘，发布走抖音创作服务平台网页后台，不要反复试错命令。
