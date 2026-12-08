import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import process from "node:process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type Vendor = "official" | "third-party";
export type RiskLevel = "low" | "medium" | "high";
export type Platform = "xhs" | "wechat" | "feishu" | "douyin" | "gemini" | "chatgpt";
export type TriState = boolean | "unknown";

export interface PlatformCheck {
  platform: Platform;
  tool: string;
  vendor: Vendor;
  risk: RiskLevel;
  installed: boolean;
  authenticated: TriState;
  reachable: TriState;
  detail: string;
  riskNote: string;
  nextSteps: string[];
  version?: string;
  /** CLI 实际暴露的能力；缺失的键表示未探测或该平台不适用。 */
  capabilities?: Record<string, boolean>;
}

export interface CheckDeps {
  env: Record<string, string | undefined>;
  cwd: string;
  home: string;
  exec: (cmd: string, args: string[]) => Promise<{ stdout: string; stderr: string; code: number }>;
  probe: (url: string) => Promise<boolean>;
  readFile: (file: string) => Promise<string | null>;
  mcpCall?: (url: string, tool: string) => Promise<{ ok: boolean; text: string }>;
  wechatToken?: (appId: string, secret: string) => Promise<{
    ok: boolean;
    errcode?: number;
    errmsg?: string;
  }>;
  wechatApi?: (
    appId: string,
    secret: string,
    apiPath: string,
    body?: unknown,
  ) => Promise<{ ok: boolean; errcode?: number; errmsg?: string; data?: unknown }>;
}

async function fetchWechatAccessToken(
  appId: string,
  secret: string,
): Promise<{ token?: string; errcode?: number; errmsg?: string }> {
  try {
    const url =
      "https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential" +
      `&appid=${encodeURIComponent(appId)}&secret=${encodeURIComponent(secret)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    const data = (await res.json()) as {
      access_token?: string;
      errcode?: number;
      errmsg?: string;
    };
    return { token: data.access_token, errcode: data.errcode, errmsg: data.errmsg };
  } catch (error) {
    return { errmsg: error instanceof Error ? error.message : String(error) };
  }
}

async function fetchWechatToken(
  appId: string,
  secret: string,
): Promise<{ ok: boolean; errcode?: number; errmsg?: string }> {
  const result = await fetchWechatAccessToken(appId, secret);
  return { ok: Boolean(result.token), errcode: result.errcode, errmsg: result.errmsg };
}

async function callWechatApi(
  appId: string,
  secret: string,
  apiPath: string,
  body?: unknown,
): Promise<{ ok: boolean; errcode?: number; errmsg?: string; data?: unknown }> {
  const auth = await fetchWechatAccessToken(appId, secret);
  if (!auth.token) return { ok: false, errcode: auth.errcode, errmsg: auth.errmsg };

  const separator = apiPath.includes("?") ? "&" : "?";
  const url = `https://api.weixin.qq.com${apiPath}${separator}access_token=${auth.token}`;
  try {
    const res = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json()) as { errcode?: number; errmsg?: string };
    return { ok: !data.errcode, errcode: data.errcode, errmsg: data.errmsg, data };
  } catch (error) {
    return { ok: false, errmsg: error instanceof Error ? error.message : String(error) };
  }
}

async function callMcpTool(url: string, tool: string): Promise<{ ok: boolean; text: string }> {
  const baseHeaders = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  const post = async (body: unknown, session?: string) => {
    const headers: Record<string, string> = { ...baseHeaders };
    if (session) headers["Mcp-Session-Id"] = session;
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    return { res, text: await res.text() };
  };
  const parse = (text: string) => {
    const lines = text.split(/\r?\n/).filter((line) => line.startsWith("data:"));
    const raw = lines.length ? lines.map((line) => line.slice(5).trim()).join("") : text;
    return JSON.parse(raw);
  };

  try {
    const init = await post({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "vc-check", version: "1" },
      },
    });
    const session = init.res.headers.get("mcp-session-id") ?? undefined;
    await post({ jsonrpc: "2.0", method: "notifications/initialized" }, session);
    const call = await post(
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: tool, arguments: {} } },
      session,
    );
    const message = parse(call.text);
    const content = message.result?.content ?? [];
    const textPart = content.find((item: { type: string }) => item.type === "text");
    return {
      ok: !message.error,
      text: textPart ? String(textPart.text) : JSON.stringify(message),
    };
  } catch (error) {
    return { ok: false, text: error instanceof Error ? error.message : String(error) };
  }
}

