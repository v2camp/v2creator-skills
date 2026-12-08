import type { WebAiPlatform } from "../../../scripts/lib/web-ai-checks.ts";
import { inspectPage } from "./lib/web-ai-browser.ts";

const argv = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};

const platform = (flag("platform") ?? "gemini") as WebAiPlatform;

try {
  const snapshot = await inspectPage(platform);
  console.error(`[inspect] ${platform}: ${snapshot.url} — ${snapshot.title}`);
  console.error(
    `[inspect] 可编辑元素 ${snapshot.editableCount} 个，图片 ${snapshot.imageCount} 张，按钮 ${snapshot.buttons.length} 个`,
  );
  console.log(JSON.stringify(snapshot, null, 2));
  process.exit(0);
} catch (error) {
  console.error(`[inspect] 失败：${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
