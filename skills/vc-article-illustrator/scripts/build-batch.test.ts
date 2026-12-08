import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const scriptPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "build-batch.ts");

async function makeWorkspace(t: TestContext): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "build-batch-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.mkdir(path.join(dir, "prompts"), { recursive: true });
  await fs.writeFile(
    path.join(dir, "outline.md"),
    [
      "# Outline",
      "",
      "## Illustration 1",
      "",
      "**Filename**: 01-cover.png",
      "",
      "## Illustration 2",
      "",
      "**Filename**: 02-why.png",
      "",
    ].join("\n"),
    "utf8",
  );
  await fs.writeFile(path.join(dir, "prompts", "01-cover.md"), "cover prompt", "utf8");
  await fs.writeFile(path.join(dir, "prompts", "02-why.md"), "why prompt", "utf8");
  return dir;
}

function runBuildBatch(dir: string, extra: string[] = []) {
  return spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      scriptPath,
      "--outline",
      path.join(dir, "outline.md"),
      "--prompts",
      path.join(dir, "prompts"),
      "--output",
      path.join(dir, "batch.json"),
      ...extra,
    ],
    { encoding: "utf8", cwd: path.join(scriptPath, "../../../..") },
  );
}

test("build-batch omits provider/model when not specified so vc-imagine auto-detects", async (t) => {
  const dir = await makeWorkspace(t);

  const result = runBuildBatch(dir);
  assert.equal(result.status, 0, result.stderr);

  const batch = JSON.parse(await fs.readFile(path.join(dir, "batch.json"), "utf8"));
  assert.equal(batch.tasks.length, 2);
  for (const task of batch.tasks) {
    assert.equal("provider" in task, false, "provider must be omitted by default");
    assert.equal("model" in task, false, "model must be omitted by default");
    assert.ok(task.image.endsWith(".png"));
    assert.equal(task.promptFiles.length, 1);
  }
});

test("build-batch writes provider when explicitly requested", async (t) => {
  const dir = await makeWorkspace(t);

  const result = runBuildBatch(dir, ["--provider", "openai"]);
  assert.equal(result.status, 0, result.stderr);

  const batch = JSON.parse(await fs.readFile(path.join(dir, "batch.json"), "utf8"));
  for (const task of batch.tasks) {
    assert.equal(task.provider, "openai");
    assert.equal("model" in task, false);
  }
});

test("build-batch fails with a clear message when --outline is missing", () => {
  const result = spawnSync(process.execPath, ["--import", "tsx", scriptPath, "--prompts", "x"], {
    encoding: "utf8",
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /--outline is required/);
});
