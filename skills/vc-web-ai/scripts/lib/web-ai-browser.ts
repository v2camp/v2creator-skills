import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { execFileSync, type ChildProcess } from "node:child_process";
import {
  CdpConnection,
  findChromeExecutable,
  findExistingChromeDebugPort,
  launchChrome,
  resolveSharedChromeProfileDir,
  sleep,
  waitForChromeDebugPort,
} from "vc-chrome-cdp";

export type WebAiPlatform = "gemini" | "chatgpt";
export type LoginState = "logged_in" | "logged_out" | "unknown";

export interface WebAiProvider {
  label: string;
  url: string;
  origin: string;
}

export const PROVIDERS: Record<WebAiPlatform, WebAiProvider> = {
  gemini: {
    label: "Gemini 网页版（Nano Banana / Imagen）",
    url: "https://gemini.google.com/app",
    origin: "https://gemini.google.com",
  },
  chatgpt: {
    label: "ChatGPT 网页版（GPT Image）",
    url: "https://chatgpt.com/",
    origin: "https://chatgpt.com",
  },
};

export const CHROME_CANDIDATES = {
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    `${os.homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  ],
  win32: [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ],
  default: ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium"],
};

const LOGIN_PROBE: Record<WebAiPlatform, string> = {
  gemini: `(() => {
    const host = location.hostname;
    if (host.includes("accounts.google.com")) {
      return { state: "logged_out", detail: "被重定向到 accounts.google.com" };
    }
    const head = (document.body?.innerText ?? "").slice(0, 4000);
    const composer = document.querySelector('rich-textarea [contenteditable="true"], div[contenteditable="true"]');
    if (!composer) return { state: "unknown", detail: "未找到输入框（页面仍在加载）" };
    const loggedOut = /登录|Sign in/i.test(head);
    if (loggedOut) return { state: "logged_out", detail: "页面出现登录入口" };
    return { state: "logged_in", detail: "输入框就绪且无登录入口" };
  })()`,
  chatgpt: `(() => {
    const host = location.hostname;
    if (/auth|login/.test(host)) {
      return { state: "logged_out", detail: "被重定向到登录页" };
    }
    const head = (document.body?.innerText ?? "").slice(0, 4000);
    const composer = document.querySelector('#prompt-textarea, div[contenteditable="true"]');
    if (!composer) return { state: "unknown", detail: "未找到输入框（页面仍在加载）" };
    const loggedOut = /Log in|Sign up|登录|注册/i.test(head);
    if (loggedOut) return { state: "logged_out", detail: "页面出现登录/注册入口" };
    return { state: "logged_in", detail: "输入框就绪且无登录入口" };
  })()`,
};

const PICK_COMPOSER = `(() => {
  const nodes = Array.from(document.querySelectorAll('div[contenteditable="true"], textarea'));
  const visible = nodes.filter((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width >= 120 && r.height >= 12 && s.visibility !== "hidden" && s.display !== "none";
  });
  if (!visible.length) return null;
  visible.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom);
  const el = visible[0];
  el.focus();
  const r = el.getBoundingClientRect();
  return { tag: el.tagName, bottom: Math.round(r.bottom), left: Math.round(r.left) };
})()`;

const CLICK_SEND = `(() => {
  const buttons = Array.from(document.querySelectorAll('button'));
  const target = buttons.find((b) => {
    const r = b.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const label = [b.getAttribute('aria-label') ?? '', b.getAttribute('data-testid') ?? '', b.textContent ?? ''].join(' ');
    return /send|发送|submit/i.test(label);
  });
  if (!target) return false;
  target.click();
  return true;
})()`;

const DOM_IMAGE_FALLBACK = `(() => {
  const imgs = Array.from(document.images).filter((img) => {
    const src = img.currentSrc || img.src || '';
    if (!src || /favicon|sprite|emoji|avatar/i.test(src)) return false;
    return img.naturalWidth >= 200 && img.naturalHeight >= 200;
  });
  if (!imgs.length) return { data: null, srcs: [] };
  imgs.sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight);
  const srcs = imgs.slice(0, 5).map((img) => (img.currentSrc || img.src || '').slice(0, 80));
  const src = imgs[0].currentSrc || imgs[0].src;
  return fetch(src)
    .then((r) => r.blob())
    .then((b) => new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ src, data: reader.result, srcs });
      reader.readAsDataURL(b);
    }))
    .catch(() => ({ data: null, srcs }));
})()`;

const IMAGE_RECT = `(() => {
  const imgs = Array.from(document.images).filter((img) => {
    const src = img.currentSrc || img.src || '';
    if (!src || /favicon|sprite|emoji|avatar/i.test(src)) return false;
    return img.naturalWidth >= 200 && img.naturalHeight >= 200;
  });
  if (!imgs.length) return null;
  imgs.sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight);
  const r = imgs[0].getBoundingClientRect();
  if (r.width < 100 || r.height < 100) return null;
  return { x: r.left, y: r.top, width: r.width, height: r.height, src: (imgs[0].currentSrc || imgs[0].src || '').slice(0, 80) };
})()`;

const CLICK_DOWNLOAD = `(() => {
  const buttons = Array.from(document.querySelectorAll('button'));
  const target = buttons.find((b) => {
    const r = b.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const label = [b.getAttribute('aria-label') ?? '', b.getAttribute('data-testid') ?? '', b.textContent ?? ''].join(' ');
    return /download|下载|保存图片/i.test(label);
  });
  if (!target) return false;
  target.click();
  return true;
})()`;

export interface BrowserHandle {
  chrome?: ChildProcess;
  port: number;
  profileDir: string;
  reused: boolean;
  /** 是否因宿主限制降级到 --no-sandbox 启动。 */
  degraded: boolean;
  /** 是否附加到用户自己启动的 Chrome（--remote-debugging-port）。 */
  attached?: boolean;
}

export interface PageHandle {
  cdp: CdpConnection;
  targetId: string;
}

interface TargetInfo {
  id: string;
  type: string;
  url: string;
  webSocketDebuggerUrl?: string;
}

export function resolveChromePath(env: Record<string, string | undefined> = process.env): string | undefined {
  return findChromeExecutable({ candidates: CHROME_CANDIDATES, envNames: ["VC_WEB_AI_CHROME_PATH"] });
}

export function resolveProfileDir(env: Record<string, string | undefined> = process.env): string {
  return resolveSharedChromeProfileDir({
    envNames: ["VC_WEB_AI_PROFILE_DIR"],
    appDataDirName: "v2creator",
    profileDirName: "chrome-profile",
  });
}

export function resolveDebugPort(env: Record<string, string | undefined> = process.env): number {
  const parsed = Number.parseInt(env.VC_WEB_AI_DEBUG_PORT ?? "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 9333;
}

/**
 * 默认参数只关 GPU 加速，不动安全模型。
 * 宿主环境若禁止 Chrome 子进程创建自己的 sandbox（日志里
 * `sandbox initialization failed: Operation not permitted`），renderer 会全部假死：
 * 浏览器级命令（Page.navigate）能回，renderer 级命令（Page.enable / Runtime.evaluate）全部超时。
 * openBrowser 会探测到这种情况并自动降级追加 UNSAFE_ARGS。
 * 需要真实 GPU 时用 VC_WEB_AI_CHROME_ARGS 覆盖。
 */
export function resolveChromeArgs(env: Record<string, string | undefined> = process.env): string[] {
  const override = env.VC_WEB_AI_CHROME_ARGS?.trim();
  if (override) return override.split(/\s+/).filter(Boolean);
  return ["--disable-gpu", "--disable-gpu-sandbox"];
}

const FALLBACK_ARGS = ["--no-sandbox", "--in-process-gpu"];

async function httpJson<T>(port: number, pathname: string, method = "GET"): Promise<T> {
  const res = await fetch(`http://127.0.0.1:${port}${pathname}`, {
    method,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`CDP HTTP ${pathname} -> ${res.status}`);
  return (await res.json()) as T;
}

