import assert from "node:assert/strict";
import test from "node:test";

import {
  checkDouyin,
  checkFeishu,
  checkWechat,
  checkXhs,
  smokeDouyin,
  smokeFeishu,
  smokeWechat,
  smokeXhs,
  type CheckDeps,
} from "./platform-checks.ts";

function makeDeps(overrides: Partial<CheckDeps> = {}): CheckDeps {
  return {
    env: {},
    cwd: "/tmp/project",
    home: "/tmp/home",
    exec: async () => ({ stdout: "", stderr: "", code: 1 }),
    probe: async () => false,
    readFile: async () => null,
    ...overrides,
  };
}

test("xhs: reachable MCP is installed and flagged high risk (third-party)", async () => {
  const result = await checkXhs(makeDeps({ probe: async () => true }));

  assert.equal(result.installed, true);
  assert.equal(result.vendor, "third-party");
  assert.equal(result.risk, "high");
  assert.equal(result.authenticated, "unknown");
  assert.ok(result.riskNote.length >= 10);
});

test("xhs: unreachable MCP is not installed and says how to start it", async () => {
  const result = await checkXhs(makeDeps({ probe: async () => false }));

  assert.equal(result.installed, false);
  assert.equal(result.reachable, false);
  assert.match(result.detail, /不可达|xiaohongshu-mcp/);
  assert.ok(result.nextSteps.some((step) => step.includes("18060")), "must tell how to start the MCP");
});

test("wechat: credentials from environment count as installed (official API)", async () => {
  const result = await checkWechat(
    makeDeps({ env: { WECHAT_APP_ID: "app", WECHAT_APP_SECRET: "secret" } }),
  );

  assert.equal(result.installed, true);
  assert.equal(result.vendor, "official");
  assert.equal(result.risk, "low");
  assert.match(result.detail, /environment/);
});

test("wechat: credentials from project .env count as installed", async () => {
  const result = await checkWechat(
    makeDeps({
      readFile: async (file) =>
        file === "/tmp/project/.v2creator/.env"
          ? "WECHAT_APP_ID=app\nWECHAT_APP_SECRET=secret\n"
          : null,
    }),
  );

  assert.equal(result.installed, true);
  assert.match(result.detail, /\.v2creator\/\.env/);
});

test("wechat: credentials from the secure credential dir are preferred", async () => {
  const result = await checkWechat(
    makeDeps({
      readFile: async (file) =>
        file === "/tmp/home/.v2creator/credentials/wechat.env"
          ? "WECHAT_APP_ID=app\nWECHAT_APP_SECRET=secret\n"
          : null,
    }),
  );

  assert.equal(result.installed, true);
  assert.match(result.detail, /\.v2creator\/credentials\/wechat\.env/);
});

test("wechat: missing credentials are not installed", async () => {
  const result = await checkWechat(makeDeps());

  assert.equal(result.installed, false);
  assert.match(result.detail, /WECHAT_APP_ID/);
  assert.ok(
    result.nextSteps.some((step) => step.includes("WECHAT_APP_ID")),
    "must tell where to put the credentials",
  );
});

test("feishu: lark-cli present with version is installed (official)", async () => {
  const result = await checkFeishu(
    makeDeps({
      exec: async (cmd, args) => {
        if (cmd === "which") return { stdout: "/usr/bin/lark-cli", stderr: "", code: 0 };
        if (cmd === "lark-cli" && args[0] === "--version") {
          return { stdout: "lark-cli version 1.0.100", stderr: "", code: 0 };
        }
        return { stdout: "", stderr: "", code: 1 };
      },
    }),
  );

  assert.equal(result.installed, true);
  assert.equal(result.vendor, "official");
  assert.equal(result.version, "lark-cli version 1.0.100");
});

test("feishu: missing lark-cli is not installed", async () => {
  const result = await checkFeishu(makeDeps());

  assert.equal(result.installed, false);
  assert.match(result.detail, /未安装/);
  assert.ok(result.nextSteps.some((step) => step.includes("lark-cli")));
});

test("douyin: douyin-open-cli present is installed (official)", async () => {
  const result = await checkDouyin(
    makeDeps({
      exec: async (cmd) =>
        cmd === "which"
          ? { stdout: "/usr/local/bin/douyin-open-cli", stderr: "", code: 0 }
          : { stdout: "1.0.1", stderr: "", code: 0 },
    }),
  );

  assert.equal(result.installed, true);
  assert.equal(result.vendor, "official");
  assert.equal(result.version, "1.0.1");
});

test("douyin: missing CLI is not installed", async () => {
  const result = await checkDouyin(makeDeps());

  assert.equal(result.installed, false);
  assert.match(result.detail, /未安装/);
  assert.ok(result.nextSteps.some((step) => step.includes("install.sh")));
});

