import { WEB_AI_META, type WebAiPlatform } from "../../../scripts/lib/web-ai-checks.ts";
import { killChromeByProfile, loginFlow, resolveProfileDir } from "./lib/web-ai-browser.ts";
import { importChromeLogin } from "./lib/profile-import.ts";

const argv = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};

const requested = flag("platform");
const platforms: WebAiPlatform[] = requested
  ? [requested as WebAiPlatform]
  : ["gemini", "chatgpt"];
const timeoutSec = Number.parseInt(flag("timeout") ?? "300", 10);

const fromLocal = argv.includes("--from-local");
let imported = "";
if (fromLocal) {
  console.error("[login] --from-local：准备从系统 Chrome 搬运 Gemini / ChatGPT 登录态");
  killChromeByProfile(resolveProfileDir());
  await new Promise((resolve) => setTimeout(resolve, 1_200));
  const result = await importChromeLogin({ profileDir: resolveProfileDir() });
  console.error(`[login] ${result.ok ? "ok" : "failed"} — ${result.detail}`);
  if (result.source) console.error(`[login] 来源 profile：${result.source}`);
  imported = result.detail;
  if (!result.ok) process.exit(1);
}

console.error("[login] 即将打开专用 Chrome 窗口（独立 profile，不影响你日常浏览器）");
console.error("[login] 请在窗口内完成登录；登录态会持久化到专用 profile，后续无需重复登录");

const results = await loginFlow({
  platforms,
  timeoutMs: Number.isInteger(timeoutSec) && timeoutSec > 0 ? timeoutSec * 1000 : 300_000,
  onProgress: (message) => console.error(`[login] ${message}`),
});

const summary = results.map((item) => ({
  ...item,
  label: WEB_AI_META[item.platform].label,
  url: WEB_AI_META[item.platform].url,
}));

const pending = summary.filter((item) => item.state !== "logged_in");
if (pending.length > 0) {
  console.error("[next] 以下平台仍未登录：");
  pending.forEach((item, index) => {
    console.error(`  ${index + 1}. ${item.label} — 在窗口内打开 ${item.url} 登录，然后重跑本命令`);
  });
}

console.log(JSON.stringify(summary, null, 2));
process.exit(pending.length === 0 ? 0 : 1);
