import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";

import { collectFiles, formatSize, getOutputPath, parseArgs } from "./main.ts";

test("getOutputPath infers extension and avoids overwriting when keep is set", () => {
  assert.equal(getOutputPath("/a/b/photo.png", "webp", false), path.join("/a/b", "photo.webp"));
  assert.equal(getOutputPath("/a/b/photo.webp", "webp", true), path.join("/a/b", "photo-compressed.webp"));
  assert.equal(getOutputPath("/a/b/photo.webp", "webp", false), path.join("/a/b", "photo.webp"));
  assert.equal(getOutputPath("/a/b/photo.png", "jpeg", false), path.join("/a/b", "photo.jpg"));
  assert.equal(getOutputPath("/a/b/photo.png", "webp", false, "/custom/x.webp"), path.resolve("/custom/x.webp"));
});

test("formatSize renders bytes, KB and MB with expected rounding", () => {
  assert.equal(formatSize(512), "512B");
  assert.equal(formatSize(2048), "2KB");
  assert.equal(formatSize(2 * 1024 * 1024), "2.0MB");
});

test("parseArgs reads format, quality, keep, recursive and json flags", () => {
  const opts = parseArgs(["in.png", "-f", "JPG", "-q", "50", "-k", "-r", "--json"]);
  assert.deepEqual(opts, {
    input: "in.png",
    format: "jpeg",
    quality: 50,
    keep: true,
    recursive: true,
    json: true,
  });
});

test("parseArgs applies defaults and rejects invalid format or quality", () => {
  assert.deepEqual(parseArgs(["in.png"]), {
    input: "in.png",
    format: "webp",
    quality: 80,
    keep: false,
    recursive: false,
    json: false,
  });

  assert.equal(parseArgs(["in.png", "-f", "bmp"]), null);
  assert.equal(parseArgs(["in.png", "-q", "101"]), null);
  assert.equal(parseArgs(["-k"]), null);
});

test("collectFiles filters by supported extension and honors recursive", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "compress-collect-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  await fs.writeFile(path.join(dir, "a.png"), "png");
  await fs.writeFile(path.join(dir, "b.txt"), "skip");
  await fs.mkdir(path.join(dir, "nested"));
  await fs.writeFile(path.join(dir, "nested", "c.webp"), "webp");

  const flat = collectFiles(dir, false);
  assert.deepEqual(flat.map((f) => path.basename(f)), ["a.png"]);

  const deep = collectFiles(dir, true);
  assert.deepEqual(
    deep.map((f) => path.basename(f)).sort(),
    ["a.png", "c.webp"],
  );
});
