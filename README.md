# AGY Gemini Bridge

开箱即用的极简 Windows 工具包：内置裁剪版 **MCP SuperAssistant Lite** 扩展与 **Chrome for Testing** 便携内核，通过两段式防风控登录 + 本地 MCP Proxy，让 Gemini 网页端零配置直接读写本地指定目录的文件。

## 核心亮点

- **真正开箱即用**：仓库已内置编译好的极简版扩展（`extension/mcp-superassistant-lite/`），无需手动开启开发者模式加载扩展。
- **全自动零手动点击**：扩展默认连接 `http://localhost:3006/sse`（自动重连），默认开启 `自动执行 / 自动插入 / 自动发送`（延时均为 1 秒），**新对话发送首条消息时自动注入 MCP 工具协议**，右侧边栏默认隐藏不占屏幕，内置浏览器工具默认禁用（仅启用本地工作区文件工具）。
- **便携内核 + 防风控两段式登录**：自动拉取官方 Chrome for Testing 便携内核，首次使用先以无自动化/无扩展参数的纯净窗口完成 Google 登录，之后日常启动全自动注入扩展并打开独立 Gemini App 窗口。
- **目录白名单隔离**：`mcp-config.json` 严格限定仅允许读写你在初始化时授权的工作区根目录。

---

## 三步开箱上手

### 第一步：克隆仓库

```bash
git clone git@github.com:Moobye-c/agy-gemini-bridge.git
cd agy-gemini-bridge
```

> 环境要求：Windows 10/11 + **Node.js >= 18**（推荐 LTS）。无需预先安装 Chrome 或 pnpm。

### 第二步：双击运行 `setup.bat`

双击根目录的 [`setup.bat`](setup.bat)：
1. 自动校验本机 Node.js（>= 18）与内置极简版扩展。
2. 自动下载官方 **Chrome for Testing (win64)** 便携内核到 `browser/chrome-win64/`（已存在则跳过）。
3. 执行 `npm install` 安装锁定版本的本地 Proxy 与 `filesystem` MCP Server。
4. 交互式设置允许 Gemini 读写的工作区根目录（直接回车默认 `D:\Develop\Projects`，若不存在可输入任意本机有效目录），生成 UTF-8 无 BOM 的 `mcp-config.json`。
5. 在桌面创建快捷方式 `Gemini-Bridge.lnk`（直接指向 `start-bridge.bat`）。

### 第三步：双击运行 `start-bridge.bat`（或桌面快捷方式 `Gemini-Bridge.lnk`）

1. 自动在后台窗口（`AGY-MCP-Proxy`）启动本地 MCP Proxy（`http://localhost:3006/sse`）。
2. **首次登录（防风控模式）**：检测到尚未登录时，会弹出一个不含任何自动化或扩展参数的纯净浏览器窗口；请在该窗口中登录你的 Google 账号并进入 Gemini 首页，随后**关闭该浏览器窗口**，回到命令行窗口按任意键继续。
3. **日常全自动模式**：随后自动以 `--load-extension` 注入内置的极简版 MCP 扩展并打开独立 Gemini App 窗口（带 `--remote-debugging-port=9222`）。以后每次双击即可直接进入该模式。
4. 看到输入框左下角 **`MCP` 状态徽章变为绿点** 后，直接像平时一样在 Gemini 对话中提问即可（新对话第一条消息会自动附带 MCP 工具协议；点击 `MCP` 徽章可展开「高级设置」查看工具列表、修改延时或触发「规则提醒」）。

---

## 常用维护脚本

| 脚本 | 作用 |
| --- | --- |
| [`setup.bat`](setup.bat) | 首次初始化：下载便携 Chrome、安装本地依赖、配置工作区与桌面快捷方式 |
| [`start-bridge.bat`](start-bridge.bat) | 一键启动本地 Proxy 与独立 Gemini 窗口（含首次防风控登录引导） |
| [`stop-bridge.bat`](stop-bridge.bat) | 通过 `netstat -ano` 查找并干净终止监听 `3006` 端口的 Proxy 进程 |
| [`login-google.bat`](login-google.bat) | 当 Google 登录态过期时，随时单独拉起纯净浏览器重新登录（不丢失配置） |
| [`scripts/fallback-system-chrome-extension.bat`](scripts/fallback-system-chrome-extension.bat) | 备用方案：如需使用本机系统 Chrome 手动加载极简版扩展时使用 |

## 开源致谢

本项目内置的极简版扩展基于 [andrewngcanton-gif/MCP-SuperAssistant-G](https://github.com/andrewngcanton-gif/MCP-SuperAssistant-G)（GPL-3.0-or-later）裁剪重构，源码与修改记录保留在 [`extension-src/`](extension-src/)（详见 [`extension-src/LICENSE`](extension-src/LICENSE) 与 [`extension-src/CHANGES.md`](extension-src/CHANGES.md)）。
