---
name: vc-content-review
description: >-
  Audits an article before publishing. Runs three passes — compliance (platform red lines), factcheck (numbers/quotes/links via the host's search tool), and link-health — then emits a Markdown report with severity-tagged issues. Tuned per platform (wechat | xhs). Does not rewrite the article. Use when user asks to "审一下这篇", "review this article", "检查合规", "fact check", "敏感词检查", or before any vc-publish-wechat / vc-publish-xhs invocation. Note: XHS platform red-line rules are TODO — currently performs generic compliance checks for XHS. [Beta]
version: 0.2.0
---

# Content Review

Pre-publish audit for articles across three dimensions: Compliance, Fact-check, and Link Health.

Currently supports two platforms: **wechat** and **xhs**.

> **XHS 红线规则待补充（TODO）**：当前对 XHS 平台执行通用合规检查，待补充小红书专属红线规则。

## Usage

> ⚠️ **Beta** — 机扫（`audit`）是脚本，语义审核（事实核查 / 政治敏感 / 标题党）仍由 AI 在对话中完成。

```bash
# 机扫：医疗绝对化、收益承诺、诱导关注、AI 味 + 链接健康
./vc-run vc-content-review audit article.md

# 指定平台标签；离线或只想快速扫规则时跳过链接
./vc-run vc-content-review audit article.md --platform xhs --no-links
```

输出 JSON 到 stdout，退出码 **1 表示存在 BLOCK 或死链**（可直接用于流水线闸门），
`REVIEW` / `PASS` 返回 0。链接的 `status: null` 表示无法验证（离线/超时/被拒），
只标 REVIEW，不算死链——验证不了不等于坏了。

机扫通过 ≠ 过审。它只挡「字面就能判死」的部分，三审里的语义判断仍按 `prompts/` 执行。

## Intents

- **Machine scan (CLI)**: `audit` 判字面可确定的四类 + 链接健康，给退出码，可直接做流水线闸门。
- **Compliance Audit**: Check for platform-specific red lines (politics, medical, shadowban terms).
- **Fact-checking**: Verify numbers, entities, and claims via the host's web search tool (with graceful degradation when none is available — see `prompts/factcheck.md` Step 0).
- **Link Health**: Verify URL reachability and accessibility.

## Progressive Disclosure

For detailed audit schemas, severity definitions, and platform red lines, see:

- [references/report-format.md](references/report-format.md) - **Report Schema & Severity Levels**
- [references/wechat-redlines.md](references/wechat-redlines.md) - **WeChat Compliance Rules**
- [prompts/compliance.md](prompts/compliance.md) - **Compliance Prompt Logic**
- [prompts/factcheck.md](prompts/factcheck.md) - **Fact-check Prompt Logic**
