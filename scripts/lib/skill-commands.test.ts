import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("every vc-run command declared in SKILL.md has a matching script", async () => {
  const skillsDir = path.join(REPO_ROOT, "skills");
  const skillDirs = (await fs.readdir(skillsDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  const missing: string[] = [];
  for (const skill of skillDirs) {
    const skillDoc = path.join(skillsDir, skill, "SKILL.md");
    const content = await fs.readFile(skillDoc, "utf8");

    for (const line of content.split("\n")) {
      if (line.trimStart().startsWith("#")) continue;
      const match = line.match(/\.\/vc-run\s+(vc-[\w-]+)\s+([\w-]+)/);
      if (!match) continue;
      const [, declaredSkill, script] = match;
      const scriptPath = path.join(skillsDir, declaredSkill!, "scripts", `${script}.ts`);
      await fs.access(scriptPath).catch(() => {
        missing.push(`${declaredSkill} ${script}`);
      });
    }
  }

  assert.deepEqual(missing, []);
});