export function createRealDeps(): CheckDeps {
  return {
    env: process.env as Record<string, string | undefined>,
    cwd: process.cwd(),
    home: os.homedir(),
    exec: async (cmd, args) => {
      try {
        const { stdout, stderr } = await execFileAsync(cmd, args, { timeout: 15_000 });
        return { stdout, stderr, code: 0 };
      } catch (error) {
        const e = error as { stdout?: string; stderr?: string; code?: number };
        return {
          stdout: e.stdout ?? "",
          stderr: e.stderr ?? "",
          code: typeof e.code === "number" ? e.code : 1,
        };
      }
    },
    probe: async (url) => {
      try {
        const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(3_000) });
        return res.status < 500;
      } catch {
        return false;
      }
    },
    readFile: async (file) => {
      try {
        return await fs.readFile(file, "utf8");
      } catch {
        return null;
      }
    },
    mcpCall: callMcpTool,
    wechatToken: fetchWechatToken,
    wechatApi: callWechatApi,
  };
}

interface WechatCredentials {
  appId: string;
  secret: string;
  source: string;
}

export async function resolveWechatCredentials(deps: CheckDeps): Promise<WechatCredentials | null> {
  if (deps.env.WECHAT_APP_ID && deps.env.WECHAT_APP_SECRET) {
    return {
      appId: deps.env.WECHAT_APP_ID,
      secret: deps.env.WECHAT_APP_SECRET,
      source: "environment",
    };
  }

  const credentialDirs = [
    deps.env.V2CREATOR_CREDENTIALS_DIR,
    `${deps.home}/.v2creator/credentials`,
    `${deps.cwd}/.v2creator/credentials`,
  ].filter((dir): dir is string => Boolean(dir));

  const candidates = [
    ...credentialDirs.flatMap((dir) => [`${dir}/wechat.env`, `${dir}/.env`]),
    `${deps.cwd}/.v2creator/.env`,
    `${deps.home}/.v2creator/.env`,
  ];

  for (const file of candidates) {
    const content = await deps.readFile(file);
    if (!content) continue;
    const appId = content.match(/^WECHAT_APP_ID=(.+)$/m)?.[1]?.trim();
    const secret = content.match(/^WECHAT_APP_SECRET=(.+)$/m)?.[1]?.trim();
    if (appId && secret) return { appId, secret, source: file };
  }
  return null;
}

export async function checkXhs(deps: CheckDeps): Promise<PlatformCheck> {
  const url = deps.env.XIAOHONGSHU_MCP_URL ?? "http://localhost:18060/mcp";
  const reachable = await deps.probe(url);

  return {
    platform: "xhs",
    tool: "xiaohongshu-mcp（第三方开源）",
    vendor: "third-party",
    risk: "high",
    installed: reachable,
    authenticated: "unknown",
    reachable,
    detail: reachable
      ? `MCP 服务可达（${url}）；发布前用 check_login_status 确认登录态`
      : `MCP 不可达（${url}）；先启动 xiaohongshu-mcp 再重试`,
    riskNote:
      "非小红书官方接口：通过模拟 Web 接口工作，存在账号风控、Cookie 失效、接口变更风险；发布内容与账号安全由用户负责。",
    nextSteps: reachable
      ? []
      : [
          "启动 xiaohongshu-mcp 服务，默认地址 http://localhost:18060/mcp",
          "未安装时按项目 release 安装；已有服务可设 XIAOHONGSHU_MCP_URL 指向它",
          "启动后重跑 ./vc-run vc-publish-xhs check",
          "扫码登录：调用 MCP 的 get_login_qrcode 工具",
        ],
  };
}

