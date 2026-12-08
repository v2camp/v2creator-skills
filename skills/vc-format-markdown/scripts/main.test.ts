import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";

import { formatMarkdown } from "./main.ts";
import { replaceQuotes } from "./quotes.ts";

async function makeTempMarkdown(t: TestContext, content: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "format-markdown-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, "article.md");
  await fs.writeFile(filePath, content, "utf8");
  return filePath;
}

test("replaceQuotes converts ASCII and corner quotes to fullwidth quotes", () => {
  assert.equal(replaceQuotes('他说 "你好"'), "他说 “你好”");
  assert.equal(replaceQuotes("他说 「谢谢」"), "他说 “谢谢”");
  assert.equal(replaceQuotes('"外层" 和 "内层"'), "“外层” 和 “内层”");
  assert.equal(replaceQuotes("无引号"), "无引号");
});

test("formatMarkdown replaces quotes and reports which passes ran", async (t) => {
  const filePath = await makeTempMarkdown(
    t,
    `正文一段。\n\n他说 "你好" 和 「谢谢」。\n`,
  );

  const result = formatMarkdown(filePath, {
    spacing: false,
    quotes: true,
    emphasis: true,
    inPlace: true,
  });

  assert.equal(result.success, true);
  assert.equal(result.quotesFixed, true);
  assert.equal(result.spacingApplied, false);
  assert.equal(result.emphasisFixed, true);
  assert.match(await fs.readFile(filePath, "utf8"), /“你好” 和 “谢谢”/);
});

test("formatMarkdown keeps frontmatter intact and honors emphasis=false", async (t) => {
  const filePath = await makeTempMarkdown(
    t,
    `---\ntitle: "Hello"\nauthor: 测试\n---\n\n正文内容。\n`,
  );

  const result = formatMarkdown(filePath, {
    spacing: false,
    quotes: false,
    emphasis: false,
    inPlace: true,
  });

  assert.equal(result.success, true);
  assert.equal(result.emphasisFixed, false);
  const content = await fs.readFile(filePath, "utf8");
  assert.match(content, /^---\n/);
  assert.match(content, /title: "Hello"/);
  assert.match(content, /author: 测试/);
});

test("formatMarkdown writes {name}-formatted.md and leaves the original untouched by default", async (t) => {
  const filePath = await makeTempMarkdown(t, `他说 "你好"。\n`);
  const original = await fs.readFile(filePath, "utf8");

  const result = formatMarkdown(filePath, { spacing: false, quotes: true });

  assert.equal(result.success, true);
  assert.equal(result.outputPath, filePath.replace(/\.md$/, "-formatted.md"));
  assert.equal(await fs.readFile(filePath, "utf8"), original);
  assert.match(await fs.readFile(result.outputPath, "utf8"), /“你好”/);
});

test("formatMarkdown reports failure for a missing file", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "format-markdown-missing-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const missing = path.join(dir, "none.md");

  const result = formatMarkdown(missing, { spacing: false });

  assert.equal(result.success, false);
  assert.match(result.error ?? "", /ENOENT|no such file/i);
});