async function rendererAlive(port: number, timeoutMs = 8_000): Promise<boolean> {
  let cdp: CdpConnection | undefined;
  try {
    const targets = await httpJson<TargetInfo[]>(port, "/json/list");
    let target = targets.find((item) => item.type === "page");
    if (!target) {
      target = await httpJson<TargetInfo>(port, "/json/new?about:blank", "PUT");
    }
    if (!target?.webSocketDebuggerUrl) return false;
    cdp = await CdpConnection.connect(target.webSocketDebuggerUrl, 5_000, { defaultTimeoutMs: timeoutMs });
    const result = await cdp.send<{ result?: { value?: number } }>(
      "Runtime.evaluate",
      { expression: "1+1", returnByValue: true },
      { timeoutMs },
    );
    return result.result?.value === 2;
  } catch {
    return false;
  } finally {
    cdp?.close();
  }
}

export function killChromeByProfile(profileDir: string): void {
  try {
    // 专用 profile 的实例只可能由本技能拉起，按 profile 路径精确匹配后终止。
    execFileSync("pkill", ["-f", profileDir], { stdio: "ignore" });
  } catch {}
}

export async function openBrowser(
  options: { headless?: boolean; log?: (message: string) => void } = {},
): Promise<BrowserHandle> {
  const log = options.log ?? (() => {});
  const profileDir = resolveProfileDir();
  const chromePath = resolveChromePath();
  if (!chromePath) {
    throw new Error("未找到 Chrome 可执行文件；用 VC_WEB_AI_CHROME_PATH 指定路径");
  }

  // 优先附加用户自己启动的 Chrome：只要 VC_WEB_AI_DEBUG_PORT 端口在监听就直接用，
  // 不再要求 profile 归属。这样「用户启动登录好的 Chrome + 我操作」就能成立。
  const attachPort = resolveDebugPort();
  try {
    const probe = await fetch(`http://127.0.0.1:${attachPort}/json/version`, {
      signal: AbortSignal.timeout(1_200),
    });
    if (probe.ok && (await rendererAlive(attachPort))) {
      return { port: attachPort, profileDir, reused: true, degraded: false, attached: true };
    }
  } catch {}

  const existingPort = await findExistingChromeDebugPort({ profileDir });
  if (existingPort) {
    if (await rendererAlive(existingPort)) {
      return { port: existingPort, profileDir, reused: true, degraded: false };
    }
    log(`已运行的 Chrome（端口 ${existingPort}）renderer 无响应，重启为降级模式`);
    killChromeByProfile(profileDir);
    await sleep(1_500);
  }

  const port = resolveDebugPort();
  const baseArgs = resolveChromeArgs();
  const launch = async (args: string[]) => {
    const chrome = await launchChrome({
      chromePath,
      profileDir,
      port,
      headless: options.headless ?? false,
      extraArgs: args,
    });
    try {
      await waitForChromeDebugPort(port, 25_000);
    } catch (error) {
      chrome.kill("SIGKILL");
      throw error;
    }
    return chrome;
  };

  let chrome = await launch(baseArgs);
  if (await rendererAlive(port)) {
    return { chrome, port, profileDir, reused: false, degraded: false };
  }

  log("renderer 无响应（宿主限制 Chrome 子进程创建 sandbox），降级为 --no-sandbox 重启");
  chrome.kill("SIGTERM");
  await sleep(1_500);
  chrome = await launch([...baseArgs, ...FALLBACK_ARGS]);
  if (!(await rendererAlive(port))) {
    chrome.kill("SIGKILL");
    throw new Error("Chrome renderer 始终无响应；用 VC_WEB_AI_CHROME_ARGS 手动指定启动参数");
  }
  return { chrome, port, profileDir, reused: false, degraded: true };
}

