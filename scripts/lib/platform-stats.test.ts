import assert from "node:assert/strict";
import test from "node:test";

import type { CheckDeps } from "./platform-checks.ts";
import {
  statsDouyin,
  statsFeishu,
  statsWechat,
  statsXhs,
} from "./platform-stats.ts";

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

test("xhs stats: parses profile interactions and creator overview", async () => {
  const result = await statsXhs(
    makeDeps({
      mcpCall: async (_url, tool) => {
        if (tool === "get_my_profile") {
          return {
            ok: true,
            text: JSON.stringify({
              userBasicInfo: { nickname: "测试号" },
              interactions: [{ name: "粉丝", count: "9" }],
              feeds: [{}, {}],
            }),
          };
        }
        return {
          ok: true,
          text: JSON.stringify({ period: "2026-11-30 至 2026-12-06", overview: { 主页访客: 1 } }),
        };
      },
    }),
  );

  assert.equal(result.account, "测试号");
  assert.equal(result.metrics["粉丝"], 9);
  assert.equal(result.metrics["笔记"], 2);
  assert.equal(result.metrics["近7天·主页访客"], 1);
  assert.equal(result.period, "2026-11-30 至 2026-12-06");
});

test("douyin stats: counts videos and sums engagement", async () => {
  const result = await statsDouyin(
    makeDeps({
      exec: async () => ({
        stdout: JSON.stringify({
          data: {
            data: {
              AwemeList: [
                { statistics: { digg_count: 5, comment_count: 2, share_count: 1 } },
                { statistics: { digg_count: 3, comment_count: 1, share_count: 0 } },
              ],
            },
          },
        }),
        stderr: "",
        code: 0,
      }),
    }),
  );

  assert.equal(result.metrics["作品"], 2);
  assert.equal(result.metrics["点赞"], 8);
  assert.equal(result.metrics["评论"], 3);
  assert.equal(result.metrics["分享"], 1);
});

test("wechat stats: 48001 becomes a limitation with backend guidance", async () => {
  const result = await statsWechat(
    makeDeps({
      env: { WECHAT_APP_ID: "a", WECHAT_APP_SECRET: "b" },
      wechatApi: async () => ({ ok: false, errcode: 48001, errmsg: "api unauthorized" }),
    }),
  );

  assert.equal(Object.keys(result.metrics).length, 0);
  assert.ok(result.limitations.some((note) => note.includes("48001")));
  assert.ok(result.nextSteps.some((step) => step.includes("后台")));
});

test("feishu stats: walks nodes recursively and counts docs and dirs", async () => {
  const result = await statsFeishu(
    makeDeps({
      exec: async (cmd, args) => {
        if (args.includes("+space-list")) {
          return { stdout: JSON.stringify({ data: { spaces: [{ space_id: "s1" }] } }), stderr: "", code: 0 };
        }
        if (args.includes("--parent-node-token")) {
          return { stdout: JSON.stringify({ data: { nodes: [{ has_child: false }] } }), stderr: "", code: 0 };
        }
        return {
          stdout: JSON.stringify({
            data: {
              nodes: [
                { has_child: false, node_token: "d1" },
                { has_child: true, node_token: "n1" },
              ],
            },
          }),
          stderr: "",
          code: 0,
        };
      },
    }),
  );

  assert.equal(result.metrics["空间"], 1);
  assert.equal(result.metrics["节点"], 3);
  assert.equal(result.metrics["文档"], 2);
  assert.equal(result.metrics["目录"], 1);
});

test("wechat stats: missing credentials points to the check guidance", async () => {
  const result = await statsWechat(makeDeps());

  assert.ok(result.limitations.some((note) => note.includes("AppID")));
  assert.ok(result.nextSteps.some((step) => step.includes("check")));
});
