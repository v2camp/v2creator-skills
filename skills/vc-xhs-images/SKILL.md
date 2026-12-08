---
name: vc-xhs-images
description: Generates Xiaohongshu (小红书 / RedNote / XHS) infographic series with 11 visual styles and 8 layouts. Breaks content into 1-10 cartoon-style images optimized for XHS engagement. Use when user mentions "小红书图片", "XHS images", "RedNote infographics", "小红书种草", "xhs-images", or wants social media infographics for Chinese platforms.
version: 1.56.1
---

# Xiaohongshu Infographic Series

Breaks down content into eye-catching infographic series (2-10 images) optimized for Xiaohongshu.

## Usage

本 skill 通过 AI 对话调用（prompt 驱动，无 CLI 脚本）。在对话中给出文章与风格参数即可，例如「用 vc-xhs-images 把 article.md 拆成小红书图片，style notion」。Image generation is delegated to the available image generation skill: prefer `vc-web-ai` (free browser-based, no key), fall back to `vc-imagine` when an image API key is configured.

## Intents

- **Content Breakdown**: Map long-form content into a swipeable image series.
- **Style Application**: Apply XHS-native aesthetics (cute, fresh, notion, etc.).
- **Strategy-driven Outlining**: Choose between Story-driven, Info-dense, or Visual-first.

## Progressive Disclosure

For detailed style/layout galleries, presets, and strategy definitions, see:

- [references/galleries.md](references/galleries.md) - **Style, Layout & Preset Galleries**
- [references/workflows/overview.md](references/workflows/overview.md) - **Workflow Overview & Input Methods**
- [references/workflows/writeflow-input.md](references/workflows/writeflow-input.md) - **vc-writer Skill Integration**
- [references/workflows/analysis-framework.md](references/workflows/analysis-framework.md) - **Analysis Logic**
- [references/workflows/outline-template.md](references/workflows/outline-template.md) - **Outline Template**
- [references/workflows/prompt-assembly.md](references/workflows/prompt-assembly.md) - **Prompt Assembly Guide**
- [references/config/preferences-schema.md](references/config/preferences-schema.md) - **EXTEND.md Options**
- [vc-styles 统一风格库](../vc-styles/references/catalog.md) - **完整风格目录（49+ 种）**

## Documentation

- [Full Workflow](references/workflows/overview.md)
- [Image Generation Convention](references/image-generation-convention.md) - **Image Generation Backend Convention**

## See Also

- 完整视觉风格库 → [vc-styles](../vc-styles/SKILL.md)
- 需要对比所有视觉 skill 再做决定？→ [视觉 Skill 选择指南](references/visual-skills-guide.md)

## Error Handling

See [references/error-handling.md](references/error-handling.md) for API key recovery steps and SVG fallback strategy.
