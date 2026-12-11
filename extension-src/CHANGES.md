# Modifications for MCP SuperAssistant Lite (`agy-gemini-bridge`)

Based on [andrewngcanton-gif/MCP-SuperAssistant-G](https://github.com/andrewngcanton-gif/MCP-SuperAssistant-G) (licensed under GPL-3.0-or-later; see `LICENSE` and `LICENSE-UPSTREAM-MIT`).

## Summary of Changes

1. **Manifest & Permissions Trimmed (`chrome-extension/manifest.ts`, `chrome-extension/manifest.test.ts`)**
   - Renamed extension to `MCP SuperAssistant Lite`.
   - Restricted `host_permissions`, `content_scripts`, and `web_accessible_resources` strictly to `https://gemini.google.com/*`.
   - Removed multi-site content script injections, `commands`, `optional_host_permissions`, `scripting`, `activeTab`, `alarms`, and Google Analytics host checks.
   - Guarded optional `chrome.alarms`, `chrome.commands`, and `chrome.permissions` listeners in `chrome-extension/src/background/index.ts` and `chrome-extension/src/background/browser-tools/capture.ts`.

2. **Out-of-the-Box Automation & Connection Defaults**
   - Kept default SSE connection `http://localhost:3006/sse` with automatic startup connection and periodic reconnect (`chrome-extension/src/background/index.ts`, `pages/content/src/stores/connection.store.ts`).
   - Enabled `autoExecute`, `autoInsert`, `autoSubmit`, and `autoInjectInstructions` by default, with all three automation delays defaulting to `1` second (`pages/content/src/types/stores.ts`, `pages/content/src/stores/ui.store.ts`, `pages/content/src/stores/app.store.ts`, `pages/content/src/utils/storage.ts`, `pages/content/src/components/sidebar/Settings/Settings.tsx`).
   - Disabled built-in `browser_*` tools on first run while keeping external MCP server tools enabled by default (`pages/content/src/stores/toolEnablement.ts`).
   - Changed right sidebar default visibility to hidden (`pages/content/src/stores/ui.store.ts`, `pages/content/src/components/sidebar/SidebarManager.tsx`).

3. **First-Turn Auto-Injection (`pages/content/src/plugins/adapters/gemini.adapter.ts`, `pages/content/src/services/input-chips.ts`)**
   - Added automatic MCP protocol insertion on the user's first message in a new Gemini conversation (`user-query` === 0 && `model-response` === 0) when enabled tools are present, controllable via the `新对话自动直接插入协议` setting.
   - Fixed `GeminiAdapter.createToggleStateManager()` to accurately sync `autoInsert`, `autoSubmit`, and `autoExecute` with `ui.store`.

4. **Minimal Gemini UI (`pages/content/src/components/mcpPopover/mcpPopover.tsx`, `pages/content/src/components/sidebar/Sidebar.tsx`, `pages/content/src/components/sidebar/Instructions/InstructionManager.tsx`)**
   - Replaced the toolbar button + hover menu with a compact `MCP` status badge (green/amber/red dot) that opens a streamlined「高级设置」panel containing automation toggles/delays, tool checkboxes, SSE connection settings, and manual quick actions（「规则提醒」「手动直接插入」「复制协议」）.
   - Removed the WebCodex RTK panel, custom-instructions edit/import/export block, consent banner, and the「协议原文」tab from the popover.
   - Completely disabled right sidebar mounting/rendering and host page push-content margins (`plugins/sidebar.plugin.ts`, `components/sidebar/SidebarManager.tsx`, `components/sidebar/base/BaseSidebarManager.tsx`, `pages/content/src/index.ts`), consolidating all controls into the bottom composer `MCP` badge popover.
