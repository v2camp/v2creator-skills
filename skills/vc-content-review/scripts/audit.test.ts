import assert from "node:assert/strict";
import test from "node:test";

import { extractLinks, scanText, summarize } from "./audit.ts";

test("scanText flags absolute medical claims as BLOCK", () => {
  const issues = scanText("这个方法可以根治过敏，而且无任何副作用。");
  const hits = issues.filter((i) => i.category === "medical-absolute");

  assert.equal(hits.length, 1);
  assert.equal(hits[0]!.severity, "BLOCK");
  assert.equal(hits[0]!.line, 1);
});

test("scanText flags yield promises and bait as their own categories", () => {
  const text = "这只基金年化 30%，闭眼买。\n转发到三个群领取资料。";
  const categories = scanText(text).map((i) => i.category);

  assert.ok(categories.includes("financial-inducement"));
  assert.ok(categories.includes("marketing-bait"));
});

test("scanText ignores words inside fenced code blocks", () => {
  const text = ["```", 'const ad = "100% 有效，包治百病";', "```"].join("\n");

  assert.equal(scanText(text).length, 0);
});

test("scanText reports AI-voice hits as REVIEW", () => {
  const issues = scanText("综上所述，这件事值得关注。");
  const hit = issues.find((i) => i.category === "ai-voice");

  assert.ok(hit);
  assert.equal(hit!.severity, "REVIEW");
});

test("scanText leaves clean prose alone", () => {
  assert.equal(scanText("这周把接口超时从 3 秒压到 800 毫秒，办法是合并两次查询。").length, 0);
});

test("extractLinks finds URLs and drops trailing punctuation", () => {
  const links = extractLinks("参考 https://example.com/a?b=1，以及 (https://example.org/x)。");

  assert.deepEqual(
    links.map((l) => l.url),
    ["https://example.com/a?b=1", "https://example.org/x"],
  );
});

test("summarize treats unverifiable links as REVIEW, only 4xx/5xx as BLOCK", () => {
  const unreachable = summarize([], [{ url: "https://x.test", line: 1, status: null }]);
  assert.equal(unreachable.verdict, "REVIEW");
  assert.equal(unreachable.unreachable, 1);
  assert.equal(unreachable.dead, 0);

  const dead = summarize([], [{ url: "https://x.test", line: 1, status: 404 }]);
  assert.equal(dead.verdict, "BLOCK");

  const ok = summarize([], [{ url: "https://x.test", line: 1, status: 200 }]);
  assert.equal(ok.verdict, "PASS");
});
