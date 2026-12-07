import { createRealDeps, printGuidance, smokeDouyin } from "../../../scripts/lib/platform-checks.ts";

const result = await smokeDouyin(createRealDeps());
console.error(`[smoke] ${result.platform}: ${result.skipped ? "needs setup" : "ran"} — ${result.detail}`);
printGuidance(result);
console.log(JSON.stringify(result, null, 2));
process.exit(0);
