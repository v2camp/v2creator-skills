# Content Review: Report Format & Severity

## 脚本输出（机扫）

`./vc-run vc-content-review audit <file>` 向 stdout 打印一份 JSON：

```json
{
  "file": "article.md",
  "platform": "wechat",
  "verdict": "BLOCK",
  "issues": [
    {
      "severity": "BLOCK",
      "category": "medical-absolute",
      "line": 12,
      "snippet": "这个方法可以根治过敏",
      "rule": "医疗绝对化用语"
    }
  ],
  "links": [
    { "url": "https://example.com/a", "line": 14, "status": 404 },
    { "url": "https://example.org/b", "line": 20, "status": null, "note": "timeout" }
  ]
}
```

| 字段 | 说明 |
|---|---|
| `verdict` | `BLOCK` / `REVIEW` / `PASS`，见下方规则 |
| `issues[].category` | `medical-absolute`、`financial-inducement`、`marketing-bait`、`ai-voice` |
| `links[].status` | HTTP 状态码；`null` 表示无法验证（离线/超时/被拒），不是死链 |

## Verdict 规则

- 任一 `issues[].severity === "BLOCK"` → `BLOCK`
- 任一 `links[].status` 为 4xx / 5xx → `BLOCK`
- 有 REVIEW 级命中，或有 `status: null` 的链接 → `REVIEW`
- 其余 → `PASS`

退出码：`BLOCK` → 1，其余 → 0。流水线可直接用退出码做闸门。

## Severity Levels

| Level | Meaning | Action |
|-------|---------|--------|
| **BLOCK** | Almost certain rejection / takedown / legal risk | Author MUST fix before publishing |
| **REVIEW** | Likely safe but needs human eyes | Author should reread and decide |
| **PASS** | No issue found | No action |

The overall verdict is the worst single severity across all passes.

## 模型的报告职责

脚本只给机器可判的事实。以下项目必须由模型读 `prompts/compliance.md`、
`prompts/factcheck.md` 后另行判断，并把结论合并进同一份报告：

- 政治敏感（需要语义泛化：谐音、拼音首字母、改写）
- 事实核查（数字、引述、归属；无检索工具时标 `unverified`，禁止编造 URL）
- 标题党、夸大数字、与正文不符

最终给用户的 Markdown 报告建议结构：

```markdown
## 审核结论：BLOCK

### BLOCK（必须改）
- L12 医疗绝对化用语：「这个方法可以根治过敏」

### REVIEW（建议看）
- L20 链接无法验证：https://example.org/b（timeout）

### 语义审核（模型判断）
- 未发现政治敏感表述
- 3 处数字已核对，1 处无法验证（无检索工具）
```
