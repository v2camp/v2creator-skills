# 公众号官方能力与承接现状

> 调研时间：2026-12-07。以微信官方文档为准；账号类型与认证状态直接决定接口权限。

## 一、官方有哪些入口

| 入口 | 用途 | 是否覆盖公众号运营 |
|---|---|---|
| **微信开发者平台** `https://developers.weixin.qq.com/platform` | 取 AppID/AppSecret、配 API IP 白名单、看接口权限 | 是（**开发密钥已从 mp.weixin.qq.com 老「基本配置」迁到这里**） |
| 微信公众平台 `https://mp.weixin.qq.com` | 后台编辑、草稿箱、手动发表、留言管理 | 是，但只能人工操作 |
| 微信开发者工具 / `miniprogram-ci` | 小程序开发、预览、上传、CLI | **否，仅小程序** |
| 公众号服务端 API（HTTPS） | 素材、草稿、发布、统计等 | 部分，见下表 |

**结论：官方没有公众号 CLI，也没有官方公众号 MCP。** 官方 MCP 只存在于「小程序 AI 开发」场景（微信客户端 ↔ 小程序 AI 后台），不是公众号运营通道。

## 二、官方 API 能力矩阵

来源：[发布能力](https://developers.weixin.qq.com/doc/subscription/guide/product/publish.html)、[接口权限说明](https://developers.weixin.qq.com/doc/offiaccount/Getting_Started/Explanation_of_interface_privileges.html)

| 动作 | 接口 | 个人未认证订阅号 | 认证服务号 |
|---|---|---|---|
| 维护：取 token | `/cgi-bin/token` | ✅ | ✅ |
| 发布：正文图换链 | `/cgi-bin/media/uploadimg` | ✅ | ✅ |
| 发布：封面上传 | `/cgi-bin/material/add_material` | ✅ 实测 | ✅ |
| 发布：新增草稿 | `/cgi-bin/draft/add` | ✅ 实测成功 | ✅ |
| 发布：删除草稿 | `/cgi-bin/draft/delete` | ✅ 实测成功 | ✅ |
| 发布：提交发表 | `/cgi-bin/freepublish/submit` | ❌ `48001` | ✅ |
| 发布：已发布列表 | `/cgi-bin/freepublish/batchget` | ❌ `48001` 实测 | ✅ |
| 发布：群发通知 | `/cgi-bin/message/mass/*` | ❌ | ✅（需认证） |
| 统计：用户增减 | `/datacube/getusersummary` | ❌ `48001` | 视权限 |
| 统计：图文数据 | `/datacube/getarticletotal` | ❌ `48001` | 视权限 |
| 互动：用户列表 | `/cgi-bin/user/get` | ❌ `48001` | 视权限 |
| 互动：留言管理 | 留言相关接口 | ❌ | 认证服务号 |

### 实测记录（2026-12-07，个人未认证订阅号）

| 调用 | 结果 |
|---|---|
| `material/add_material?type=thumb` | ✅ 返回 `media_id` |
| `draft/add` | ✅ 返回草稿 `media_id`，无 `errcode` |
| `draft/delete` | ✅ `errcode: 0` |
| `material/del_material` | ✅ `errcode: 0` |
| `freepublish/batchget`（只读探测） | ❌ `48001 api unauthorized` |

结论：**草稿链路（上传封面 → 建草稿 → 删草稿）真实可用**；发布接口确实未授权，与官方“2025-07 回收”一致。测试草稿与素材已全部删除。

官方原文（发布能力页）：

> 注：2025年7月起，个人主体账号、企业主体未认证账号及不支持认证的账号将被回收以上接口的调用权限。

## 三、对本 skill 的含义

- **个人订阅号**：`token → 上传图 → draft/add` 这条链能自动到**草稿箱**；`freepublish/submit`、群发、统计、用户管理全部 48001，只能去后台/手机「公众号助手」手动发表与查看。
- **认证服务号**：整条链路（含 `freepublish/submit`）可用，但需认证主体。
- **发布 ≠ 群发**：`freepublish` 是"发表"，进发表记录、可被搜一搜抓取，但不推送通知；群发是另一套接口，额度和审核规则不同。
- 这不是配置问题：个人主体无法申请微信认证，`freepublish` 的 48001 重试无用。

## 四、第三方 CLI / MCP（均非官方）

| 工具 | 形态 | 说明 |
|---|---|---|
| `weixin-mp-cli` | npm CLI | 草稿、发布、素材、多账号；依赖官方 API |
| `wechat-official-account-mcp` | MCP | 23 个工具，覆盖草稿/素材/菜单/自动回复等 |
| `@ziikoo/woa` | Remote MCP（Cloudflare） | 云端 MCP + OAuth，凭据托管在第三方 |
| `wechatmp-mcp` | MCP | 驱动后台（Playwright），每步人工确认 |
| `wechat-mp-mcp-server` | MCP | 素材/草稿/发布，配置最简 |

**风险**：这些都不是微信官方。走 API 的会接触 AppID/Secret；走后台的会持有登录态。合规要求高时，用本 skill 的官方 API 路径（`wechat-api`），且只到草稿。