export async function openProviderPage(handle: BrowserHandle, platform: WebAiPlatform): Promise<PageHandle> {
  const provider = PROVIDERS[platform];
  const targets = await httpJson<TargetInfo[]>(handle.port, "/json/list");
  const hostname = new URL(provider.origin).hostname;
  let target = targets.find(
    (item) => item.type === "page" && (item.url.startsWith(provider.origin) || item.url.includes(hostname)),
  );

  if (!target) {
    target = await httpJson<TargetInfo>(
      handle.port,
      `/json/new?${encodeURIComponent(provider.url)}`,
      "PUT",
    );
  }
  if (!target?.webSocketDebuggerUrl) {
    throw new Error(`无法为 ${platform} 建立页面连接`);
  }

  const cdp = await CdpConnection.connect(target.webSocketDebuggerUrl, 10_000, { defaultTimeoutMs: 20_000 });
  const page: PageHandle = { cdp, targetId: target.id };
  await cdp.send("Page.enable", {});
  await cdp.send("Runtime.enable", {});
  await cdp.send("Network.enable", {});

  const current = await evaluate<{ href: string; ready: string }>(
    page,
    "({ href: location.href, ready: document.readyState })",
  ).catch(() => null);

  if (!current || !current.href.startsWith(provider.origin)) {
    await cdp.send("Page.navigate", { url: provider.url });
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      await sleep(600);
      const state = await evaluate<string>(
        page,
        "document.readyState + '|' + location.href",
      ).catch(() => "");
      if (String(state).startsWith("complete")) break;
    }
  }
  await sleep(1_500);
  return page;
}

