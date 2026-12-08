# 抖音官方 CLI 参考

来源：抖音开放平台官方安装指南
`https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli/douyin-open-cli-installation-guide.md`
版本查询：`https://open.douyin.com/api/douyin/v1/cli/version/`（调研时 v1.0.1）。

## 安装

macOS / Linux：

```sh
tmp_dir="$(mktemp -d)"
curl --fail --location --proto '=https' --proto-redir '=https' \
  'https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli/install.sh' \
  --output "$tmp_dir/install.sh" &&
sh "$tmp_dir/install.sh"
```

默认安装：CLI 在 `~/.local/bin/douyin-open-cli`，官方 Skill 在 `~/.agents/skills/douyin-open-cli/`。
找不到命令时：

```sh
export PATH="$HOME/.local/bin:$PATH"
```

自定义目录用 `--bin-dir` / `--skills-dir`。Windows 用 `install.ps1`，无需管理员权限或 Node.js。

> **执行前**：向用户说明这是从官方 CDN 下载并执行的脚本，征得同意后再运行。不要静默执行。

## 扫码登录

```sh
douyin-open-cli auth login
```

Agent 非阻塞流程：

```sh
douyin-open-cli auth login --begin
# 把返回的 qr_image_path（PNG）展示给用户；用户扫码确认后：
douyin-open-cli auth login --complete
```

若仍返回 `pending`，按 `retry_after_seconds` 等待后再次 `--complete`。
登录态时效以 `auth login --complete` 返回的 `expires_at` 为准（v1.0.12 实测约 6 小时）；过期或登出需重新扫码，不要在自动化里假设长期有效。

## 查看命令

```sh
douyin-open-cli -h
douyin-open-cli video -h
douyin-open-cli video list -h
douyin-open-cli video list --count 10
```

## 命令分组（30+ 命令，但发行包可能只暴露子集）

| 分组 | 主要命令 | 用途 |
|---|---|---|
| `video` | `upload`、`upload-image`、`publish`、`list`、`get`、`text`、`parse` | 上传视频/封面、投稿、查询作品与提取文本 |
| `comment` | `list`、`reply-list`、`create`、`reply` | 获取评论、发表评论、回复粉丝 |
| `search` | `all`、`video`、`image-text`、`users`、`vision` | V3 站内搜索，可按点赞/时间排序与时间窗筛选 |
| `user` / `history` | 个人资料、粉丝/关注/点赞/收藏、观看与搜索历史 | 账号复盘与选题 |
| `avatar` | AI 分身（评论 / AI 聊天 / 私聊场景） | 官方托管或自建模型分身 |
| `high-code-avatar` | 官方 Node.js 工程模板 → ZIP 上传 → 云端托管 | 自建 Agent 分身，支持服务卡/商品卡 |

> **先探测再使用**：本表概括官方 v1.0.1 发行包。官方随装 Skill 自身只列
> `auth` / `video list|text|parse` / `user favorites` / `self` / `help`，并写明
> 「能否访问由服务端渠道、应用权限和用户授权决定」——实测本机渠道即为只读，
> `--help` 没有 `upload`、`publish`、`comment`、`search`。
> 执行任何写操作前先跑：
>
> ```sh
> douyin-open-cli --help          # 看模块是否存在
> douyin-open-cli video --help    # 看是否有 upload / publish
> ```
>
> 或直接看 `./vc-run vc-publish-douyin check` 输出的 `capabilities`：
> 三者全 `true` 才按本表执行；任一为 `false` 就走网页后台，不要试错。
> 具体参数同样以对应命令的 `-h` 为准。

## 安全护栏

- 所有写入命令（投稿、发评、改配置）默认需要用户确认并显式传 `--yes`。
- `--dry-run` 本地预览请求，`--debug` 输出脱敏请求信息。
- 发布/回复场景 CLI 自带确认步骤：Agent 先起草标题、描述、回复，用户批准后再执行。

## 更新

```sh
douyin-open-cli --version
douyin-open-cli self update --check
douyin-open-cli self update
```

macOS/Linux 支持 `self update`；Windows 需重新下载 `install.ps1` 并执行 `-Force -AddToPath`。
普通命令每 24 小时自动检查新版本；升级提示走 stderr，不影响 stdout 业务结果。
