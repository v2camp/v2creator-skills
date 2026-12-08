---
name: vc-format-markdown
description: Formats plain text or markdown files with frontmatter, titles, summaries, headings, bold, lists, and code blocks. Use when user asks to "format markdown", "beautify article", "add formatting", or improve article layout. Outputs to {filename}-formatted.md.
version: 1.57.0
---

# Markdown Formatter

Transforms plain text or markdown into well-structured, reader-friendly content without changing original meaning.

## Usage

All commands use `./vc-run vc-format-markdown <script>`.

```bash
# Standard typography cleanup -> article-formatted.md（原稿不动）
./vc-run vc-format-markdown main article.md

# Cleanup with quote replacement
./vc-run vc-format-markdown main article.md --quotes

# Overwrite the original file (opt-in, 无备份)
./vc-run vc-format-markdown main article.md --in-place
```

默认输出 `{name}-formatted.md`，原稿保持原样；只有显式加 `--in-place` 才覆盖。未知参数会直接报错，不会被静默忽略。

## Intents

- **Typography Cleanup**: Fix CJK/English spacing, quotes, and punctuation emphasis.
- **Content Analysis**: Identify key insights, structure, and reader-important info.
- **Structural Formatting**: Add headings, bolding, lists, and tables to improve scannability.
- **Frontmatter Management**: Generate titles, slugs, and summaries.

## Progressive Disclosure

For detailed formatting principles, title formulas, and step-by-step workflows, see:

- [references/workflow.md](references/workflow.md) - **Full Formatting Workflow**
- [references/title-formulas.md](references/title-formulas.md) - **High-Hook Title Patterns**