export async function evaluate<T = unknown>(page: PageHandle, expression: string, timeoutMs = 20_000): Promise<T> {
  const result = await page.cdp.send<{ result: { value?: T } }>(
    "Runtime.evaluate",
    { expression, awaitPromise: true, returnByValue: true },
    { timeoutMs },
  );
  return result.result.value as T;
}

async function waitFor<T>(
  page: PageHandle,
  expression: string,
  options: { timeoutMs?: number; intervalMs?: number } = {},
): Promise<T | null> {
  const deadline = Date.now() + (options.timeoutMs ?? 20_000);
  const interval = options.intervalMs ?? 500;
  while (Date.now() < deadline) {
    try {
      const value = await evaluate<T | null>(page, expression);
      if (value) return value;
    } catch {}
    await sleep(interval);
  }
  return null;
}

export async function probeLogin(
  handle: BrowserHandle,
  platform: WebAiPlatform,
): Promise<{ state: LoginState; detail: string }> {
  const page = await openProviderPage(handle, platform);
  try {
    // 后台标签会被 Chrome 冻结，先切到前台再读取，同时把待登录的标签页亮给用户
    await page.cdp.send("Page.bringToFront").catch(() => {});
    await sleep(600);
    const probe = await waitFor<{ state: LoginState; detail: string }>(
      page,
      LOGIN_PROBE[platform],
      { timeoutMs: 25_000, intervalMs: 800 },
    );
    if (!probe) return { state: "unknown", detail: "探测超时，页面未给出可识别信号" };
    return probe;
  } finally {
    page.cdp.close();
  }
}

interface CapturedImage {
  mimeType: string;
  url: string;
  buffer: Buffer;
}

class ImageCapture {
  private seen = new Map<string, { mimeType: string; url: string }>();

  constructor(private readonly cdp: CdpConnection) {}

  start(): void {
    this.cdp.on("Network.responseReceived", (params) => {
      const payload = params as { requestId?: string; response?: { mimeType?: string; url?: string } };
      const requestId = payload.requestId;
      const response = payload.response;
      if (!requestId || !response) return;
      const mimeType = String(response.mimeType ?? "");
      const url = String(response.url ?? "");
      if (!mimeType.startsWith("image/")) return;
      if (/svg|ico|x-icon/i.test(mimeType)) return;
      if (/favicon|sprite|emoji|avatar/i.test(url)) return;
      this.seen.set(requestId, { mimeType, url });
    });
  }

  get count(): number {
    return this.seen.size;
  }

  async collect(): Promise<CapturedImage[]> {
    const images: CapturedImage[] = [];
    for (const [requestId, meta] of this.seen.entries()) {
      try {
        const body = await this.cdp.send<{ body?: string; base64Encoded?: boolean }>(
          "Network.getResponseBody",
          { requestId },
          { timeoutMs: 10_000 },
        );
        if (!body.body) continue;
        const buffer = body.base64Encoded
          ? Buffer.from(body.body, "base64")
          : Buffer.from(body.body, "binary");
        if (buffer.byteLength < 8_000) continue;
        images.push({ ...meta, buffer });
      } catch {}
    }
    return images.sort((a, b) => b.buffer.byteLength - a.buffer.byteLength);
  }
}

function extensionFor(mimeType: string): string {
  if (/jpe?g/i.test(mimeType)) return ".jpg";
  if (/webp/i.test(mimeType)) return ".webp";
  return ".png";
}

const MAGIC: Array<{ ext: string; test: (b: Buffer) => boolean }> = [
  { ext: ".png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: ".jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 },
  { ext: ".webp", test: (b) => b.subarray(0, 4).toString("ascii") === "RIFF" },
];

export function detectImageExtension(buffer: Buffer, fallbackMime = "image/png"): string {
  const match = MAGIC.find((item) => item.test(buffer));
  return match?.ext ?? extensionFor(fallbackMime);
}

