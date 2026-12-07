---
name: vc-cover-image
description: Generates article cover images with 5 dimensions (type, palette, rendering, text, mood) combining 10 color palettes and 7 rendering styles. Supports cinematic (2.35:1), widescreen (16:9), and square (1:1) aspects. Use when user asks to "generate cover image", "create article cover", or "make cover".
version: 1.56.1
---

# Cover Image Generator

Generates elegant cover images with 5-dimensional customization (Type, Palette, Rendering, Text, Mood, Font).

## Usage

本 skill 通过 AI 对话调用（prompt 驱动，无 CLI 脚本）。在对话中给出文章与风格参数即可，例如「用 vc-cover-image 为 article.md 生成封面，palette warm」。Image generation is delegated to the available image generation skill (default: `vc-imagine`).

## Intents

- **Cover Generation**: Create a visual anchor for articles.
- **Style Customization**: Fine-tune palettes, renderings, and typography.
- **Reference-based Style**: Extract and apply style from reference images.

## Progressive Disclosure

For detailed technical specifications, dimensions, and workflow rules, see:

- [references/technical-spec.md](references/technical-spec.md) - **Full Technical Documentation**
- [references/workflow/](references/workflow/) - **Workflow & Confirmation Rules**
- [references/workflow/image-generation-convention.md](references/workflow/image-generation-convention.md) - **Image Generation Backend Convention**
- [references/palettes/](references/palettes/) - **Color Palette Gallery**
- [references/renderings/](references/renderings/) - **Rendering Styles Gallery**
- [references/types.md](references/types.md) - **Image Type Definitions**
- [vc-styles 统一风格库](../vc-styles/references/catalog.md) - **完整风格目录（49+ 种预设风格）**

## See Also

- 完整视觉风格库 → [vc-styles](../vc-styles/SKILL.md)
- 需要对比所有视觉 skill 再做决定？→ [视觉 Skill 选择指南](references/visual-skills-guide.md)

## Error Handling

See [references/error-handling.md](references/error-handling.md) for API key recovery steps and SVG fallback strategy.
