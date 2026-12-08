import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import type { PlatformCheck, SmokeResult, TriState } from "./platform-checks.ts";

export type WebAiPlatform = "gemini" | "chatgpt";

export interface WebAiLoginResult {
  state: "logged_in" | "logged_out" | "unknown";
  detail: string;
}

export interface WebAiGenerateResult {
  ok: boolean;
  detail: string;
  file?: string;
  bytes?: number;
  nextSteps?: string[];
}

export interface WebAiDeps {
  env: Record<string, string | undefined>;
  home: string;
  osName: string;
  exists: (file: string) => boolean;
  probePort: (port: number) => Promise<boolean>;
  /** 在线探测登录态；未注入表示只做静态检查。 */
  loginProbe?: (platform: WebAiPlatform) => Promise<WebAiLoginResult>;
  /** 真实生成一张图；未注入表示只做只读检查。 */
  generateProbe?: (platform: WebAiPlatform, output: string) => Promise<WebAiGenerateResult>;
}

export const WEB_AI_META: Record<WebAiPlatform, {
  label: string;
  tool: string;
  url: string;
}> = {
  gemini: {
    label: "Gemini 网页版",
    tool: "gemini.google.com（Google 官方网页版）",
    url: "https://gemini.google.com/app",
  },
  chatgpt: {
    label: "ChatGPT 网页版",
    tool: "chatgpt.com（OpenAI 官方网页版）",
    url: "https://chatgpt.com/",
  },
};

export const PROFILE_APPDATA_DIR = "v2creator";
export const PROFILE_DIR_NAME = "chrome-profile";
export const DEFAULT_DEBUG_PORT = 9333;

const CHROME_PATHS: Record<string, string[]> = {
  darwin: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
  win32: [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ],
  default: ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium"],
};

export function chromeCandidatePaths(osName: string, home: string): string[] {
  if (osName === "darwin") {
    return [...CHROME_PATHS.darwin, `${home}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`];
  }
  if (osName === "win32") return CHROME_PATHS.win32;
  return CHROME_PATHS.default;
}

export function appDataBase(osName: string, home: string, env: Record<string, string | undefined>): string {
  if (osName === "darwin") return path.join(home, "Library", "Application Support");
  if (osName === "win32") return env.APPDATA ?? path.join(home, "AppData", "Roaming");
  return env.XDG_DATA_HOME ?? path.join(home, ".local", "share");
}

export function resolveWebAiProfileDir(deps: WebAiDeps): string {
  const override = deps.env.VC_WEB_AI_PROFILE_DIR?.trim();
  if (override) return path.resolve(override);
  return path.join(appDataBase(deps.osName, deps.home, deps.env), PROFILE_APPDATA_DIR, PROFILE_DIR_NAME);
}

export function resolveWebAiDebugPort(deps: WebAiDeps): number {
  const parsed = Number.parseInt(deps.env.VC_WEB_AI_DEBUG_PORT ?? "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_DEBUG_PORT;
}

export function resolveWebAiChrome(deps: WebAiDeps): string | undefined {
  const override = deps.env.VC_WEB_AI_CHROME_PATH?.trim();
  if (override && deps.exists(override)) return override;
  return chromeCandidatePaths(deps.osName, deps.home).find((candidate) => deps.exists(candidate));
}

export function createWebAiDeps(): WebAiDeps {
  return {
    env: process.env as Record<string, string | undefined>,
    home: os.homedir(),
    osName: process.platform,
    exists: (file) => {
      try {
        return fs.existsSync(file);
      } catch {
        return false;
      }
    },
    probePort: async (port) => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1_500) });
        return res.ok;
      } catch {
        return false;
      }
    },
  };
}