export async function checkWechat(deps: CheckDeps): Promise<PlatformCheck> {
  const credentials = await resolveWechatCredentials(deps);
  const source = credentials?.source ?? "";
  const installed = credentials !== null;

  return {
    platform: "wechat",
    tool: "WeChat Official API（官方）",
    vendor: "official",
    risk: "low",
    installed,
    authenticated: "unknown",
    reachable: "unknown",
    detail: installed
      ? `凭据来源：${source}；优先使用官方 API，第三方公众号 MCP 仅为可选封装`
      : "缺少 WECHAT_APP_ID / WECHAT_APP_SECRET，无法发布",
    riskNote:
      "官方 API 低风险；若改用第三方公众号 MCP，AppID/Secret 会交给本地第三方进程，需自行评估合规与数据风险。",
    nextSteps: installed
      ? []
      : [
          "在公众号后台「开发 → 基本配置」获取 AppID / AppSecret",
          "写入 .v2creator/.env：WECHAT_APP_ID=... 与 WECHAT_APP_SECRET=...",
          "把本机出口 IP 加入公众号 IP 白名单",
          "重跑 ./vc-run vc-publish-wechat check",
        ],
  };
}

export async function checkFeishu(deps: CheckDeps): Promise<PlatformCheck> {
  const which = await deps.exec("which", ["lark-cli"]);
  const installed = which.code === 0;
  let version: string | undefined;

  if (installed) {
    const result = await deps.exec("lark-cli", ["--version"]);
    version = result.stdout.trim() || undefined;
  }

  return {
    platform: "feishu",
    tool: "lark-cli（飞书官方）",
    vendor: "official",
    risk: "low",
    installed,
    authenticated: "unknown",
    reachable: installed ? "unknown" : false,
    detail: installed
      ? "lark-cli 可用；用 wiki +space-list 验证身份与知识库权限"
      : "未安装 lark-cli；可用 larksuiteoapi/lark-mcp 替代",
    riskNote: "飞书官方工具，低风险；注意应用 scope 最小化，避免申请无关权限。",
    nextSteps: installed
      ? []
      : [
          "安装飞书官方 CLI（lark-cli）",
          "或配置 larksuiteoapi/lark-mcp 作为替代",
          "安装后重跑 ./vc-run vc-publish-feishu check",
        ],
    version,
  };
}

