import { createRealDeps } from "../../../scripts/lib/platform-checks.ts";
import { statsDouyin } from "../../../scripts/lib/platform-stats.ts";

const result = await statsDouyin(createRealDeps());
console.error(`[stats] douyin: ${Object.keys(result.metrics).length} metrics`);
for (const note of result.limitations) console.error(`  ! ${note}`);
for (const step of result.nextSteps) console.error(`  > ${step}`);
console.log(JSON.stringify(result, null, 2));
process.exit(0);
