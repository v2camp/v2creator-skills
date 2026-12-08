# Usage

本 skill 是 **prompt 驱动 + 一个小脚本**，没有 `vc-article-illustrator <article.md>` 这样的 CLI 入口。
下文 `--type` / `--style` / `--density` 是**对话参数**（说给模型听），不是 shell flag；
只有 `build-batch` 是真脚本，参数见 `./vc-run vc-article-illustrator build-batch --help`。

## 对话参数

| 参数 | 取值 | 说明 |
|---|---|---|
| type | `infographic` `scene` `flowchart` `comparison` `framework` `timeline` | 单张图的表达类型，见 SKILL.md 的 Type Gallery |
| style | 见 [styles.md](styles.md) 与 `vc-styles` 风格库 | 视觉风格 |
| density | `minimal` / `balanced` / `rich` | 配图数量，默认 balanced |

示例说法：

```
用 vc-article-illustrator 给 article.md 配图，type 用 infographic，style 用 blueprint，density balanced
```

## 真实执行流程

```
1. 读文章 → 判定需要在哪些位置配图（写入 outline.md）
2. 为每张图写提示词 → prompts/NN-{type}-{slug}.md
3. build-batch 把 outline + prompts 拼成 batch.json
4. 选生图通道出图
```

```bash
# 第 3 步
./vc-run vc-article-illustrator build-batch \
  --outline output-dir/outline.md \
  --prompts output-dir/prompts \
  --output output-dir/prompts/batch.json \
  --images-dir output-dir/attachments

# 第 4 步 A：零配置（首选，逐张网页生图）
#   按 prompts/ 里的提示词走 vc-web-ai

# 第 4 步 B：已配置图片 API Key 时批量出图
./vc-run vc-imagine main --batchfile output-dir/prompts/batch.json
```

## 输出目录

| 取值 | 路径 |
|---|---|
| `same-dir` | `{article-dir}/` |
| `illustrations-subdir` | `{article-dir}/illustrations/` |
| `independent` | `illustrations/{topic-slug}/` |

未指定时问用户，不要静默选择。目录由对话约定，不读任何配置文件。