export async function checkDouyin(deps: CheckDeps): Promise<PlatformCheck> {
  const which = await deps.exec("which", ["douyin-open-cli"]);
  const installed = which.code === 0;
  let version: string | undefined;
  let capabilities: Record<string, boolean> | undefined;

  if (installed) {
    const versionResult = await deps.exec("douyin-open-cli", ["--version"]);
    version = versionResult.stdout.trim() || undefined;

    // 官方宣传 37 条命令，但发行包/授权档位不同，实际暴露的可能只有查询类命令。
    // 不探测就会给出 installed: true 的假安全感：能读数据，却投稿必失败。
    const help = await deps.exec("douyin-open-cli", ["--help"]);
    const helpText = `${help.stdout}\n${help.stderr}`;
    capabilities = {
      publish: /upload/i.test(helpText) && /publish/i.test(helpText),
      interaction: /comment/i.test(helpText),
      search: /search/i.test(helpText),
    };
  }

  const missing = capabilities
    ? [
        capabilities.publish ? null : "投稿（video upload/publish）",
        capabilities.interaction ? null : "评论互动（comment）",
        capabilities.search ? null : "站内搜索（search）",
      ].filter((v): v is string => v !== null)
    : [];

  const nextSteps: string[] = [];
  if (!installed) {
    nextSteps.push(
      "按 references/cli-guide.md 运行官方 install.sh 安装 douyin-open-cli",
      "扫码登录：douyin-open-cli auth login --begin",
      "登录后重跑 ./vc-run vc-publish-douyin check",
    );
  } else if (missing.length > 0) {
    nextSteps.push(
      `当前 CLI 未暴露：${missing.join("、")}`,
      "先跑 douyin-open-cli self update 确认已是最新版；仍缺失说明该发行包为查询版",
      "发布改用抖音创作服务平台网页后台；本 skill 只做选题素材、文案与数据复盘",
    );
  }

  return {
    platform: "douyin",
    tool: "douyin-open-cli（抖音官方）",
    vendor: "official",
    risk: "low",
    installed,
    authenticated: "unknown",
    reachable: installed ? "unknown" : false,
    detail: !installed
      ? "未安装 douyin-open-cli；按 references/cli-guide.md 的官方脚本安装"
      : missing.length > 0
        ? `CLI 可用，但只读：无 ${missing.join("、")} 命令，投稿需走网页后台`
        : "CLI 可用且具备投稿/互动/搜索命令；用 auth login --begin 扫码授权",
    riskNote:
      "抖音官方 CLI，低风险；授权后可读取作品、评论与搜索历史，注意最小授权、隐私与发布确认。",
    nextSteps,
    version,
    capabilities,
  };
}

export interface SmokeResult {
  platform: Platform;
  skipped: boolean;
  authenticated: TriState;
  reachable: TriState;
  detail: string;
  risk: RiskLevel;
  nextSteps: string[];
}

export async function smokeXhs(deps: CheckDeps): Promise<SmokeResult> {
  const check = await checkXhs(deps);
  if (!check.installed) {
    return {
      platform: "xhs",
      skipped: true,
      authenticated: "unknown",
      reachable: false,
      detail: "MCP 未就绪，需先完成配置",
      risk: check.risk,
      nextSteps: check.nextSteps,
    };
  }

  const url = deps.env.XIAOHONGSHU_MCP_URL ?? "http://localhost:18060/mcp";
  if (!deps.mcpCall) {
    return {
      platform: "xhs",
      skipped: false,
      authenticated: "unknown",
      reachable: true,
      detail: "MCP 可达；登录态需通过 check_login_status 工具确认",
      risk: check.risk,
      nextSteps: ["用 check_login_status 确认登录态", "未登录时调用 get_login_qrcode 扫码"],
    };
  }

  const status = await deps.mcpCall(url, "check_login_status");
  if (status.ok && /已登录/.test(status.text)) {
    return {
      platform: "xhs",
      skipped: false,
      authenticated: true,
      reachable: true,
      detail: "已登录，可发布图文笔记（只读确认，未发布）",
      risk: check.risk,
      nextSteps: [],
    };
  }
  return {
    platform: "xhs",
    skipped: false,
    authenticated: /未登录/.test(status.text) ? false : "unknown",
    reachable: true,
    detail: status.ok ? "未登录，需要扫码" : `check_login_status 失败：${status.text.slice(0, 160)}`,
    risk: check.risk,
    nextSteps: ["调用 MCP 的 get_login_qrcode 生成二维码并扫码", "扫码后重跑 smoke"],
  };
}

