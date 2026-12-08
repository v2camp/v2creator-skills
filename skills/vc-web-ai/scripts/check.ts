import {
  checkWebAi,
  createWebAiDeps,
  printWebAiGuidance,
  type WebAiPlatform,
} from "../../../scripts/lib/web-ai-checks.ts";
import { probeLoginOnRunning } from "./lib/web-ai-browser.ts";

const argv = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};

const requested = flag("platform");
const platforms: WebAiPlatform[] = requested
  ? [requested as WebAiPlatform]
  : ["gemini", "chatgpt"];

const deps = createWebAiDeps();
let liveProbeUsed = false;
deps.loginProbe = async (platform) => {
  const live = await probeLoginOnRunning(platform);
  if (live) {
    liveProbeUsed = true;
    return live;
  }
  return { state: "unknown", detail: "Chrome 未以调试端口运行，登录态未探测" };
};

let ok = true;
const results = [];
for (const platform of platforms) {
  const result = await checkWebAi(platform, deps);
  if (!result.installed) ok = false;
  if (!liveProbeUsed && result.installed && result.reachable !== false) {
    result.detail = `${result.detail}；运行 smoke 会自动启动 Chrome 并验证登录态`;
    result.nextSteps = ["运行 ./vc-run vc-web-ai smoke 验证登录态与生成链路"];
  }
  console.error(`[risk:${result.risk}] ${result.tool} — ${result.riskNote}`);
  printWebAiGuidance(result);
  results.push(result);
}

console.log(JSON.stringify(results.length === 1 ? results[0] : results, null, 2));
process.exit(ok ? 0 : 1);