async function persist(buffer: Buffer, output: string, mimeType: string): Promise<string> {
  const target = path.extname(output) ? output : `${output}${detectImageExtension(buffer, mimeType)}`;
  await fsp.mkdir(path.dirname(path.resolve(target)), { recursive: true });
  await fsp.writeFile(target, buffer);
  return target;
}

export interface GenerateOptions {
  platform: WebAiPlatform;
  prompt: string;
  output: string;
  timeoutMs?: number;
  headless?: boolean;
  keepOpen?: boolean;
  onProgress?: (message: string) => void;
}

export interface GenerateResult {
  ok: boolean;
  detail: string;
  file?: string;
  bytes?: number;
  nextSteps: string[];
}

export async function generateImage(options: GenerateOptions): Promise<GenerateResult> {
  const log = options.onProgress ?? (() => {});
  const timeoutMs = options.timeoutMs ?? 150_000;
  const provider = PROVIDERS[options.platform];

  let handle: BrowserHandle | undefined;
  let page: PageHandle | undefined;
  try {
    log(`启动/复用 Chrome（profile: ${resolveProfileDir()}）`);
    handle = await openBrowser({ headless: options.headless });

    log(`打开 ${provider.url}`);
    page = await openProviderPage(handle, options.platform);

    const login = (await waitFor<{ state: LoginState; detail: string }>(
      page,
      LOGIN_PROBE[options.platform],
      { timeoutMs: 25_000, intervalMs: 800 },
    )) ?? { state: "unknown" as LoginState, detail: "探测超时" };

    if (login.state !== "logged_in") {
      return {
        ok: false,
        detail: `${provider.label} 未登录：${login.detail}`,
        nextSteps: [
          `运行 ./vc-run vc-web-ai login --platform ${options.platform}`,
          `在弹出的 Chrome 窗口完成 ${provider.label} 登录`,
          "登录后重跑 ./vc-run vc-web-ai smoke",
        ],
      };
    }

    const capture = new ImageCapture(page.cdp);
    capture.start();

    const composer = await waitFor<{ tag: string; bottom: number }>(
      page,
      PICK_COMPOSER,
      { timeoutMs: 20_000, intervalMs: 500 },
    );
    if (!composer) {
      return {
        ok: false,
        detail: "未找到输入框（页面结构可能已变更）",
        nextSteps: [
          "运行 ./vc-run vc-web-ai inspect 导出当前 DOM 关键元素",
          "按 references/user-guide.md「选择器失效」一节更新 lib/web-ai-browser.ts",
        ],
      };
    }

    log("输入提示词并提交");
    await page.cdp.send("Input.insertText", { text: options.prompt });
    await sleep(400);
    await page.cdp.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
      text: "\r",
    });
    await page.cdp.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    });

    await sleep(4_000);
    if (capture.count === 0) {
      const clicked = await evaluate<boolean>(page, CLICK_SEND);
      if (clicked) log("Enter 未提交，已点击发送按钮");
    }

    log(`等待生成（最长 ${Math.round(timeoutMs / 1000)}s）`);
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline && capture.count === 0) {
      await sleep(1_500);
    }
    if (capture.count === 0) {
      return {
        ok: false,
        detail: `${provider.label} 未在 ${Math.round(timeoutMs / 1000)}s 内产出图片`,
        nextSteps: [
          "确认账号当日生图额度未用尽（网页版会静默限额）",
          "放宽 --timeout 后重试",
          "仍失败则运行 ./vc-run vc-web-ai inspect 检查页面状态",
        ],
      };
    }

    log("抓取图片响应体");
    await sleep(2_500);
    const captured = await capture.collect();
    if (captured.length > 0) {
      const best = captured[0];
      const file = await persist(best.buffer, options.output, best.mimeType);
      const stats = await fsp.stat(file);
      return {
        ok: true,
        detail: `已保存（${best.mimeType}, ${Math.round(stats.size / 1024)} KB）`,
        file,
        bytes: stats.size,
        nextSteps: [],
      };
    }

    log("响应体不可读，回退 DOM 抓取");
    const fallback = await evaluate<{ data: string | null; srcs: string[] } | null>(page, DOM_IMAGE_FALLBACK);
    if (fallback?.data?.includes(",")) {
      const buffer = Buffer.from(fallback.data.split(",")[1] ?? "", "base64");
      if (buffer.byteLength >= 8_000) {
        const file = await persist(buffer, options.output, "image/png");
        const stats = await fsp.stat(file);
        return {
          ok: true,
          detail: `已保存（DOM 回退，${Math.round(stats.size / 1024)} KB）`,
          file,
          bytes: stats.size,
          nextSteps: [],
        };
      }
    }

    log("DOM 取不到字节，尝试点击页面下载按钮");
    const downloadDir = path.join(os.tmpdir(), "v2creator-web-ai-downloads");
    await fsp.mkdir(downloadDir, { recursive: true });
    await page.cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: downloadDir }).catch(() => {});
    const clickedDownload = await evaluate<boolean>(page, CLICK_DOWNLOAD);
    if (clickedDownload) {
      const deadline = Date.now() + 20_000;
      while (Date.now() < deadline) {
        await sleep(1_000);
        const files = (await fsp.readdir(downloadDir).catch(() => []))
          .filter((name) => /\.(png|jpg|jpeg|webp)$/i.test(name) && !name.endsWith(".crdownload"));
        if (files.length > 0) {
          const newest = files
            .map((name) => ({ name, time: fs.statSync(path.join(downloadDir, name)).mtimeMs }))
            .sort((a, b) => b.time - a.time)[0];
          const source = path.join(downloadDir, newest.name);
          const buffer = await fsp.readFile(source);
          if (buffer.byteLength >= 8_000) {
            const file = await persist(buffer, options.output, "image/png");
            await fsp.unlink(source).catch(() => {});
            return {
              ok: true,
              detail: `已保存（页面下载按钮，${Math.round(buffer.byteLength / 1024)} KB）`,
              file,
              bytes: buffer.byteLength,
              nextSteps: [],
            };
          }
        }
      }
    }

    log("下载按钮不可用，改为截图裁剪图片区域");
    const rect = await evaluate<{ x: number; y: number; width: number; height: number } | null>(page, IMAGE_RECT);
    if (rect) {
      const shot = await page.cdp.send<{ data?: string }>(
        "Page.captureScreenshot",
        {
          format: "png",
          clip: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height), scale: 2 },
          captureBeyondViewport: true,
        },
        { timeoutMs: 30_000 },
      );
      if (shot?.data) {
        const buffer = Buffer.from(shot.data, "base64");
        if (buffer.byteLength >= 8_000) {
          const file = await persist(buffer, options.output, "image/png");
          return {
            ok: true,
            detail: `已保存（截图裁剪，${Math.round(buffer.byteLength / 1024)} KB；画质低于原图）`,
            file,
            bytes: buffer.byteLength,
            nextSteps: ["如需原图，重跑一次让响应体抓取命中，或手动右键保存"],
          };
        }
      }
    }

    return {
      ok: false,
      detail: `检测到图片元素，但取不到图片数据（候选 ${fallback?.srcs?.length ?? 0} 张）`,
      nextSteps: ["重跑一次（部分响应体会在会话结束后失效）", "或手动在页面右键保存，校验链路其它环节"],
    };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
      nextSteps: ["确认 Chrome 未被系统策略阻止启动", "重跑并观察窗口是否正常打开"],
    };
  } finally {
    page?.cdp.close();
    if (handle && !options.keepOpen) {
      handle.chrome?.kill("SIGTERM");
    }
  }
}

