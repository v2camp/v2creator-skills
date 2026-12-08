# ChatGPT 网页版生图操作指南

## 页面识别特征

ChatGPT 页面（https://chatgpt.com/）的关键元素（**2026-12 实测**）：
- 输入框：`div[contenteditable="true"][role="textbox"]`（**不是 textarea！**）
- 占位文字："询问 ChatGPT"（首页）或 "有问题，尽管问"（对话中）
- 发送按钮：`button[aria-label="发送"]`（生成中变为 `aria-label="停止回答"`）
- 图片反馈按钮：`button[aria-label*="喜欢"]` / `button[aria-label*="不喜欢"]`
- 生成中进度：body 内会出现 "正在创建图像" + 百分比（如 "9%"）
- 图片元素：`img[alt^="已生成图像"]`（blob URL，不能直接 fetch）
- **全屏预览 dialog**：`dialog` 元素，内含 `button[aria-label="下载"]`、`button[aria-label="分享"]`
- **下载按钮**：全屏 dialog 顶部 banner 里的"下载"按钮（**不是"保存"**）

## 前置检查

1. 外部浏览器：先 `browser_connect_plugin()` 确认 Chrome 扩展已连接
2. 内置浏览器（**不支持海外代理**，优先外部浏览器）：`browser_navigate` 到 chatgpt.com
3. 调用 `browser_snapshot(interactive: true)` 检查状态：
   - 如果看到"登录"按钮 → 提示用户先在浏览器中登录
   - 如果看到输入框和"我们从哪里开始？"（标题 h1）→ 就绪

## ⚠️ 重要：发送不能只靠 Enter

**ChatGPT 的输入框是 contenteditable div，不是 textarea！** 直接设置 `.value` 无效，`browser_type` 也经常失败。

**正确方式：`execCommand('insertText')` 输入 → 点 `aria-label="发送"` 按钮**

```javascript
// 1. 聚焦输入框 + 输入提示词（execCommand 是唯一稳定方式）
const div = document.querySelector('div[contenteditable="true"][role="textbox"]');
div.focus();
document.execCommand('insertText', false, '你的提示词');

// 2. 发送：用 DOM 点 aria-label="发送" 的按钮（比 Enter 更稳）
//    Enter 事件在外部浏览器桥接下可能被吞掉，实测 Enter 发出后页面没反应
const sendBtn = Array.from(document.querySelectorAll('button'))
  .find(b => b.getAttribute('aria-label') === '发送' && !b.disabled);
if (sendBtn) { sendBtn.click(); return 'sent_via_button'; }

// 兜底：尝试 Enter 键
div.dispatchEvent(new KeyboardEvent('keydown', {
  key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
}));
return 'sent_via_enter';
```

> **为什么不只用 Enter？** 2026-12 TRAE Chrome 扩展实测：`dispatchEvent` 的 Enter 能触发输入但不一定提交（事件可能被 React 的 keydown handler 拦截或吞掉）。DOM 定位发送按钮点它是最稳的。**外部浏览器桥接场景下必须点按钮。**

## 详细步骤（2026-12 实测验证版）

### 步骤 1：输入提示词并发送

一次性完成输入+按钮点击（单 Exec 内执行）：

```javascript
const div = document.querySelector('div[contenteditable="true"][role="textbox"]');
if (!div) return { ok: false, error: 'input not found' };
div.focus();
document.execCommand('insertText', false, '帮我生成一张图片：一只橘猫坐在咖啡馆窗边，午后阳光洒进来，窗外有雨，氛围温馨治愈，电影感构图');
const sendBtn = Array.from(document.querySelectorAll('button'))
  .find(b => b.getAttribute('aria-label') === '发送' && !b.disabled);
if (sendBtn) { sendBtn.click(); return { ok: true, sent: 'button' }; }
div.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
return { ok: true, sent: 'enter' };
```

### 步骤 2：等待生成（⚠️ 不能用 `browser_wait_for`）

**重要：`browser_wait_for` 在 Chrome 扩展桥接下有 ~30 秒硬限（原生超时），而生图通常 20–40 秒。**
改用 **轮询 + 超时兜底** pattern（单 Exec 内 while 循环）：

```javascript
const MAX_WAIT = 90000;   // 90 秒硬限
const POLL = 5000;        // 每 5 秒查一次
const start = Date.now();

while (Date.now() - start < MAX_WAIT) {
  const stopBtn = !!Array.from(document.querySelectorAll('button'))
    .find(b => (b.getAttribute('aria-label') || '').includes('停止'));
  const favBtn = !!Array.from(document.querySelectorAll('button'))
    .find(b => (b.getAttribute('aria-label') || '').includes('喜欢'));
  const bigImg = !!Array.from(document.querySelectorAll('img'))
    .find(i => i.naturalWidth > 800);

  if (favBtn && !stopBtn) return { done: true, reason: 'favBtn' };
  if (bigImg && !stopBtn) return { done: true, reason: 'bigImg' };
  if (stopBtn) { /* 继续等 */ }

  await new Promise(r => setTimeout(r, POLL));
}
return { done: false, reason: 'timeout' };
```

**完成信号**（满足任一）：
- `stopBtn`（"停止回答"）消失 + `favBtn`（"喜欢此图片"）出现
- 大尺寸 `img[naturalWidth>800]` 出现且 src 是 blob URL

**生成时间**：DALL-E 3 免费版通常 **20-40 秒**；会显示 "正在创建图像 X%" 进度。

### 步骤 3：下载图片（必须走全屏 dialog）

**图片是 blob URL**（`blob:https://chatgpt.com/uuid`），无法直接 fetch 或右键另存为——必须通过全屏 dialog 里的"下载"按钮：

