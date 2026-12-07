import { resolveWechatCredentials, type CheckDeps, type Platform } from "./platform-checks.ts";

export interface PlatformStats {
  platform: Platform;
  account: string;
  period: string;
  metrics: Record<string, number | string>;
  limitations: string[];
  nextSteps: string[];
}

function baseStats(platform: Platform): PlatformStats {
  return { platform, account: "", period: "", metrics: {}, limitations: [], nextSteps: [] };
}

export async function statsXhs(deps: CheckDeps): Promise<PlatformStats> {
  const result = baseStats("xhs");
  if (!deps.mcpCall) {
    result.limitations.push("无法调用 MCP");
    result.nextSteps.push("先完成 ./vc-run vc-publish-xhs check 与 smoke");
    return result;
  }

  const url = deps.env.XIAOHONGSHU_MCP_URL ?? "http://localhost:18060/mcp";
  const profile = await deps.mcpCall(url, "get_my_profile");
  const stats = await deps.mcpCall(url, "get_creator_stats");

  if (profile.ok) {
    try {
      const data = JSON.parse(profile.text) as {
        userBasicInfo?: { nickname?: string };
        interactions?: Array<{ name: string; count: string }>;
        feeds?: unknown[];
      };
      result.account = data.userBasicInfo?.nickname ?? "";
      for (const item of data.interactions ?? []) {
        result.metrics[item.name] = Number(item.count);
      }
      result.metrics["笔记"] = Array.isArray(data.feeds) ? data.feeds.length : 0;
    } catch {
      result.limitations.push("无法解析 get_my_profile");
    }
  } else {
    result.limitations.push(`get_my_profile 失败：${profile.text.slice(0, 120)}`);
  }

  if (stats.ok) {
    try {
      const data = JSON.parse(stats.text) as {
        period?: string;
        overview?: Record<string, number | string>;
      };
      result.period = data.period ?? "";
      for (const [key, value] of Object.entries(data.overview ?? {})) {
        result.metrics[`近7天·${key}`] = typeof value === "number" ? value : String(value);
      }
    } catch {
      result.limitations.push("无法解析 get_creator_stats");
    }
  } else {
    result.limitations.push(`get_creator_stats 失败：${stats.text.slice(0, 120)}`);
  }

  if (result.limitations.length > 0) {
    result.nextSteps.push("确认已登录：./vc-run vc-publish-xhs smoke");
  }
  return result;
}

export async function statsDouyin(deps: CheckDeps): Promise<PlatformStats> {
  const result = baseStats("douyin");
  result.account = "抖音账号";

  const res = await deps.exec("douyin-open-cli", ["video", "list", "--count", "30"]);
  if (res.code !== 0) {
    result.limitations.push(`video list 失败：${(res.stderr || res.stdout).slice(0, 120)}`);
    result.nextSteps.push("扫码登录：douyin-open-cli auth login --begin");
    return result;
  }

  try {
    const data = JSON.parse(res.stdout) as {
      data?: { data?: { AwemeList?: Array<{ statistics?: Record<string, number> }> } };
    };
    const list = data.data?.data?.AwemeList ?? [];
    result.metrics["作品"] = list.length;

    let likes = 0;
    let comments = 0;
    let shares = 0;
    for (const item of list) {
      const stats = item.statistics ?? {};
      likes += Number(stats.digg_count ?? 0);
      comments += Number(stats.comment_count ?? 0);
      shares += Number(stats.share_count ?? 0);
    }
    result.metrics["点赞"] = likes;
    result.metrics["评论"] = comments;
    result.metrics["分享"] = shares;

    if (list.length === 0) result.limitations.push("作品列表为空（0 个作品）");
  } catch {
    result.limitations.push("无法解析 video list");
    result.nextSteps.push("用 douyin-open-cli video list --count 1 检查输出");
  }
  return result;
}

