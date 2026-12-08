#!/usr/bin/env node
/**
 * 文档守卫：SKILL 里写到的东西必须真实存在。
 *
 * 检查两类漂移（都曾导致模型照着文档执行必然失败的命令）：
 *   1. Markdown 相对链接指向不存在的文件（跳过代码块与行内代码，避免把示例语法误判为链接）
 *   2. ``` 代码块里的 `./vc-run <skill> <script>` 指向不存在的脚本（跳过 # 开头的注释行）
 *
 * 用法：node scripts/check-doc-links.mjs [--json]
 * 退出码：0 无问题；1 有问题。
 */

import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const asJson = process.argv.includes("--json");

function walkMarkdown(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMarkdown(full, out);
    else if (entry.name.endsWith(".md")) out.push(full);
  }
  return out;
}

/** 拆分为代码块行集合与正文行，供两类检查分别使用。 */
function splitFences(lines) {
  const fenceFlags = new Array(lines.length).fill(false);
  let inFence = false;
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) {
      fenceFlags[i] = true;
      inFence = !inFence;
      return;
    }
    fenceFlags[i] = inFence;
  });
  return fenceFlags;
}

const stripInlineCode = (line) => line.replace(/`[^`]*`/g, "");

const brokenLinks = [];
const brokenCommands = [];
let linkCount = 0;
let commandCount = 0;

for (const file of walkMarkdown(path.join(root, "skills"))) {
  const rel = path.relative(root, file);
  const content = fs.readFileSync(file, "utf8");
  const lines = content.split("\n");
  const fenceFlags = splitFences(lines);
  const dir = path.dirname(file);

  lines.forEach((rawLine, i) => {
    const inFence = fenceFlags[i];

    // --- 1. 相对链接（仅正文，且剔除行内代码） ---
    if (!inFence) {
      const line = stripInlineCode(rawLine);
      const re = /\[[^\]]*\]\(([^)\s]+)\)/g;
      let m;
      while ((m = re.exec(line))) {
        const target = m[1];
        if (/^(https?:|mailto:|#|tel:)/.test(target)) continue;
        linkCount++;
        const clean = target.split("#")[0];
        if (!clean) continue;
        if (!fs.existsSync(path.resolve(dir, clean))) {
          brokenLinks.push({ file: rel, line: i + 1, target });
        }
      }
      return;
    }

    // --- 2. 代码块里的 vc-run 命令 ---
    if (/^\s*#/.test(rawLine)) return; // 注释掉/标注暂不可用的示例不算
    const cmdRe = /vc-run\s+([a-z0-9-]+)\s+([a-z0-9-]+)/g;
    let c;
    while ((c = cmdRe.exec(rawLine))) {
      const [, skill, script] = c;
      commandCount++;
      const scriptPath = path.join(root, "skills", skill, "scripts", `${script}.ts`);
      if (!fs.existsSync(scriptPath)) {
        brokenCommands.push({ file: rel, line: i + 1, command: `vc-run ${skill} ${script}` });
      }
    }
  });
}

const total = brokenLinks.length + brokenCommands.length;

if (asJson) {
  console.log(JSON.stringify({ linkCount, commandCount, brokenLinks, brokenCommands }, null, 2));
} else {
  console.log(`检查相对链接 ${linkCount} 条、vc-run 命令 ${commandCount} 条`);
  if (brokenLinks.length) {
    console.log(`\n✗ 失效链接 ${brokenLinks.length} 条：`);
    for (const b of brokenLinks) console.log(`  ${b.file}:${b.line}  ->  ${b.target}`);
  }
  if (brokenCommands.length) {
    console.log(`\n✗ 指向不存在脚本的命令 ${brokenCommands.length} 条：`);
    for (const b of brokenCommands) console.log(`  ${b.file}:${b.line}  ->  ${b.command}`);
  }
  if (!total) console.log("\n✓ 文档与实现一致");
}

process.exit(total === 0 ? 0 : 1);