```javascript
// 1. 用 alt 找到生成的大图，点击打开全屏
const bigImg = document.querySelector('img[alt^="已生成图像"]');
if (!bigImg) return { ok: false, reason: 'no image' };
bigImg.click();

// 2. 等 dialog 弹层加载
await new Promise(r => setTimeout(r, 1500));

// 3. 在 dialog 内找 "下载" 按钮（不是 "保存"）
const dialog = document.querySelector('dialog');
const downloadBtn = dialog
  ? Array.from(dialog.querySelectorAll('button'))
      .find(b => b.getAttribute('aria-label')?.includes('下载') ||
                 b.textContent?.trim() === '下载')
  : null;
if (!downloadBtn) return { ok: false, reason: 'no download btn' };

downloadBtn.click();
// dialog 会自动关闭，图片下载到系统 Downloads 目录
// 文件名是中文描述性的，如 "雨窗咖啡馆里的慵懒猫咪.webp"
return { ok: true, method: 'dialog_download' };
```

**下载路径**：系统 Downloads 目录；文件格式通常是 **WebP**；文件名是中文描述（如 `雨窗咖啡馆里的慵懒猫咪.webp`）。

**兜底方案**（自动下载失败时）：提示用户手动右键另存为，或截图说明 dialog 里有下载按钮。

## DALL-E 提示词模板

### 写实照片风格
```
生成一张[主题]的照片，[场景描述]，
专业摄影风格，8k分辨率，自然光线，细节丰富，
photorealistic, high detail, professional photography.
```

### 3D 渲染 / 皮克斯风格
```
生成一张3D渲染风格的[主题]图片，[场景描述]，
皮克斯风格，柔和光照，高质量3D渲染，
Pixar style, 3D render, soft lighting, high quality.
```

### 插画风格
```
生成一张[主题]的插画，[风格描述如：卡通/水彩/扁平设计]，
[色彩方案]，[构图描述]，适合用于[用途如：文章配图/海报]，
illustration style, clean design, high quality.
```

### 赛博朋克风格
```
生成一张赛博朋克风格的[主题]图片，[场景描述]，
霓虹灯闪烁，未来感建筑，紫色和蓝色调，高质量插画，
cyberpunk style, neon lights, futuristic, purple and blue tones.
```

### 公众号封面图
```
为文章《[文章标题]》生成一张封面图，
[文章核心内容摘要]，
风格简洁大气，适合微信公众号封面尺寸（2.35:1），
色彩协调，有视觉吸引力。
```

## 常见问题（2026-12 实测踩坑）

| 问题 | 解决方案 |
|------|---------|
| `browser_type` 报 element not found | 用 `browser_evaluate` + `execCommand('insertText')` 代替 |
| Enter 发出了但页面没反应 | **外部浏览器桥接下必须点 `aria-label="发送"` 按钮**，Enter 可能被 React 吞掉 |
| `browser_wait_for` 超时 | Chrome 扩展桥接 ~30s 硬限，用轮询 while + `await new Promise(r => setTimeout(r, 5000))` |
| 图片是 blob URL 无法下载 | 点大图 → 全屏 dialog 弹层 → 找"下载"按钮（不是"保存"） |
| "保存"按钮找不到 | ChatGPT 新版改叫 **"下载"**，文字在 dialog 顶部 banner 里 |
| 内置浏览器打不开 chatgpt.com | **不走系统代理**，需用外部 Chrome 扩展（复用系统代理 + 登录态） |
| Clash 节点挂了，代理不可用 | 内置和外部浏览器都受影响，先检查 ClashX 节点连通性 |
| ref 频繁失效（stale element） | 用 `browser_evaluate` 直接 `querySelector`，不要缓存 ref |
| 生成失败 | 提示词太长/敏感/含中文字面量（DALL-E 3 偏好英文）；重试一次或改提示词 |
| 免费版额度耗尽 | 侧边栏会显示，等刷新时间或换账号 |

## 快速参考：2026-12 实测可用的 JS 片段

**输入 + 发送**（丢给 `browser_evaluate` / `external_browser_evaluate`）：
```javascript
const div = document.querySelector('div[contenteditable="true"][role="textbox"]');
if (!div) return { ok: false, err: 'no input' };
div.focus();
document.execCommand('insertText', false, '帮我生成一张图片：[描述]');
const sb = Array.from(document.querySelectorAll('button'))
  .find(b => b.getAttribute('aria-label') === '发送' && !b.disabled);
if (sb) sb.click(); else div.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
return { ok: true };
```

**检查生图状态**：
```javascript
const stop = !!Array.from(document.querySelectorAll('button')).find(b => (b.getAttribute('aria-label') || '').includes('停止'));
const fav = !!Array.from(document.querySelectorAll('button')).find(b => (b.getAttribute('aria-label') || '').includes('喜欢'));
const big = !!Array.from(document.querySelectorAll('img')).find(i => i.naturalWidth > 800);
return { generating: stop, done: (fav || big) && !stop, favBtn: fav, bigImg: big };
```

**下载（全屏 dialog 路径）**：
```javascript
const img = document.querySelector('img[alt^="已生成图像"]');
img?.click();
await new Promise(r => setTimeout(r, 1500));
const dl = document.querySelector('dialog')
  ? Array.from(document.querySelector('dialog').querySelectorAll('button'))
      .find(b => b.getAttribute('aria-label')?.includes('下载') || b.textContent?.trim() === '下载')
  : null;
if (dl) { dl.click(); return 'downloading'; }
return 'no dialog';
```
