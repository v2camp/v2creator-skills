import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import test, { type TestContext } from "node:test";

import {
  listAccounts,
  loadCredentials,
  loadWechatExtendConfig,
  resolveAccount,
} from "./wechat-extend-config.ts";

function useCwd(t: TestContext, cwd: string): void {
  const previous = process.cwd();
  process.chdir(cwd);
  t.after(() => {
    process.chdir(previous);
  });
}

function useHome(t: TestContext, home: string): void {
  const previous = process.env.HOME;
  process.env.HOME = home;
  t.after(() => {
    if (previous === undefined) {
      delete process.env.HOME;
      return;
    }
    process.env.HOME = previous;
  });
}

function useWechatEnv(
  t: TestContext,
  values: Partial<Record<"WECHAT_APP_ID" | "WECHAT_APP_SECRET", string | undefined>>,
): void {
  const previous = {
    WECHAT_APP_ID: process.env.WECHAT_APP_ID,
    WECHAT_APP_SECRET: process.env.WECHAT_APP_SECRET,
  };

  if (values.WECHAT_APP_ID === undefined) {
    delete process.env.WECHAT_APP_ID;
  } else {
    process.env.WECHAT_APP_ID = values.WECHAT_APP_ID;
  }

  if (values.WECHAT_APP_SECRET === undefined) {
    delete process.env.WECHAT_APP_SECRET;
  } else {
    process.env.WECHAT_APP_SECRET = values.WECHAT_APP_SECRET;
  }

  t.after(() => {
    if (previous.WECHAT_APP_ID === undefined) {
      delete process.env.WECHAT_APP_ID;
    } else {
      process.env.WECHAT_APP_ID = previous.WECHAT_APP_ID;
    }

    if (previous.WECHAT_APP_SECRET === undefined) {
      delete process.env.WECHAT_APP_SECRET;
    } else {
      process.env.WECHAT_APP_SECRET = previous.WECHAT_APP_SECRET;
    }
  });
}

async function makeTempDir(prefix: string): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

async function writeEnvFile(root: string, content: string): Promise<void> {
  const envPath = path.join(root, ".v2creator", ".env");
  await fs.mkdir(path.dirname(envPath), { recursive: true });
  await fs.writeFile(envPath, content);
}

test("loadCredentials selects the first complete source without mixing values across sources", async (t) => {
  const cwdRoot = await makeTempDir("wechat-creds-cwd-");
  const homeRoot = await makeTempDir("wechat-creds-home-");

  useCwd(t, cwdRoot);
  useHome(t, homeRoot);
  useWechatEnv(t, {
    WECHAT_APP_ID: undefined,
    WECHAT_APP_SECRET: "stale-secret-from-process-env",
  });

  await writeEnvFile(cwdRoot, "WECHAT_APP_ID=cwd-app-id\nWECHAT_APP_SECRET=cwd-app-secret\n");
  await writeEnvFile(homeRoot, "WECHAT_APP_ID=home-app-id\nWECHAT_APP_SECRET=home-app-secret\n");

  const credentials = loadCredentials();

  assert.equal(credentials.appId, "cwd-app-id");
  assert.equal(credentials.appSecret, "cwd-app-secret");
  assert.equal(credentials.source, "<cwd>/.v2creator/.env");
  assert.deepEqual(credentials.skippedSources, [
    "process.env missing WECHAT_APP_ID",
  ]);
});

test("loadCredentials prefers a complete process.env pair over lower-priority files", async (t) => {
  const cwdRoot = await makeTempDir("wechat-creds-cwd-");
  const homeRoot = await makeTempDir("wechat-creds-home-");

  useCwd(t, cwdRoot);
  useHome(t, homeRoot);
  useWechatEnv(t, {
    WECHAT_APP_ID: "env-app-id",
    WECHAT_APP_SECRET: "env-app-secret",
  });

  await writeEnvFile(cwdRoot, "WECHAT_APP_ID=cwd-app-id\nWECHAT_APP_SECRET=cwd-app-secret\n");
  await writeEnvFile(homeRoot, "WECHAT_APP_ID=home-app-id\nWECHAT_APP_SECRET=home-app-secret\n");

  const credentials = loadCredentials();

  assert.equal(credentials.appId, "env-app-id");
  assert.equal(credentials.appSecret, "env-app-secret");
  assert.equal(credentials.source, "process.env");
  assert.deepEqual(credentials.skippedSources, []);
});

