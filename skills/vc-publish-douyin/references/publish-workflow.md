# 抖音投稿工作流

## 前置检查

1. `command -v douyin-open-cli`：未安装则按 [cli-guide.md](cli-guide.md) 征得用户同意后安装。
2. `douyin-open-cli auth login --begin` / `--complete` 确认登录态；或 `douyin-open-cli -h` 探测已有登录。
3. 确认内容是**个人账号**发布；企业号暂不支持，遇到时停止并说明。

## 端到端投稿

### 0. 命令校正（首次必做）

CLI 未安装或版本更新后，**不要直接照抄本文示例**。先读当前版本的真实参数：

```sh
douyin-open-cli video upload -h
douyin-open-cli video upload-image -h
douyin-open-cli video publish -h
```

按输出拼命令。下文标注「示意」的 flag 以此为准，避免版本差异导致参数错位。

### 1. 准备素材

从上游流水线取成品：`.super/{项目}/posts/` 或 `posts/{项目}/` 下的 `video.mp4`、`cover.png`、`caption.txt`。
视频需是本地文件；CLI 负责上传，不需要先转码（除非格式不被平台接受）。

### 2. 上传视频与封面

```sh
# 上传视频
douyin-open-cli video upload --file ./posts/示例/video.mp4

# 上传封面图，取 image_id
douyin-open-cli video upload-image --file ./posts/示例/cover.png
```

> 具体 flag 名称以 `douyin-open-cli video upload -h` / `upload-image -h` 为准。把返回的文件标识与 `image_id` 记入发布记录。

### 3. 起草文案（Agent 生成，用户批准）

- 标题、描述、话题标签由 AI 助手基于内容起草，**不自动发布**。
- 展示给用户确认；按用户反馈修改后再进入下一步。
- 话题标签数量与写法参照抖音平台规范，不堆砌无关标签。

### 4. 预览并提交

```sh
# 先预览，不产生实际投稿
douyin-open-cli video publish --dry-run \
  --title "标题" \
  --description "描述" \
  --tags "标签1,标签2" \
  --video-id <uploaded_video_id> \
  --cover-image-id <image_id>

# 用户确认后正式投稿
douyin-open-cli video publish --yes \
  --title "标题" \
  --description "描述" \
  --tags "标签1,标签2" \
  --video-id <uploaded_video_id> \
  --cover-image-id <image_id>
```

> 上面 flag 名为示意，实际以 `douyin-open-cli video publish -h` 为准。**确认闸门是硬要求**：`--dry-run` 输出给用户看，得到明确同意后才加 `--yes`。

### 5. 记录与验证

- 把投稿返回值（作品 ID / 链接）写入 `.super/{项目}/publish/douyin.json`：`video_id`、`post_url`、`title`、`published_at`。
- 用 `douyin-open-cli video list --count 5` 验证作品是否出现在列表；审核中的作品可能延迟显示。
- 告知用户投稿结果，并提醒：公开内容由用户本人负责。

## 评论管理（可选）

```sh
douyin-open-cli comment list --video-id <id>
douyin-open-cli comment reply-list --comment-id <id>
# 起草回复 → 用户确认 → 发送
douyin-open-cli comment reply --comment-id <id> --text "..." --yes
```

评论同样是公开动作，保持「起草 → 确认 → `--yes`」的闸门。

## 选题辅助（可选）

```sh
douyin-open-cli search all --keyword "关键词" --sort total_liked
douyin-open-cli video list --count 20
douyin-open-cli video text --video-id <id>
```

用于分析同赛道爆款与自身作品表现；只读命令不需要 `--yes`。

## EXTEND.md 配置

加载顺序：项目 `.v2creator/vc-publish-douyin/EXTEND.md` → XDG → `$HOME/.v2creator/`。

```yaml
default_tags: ["AI编程", "效率工具"]
default_account: ""      # 多账号场景预留；当前 CLI 仅个人号
require_confirm: true    # 默认 true；改为 false 前需用户明确同意
cover_strategy: auto     # auto | manual
```

## 故障排查

| 症状 | 处理 |
|---|---|
| `command not found` | PATH 未含 `~/.local/bin`，或安装失败；重跑安装脚本 |
| 扫码后仍 `pending` | 按 `retry_after_seconds` 等待再 `--complete`，不要反复发起新登录 |
| 投稿要求 `--yes` | 正常安全护栏；先 `--dry-run` 给用户确认，再加 `--yes` |
| 企业号无法登录 | 官方 CLI 当前仅支持个人账号，停止并说明 |
| 上传超时 | 检查视频大小与网络；重试一次，仍失败改为手动在创作者中心发布 |
| Windows 无法自升级 | 重新下载 `install.ps1` 用 `-Force -AddToPath` 执行 |
| 作品未显示 | 可能审核中；用 `video list` 复查，等待后重试 |

## 降级

官方 CLI 不可用且用户不愿安装时，生成 `PUBLISH-MANUAL.md`：列出视频路径、封面、标题、描述、话题标签与创作者中心地址，由用户手动发布。**不要改用模拟点击或第三方爬虫式自动化。**