export async function loginFlow(options: {
  platforms?: WebAiPlatform[];
  timeoutMs?: number;
  onProgress?: (message: string) => void;
} = {}): Promise<Array<{ platform: WebAiPlatform; state: LoginState; detail: string }>> {
  const log = options.onProgress ?? (() => {});
  const platforms = options.platforms ?? (Object.keys(PROVIDERS) as WebAiPlatform[]);
  const timeoutMs = options.timeoutMs ?? 300_000;

  const handle = await openBrowser({ headless: false });
  const results: Array<{ platform: WebAiPlatform; state: LoginState; detail: string }> = [];

    for (const platform of platforms) {
      log(`打开 ${PROVIDERS[platform].label}`);
      const page = await openProviderPage(handle, platform);
      page.cdp.close();
    }

    const deadline = Date.now() + timeoutMs;
    let pending = platforms;
    while (pending.length > 0 && Date.now() < deadline) {
      const round: Array<{ platform: WebAiPlatform; state: LoginState; detail: string }> = [];
      for (const platform of pending) {
        const result = await probeLogin(handle, platform);
        round.push({ platform, ...result });
      }
      for (const item of round) {
        log(`${item.platform}: ${item.state} — ${item.detail}`);
      }
      if (round.every((item) => item.state === "logged_in")) {
        results.push(...round);
        break;
      }
      pending = round.filter((item) => item.state !== "logged_in").map((item) => item.platform);
      if (pending.length === 0) {
        results.push(...round);
        break;
      }
      log(`还有 ${pending.length} 个平台未登录，等待窗口内完成登录…`);
      await sleep(10_000);
    }

    if (results.length === 0) {
      for (const platform of platforms) {
        results.push({ platform, state: "unknown", detail: "等待超时" });
      }
    }
    return results;
}

