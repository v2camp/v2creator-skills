# Preferences — Publish to Xiaohongshu

CDP 脚本**只读环境变量，不读 EXTEND.md**。默认标签、位置等文案由 AI 助手在调用时传入（MCP 路径），不要写进配置指望脚本自动应用。

## 环境变量

| 变量 | 说明 |
|-----|------|
| `SC_CHROME_PROFILE_DIR` / `XHS_BROWSER_PROFILE_DIR` | Chrome Profile 目录，前者优先 |
| `XHS_BROWSER_CHROME_PATH` / `SC_CHROME_PATH` | Chrome 可执行文件路径 |
| `XHS_BROWSER_DEBUG_PORT` | CDP 调试端口（默认自动挑空闲端口） |

## Chrome Profile 路径

使用 v2creator 共享 Chrome Profile。各系统路径见 [chrome-profile.md](chrome-profile.md)。
可用 `SC_CHROME_PROFILE_DIR` 或 `XHS_BROWSER_PROFILE_DIR` 覆盖。

## 发布行为

- 默认是**预览模式**，不自动发布；加 `--publish` 才真正发出。
- 话题标签最多 10 个，超出会被截断并提示。