export async function smokeWechat(deps: CheckDeps): Promise<SmokeResult> {
  const credentials = await resolveWechatCredentials(deps);
  if (!credentials) {
    const check = await checkWechat(deps);
    return {
      platform: "wechat",
      skipped: true,
      authenticated: "unknown",
      reachable: "unknown",
      detail: "凭据未配置，需先完成配置",
      risk: check.risk,
      nextSteps: check.nextSteps,
    };
  }

  if (!deps.wechatToken) {
    return {
      platform: "wechat",
      skipped: false,
      authenticated: "unknown",
      reachable: "unknown",
      detail: "凭据已配置；无法调用 token 接口验证",
      risk: "low",
      nextSteps: ["调用 token 接口或 check_credentials 验证凭据与 IP 白名单"],
    };
  }

  const token = await deps.wechatToken(credentials.appId, credentials.secret);
  if (token.ok) {
    return {
      platform: "wechat",
      skipped: false,
      authenticated: true,
      reachable: true,
      detail: "凭据与 IP 白名单有效（已取得 access_token）",
      risk: "low",
      nextSteps: [],
    };
  }

  const ip = token.errmsg?.match(/invalid ip ([\d.]+)/)?.[1];
  if (token.errcode === 40164 && ip) {
    const subnet = ip.replace(/\.\d+$/, ".0/24");
    return {
      platform: "wechat",
      skipped: false,
      authenticated: false,
      reachable: true,
      detail: `IP 不在白名单：${ip}`,
      risk: "low",
      nextSteps: [
        `在公众号后台「开发 → 基本配置 → IP 白名单」加入 ${ip}`,
        `出口 IP 浮动时改加网段 ${subnet}（官方支持 /24）`,
        "保存后等约 10 分钟生效，再重跑 ./vc-run vc-publish-wechat smoke",
      ],
    };
  }

  return {
    platform: "wechat",
    skipped: false,
    authenticated: false,
    reachable: true,
    detail: `token 获取失败：${token.errcode ?? "?"} ${token.errmsg ?? ""}`.trim(),
    risk: "low",
    nextSteps: ["检查 AppID/AppSecret 是否正确", "确认 IP 白名单", "重跑 smoke"],
  };
}

export async function smokeFeishu(deps: CheckDeps): Promise<SmokeResult> {
  const check = await checkFeishu(deps);
  if (!check.installed) {
    return {
      platform: "feishu",
      skipped: true,
      authenticated: "unknown",
      reachable: false,
      detail: "lark-cli 未安装，需先安装或改用 MCP",
      risk: check.risk,
      nextSteps: check.nextSteps,
    };
  }

  const result = await deps.exec("lark-cli", ["wiki", "+space-list", "--as", "user"]);
  const ok = result.code === 0 && /"ok"\s*:\s*true/.test(result.stdout);
  return {
    platform: "feishu",
    skipped: false,
    authenticated: ok ? true : "unknown",
    reachable: true,
    detail: ok
      ? "已授权，可读取知识库空间（只读）"
      : `调用失败：${(result.stderr || result.stdout).slice(0, 160)}`,
    risk: check.risk,
    nextSteps: ok ? [] : ["运行 lark-cli auth status 检查授权", "授权失效时重新执行 lark-cli 登录"],
  };
}

export async function smokeDouyin(deps: CheckDeps): Promise<SmokeResult> {
  const check = await checkDouyin(deps);
  if (!check.installed) {
    return {
      platform: "douyin",
      skipped: true,
      authenticated: "unknown",
      reachable: false,
      detail: "douyin-open-cli 未安装，需先安装",
      risk: check.risk,
      nextSteps: check.nextSteps,
    };
  }

  const result = await deps.exec("douyin-open-cli", ["video", "list", "--count", "1"]);
  const ok = result.code === 0;
  return {
    platform: "douyin",
    skipped: false,
    authenticated: ok ? true : "unknown",
    reachable: true,
    detail: ok
      ? "已登录，可读取作品列表（只读）"
      : `需要扫码登录：${(result.stderr || result.stdout).slice(0, 160)}`,
    risk: check.risk,
    nextSteps: ok ? [] : ["运行 douyin-open-cli auth login --begin 生成二维码并扫码", "登录后重跑 smoke"],
  };
}

export function printGuidance(result: { nextSteps: string[] }): void {
  if (result.nextSteps.length === 0) return;
  console.error("[next] 按以下步骤完成配置：");
  result.nextSteps.forEach((step, index) => console.error(`  ${index + 1}. ${step}`));
}
