# 凭据与登录态存放规范

凭据、cookies、token、私钥**一律不入库**。这是四个发布 skill 共同的硬规则。

## 目录优先级

| 优先级 | 路径 | 说明 |
|---|---|---|
| 1 | `$V2CREATOR_CREDENTIALS_DIR` | 自定义目录，最高优先 |
| 2 | `$HOME/.v2creator/credentials/` | **默认，推荐**；在仓库之外 |
| 3 | `<project>/.v2creator/credentials/` | 仅当必须；整个 `.v2creator/` 必须被 gitignore |

权限要求：目录 `700`，文件 `600`。

## 各平台文件

| 平台 | 文件 | 说明 |
|---|---|---|
| 微信公众号 | `wechat.env` | `WECHAT_APP_ID` / `WECHAT_APP_SECRET` |
| 小红书 | `xhs-cookies.json` | 启动 MCP 时用 `COOKIES_PATH` 指向它 |
| 抖音 | 由 `douyin-open-cli` 自管（`~/.config/douyin-open-cli/`） | 不在项目内 |
| 飞书 | 由宿主 / `lark-cli` 自管 | 不在项目内 |

## 初始化

```bash
CRED="$HOME/.v2creator/credentials"
mkdir -p "$CRED" && chmod 700 "$CRED"

# 微信公众号
printf 'WECHAT_APP_ID=%s\nWECHAT_APP_SECRET=%s\n' 'wx...' '...' > "$CRED/wechat.env"
chmod 600 "$CRED/wechat.env"

# 小红书：启动 MCP 时显式指定 cookies 路径
export COOKIES_PATH="$CRED/xhs-cookies.json"
~/.local/bin/xiaohongshu-mcp -headless -port :18060
```

## 检查清单

- 凭据路径必须命中 `git check-ignore`；
- 不把 AppSecret、cookie、token 贴进聊天、issue 或提交信息；
- 泄露后立刻重置 AppSecret / 重新扫码，并更新 `wechat.env`；
- 项目内 `.v2creator/` 只放非敏感配置（EXTEND.md 等）。
