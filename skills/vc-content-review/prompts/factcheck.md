# Factcheck Pass Procedure

Verifies *checkable* claims via web search. Does not opine on opinions.

## Step 0 — 探测可用检索能力（每次执行前必做）

按顺序检查，用**第一个可用**的能力，不要假设某个 CLI 一定存在：

1. **宿主自带联网搜索工具**（如 WorkBuddy 的 `WebSearch` / `domain_search`，TRAE、Claude Code 等的内置 web search）—— 首选。
2. 已安装的搜索类 MCP / CLI（如 `mcporter` 暴露的 `exa.web_search_exa`）—— 存在才用。
3. 命令行 `curl`（只能做链接健康，不能做语义检索）。

三者都不可用时：**不要继续编造检索结果**。在报告顶部写明
`⚠️ 事实核查未执行：当前环境无可用联网检索工具`，把所有待核 claim 标为 `unverified`，
然后照常输出合规与链接健康两节。

## Step 1 — Extract claims

Read the article and extract claims that are **objectively verifiable**:

| Claim type | Examples |
|-----------|----------|
| Numeric | "GDP grew 5.2% in 2024", "1.4M users" |
| Dated event | "Released on March 12 2025" |
| Named-entity attribution | "Hinton said X", "OpenAI announced Y" |
| Quoted statement | Anything in “quotes” attributed to someone |
| External citation | "according to Nature, …" |

**Skip:**
- The author's own opinions
- Hypotheticals ("imagine if…")
- Common knowledge that doesn't need a citation ("water boils at 100°C")
- Anecdotes with no verifiable subject

Cap at **15 claims** per article. If more, pick the most consequential.

## Step 2 — Verify via the detected search capability

For each claim, run a search with the tool chosen in Step 0, e.g.:

```
WebSearch(query: "<paraphrased claim>", freshness: "y1")
```

若已装 exa MCP，可改用：

```
mcporter call 'exa.web_search_exa(query: "<paraphrased claim>", numResults: 3)'
```

Read the top results. Do **not** fabricate URLs; every URL in the report must come from an actual tool response.

## Step 3 — Grade each claim

Use exactly four verdicts:

| Verdict | Meaning |
|---------|---------|
| `supported` | At least 2 independent reputable sources confirm |
| `partially-supported` | Sources confirm part of the claim, but a number/date/attribution differs |
| `unsupported` | No reputable source found in 3 minutes of searching |
| `contradicted` | A reputable source says the opposite |
| `unverified` | 当前环境没有可用检索工具，或检索超时未完成（Step 0 降级） |

Treat `unsupported` and `contradicted` as **REVIEW** severity (let author decide). Only escalate to BLOCK if the claim is also defamatory or medical/financial advice.

## Step 4 — Emit the section

Each entry should include:

```markdown
### [REVIEW] <claim verbatim>
**Source(s):** <URL 1>, <URL 2>
**Verdict:** partially-supported
**Note:** Sources show 5.0% (IMF) not 5.2%; consider citing IMF directly.
```

## Step 5 — Link health subsection

Separately, for **every URL in the article body**:

```bash
curl -sI -L -o /dev/null -w "%{http_code} %{url_effective}\n" "<url>"
```

Or use the host's web fetch capability (e.g. `WebFetch`). Record final status code and effective URL (after redirects). Flag:
- 4xx / 5xx → **REVIEW** with note
- Redirected to login/paywall → **REVIEW**
- Different domain than expected → **REVIEW**

Render as a markdown table per the schema in SKILL.md.

## Anti-patterns the reviewer must avoid

- ❌ Fabricating URLs or pretending to have searched
- ❌ Marking a claim `supported` when only the author's own blog corroborates
- ❌ Spending more than ~3 minutes per claim
- ❌ Verifying opinions ("X is the best framework" is not factcheckable)
- ❌ Using `BLOCK` for factcheck issues unless legally risky