/** 启动（或复用）Chrome 后探测登录态，窗口保持打开，便于用户当场登录。 */
export async function probeLoginLaunching(
  platform: WebAiPlatform,
  log: (message: string) => void = () => {},
): Promise<{ state: LoginState; detail: string }> {
  const handle = await openBrowser({ headless: false, log });
  return await probeLogin(handle, platform);
}

/** 只在已有调试端口时探测，不启动新 Chrome；无端口返回 null（供 check 做低成本在线探测）。 */
export async function probeLoginOnRunning(
  platform: WebAiPlatform,
): Promise<{ state: LoginState; detail: string } | null> {
  const profileDir = resolveProfileDir();
  const attachPort = resolveDebugPort();
  try {
    const probe = await fetch(`http://127.0.0.1:${attachPort}/json/version`, {
      signal: AbortSignal.timeout(1_200),
    });
    if (probe.ok) {
      return await probeLogin(
        { port: attachPort, profileDir, reused: true, degraded: false, attached: true },
        platform,
      );
    }
  } catch {}

  const port = await findExistingChromeDebugPort({ profileDir });
  if (!port) return null;
  return await probeLogin({ port, profileDir, reused: true, degraded: false }, platform);
}

/** 导出当前页面的关键元素快照，用于 UI 改版后定位选择器。 */
export async function inspectPage(platform: WebAiPlatform): Promise<{
  url: string;
  title: string;
  composer: Array<{ tag: string; bottom: number; left: number }>;
  editableCount: number;
  imageCount: number;
  buttons: string[];
  headText: string;
  textLength: number;
  signInLink: boolean;
}> {
  const handle = await openBrowser({ headless: false });
  const page = await openProviderPage(handle, platform);
  try {
    return await evaluate(page, `(() => {
      const editables = Array.from(document.querySelectorAll('div[contenteditable="true"], textarea'))
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { tag: el.tagName, bottom: Math.round(r.bottom), left: Math.round(r.left) };
        })
        .filter((item) => item.bottom > 0);
      const buttons = Array.from(document.querySelectorAll('button, a[role="button"], a[href]'))
        .map((b) => {
          const r = b.getBoundingClientRect();
          const label = [b.getAttribute('aria-label') ?? '', b.getAttribute('data-testid') ?? '', (b.innerText ?? b.textContent ?? '').trim().slice(0, 30)].filter(Boolean).join('|');
          return r.width > 0 ? label : '';
        })
        .filter(Boolean)
        .slice(0, 40);
      return {
        url: location.href,
        title: document.title,
        editableCount: editables.length,
        imageCount: document.images.length,
        buttons,
        headText: (document.body?.innerText ?? '').slice(0, 600),
        textLength: (document.body?.innerText ?? '').length,
        signInLink: !!document.querySelector('a[href*="accounts.google.com"], a[href*="ServiceLogin"]'),
        composer: editables.sort((a, b) => b.bottom - a.bottom).slice(0, 3),
      };
    })()`);
  } finally {
    page.cdp.close();
    handle.chrome?.kill("SIGTERM");
  }
}

export async function readProfileSummary(): Promise<{ profileDir: string; exists: boolean; chromePath?: string }> {
  const profileDir = resolveProfileDir();
  const chromePath = resolveChromePath();
  let exists = false;
  try {
    exists = fs.existsSync(path.join(profileDir, "Default")) || fs.existsSync(path.join(profileDir, "Local State"));
  } catch {}
  return { profileDir, exists, chromePath };
}
