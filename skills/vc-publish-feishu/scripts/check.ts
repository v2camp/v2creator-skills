import { checkFeishu, createRealDeps, printGuidance } from "../../../scripts/lib/platform-checks.ts";

const result = await checkFeishu(createRealDeps());
console.error(`[risk:${result.risk}] ${result.tool} — ${result.riskNote}`);
printGuidance(result);
if (result.installed && result.authenticated === "unknown") {
  console.error("[next] 运行 ./vc-run vc-publish-feishu smoke 验证授权");
}
console.log(JSON.stringify(result, null, 2));
process.exit(result.installed ? 0 : 1);
