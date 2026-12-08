import { execFileSync } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";

/**
 * 只搬运登录态所需的最小集合：三个站点的 cookie + cookie 加密密钥（Local State）。
 * 不复制历史记录、书签、扩展、密码库。
 */
export const COOKIE_HOST_FILTERS = ["%google.com%", "%openai.com%", "%chatgpt.com%"];

export function defaultSourceProfileDir(env: Record<string, string | undefined> = process.env): string {
  const override = env.VC_WEB_AI_SOURCE_PROFILE?.trim();
  if (override) return path.resolve(override);
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "Google", "Chrome");
  }
  if (process.platform === "win32") {
    return path.join(env.LOCALAPPDATA ?? "", "Google", "Chrome", "User Data");
  }
  return path.join(os.homedir(), ".config", "google-chrome");
}

export function cookieCopySql(sourceCookiesPath: string): string {
  const where = COOKIE_HOST_FILTERS.map((filter) => `host_key LIKE '${filter}'`).join(" OR ");
  return [
    `ATTACH DATABASE '${sourceCookiesPath.replace(/'/g, "''")}' AS src;`,
    `INSERT OR REPLACE INTO cookies SELECT * FROM src.cookies WHERE ${where};`,
    "DETACH DATABASE src;",
  ].join("\n");
}

export function cookieCountSql(): string {
  const where = COOKIE_HOST_FILTERS.map((filter) => `host_key LIKE '${filter}'`).join(" OR ");
  return `SELECT count(*) FROM cookies WHERE ${where};`;
}

export interface ImportResult {
  ok: boolean;
  detail: string;
  source?: string;
}

/** 把系统 Chrome 的 Gemini / ChatGPT 登录态搬进专用 profile（Chrome 必须已退出该 profile）。 */
export async function importChromeLogin(options: {
  profileDir: string;
  sourceDir?: string;
}): Promise<ImportResult> {
  const source = options.sourceDir ?? defaultSourceProfileDir();
  const srcCookies = path.join(source, "Default", "Cookies");
  const dstCookies = path.join(options.profileDir, "Default", "Cookies");

  if (!fs.existsSync(srcCookies)) {
    return { ok: false, detail: `未找到系统 Chrome 的 Cookies：${srcCookies}` };
  }
  if (!fs.existsSync(dstCookies)) {
    return {
      ok: false,
      detail: "专用 profile 尚未初始化；先运行 ./vc-run vc-web-ai login 启动一次 Chrome",
    };
  }

  const srcState = path.join(source, "Local State");
  if (fs.existsSync(srcState)) {
    await fsp.copyFile(srcState, path.join(options.profileDir, "Local State"));
  }

  try {
    execFileSync("sqlite3", [dstCookies], {
      input: cookieCopySql(srcCookies),
      stdio: ["pipe", "pipe", "pipe"],
    });
    const count = execFileSync("sqlite3", [dstCookies, cookieCountSql()], { encoding: "utf8" }).trim();
    return { ok: true, detail: `已导入 ${count} 条 Gemini / ChatGPT 相关 cookie`, source };
  } catch (error) {
    return {
      ok: false,
      detail: `导入失败：${error instanceof Error ? error.message : String(error)}`,
      source,
    };
  }
}
