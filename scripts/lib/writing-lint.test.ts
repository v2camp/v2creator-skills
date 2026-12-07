import assert from "node:assert/strict";
import test from "node:test";

import { lintWriting } from "./writing-lint.ts";

test("lintWriting flags the four machine-checkable AI-voice categories", () => {
  const text = [
    "在当今快速发展的时代，技术改变了行业。",
    "说白了，这就是本质上的问题。",
    "综上所述，某 AI 工具值得关注。",
  ].join("\n");

  const hits = lintWriting(text);

  assert.deepEqual(hits.map((h) => h.category), [
    "教科书开头",
    "空转判断",
    "空转判断",
    "套话起承",
    "空泛专名",
  ]);
  assert.deepEqual(hits.map((h) => h.line), [1, 2, 2, 3, 3]);
  assert.equal(hits[0]?.pattern, "在当今快速发展的时代");
});

test("lintWriting does not flag plain prose", () => {
  assert.deepEqual(
    lintWriting("你花九成精力刷题，可能只买到入场券。\n这件事我建议你本周就做。"),
    [],
  );
});

test("lintWriting reports every occurrence with its line number", () => {
  const hits = lintWriting("相关技术值得关注。\n相关技术仍不清晰。\n相关技术...");
  assert.equal(hits.length, 3);
  assert.deepEqual(hits.map((h) => h.line), [1, 2, 3]);
});
