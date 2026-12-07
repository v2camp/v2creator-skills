import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SKILLS = [
  "vc-publish-xhs",
  "vc-publish-wechat",
  "vc-publish-feishu",
  "vc-publish-douyin",
] as const;

interface Frontmatter {
  name?: string;
  description?: string;
  version?: string;
}

function parseFrontmatter(content: string): Frontmatter {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const result: Frontmatter = {};
  for (const line of match[1]!.split("\n")) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.+)$/);
    if (!kv) continue;
    const key = kv[1]!;
    if (key === "name" || key === "description" || key === "version") {
      result[key] = kv[2]!.trim().replace(/^["']|["']$/g, "");
    }
  }
  return result;
}

async function readSkill(skill: string, relative: string): Promise<string> {
  return fs.readFile(path.join(REPO_ROOT, "skills", skill, relative), "utf8");
}

async function hasBinary(name: string): Promise<boolean> {
  try {
    await exec("which", [name]);
    return true;
  } catch {
    return false;
  }
}

async function skillHelp(skill: string, script: string): Promise<string> {
  const scriptPath = path.join(REPO_ROOT, "skills", skill, "scripts", `${script}.ts`);
  const { stdout } = await exec(process.execPath, ["--import", "tsx", scriptPath, "--help"], {
    cwd: REPO_ROOT,
    timeout: 60_000,
  });
  return stdout;
}