export async function checkWebAi(platform: WebAiPlatform, deps: WebAiDeps): Promise<PlatformCheck> {
  const meta = WEB_AI_META[platform];
  const chromePath = resolveWebAiChrome(deps);
  const profileDir = resolveWebAiProfileDir(deps);
  const port = resolveWebAiDebugPort(deps);

  const installed = Boolean(chromePath);
  const profileExists = deps.exists(path.join(profileDir, "Local State"));
  const portReady = installed ? await deps.probePort(port) : false;

  let authenticated: TriState = "unknown";
  let detail: string;
  const nextSteps: string[] = [];

  if (!installed) {
    authenticated = false;
    detail = "未找到 Chrome；网页版生图依赖本地 Chrome + 专用 profile";
    nextSteps.push(
      "安装 Google Chrome（或设置 VC_WEB_AI_CHROME_PATH 指向 Chrome 可执行文件）",
      "重跑 ./vc-run vc-web-ai check",
    );
  } else if (!profileExists) {
    authenticated = false;
    detail = `Chrome 可用（${chromePath}），但专用 profile 尚未初始化：${profileDir}`;
    nextSteps.push(
      "./vc-run vc-web-ai login —— 会打开专用 Chrome 窗口",
      `在窗口内登录 ${meta.label}（${meta.url}）`,
      "登录后重跑 ./vc-run vc-web-ai check",
    );
  } else if (deps.loginProbe) {
    const probe = await deps.loginProbe(platform);
    authenticated = probe.state === "logged_in" ? true : probe.state === "logged_out" ? false : "unknown";
    detail = `${meta.label}：${probe.detail}`;
    if (authenticated !== true) {
      nextSteps.push(
        `./vc-run vc-web-ai login --platform ${platform}`,
        `在弹出窗口确认已登录 ${meta.label}`,
        "重跑 ./vc-run vc-web-ai check",
      );
    }
  } else {
    detail = portReady
      ? `Chrome 调试端口 ${port} 已就绪；登录态需运行 smoke 确认`
      : "专用 profile 已存在；Chrome 未以调试端口运行，登录态未探测";
  }

  return {
    platform,
    tool: meta.tool,
    vendor: "official",
    risk: "medium",
    installed,
    authenticated,
    reachable: !installed ? false : profileExists && portReady ? true : profileExists ? "unknown" : false,
    detail,
    riskNote:
      "浏览器自动化操作官方网页版，无需 API Key；风险来自 UI 改版导致脚本失效、账号条款对自动化的限制，以及生成内容默认带平台水印。Cookie 仅存在本机专用 profile，不外传。",
    nextSteps,
    capabilities: {
      webUi: installed,
      login: authenticated === true,
      freeTier: true,
      apiKeyRequired: false,
    },
  };
}

export async function smokeWebAi(
  platform: WebAiPlatform,
  deps: WebAiDeps,
  options: { outputDir?: string; dryRun?: boolean } = {},
): Promise<SmokeResult & { file?: string }> {
  const check = await checkWebAi(platform, deps);
  const meta = WEB_AI_META[platform];

  if (!check.installed) {
    return {
      platform,
      skipped: true,
      authenticated: false,
      reachable: false,
      detail: "Chrome 未安装，需先完成安装",
      risk: check.risk,
      nextSteps: check.nextSteps,
    };
  }

  if (check.authenticated === false) {
    return {
      platform,
      skipped: true,
      authenticated: false,
      reachable: check.reachable,
      detail: `${meta.label} 未登录，需先完成一次性登录`,
      risk: check.risk,
      nextSteps: check.nextSteps,
    };
  }

  if (!deps.generateProbe) {
    return {
      platform,
      skipped: false,
      authenticated: "unknown",
      reachable: check.reachable,
      detail: "仅完成静态检查；未注入生成探针",
      risk: check.risk,
      nextSteps: ["运行真实 smoke 以验证生成与下载链路"],
    };
  }

  if (options.dryRun) {
    return {
      platform,
      skipped: false,
      authenticated: check.authenticated,
      reachable: check.reachable,
      detail: `dry-run：未生成图片（${check.detail}）`,
      risk: check.risk,
      nextSteps: [],
    };
  }

  const outputDir = options.outputDir ?? path.join(os.tmpdir(), "v2creator-web-ai-smoke");
  const output = path.join(outputDir, `${platform}-${Date.now()}.png`);
  const result = await deps.generateProbe(platform, output);

  return {
    platform,
    skipped: false,
    authenticated: result.ok ? true : check.authenticated,
    reachable: true,
    detail: result.detail,
    risk: check.risk,
    nextSteps: result.nextSteps ?? [],
    file: result.file,
  };
}

export function printWebAiGuidance(result: { nextSteps: string[] }): void {
  if (result.nextSteps.length === 0) return;
  console.error("[next] 按以下步骤完成配置：");
  result.nextSteps.forEach((step, index) => console.error(`  ${index + 1}. ${step}`));
}
