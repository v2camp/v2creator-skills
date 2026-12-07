import { createRealDeps, printGuidance, smokeWechat } from "../../../scripts/lib/platform-checks.ts";

const result = await smokeWechat(createRealDeps());
console.error(`[smoke] ${result.platform}: ${result.skipped ? "needs setup" : "ran"} — ${result.detail}`);
printGuidance(result);
console.log(JSON.stringify(result, null, 2));
process.exit(0);