test("loadCredentials reports skipped incomplete sources when no complete pair exists", async (t) => {
  const cwdRoot = await makeTempDir("wechat-creds-cwd-");
  const homeRoot = await makeTempDir("wechat-creds-home-");

  useCwd(t, cwdRoot);
  useHome(t, homeRoot);
  useWechatEnv(t, {
    WECHAT_APP_ID: "env-app-id",
    WECHAT_APP_SECRET: undefined,
  });

  await writeEnvFile(cwdRoot, "WECHAT_APP_SECRET=cwd-app-secret\n");

  assert.throws(
    () => loadCredentials(),
    /Incomplete credential sources skipped:\n- process\.env missing WECHAT_APP_SECRET\n- <cwd>\/\.v2creator\/\.env missing WECHAT_APP_ID/,
  );
});

test("loadWechatExtendConfig parses scalars, quoted values, booleans and account blocks", async (t) => {
  const root = await makeTempDir("wechat-extend-config-");
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  useCwd(t, root);

  const extendPath = path.join(root, ".v2creator", "publish-wechat", "EXTEND.md");
  await fs.mkdir(path.dirname(extendPath), { recursive: true });
  await fs.writeFile(extendPath, `# 全局配置\ndefault_theme: grace\ndefault_color: "rose"\ndefault_publish_method: api\ndefault_author: '张三'\nneed_open_comment: 0\nonly_fans_can_comment: true\nchrome_profile_path: /tmp/profile\nignored: whatever\n\naccounts:\n  - name: 主号\n    alias: main\n    default: true\n    app_id: wx-main\n    app_secret: secret-main\n  - name: 备用号\n    alias: backup\n    app_id: wx-backup\n    app_secret: secret-backup\n    need_open_comment: 0\n`);

  const config = loadWechatExtendConfig();

  assert.equal(config.default_theme, "grace");
  assert.equal(config.default_color, "rose");
  assert.equal(config.default_author, "张三");
  assert.equal(config.need_open_comment, 0);
  assert.equal(config.only_fans_can_comment, 1);
  assert.equal(config.chrome_profile_path, "/tmp/profile");
  assert.equal((config as Record<string, unknown>).ignored, undefined);
  assert.deepEqual(listAccounts(config), ["main", "backup"]);
});

test("resolveAccount picks explicit alias, the only account, or the default account", async (t) => {
  const root = await makeTempDir("wechat-accounts-");
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  useCwd(t, root);

  const extendPath = path.join(root, ".v2creator", "publish-wechat", "EXTEND.md");
  await fs.mkdir(path.dirname(extendPath), { recursive: true });
  await fs.writeFile(extendPath, `default_author: 全局作者\nneed_open_comment: 0\naccounts:\n  - name: 主号\n    alias: main\n    default: true\n    app_id: wx-main\n    app_secret: secret-main\n  - name: 备用号\n    alias: backup\n    app_id: wx-backup\n    app_secret: secret-backup\n`);

  const config = loadWechatExtendConfig();

  assert.equal(resolveAccount(config, "backup").app_id, "wx-backup");
  assert.equal(resolveAccount(config, "missing").app_id, undefined);
  assert.equal(resolveAccount(config).app_id, "wx-main");

  await fs.writeFile(extendPath, `default_author: 全局作者\naccounts:\n  - name: 唯一号\n    alias: solo\n    app_id: wx-solo\n`);
  const single = loadWechatExtendConfig();
  assert.equal(resolveAccount(single).app_id, "wx-solo");
});

test("resolveAccount layers account values over globals with defaults for missing fields", () => {
  const noAccounts = resolveAccount({ default_author: "全局作者", need_open_comment: 0 });
  assert.equal(noAccounts.default_author, "全局作者");
  assert.equal(noAccounts.need_open_comment, 0);
  assert.equal(noAccounts.only_fans_can_comment, 0);
  assert.equal(noAccounts.name, undefined);

  const layered = resolveAccount({
    default_author: "全局作者",
    default_publish_method: "api",
    accounts: [{ name: "主号", alias: "main", default_author: "账号作者", app_id: "wx" }],
  });
  assert.equal(layered.default_author, "账号作者");
  assert.equal(layered.default_publish_method, "api");
  assert.equal(layered.need_open_comment, 1);
  assert.equal(layered.app_id, "wx");
});
