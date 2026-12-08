import fs from "node:fs/promises";
import process from "node:process";

import { lintWriting } from "../../../scripts/lib/writing-lint.ts";

export type Severity = "BLOCK" | "REVIEW";

export interface Issue {
  severity: Severity;
  category: string;
  line: number;
  snippet: string;
  rule: string;
}

export interface LinkCheck {
  url: string;
  line: number;
  status: number | null;
  note?: string;
}

interface Rule {
  category: string;
  severity: Severity;
  pattern: RegExp;
  label: string;
}

// 只收「字面命中就基本可判」的规则。语义判断（政治敏感、事实核查、标题党）
// 留给模型，脚本不假装覆盖——误报两次就没人信这个闸门了。
// shortcut: 纯字面匹配，会把「没有 100% 有效」这类否定语境算作命中；误报变多时再引入否定前缀判断。
const RULES: ReadonlyArray<Rule> = [
  {
    category: "medical-absolute",
    severity: "BLOCK",
    pattern: /治愈|根治|药到病除|包治|100%\s*有效|无任何副作用|零副作用/g,
    label: "医疗绝对化用语",
  },
  {
    category: "financial-inducement",
    severity: "BLOCK",
    pattern: /年化\s*\d+%|必涨|稳赚|保本高息|翻倍收益|闭眼买/g,
    label: "收益承诺 / 投资诱导",
  },
  {
    category: "marketing-bait",
    severity: "REVIEW",
    pattern: /转发到.{0,6}群|点赞过\s*\d+|三连|扫码领取|加微信领|关注后回复/g,
    label: "诱导关注 / 转发",
  },
];

const FENCE = /^\s*```/;

export function scanText(text: string): Issue[] {
  const issues: Issue[] = [];
  const lines = text.split("\n");
  let inFence = false;

  lines.forEach((line, i) => {
    if (FENCE.test(line)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return; // 示例代码里的词不算正文

    for (const rule of RULES) {
      rule.pattern.lastIndex = 0;
      if (rule.pattern.test(line)) {
        issues.push({
          severity: rule.severity,
          category: rule.category,
          line: i + 1,
          snippet: line.trim().slice(0, 120),
          rule: rule.label,
        });
      }
    }
  });

  for (const hit of lintWriting(text)) {
    issues.push({
      severity: "REVIEW",
      category: "ai-voice",
      line: hit.line,
      snippet: hit.pattern,
      rule: `AI 味：${hit.category}`,
    });
  }

  return issues.sort((a, b) => a.line - b.line);
}

export function extractLinks(text: string): Array<{ url: string; line: number }> {
  const found: Array<{ url: string; line: number }> = [];
  const re = /https?:\/\/[^\s)）"'<>，。；：！？、]+/g;
  text.split("\n").forEach((line, i) => {
    for (const match of line.matchAll(re)) {
      found.push({ url: match[0].replace(/[.,;:!?]+$/, ""), line: i + 1 });
    }
  });
  return found;
}

async function checkLink(url: string, line: number): Promise<LinkCheck> {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    return { url, line, status: res.status };
  } catch (error) {
    return {
      url,
      line,
      status: null,
      note: error instanceof Error ? error.message : String(error),
    };
  }
}

async function checkLinks(text: string): Promise<LinkCheck[]> {
  const links = extractLinks(text);
  const results: LinkCheck[] = [];
  const batch = 5;
  for (let i = 0; i < links.length; i += batch) {
    const slice = links.slice(i, i + batch);
    results.push(...(await Promise.all(slice.map((l) => checkLink(l.url, l.line)))));
  }
  return results;
}

// 只有明确 4xx/5xx 才算死链。status 为 null 是「验证不了」（离线、超时、
// 被目标站拒绝爬虫），不能当坏链——否则断网环境下整篇文章都会被判 BLOCK。
export function summarize(issues: Issue[], links: LinkCheck[]) {
  const blocked = issues.filter((i) => i.severity === "BLOCK").length;
  const dead = links.filter((l) => l.status !== null && l.status >= 400);
  const unreachable = links.filter((l) => l.status === null);
  const verdict = blocked > 0 || dead.length > 0 ? "BLOCK" : issues.length > 0 || unreachable.length > 0 ? "REVIEW" : "PASS";
  return { verdict, blocked, dead: dead.length, unreachable: unreachable.length };
}

function printUsage(): void {
  console.log(`Usage: ./vc-run vc-content-review audit <file.md> [options]

机扫四类可确定的问题：医疗绝对化、收益承诺、诱导关注、AI 味。
事实核查与政治敏感不在此列，仍需模型判断。

Options:
  --platform <wechat|xhs>  Platform label in the report (default: wechat)
  --no-links               Skip link health checks (offline / fast runs)
  --json                   Print JSON only
  -h, --help               Show help

Exit code: 1 if any BLOCK issue or dead link, else 0.`);
}

export async function main(argv: string[]): Promise<void> {
  let file: string | null = null;
  let platform = "wechat";
  let skipLinks = false;
  let jsonOnly = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--platform") platform = argv[++i] ?? platform;
    else if (arg === "--no-links") skipLinks = true;
    else if (arg === "--json") jsonOnly = true;
    else if (arg === "--help" || arg === "-h") {
      printUsage();
      return;
    } else if (arg.startsWith("-")) {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    } else if (!file) file = arg;
    else {
      console.error(`Unexpected argument: ${arg}`);
      process.exit(1);
    }
  }

  if (!file) {
    console.error("Usage: ./vc-run vc-content-review audit <file.md>");
    process.exit(1);
  }

  const text = await fs.readFile(file, "utf8");
  const issues = scanText(text);
  const links = skipLinks ? [] : await checkLinks(text);

  const { verdict, blocked, dead, unreachable } = summarize(issues, links);
  const report = { file, platform, verdict, issues, links };

  if (!jsonOnly) {
    console.error(
      `[audit] ${file} → ${verdict}（BLOCK ${blocked} / 规则命中 ${issues.length} / 死链 ${dead} / 无法验证 ${unreachable}）`,
    );
  }
  console.log(JSON.stringify(report, null, 2));

  process.exit(verdict === "BLOCK" ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main(process.argv.slice(2));
}
