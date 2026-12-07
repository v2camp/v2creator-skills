import { createRealDeps, printGuidance, smokeFeishu } from "../../../scripts/lib/platform-checks.ts";

const result = await smokeFeishu(createRealDeps());
console.error(`[smoke] ${result.platform}: ${result.skipped ? "needs setup" : "ran"} — ${result.detail}`);
printGuidance(result);
console.log(JSON.stringify(result, null, 2));
process.exit(0);
