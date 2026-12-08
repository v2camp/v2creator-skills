import {
  createWebAiDeps,
  printWebAiGuidance,
  smokeWebAi,
  type WebAiPlatform,
} from "../../../scripts/lib/web-ai-checks.ts";
import { generateImage, probeLoginLaunching } from "./lib/web-ai-browser.ts";

const SMOKE_PROMPT =
  "A single flat red circle centered on a plain white background, minimal graphic, no text.";

const argv = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};
const dryRun = argv.includes("--dry-run");

const requested = flag("platform");
const platforms: WebAiPlatform[] = requested
  ? [requested as WebAiPlatform]
  : ["gemini", "chatgpt"];

const deps = createWebAiDeps();
deps.loginProbe = async (platform) =>
  await probeLoginLaunching(platform, (message) => console.error(`[browser] ${message}`));
deps.generateProbe = async (platform, output) => {
  const result = await generateImage({
    platform,
    prompt: SMOKE_PROMPT,
    output,
    onProgress: (message) => console.error(`[gen:${platform}] ${message}`),
  });
  return {
    ok: result.ok,
    detail: result.detail,
    file: result.file,
    bytes: result.bytes,
    nextSteps: result.nextSteps,
  };
};

const results = [];
for (const platform of platforms) {
  const result = await smokeWebAi(platform, deps, { dryRun });
  console.error(
    `[smoke] ${platform}: ${result.skipped ? "needs setup" : result.authenticated === true ? "ran" : "pending"} — ${result.detail}`,
  );
  if (result.file) console.error(`[smoke] 产物：${result.file}`);
  printWebAiGuidance(result);
  results.push(result);
}

console.log(JSON.stringify(results.length === 1 ? results[0] : results, null, 2));
process.exit(0);