export async function statsWechat(deps: CheckDeps): Promise<PlatformStats> {
  const result = baseStats("wechat");
  result.account = "公众号";

  const credentials = await resolveWechatCredentials(deps);
  if (!credentials) {
    result.limitations.push("缺少 AppID/Secret");
    result.nextSteps.push("按 ./vc-run vc-publish-wechat check 的 nextSteps 配置凭据");
    return result;
  }
  if (!deps.wechatApi) {
    result.limitations.push("无法调用微信 API");
    return result;
  }

  const date = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  result.period = date;

  const users = await deps.wechatApi(credentials.appId, credentials.secret, "/cgi-bin/user/get");
  if (users.ok) {
    const total = (users.data as { total?: number } | undefined)?.total;
    result.metrics["关注者"] = Number(total ?? 0);
  } else {
    result.limitations.push(`user/get ${users.errcode ?? "?"}: ${users.errmsg ?? ""}`.trim());
  }

  const summary = await deps.wechatApi(
    credentials.appId,
    credentials.secret,
    "/datacube/getusersummary",
    { begin_date: date, end_date: date },
  );
  if (summary.ok) {
    const list = (summary.data as { list?: Array<Record<string, number>> } | undefined)?.list ?? [];
    const row = list[0];
    if (row) {
      for (const [key, value] of Object.entries(row)) {
        if (key !== "ref_date") result.metrics[`${date}·${key}`] = Number(value);
      }
    }
  } else {
    result.limitations.push(`datacube ${summary.errcode ?? "?"}: ${summary.errmsg ?? ""}`.trim());
  }

  if (result.limitations.some((item) => item.includes("48001"))) {
    result.nextSteps.push("该账号未开放统计接口，粉丝与阅读数据请到公众号后台查看");
  }
  return result;
}

interface NodeTally {
  nodes: number;
  docs: number;
  dirs: number;
}

async function tallyFeishu(
  deps: CheckDeps,
  spaceId: string,
  parent: string | undefined,
  depth: number,
): Promise<NodeTally> {
  const tally: NodeTally = { nodes: 0, docs: 0, dirs: 0 };
  if (depth > 3) return tally;

  const args = ["wiki", "+node-list", "--as", "user", "--space-id", spaceId];
  if (parent) args.push("--parent-node-token", parent);
  const res = await deps.exec("lark-cli", args);
  let items: Array<{ has_child?: boolean; node_token?: string }> = [];
  try {
    const data = (JSON.parse(res.stdout) as {
      data?: { nodes?: typeof items; items?: typeof items };
    }).data;
    items = data?.nodes ?? data?.items ?? [];
  } catch {
    return tally;
  }

  for (const item of items) {
    tally.nodes += 1;
    if (item.has_child && item.node_token) {
      tally.dirs += 1;
      const child = await tallyFeishu(deps, spaceId, item.node_token, depth + 1);
      tally.nodes += child.nodes;
      tally.docs += child.docs;
      tally.dirs += child.dirs;
    } else {
      tally.docs += 1;
    }
  }
  return tally;
}

export async function statsFeishu(deps: CheckDeps): Promise<PlatformStats> {
  const result = baseStats("feishu");
  result.account = "个人知识库";
  result.period = "当前";

  const spacesRes = await deps.exec("lark-cli", ["wiki", "+space-list", "--as", "user"]);
  if (spacesRes.code !== 0) {
    result.limitations.push(`space-list 失败：${(spacesRes.stderr || spacesRes.stdout).slice(0, 120)}`);
    result.nextSteps.push("检查 lark-cli 授权：lark-cli auth status");
    return result;
  }

  let spaces: Array<{ space_id: string }> = [];
  try {
    spaces = (JSON.parse(spacesRes.stdout) as { data?: { spaces?: typeof spaces } }).data?.spaces ?? [];
  } catch {
    result.limitations.push("无法解析 space-list");
  }

  let nodes = 0;
  let docs = 0;
  let dirs = 0;
  for (const space of spaces) {
    const tally = await tallyFeishu(deps, space.space_id, undefined, 0);
    nodes += tally.nodes;
    docs += tally.docs;
    dirs += tally.dirs;
  }

  result.metrics["空间"] = spaces.length;
  result.metrics["节点"] = nodes;
  result.metrics["文档"] = docs;
  result.metrics["目录"] = dirs;
  return result;
}