test("every check carries a vendor, a risk level and a risk note", async () => {
  const results = await Promise.all([
    checkXhs(makeDeps({ probe: async () => true })),
    checkWechat(makeDeps({ env: { WECHAT_APP_ID: "a", WECHAT_APP_SECRET: "b" } })),
    checkFeishu(makeDeps({ exec: async () => ({ stdout: "", stderr: "", code: 0 }) })),
    checkDouyin(makeDeps({ exec: async () => ({ stdout: "", stderr: "", code: 0 }) })),
  ]);

  for (const result of results) {
    assert.ok(["official", "third-party"].includes(result.vendor), result.platform);
    assert.ok(["low", "medium", "high"].includes(result.risk), result.platform);
    assert.ok(result.riskNote.length >= 10, result.platform);
    assert.ok(Array.isArray(result.nextSteps), result.platform);
  }
});

test("feishu smoke: authorized read-only call marks the account as logged in", async () => {
  const result = await smokeFeishu(
    makeDeps({
      exec: async (cmd, args) => {
        if (cmd === "which") return { stdout: "/usr/bin/lark-cli", stderr: "", code: 0 };
        if (cmd === "lark-cli" && args[0] === "--version") {
          return { stdout: "1.0.100", stderr: "", code: 0 };
        }
        if (cmd === "lark-cli" && args.includes("+space-list")) {
          return { stdout: '{"ok": true, "data": {"spaces": []}}', stderr: "", code: 0 };
        }
        return { stdout: "", stderr: "", code: 1 };
      },
    }),
  );

  assert.equal(result.skipped, false);
  assert.equal(result.authenticated, true);
  assert.equal(result.reachable, true);
});

test("feishu smoke: missing CLI is skipped, not failed", async () => {
  const result = await smokeFeishu(makeDeps());

  assert.equal(result.skipped, true);
  assert.equal(result.authenticated, "unknown");
  assert.ok(result.nextSteps.length > 0, "missing setup must come with guidance");
});

test("douyin smoke: a successful read-only list marks the account as logged in", async () => {
  const result = await smokeDouyin(
    makeDeps({
      exec: async (cmd, args) => {
        if (cmd === "which") return { stdout: "/usr/local/bin/douyin-open-cli", stderr: "", code: 0 };
        if (cmd === "douyin-open-cli" && args[0] === "--version") {
          return { stdout: "1.0.12", stderr: "", code: 0 };
        }
        if (cmd === "douyin-open-cli" && args[0] === "video") {
          return { stdout: '{"ok":true}', stderr: "", code: 0 };
        }
        return { stdout: "", stderr: "", code: 1 };
      },
    }),
  );

  assert.equal(result.skipped, false);
  assert.equal(result.authenticated, true);
  assert.equal(result.reachable, true);
});

test("douyin smoke: missing CLI is skipped, not failed", async () => {
  const result = await smokeDouyin(makeDeps());

  assert.equal(result.skipped, true);
  assert.equal(result.authenticated, "unknown");
  assert.ok(result.nextSteps.length > 0, "missing setup must come with guidance");
});

test("xhs smoke: a logged-in MCP marks the account as ready", async () => {
  const result = await smokeXhs(
    makeDeps({
      probe: async () => true,
      mcpCall: async () => ({ ok: true, text: "✅ 已登录\n用户名: someone" }),
    }),
  );

  assert.equal(result.skipped, false);
  assert.equal(result.authenticated, true);
  assert.deepEqual(result.nextSteps, []);
});

test("xhs smoke: an unauthenticated MCP asks for a scan", async () => {
  const result = await smokeXhs(
    makeDeps({
      probe: async () => true,
      mcpCall: async () => ({ ok: true, text: "❌ 未登录" }),
    }),
  );

  assert.equal(result.authenticated, false);
  assert.ok(result.nextSteps.some((step) => step.includes("get_login_qrcode")));
});

test("wechat smoke: a valid token marks the account as ready", async () => {
  const result = await smokeWechat(
    makeDeps({
      env: { WECHAT_APP_ID: "a", WECHAT_APP_SECRET: "b" },
      wechatToken: async () => ({ ok: true }),
    }),
  );

  assert.equal(result.authenticated, true);
  assert.deepEqual(result.nextSteps, []);
});

test("wechat smoke: 40164 reports the real egress IP to whitelist", async () => {
  const result = await smokeWechat(
    makeDeps({
      env: { WECHAT_APP_ID: "a", WECHAT_APP_SECRET: "b" },
      wechatToken: async () => ({
        ok: false,
        errcode: 40164,
        errmsg: "invalid ip 1.2.3.4 ipv6 ::ffff:1.2.3.4, not in whitelist",
      }),
    }),
  );

  assert.equal(result.authenticated, false);
  assert.ok(result.nextSteps.some((step) => step.includes("1.2.3.4")));
  assert.ok(result.nextSteps.some((step) => step.includes("1.2.3.0/24")));
});

test("wechat smoke: missing credentials is skipped", async () => {
  const result = await smokeWechat(makeDeps());

  assert.equal(result.skipped, true);
  assert.equal(result.authenticated, "unknown");
});
