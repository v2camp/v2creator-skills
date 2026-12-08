import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  checkWebAi,
  chromeCandidatePaths,
  resolveWebAiDebugPort,
  resolveWebAiProfileDir,
  smokeWebAi,
  type WebAiDeps,
} from "./web-ai-checks.ts";

const PROFILE = "/tmp/home/Library/Application Support/v2creator/chrome-profile";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

function makeDeps(overrides: Partial<WebAiDeps> = {}): WebAiDeps {
  return {
    env: {},
    home: "/tmp/home",
    osName: "darwin",
    exists: () => false,
    probePort: async () => false,
    ...overrides,
  };
}

function depsWith(options: {
  chrome?: boolean;
  profile?: boolean;
  port?: boolean;
  login?: "logged_in" | "logged_out" | "unknown";
  generateProbe?: WebAiDeps["generateProbe"];
} = {}): WebAiDeps {
  return makeDeps({
    exists: (file) => {
      if (file === CHROME) return options.chrome ?? true;
      if (file === path.join(PROFILE, "Local State")) return options.profile ?? true;
      if (file === `${os.homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`) return false;
      return false;
    },
    probePort: async () => options.port ?? false,
    loginProbe: options.login
      ? async () => ({ state: options.login!, detail: `fake:${options.login}` })
      : undefined,
    generateProbe: options.generateProbe,
  });
}

test("web-ai: profile 路径按平台落在 v2creator/chrome-profile", () => {
  const darwin = resolveWebAiProfileDir(makeDeps());
  assert.equal(darwin, PROFILE);

  const win = resolveWebAiProfileDir(
    makeDeps({ osName: "win32", home: "C:\\Users\\me", env: { APPDATA: "C:\\Users\\me\\AppData\\Roaming" } }),
  );
  assert.match(win, /v2creator[\\/]chrome-profile$/);

  const overridden = resolveWebAiProfileDir(makeDeps({ env: { VC_WEB_AI_PROFILE_DIR: "/custom/profile" } }));
  assert.equal(overridden, "/custom/profile");
});

test("web-ai: 调试端口可被环境变量覆盖，默认 9333", () => {
  assert.equal(resolveWebAiDebugPort(makeDeps()), 9333);
  assert.equal(resolveWebAiDebugPort(makeDeps({ env: { VC_WEB_AI_DEBUG_PORT: "9444" } })), 9444);
  assert.equal(resolveWebAiDebugPort(makeDeps({ env: { VC_WEB_AI_DEBUG_PORT: "abc" } })), 9333);
});

test("web-ai: 无 Chrome 时不算安装，并给出安装指引", async () => {
  const result = await checkWebAi("gemini", depsWith({ chrome: false }));

  assert.equal(result.installed, false);
  assert.equal(result.authenticated, false);
  assert.equal(result.reachable, false);
  assert.ok(result.nextSteps.some((step) => /安装/.test(step)));
});

test("web-ai: 有 Chrome 但未初始化 profile，指引先跑 login", async () => {
  const result = await checkWebAi("chatgpt", depsWith({ chrome: true, profile: false }));

  assert.equal(result.installed, true);
  assert.equal(result.reachable, false);
  assert.equal(result.authenticated, false);
  assert.match(result.detail, /profile 尚未初始化/);
  assert.ok(result.nextSteps.some((step) => step.includes("vc-web-ai login")));
});

test("web-ai: profile 已存在且探测到登录态", async () => {
  const result = await checkWebAi("gemini", depsWith({ profile: true, login: "logged_in" }));

  assert.equal(result.authenticated, true);
  assert.deepEqual(result.nextSteps, []);
  assert.equal(result.capabilities?.login, true);
});

test("web-ai: 探测到未登录时给出重新登录指引", async () => {
  const result = await checkWebAi("chatgpt", depsWith({ profile: true, login: "logged_out" }));

  assert.equal(result.authenticated, false);
  assert.ok(result.nextSteps.some((step) => step.includes("--platform chatgpt")));
});

test("web-ai: 没有在线探测能力时保持 unknown，不假装已登录", async () => {
  const result = await checkWebAi("gemini", depsWith({ profile: true, port: false }));

  assert.equal(result.authenticated, "unknown");
  assert.match(result.detail, /未探测/);
});

test("web-ai smoke: Chrome 未安装时 skipped 并带安装指引", async () => {
  const result = await smokeWebAi("gemini", depsWith({ chrome: false }));

  assert.equal(result.skipped, true);
  assert.equal(result.authenticated, false);
  assert.ok(result.nextSteps.length > 0);
});

test("web-ai smoke: 未登录时 skipped，不触发真实生成", async () => {
  let generated = false;
  const result = await smokeWebAi(
    "chatgpt",
    depsWith({
      profile: true,
      login: "logged_out",
      generateProbe: async () => {
        generated = true;
        return { ok: true, detail: "should not run" };
      },
    }),
  );

  assert.equal(result.skipped, true);
  assert.equal(generated, false);
  assert.ok(result.nextSteps.some((step) => step.includes("login")));
});

test("web-ai smoke: dry-run 只确认登录态，不生图", async () => {
  let generated = false;
  const result = await smokeWebAi(
    "gemini",
    depsWith({
      profile: true,
      login: "logged_in",
      generateProbe: async () => {
        generated = true;
        return { ok: true, detail: "generated" };
      },
    }),
    { dryRun: true },
  );

  assert.equal(result.skipped, false);
  assert.equal(result.authenticated, true);
  assert.match(result.detail, /dry-run/);
  assert.equal(generated, false);
});

test("web-ai smoke: 真实生成成功时回传文件路径", async () => {
  const result = await smokeWebAi(
    "gemini",
    depsWith({
      profile: true,
      login: "logged_in",
      generateProbe: async (_platform, output) => ({
        ok: true,
        detail: "已保存（image/png, 64 KB）",
        file: output,
        bytes: 65_536,
      }),
    }),
    { outputDir: "/tmp/smoke-out" },
  );

  assert.equal(result.authenticated, true);
  assert.equal(result.skipped, false);
  assert.ok(result.file?.startsWith("/tmp/smoke-out/gemini-"));
});

test("web-ai smoke: 生成失败时保留失败原因与下一步", async () => {
  const result = await smokeWebAi(
    "chatgpt",
    depsWith({
      profile: true,
      login: "logged_in",
      generateProbe: async () => ({
        ok: false,
        detail: "未找到输入框（页面结构可能已变更）",
        nextSteps: ["运行 ./vc-run vc-web-ai inspect"],
      }),
    }),
  );

  assert.equal(result.authenticated, true);
  assert.match(result.detail, /未找到输入框/);
  assert.ok(result.nextSteps.some((step) => step.includes("inspect")));
});

test("web-ai: Chrome 候选路径随平台变化", () => {
  assert.ok(chromeCandidatePaths("darwin", "/tmp/home").some((p) => p.includes("Google Chrome.app")));
  assert.ok(chromeCandidatePaths("win32", "/tmp/home").some((p) => p.endsWith("chrome.exe")));
  assert.ok(chromeCandidatePaths("linux", "/tmp/home").some((p) => p.includes("google-chrome")));
});
