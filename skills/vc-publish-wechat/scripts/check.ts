import { checkWechat, createRealDeps, printGuidance } from "../../../scripts/lib/platform-checks.ts";

const result = await checkWechat(createRealDeps());
console.error(`[risk:${result.risk}] ${result.tool} — ${result.riskNote}`);
printGuidance(result);
if (result.installed && result.authenticated === "unknown") {
  console.error("[next] 运行 ./vc-run vc-publish-wechat smoke 验证凭据与白名单");
}
console.log(JSON.stringify(result, null, 2));
process.exit(result.installed ? 0 : 1);
