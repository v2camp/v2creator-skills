---
name: vc-web-ai
description: >-
  Use Gemini/ChatGPT web version for image generation and other tasks via browser automation. No API key needed. Use when: generate images with Gemini Nano Banana/Imagen, generate images with ChatGPT DALL-E, use free web AI capabilities, API is not available/too expensive.
---

# vc-web-ai：网页版 AI 能力使用指南

通过浏览器自动化操作网页版 Gemini 和 ChatGPT，无需 API Key 即可使用生图等能力。

## 适用场景

- 需要使用 Gemini 网页版生图（Nano Banana / Imagen 3）
- 需要使用 ChatGPT 网页版生图（DALL-E 3）
- 没有 API Key 或 API 访问受限/费用过高
- 需要使用网页版的最新/实验性功能
- 需要利用用户已有的 Plus/Advanced 订阅权益

## 前置检查（重要）

**在开始操作前，按下面的顺序探测可用的浏览器能力；用第一个能用的，不要假设某个固定工具名存在：**

1. **IDE 内置浏览器工具**
   - 找是否存在 `browser_tabs` / `browser_navigate` / `browser_snapshot` / `browser_click` / `browser_type`
   - TRAE、Cursor 等内置了这套工具，无需安装

2. **宿主的浏览器控制 / 桌面控制能力**
   - 例如 WorkBuddy 的 Browser Use、电脑控制（Computer Use），或宿主提供的其它 `browser_*` 等价工具
   - 工具名不同但能力相同即可用：能开标签页、能点、能输入、能截图/读页面

3. **外部浏览器 MCP**
   - `@playwright/mcp`（微软官方维护），配置见 `references/mcp-setup.md`

4. **全都不可用 → 手动兜底（不要卡住）**
   - 仍然完成本 skill 的前半段：产出每张图的最终提示词文件（含风格、比例、负面词）
   - 把提示词和"打开 Gemini → 粘贴 → 下载"的步骤交给用户，明确告知需要手动保存到哪个路径
   - 不要因为无法自动化就放弃整条配图链路，也不要伪造"已生成"

## 使用前准备

用户需要提前在浏览器中：
1. 打开 https://gemini.google.com/ 并登录（如需 Gemini）
2. 打开 https://chatgpt.com/ 并登录（如需 ChatGPT）
3. 保持标签页打开状态

> 如果用户没有打开，使用 `browser_navigate` 打开对应网址，并提示用户手动完成登录。

## 核心原则

1. **优先使用 IDE 内置工具**：不要重复造轮子，不要自己写反向工程代码
2. **让用户自己登录**：不要尝试自动登录或提取 Cookie，用户在浏览器中登录最稳定
3. **全程使用 snapshot 驱动**：每一步操作前先 `browser_snapshot` 获取元素 ref，不要硬编码选择器
4. **耐心等待**：AI 生图需要 10-30 秒，每步操作后使用 `browser_wait_for` 或轮询 snapshot 检查状态
5. **优先复用现有标签页**：使用 `browser_tabs` 查找已打开的 Gemini/ChatGPT 标签，而不是新开标签

## 标准操作流程

### 通用流程（适用于 Gemini 和 ChatGPT）

```
1. 调用 browser_tabs(action: "list") 查看所有标签页
2. 找到目标标签页（Gemini/ChatGPT），记录 viewId
3. 如果没有目标标签页：
   - 调用 browser_navigate(url: 对应网址, newTab: true)
   - 提示用户完成登录
   - 等待登录完成（轮询 snapshot 检查是否出现输入框）
4. 调用 browser_snapshot 获取页面元素，找到输入框 ref
5. 点击输入框：browser_click(ref: 输入框ref)
6. 输入提示词：browser_type(ref: 输入框ref, text: 提示词)
7. 找到发送按钮并点击
8. 轮询等待（每 3-5 秒 snapshot 一次）：
   - 等待"停止生成"按钮消失
   - 等待图片元素（img 角色）出现在 snapshot 中
9. 图片生成后：
   - 优先点击页面上的原生下载按钮
   - 如果没有下载按钮，参考对应平台的下载指南
10. 确认图片已保存到本地
```

### 平台特定指南

- **Gemini 生图**：参考 `references/gemini-image-generation.md`
- **ChatGPT 生图**：参考 `references/chatgpt-image-generation.md`
- **浏览器自动化技巧**：参考 `references/browser-tips.md`
- **常见问题排查**：参考 `references/troubleshooting.md`
- **视觉风格库**：参考 [vc-styles](../vc-styles/references/catalog.md) 获取 49+ 种预设风格提示词

## 提示词建议

- 从 [vc-styles 风格库](../vc-styles/references/catalog.md) 选择风格，使用风格文件中的 Example Prompt
- Gemini Nano Banana 风格建议使用英文提示词，效果更好
- ChatGPT DALL-E 中英文都可以
- 明确说明图片风格、尺寸、背景等要求
- 如果一次生成不满意，可以点击"重做"或调整提示词重新生成
