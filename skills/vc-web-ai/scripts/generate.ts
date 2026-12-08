import type { WebAiPlatform } from "../../../scripts/lib/web-ai-checks.ts";
import { generateImage } from "./lib/web-ai-browser.ts";

const argv = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};

const prompt = flag("prompt");
const platform = (flag("platform") ?? "gemini") as WebAiPlatform;
const output = flag("image") ?? `web-ai-${platform}-${Date.now()}.png`;
const timeoutSec = Number.parseInt(flag("timeout") ?? "150", 10);

if (!prompt) {
  console.error("用法：./vc-run vc-web-ai generate --prompt \"...\" [--image out.png] [--platform gemini|chatgpt] [--timeout 150] [--keep-open]");
  process.exit(2);
}

const result = await generateImage({
  platform,
  prompt,
  output,
  timeoutMs: Number.isInteger(timeoutSec) && timeoutSec > 0 ? timeoutSec * 1000 : 150_000,
  keepOpen: argv.includes("--keep-open"),
  onProgress: (message) => console.error(`[gen] ${message}`),
});

console.error(`[gen] ${result.ok ? "ok" : "failed"} — ${result.detail}`);
if (result.nextSteps.length > 0) {
  console.error("[next] 按以下步骤处理：");
  result.nextSteps.forEach((step, index) => console.error(`  ${index + 1}. ${step}`));
}

console.log(JSON.stringify(result, null, 2));
process.exit(result.ok ? 0 : 1);
