# Batch JSON Schema

`vc-imagine main --batchfile <path>` 与 `vc-article-illustrator build-batch` 共用这份格式。
相对路径一律以 **batch.json 所在目录** 为基准解析。

## 顶层结构

```json
{
  "jobs": 4,
  "tasks": [ { ... }, { ... } ]
}
```

| 字段 | 类型 | 必需 | 说明 |
|---|---|---|---|
| `tasks` | array | 是 | 至少 1 个任务；也允许直接把顶层写成数组 |
| `jobs` | integer | 否 | 并发数，正整数；缺省用配置值（内置默认 10）。任务数 ≥ 2 时自动并行 |

## 任务字段

| 字段 | 类型 | 必需 | 说明 |
|---|---|---|---|
| `id` | string | 否 | 仅用于日志与错误定位，不参与生成 |
| `prompt` | string | 二选一 | 提示词原文 |
| `promptFiles` | string[] | 二选一 | 提示词文件列表，按顺序拼接 |
| `image` | string | 是 | 输出路径，扩展名随 provider（多为 `.png`） |
| `provider` | string | 否 | `google` `openai` `azure` `openrouter` `dashscope` `minimax` `jimeng` `seedream` `replicate`；**省略则按已配置 Key 自动检测** |
| `model` | string | 否 | 省略则用该 provider 默认模型；显式写 provider 时才建议同时写 model |
| `ar` | string | 否 | 宽高比，如 `16:9`、`1:1`、`4:3` |
| `size` | string | 否 | 精确尺寸，如 `1024x1024` |
| `quality` | string | 否 | `normal` \| `2k` |
| `imageSize` | string | 否 | `1K` \| `2K` \| `4K`（Google / OpenRouter） |
| `ref` | string[] | 否 | 参考图路径；provider 支持范围见 SKILL.md |
| `n` | integer | 否 | 该任务出图张数，默认 1 |

## 最小可用示例

```json
{
  "tasks": [
    {
      "id": "cover",
      "promptFiles": ["prompts/01-cover.md"],
      "image": "attachments/01-cover.png",
      "ar": "2.35:1",
      "quality": "2k"
    }
  ]
}
```

## 常见错误

- 任务同时缺 `prompt` 与 `promptFiles` → `Task N is missing prompt or promptFiles.`
- 缺 `image` → `Task N is missing image output path.`
- `jobs` 非正整数 → `Invalid batch file. jobs must be a positive integer when provided.`
- 写死 `provider` 但本机没有该 provider 的 Key → 该任务失败并提示切换模型；零配置环境请省略 `provider`，让运行期检测。
