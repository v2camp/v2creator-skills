import { createRealDeps } from "../../../scripts/lib/platform-checks.ts";
import { statsWechat } from "../../../scripts/lib/platform-stats.ts";

const result = await statsWechat(createRealDeps());
console.error(`[stats] wechat: ${Object.keys(result.metrics).length} metrics`);
for (const note of result.limitations) console.error(`  ! ${note}`);
for (const step of result.nextSteps) console.error(`  > ${step}`);
console.log(JSON.stringify(result, null, 2));
process.exit(0);