for (const skill of SKILLS) {
  test(`${skill}: frontmatter has name, description and semver version`, async () => {
    const content = await readSkill(skill, "SKILL.md");
    const fm = parseFrontmatter(content);

    assert.equal(fm.name, skill, "name must match the directory name");
    assert.ok(fm.description && fm.description.length > 20, "description must be meaningful");
    assert.ok(fm.description!.length <= 1024, "description must be <= 1024 chars");
    assert.match(fm.version ?? "", /^\d+\.\d+\.\d+$/, "version must be semver");
  });

  test(`${skill}: all local reference links resolve`, async () => {
    const files = [path.join(REPO_ROOT, "skills", skill, "SKILL.md")];
    const refsDir = path.join(REPO_ROOT, "skills", skill, "references");
    const extra = await fs.readdir(refsDir).catch(() => []);
    for (const entry of extra) {
      if (entry.endsWith(".md")) files.push(path.join(refsDir, entry));
    }

    const missing: string[] = [];
    for (const file of files) {
      const text = await fs.readFile(file, "utf8");
      for (const raw of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = raw[1]!;
        if (/^(https?:|mailto:|#)/.test(target)) continue;
        // Markdown 文档里的图片路径常是占位示例（如 ./image.png），不校验其存在性。
        if (/\.(png|jpe?g|gif|svg|webp|avif)$/i.test(target)) continue;
        const resolved = path.resolve(path.dirname(file), target.split("#")[0]!);
        if (!(await fs.access(resolved).then(() => true, () => false))) {
          missing.push(`${path.relative(REPO_ROOT, file)} -> ${target}`);
        }
      }
    }
    assert.deepEqual(missing, [], `broken local links:\n${missing.join("\n")}`);
  });
}

test("wechat: documented flags appear in script help output", async () => {
  const apiHelp = await skillHelp("vc-publish-wechat", "wechat-api");
  for (const flag of ["--dry-run", "--theme", "--type", "--cover", "--account"]) {
    assert.ok(apiHelp.includes(flag), `wechat-api help is missing ${flag}`);
  }

  const browserHelp = await skillHelp("vc-publish-wechat", "wechat-browser");
  for (const flag of ["--markdown", "--images", "--submit"]) {
    assert.ok(browserHelp.includes(flag), `wechat-browser help is missing ${flag}`);
  }
});

test("wechat: --dry-run renders markdown without publishing", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "vc-publish-audit-"));
  const md = path.join(dir, "article.md");
  await fs.writeFile(
    md,
    "---\ntitle: 只读测试\nauthor: 审计\n---\n\n# 只读测试\n\n正文包含 [外链](https://example.com)。\n",
    "utf8",
  );

  try {
    const script = path.join(REPO_ROOT, "skills", "vc-publish-wechat", "scripts", "wechat-api.ts");
    // 额外传一个未知参数，确认拼错时会被报告而不是静默吞掉。
    const { stdout, stderr } = await exec(
      process.execPath,
      ["--import", "tsx", script, md, "--dry-run", "--bogus", "x"],
      { cwd: REPO_ROOT, timeout: 120_000 },
    );
    assert.match(stderr, /unknown option --bogus/);
    const result = JSON.parse(stdout) as { title?: string; htmlPath?: string };
    assert.equal(result.title, "只读测试");
    assert.ok(result.htmlPath, "dry-run must report the rendered html path");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("feishu: documented lark-cli subcommands exist", { skip: !(await hasBinary("lark-cli")) }, async () => {
  const commands: string[][] = [
    ["docs", "+create"],
    ["docs", "+media-insert"],
    ["docs", "+update"],
    ["wiki", "+space-list"],
    ["wiki", "+node-list"],
    ["wiki", "+node-get"],
    ["wiki", "+node-create"],
    ["wiki", "+move"],
  ];
  for (const args of commands) {
    await exec("lark-cli", [...args, "--help"], { timeout: 30_000 });
  }
});

test("feishu: JSON config blocks in mcp-setup.md parse", async () => {
  const text = await readSkill("vc-publish-feishu", "references/mcp-setup.md");
  const blocks = [...text.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]!);
  assert.ok(blocks.length > 0, "expected at least one json example");
  for (const block of blocks) {
    assert.doesNotThrow(() => JSON.parse(block));
  }
});

test("douyin: install and guide URLs are https on official hosts", async () => {
  const text = await readSkill("vc-publish-douyin", "references/cli-guide.md");
  const urls = [...text.matchAll(/https?:\/\/[^\s'"`)]+/g)].map((m) => m[0]);
  assert.ok(urls.length > 0, "expected official URLs");
  for (const url of urls) {
    assert.match(url, /^https:\/\//, `must be https: ${url}`);
    assert.match(
      url,
      /^https:\/\/(lf-aihub\.douyinpic\.com|open\.douyin\.com)\//,
      `unexpected host: ${url}`,
    );
  }
  assert.ok(text.includes("auth login --begin"), "non-blocking login flow must be documented");
  assert.ok(text.includes("auth login --complete"), "non-blocking login flow must be documented");
});

test("xhs: help command name matches the real script", async () => {
  const help = await skillHelp("vc-publish-xhs", "xhs-post");
  assert.ok(
    help.includes("./vc-run vc-publish-xhs xhs-post"),
    "help must teach the real script name `xhs-post`",
  );
  assert.ok(!help.includes("vc-publish-xhs note"), "help must not mention the missing `note` script");
});

test("xhs: preferences document only implemented options", async () => {
  const text = await readSkill("vc-publish-xhs", "references/preferences.md");
  for (const key of ["DEFAULT_TAGS", "DEFAULT_LOCATION", "DRAFT_MODE"]) {
    assert.ok(!text.includes(key), `unimplemented option ${key} must be removed from docs`);
  }
  assert.ok(text.includes("SC_CHROME_PROFILE_DIR"), "implemented env var must stay documented");
});

test("xhs: --check does not reference a missing script", async () => {
  const source = await fs.readFile(
    path.join(REPO_ROOT, "skills", "vc-publish-xhs", "scripts", "xhs-post.ts"),
    "utf8",
  );
  assert.ok(!source.includes("check-paste-permissions"), "must not reference a missing check script");
  const help = await skillHelp("vc-publish-xhs", "xhs-post");
  assert.ok(help.includes("Check Chrome availability"), "help text must match the real check");
});

test("xhs: --check exits after the check, not into the publish flow", async () => {
  const result = await exec(
    path.join(REPO_ROOT, "vc-run"),
    ["vc-publish-xhs", "xhs-post", "--check"],
    { cwd: REPO_ROOT, timeout: 60_000 },
  ).catch((error: unknown) => error as { stdout?: string; stderr?: string });

  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  assert.match(output, /Chrome (found|not found)/);
  assert.ok(!output.includes("Provide at least"), "must not fall through to publish validation");
});

test("vc-run: prefers bun, then local tsx, never bare `npx bun`", async () => {
  const source = await fs.readFile(path.join(REPO_ROOT, "vc-run"), "utf8");
  assert.ok(source.includes("node_modules/.bin/tsx"), "must fall back to the local tsx");
  assert.ok(source.includes("npx -y bun"), "npx fallback must be non-interactive");
  assert.ok(!source.includes('RUNNER="npx bun"'), "bare `npx bun` must be gone");
});

test("vc-run: resolves a skill script and runs its --help", async () => {
  const { stdout } = await exec(
    path.join(REPO_ROOT, "vc-run"),
    ["vc-publish-xhs", "xhs-post", "--help"],
    { cwd: REPO_ROOT, timeout: 60_000 },
  );
  assert.ok(stdout.includes("xhs-post"), "vc-run should print the real script name");
});
