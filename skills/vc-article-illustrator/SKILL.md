---
name: vc-article-illustrator
description: Analyzes article structure, identifies positions requiring visual aids, generates illustrations with Type × Style two-dimension approach. Use when user asks to "illustrate article", "add images", "generate images for article", or "为文章配图".
version: 1.57.0
---

# Article Illustrator

Analyze articles, identify illustration positions, and generate images with Type × Style consistency.

## Usage

All commands use `./vc-run vc-article-illustrator <script>`. Image generation is delegated to the available image generation skill: prefer `vc-web-ai` (free browser-based, no key), and use `vc-imagine` in batch mode only when an image API key is configured. If none is available, prompt the user to log in to Gemini/ChatGPT or configure an API Key.

```bash
# 1) 模型先读文章，产出 outline.md 与 prompts/ 下的逐图提示词（见 references/workflow.md）
# 2) 把 outline + prompts 拼成 vc-imagine 可消费的 batch.json
./vc-run vc-article-illustrator build-batch \
  --outline output-dir/outline.md \
  --prompts output-dir/prompts \
  --output output-dir/prompts/batch.json \
  --images-dir output-dir/attachments

# 3a) 有图片 API Key：批量生成
./vc-run vc-imagine main --batchfile output-dir/prompts/batch.json

# 3b) 零配置（首选）：按 prompts/ 里的提示词逐张走 vc-web-ai 网页生图
```

`build-batch` 只做文件拼装，不分析文章、不调用模型；`--outline` 是必需参数。
不传 `--provider` / `--model` 时，batch.json 不写死 provider，由 `vc-imagine` 运行时按已配置的 Key 自动检测。

## Quick Reference

- **Type**: infographic, scene, flowchart, comparison, framework, timeline
- **Style**: 本 skill 内置 22 种常用风格，完整 49+ 种风格见 [vc-styles 统一风格库](../vc-styles/SKILL.md)

## Documentation

- [Workflow & Procedures](references/workflow.md)
- [Style Gallery](references/styles.md)
- [Prompt Templates](references/prompt-construction.md)
- [CLI Usage](references/usage.md)
- [Image Generation Convention](references/image-generation-convention.md) - **Image Generation Backend Convention**
- [vc-styles 统一风格库](../vc-styles/references/catalog.md) - **完整风格目录（49+ 种）**
- [First-time Setup](references/config/first-time-setup.md)

## See Also

- 完整视觉风格库 → [vc-styles](../vc-styles/SKILL.md)
- 需要对比所有视觉 skill 再做决定？→ [视觉 Skill 选择指南](references/visual-skills-guide.md)

## Error Handling

See [references/error-handling.md](references/error-handling.md) for API key recovery steps and SVG fallback strategy.
