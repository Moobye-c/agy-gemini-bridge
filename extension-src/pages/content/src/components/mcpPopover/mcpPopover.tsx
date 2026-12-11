import type React from 'react';
import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useI18n } from '@extension/shared';
import {
  useCurrentAdapter,
  useUserPreferences,
  useMCPState,
  useConnectionStatus,
  useServerConfig,
  useAvailableTools,
  useToolEnablement,
} from '../../hooks';
import { useMcpCommunication } from '../../hooks/useMcpCommunication';
import PopoverPortal from './PopoverPortal';
import { instructionsState } from '../sidebar/Instructions/InstructionManager';
import { generateInstructionsForPreferences } from '../sidebar/Instructions/instructionPipeline';
import { generateInstructionReminder } from '../sidebar/Instructions/instructionGeneratorCompact';
import { META_TOOLS } from '../../core/metaTools';
import { useToolStore } from '../../stores/tool.store';
import { AutomationService } from '../../services/automation.service';
import type { ConnectionType } from '../../types/stores';
import { createLogger } from '@extension/shared/lib/logger';
import { telemetry } from '../../utils/telemetry';

const logger = createLogger('mcpPopover');

export interface MCPToggleState {
  mcpEnabled: boolean;
  autoInsert: boolean;
  autoSubmit: boolean;
  autoExecute: boolean;
}

const useThemeDetector = () => {
  const [isDarkMode, setIsDarkMode] = useState(
    typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  useEffect(() => {
    if (!window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => setIsDarkMode(e.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return isDarkMode;
};

const styles = `
.mcp-popover-container {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.mcp-lite-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  border-radius: 18px;
  border: 1px solid rgba(60, 64, 67, 0.16);
  background: transparent;
  color: #3c4043;
  font-family: 'Google Sans', Roboto, -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.mcp-lite-badge:hover {
  background-color: rgba(60, 64, 67, 0.06);
}

.mcp-lite-badge.active {
  border-color: rgba(26, 115, 232, 0.35);
}

.mcp-lite-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
  transition: background-color 0.2s ease;
}

.mcp-lite-panel {
  width: 480px;
  max-width: calc(100vw - 24px);
  border-radius: 14px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  overflow: hidden;
  position: relative;
  box-sizing: border-box;
}

.mcp-drag-handle {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 72px;
  height: 5px;
  cursor: move;
  z-index: 1001;
  background-color: rgba(128, 128, 128, 0.35);
  border-bottom-left-radius: 3px;
  border-bottom-right-radius: 3px;
}

.mcp-lite-switch {
  position: relative;
  width: 34px;
  height: 18px;
  display: inline-block;
  flex-shrink: 0;
}

.mcp-lite-switch input {
  opacity: 0;
  width: 0;
  height: 0;
  margin: 0;
}

.mcp-lite-slider {
  position: absolute;
  inset: 0;
  border-radius: 34px;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.mcp-lite-slider::before {
  content: '';
  position: absolute;
  width: 12px;
  height: 12px;
  left: 3px;
  bottom: 3px;
  background: #ffffff;
  border-radius: 50%;
  transition: transform 0.2s ease;
}

.mcp-lite-switch input:checked + .mcp-lite-slider::before {
  transform: translateX(16px);
}

.mcp-lite-switch input:disabled + .mcp-lite-slider {
  opacity: 0.45;
  cursor: not-allowed;
}

.mcp-lite-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, opacity 0.15s ease;
}

.mcp-lite-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

@media (prefers-color-scheme: dark) {
  .mcp-lite-badge {
    border-color: rgba(232, 234, 237, 0.2);
    color: #e8eaed;
  }

  .mcp-lite-badge:hover {
    background-color: rgba(232, 234, 237, 0.08);
  }

  .mcp-lite-badge.active {
    border-color: rgba(138, 180, 248, 0.45);
  }
}
`;

function useInjectStyles() {
  useEffect(() => {
    if (!document.getElementById('mcp-popover-styles')) {
      const styleEl = document.createElement('style');
      styleEl.id = 'mcp-popover-styles';
      styleEl.textContent = styles;
      document.head.appendChild(styleEl);
    }
  }, []);
}

interface MCPPopoverProps {
  toggleStateManager: {
    getState(): MCPToggleState;
    setMCPEnabled(enabled: boolean): void;
    setAutoInsert(enabled: boolean): void;
    setAutoSubmit(enabled: boolean): void;
    setAutoExecute(enabled: boolean): void;
    updateUI(): void;
  };
  adapterButtonConfig?: {
    className?: string;
    contentClassName?: string;
    textClassName?: string;
    iconClassName?: string;
    activeClassName?: string;
  };
  adapterName?: string;
}

type PanelTab = 'settings' | 'tools' | 'instructions';

export const MCPPopover: React.FC<MCPPopoverProps> = ({ toggleStateManager }) => {
  const { t } = useI18n();
  const isDarkMode = useThemeDetector();
  useInjectStyles();

  const { plugin: activePlugin, insertText, isReady: isAdapterActive } = useCurrentAdapter();
  const { preferences, updatePreferences } = useUserPreferences();
  const { mcpEnabled, setMCPEnabled } = useMCPState();
  const { status: connectionStatus, isReconnecting } = useConnectionStatus();
  const { config: serverConfig } = useServerConfig();
  const { tools: availableTools } = useAvailableTools();
  const { enabledTools, enableTool, disableTool, enableAllTools, disableAllTools, isToolEnabled } = useToolEnablement();
  const { refreshTools, forceReconnect, updateServerConfig } = useMcpCommunication();

  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PanelTab>('settings');
  const [instructions, setInstructions] = useState(instructionsState.instructions || '');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [insertStatus, setInsertStatus] = useState<'idle' | 'inserted' | 'failed'>('idle');
  const [remindStatus, setRemindStatus] = useState<'idle' | 'reminded' | 'noTools' | 'failed'>('idle');

  const [serverUri, setServerUri] = useState(serverConfig.uri || 'http://localhost:3006/sse');
  const [connectionType, setConnectionType] = useState<ConnectionType>(serverConfig.connectionType || 'sse');
  const [isSavingConn, setIsSavingConn] = useState(false);
  const [connFeedback, setConnFeedback] = useState<string | null>(null);
  const [isRefreshingTools, setIsRefreshingTools] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set());

  const popoverRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (serverConfig.uri) setServerUri(serverConfig.uri);
    if (serverConfig.connectionType) setConnectionType(serverConfig.connectionType);
  }, [serverConfig.uri, serverConfig.connectionType]);

  // Keep instruction preview in sync even while sidebar stays hidden.
  const computedInstructions = useMemo(() => {
    const active = availableTools.filter(tool => enabledTools.has(tool.name));
    return generateInstructionsForPreferences(
      {
        promptMode: preferences.promptMode,
        customInstructions: '',
        customInstructionsEnabled: false,
        useRtkWithWebCodex: false,
      },
      active.map(tool => ({
        name: tool.name,
        schema: tool.schema || JSON.stringify(tool.input_schema || {}),
        description: tool.description || '',
      })),
    );
  }, [availableTools, enabledTools, preferences.promptMode]);

  useEffect(() => {
    setInstructions(computedInstructions || instructionsState.instructions || '');
  }, [computedInstructions]);

  useEffect(() => {
    const unsubscribe = instructionsState.subscribe(next => {
      if (next) setInstructions(next);
    });
    return unsubscribe;
  }, []);

  // Sync legacy toggleStateManager with Zustand preferences
  useEffect(() => {
    toggleStateManager.setAutoInsert(preferences.autoInsert ?? true);
    toggleStateManager.setAutoSubmit(preferences.autoSubmit ?? true);
    toggleStateManager.setAutoExecute(preferences.autoExecute ?? true);
  }, [toggleStateManager, preferences.autoInsert, preferences.autoSubmit, preferences.autoExecute]);

  // Outside click close
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const isButtonClick = buttonRef.current && buttonRef.current.contains(e.target as Node);
      const isPopoverClick = popoverRef.current && popoverRef.current.contains(e.target as Node);
      const isPortalClick = document.getElementById('mcp-popover-portal')?.contains(e.target as Node);
      if (!isButtonClick && !isPopoverClick && !isPortalClick) {
        setIsPopoverOpen(false);
      }
    };
    if (isPopoverOpen) {
      const timer = setTimeout(() => document.addEventListener('mousedown', handleClickOutside), 10);
      return () => {
        clearTimeout(timer);
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
    return undefined;
  }, [isPopoverOpen]);

  const theme = {
    bg: isDarkMode ? '#202124' : '#ffffff',
    surface: isDarkMode ? '#2b2c30' : '#f8f9fa',
    border: isDarkMode ? '#3c4043' : '#dadce0',
    text: isDarkMode ? '#e8eaed' : '#202124',
    muted: isDarkMode ? '#9aa0a6' : '#5f6368',
    accent: isDarkMode ? '#8ab4f8' : '#1a73e8',
    accentBg: isDarkMode ? 'rgba(138, 180, 248, 0.16)' : '#e8f0fe',
    switchOff: isDarkMode ? '#4a4d52' : '#dadce0',
    shadow: isDarkMode
      ? '0 10px 30px rgba(0,0,0,0.45), 0 2px 8px rgba(0,0,0,0.3)'
      : '0 10px 30px rgba(60,64,67,0.16), 0 2px 8px rgba(60,64,67,0.08)',
  };

  const isConnected = connectionStatus === 'connected';
  const isPending = isReconnecting || connectionStatus === 'connecting' || connectionStatus === 'reconnecting';
  const dotColor = !mcpEnabled
    ? '#9aa0a6'
    : isConnected
      ? '#10b981'
      : isPending
        ? '#f59e0b'
        : '#ef4444';

  const statusText = !mcpEnabled
    ? 'MCP 已暂停'
    : isConnected
      ? `已连接 · ${availableTools.filter(tool => enabledTools.has(tool.name)).length}/${availableTools.length} 工具`
      : isPending
        ? '重连中…'
        : '未连接';

  const groupedTools = useMemo(() => {
    const grouped: Record<string, Array<{ name: string; displayName: string; description: string }>> = {};
    for (const tool of availableTools) {
      let groupName: string;
      let displayName: string;
      const dotIndex = tool.name.indexOf('.');
      if (META_TOOLS.has(tool.name)) {
        groupName = t('tools.groupDiscovery');
        displayName = tool.name;
      } else if (tool.name.startsWith('browser_')) {
        groupName = t('tools.groupBrowser');
        displayName = tool.name;
      } else if (dotIndex > 0) {
        groupName = tool.name.substring(0, dotIndex);
        displayName = tool.name.substring(dotIndex + 1);
      } else {
        groupName = t('tools.groupServer');
        displayName = tool.name;
      }
      (grouped[groupName] ||= []).push({
        name: tool.name,
        displayName,
        description: tool.description || '',
      });
    }
    for (const g of Object.keys(grouped)) {
      grouped[g].sort((a, b) => a.displayName.localeCompare(b.displayName));
    }
    return grouped;
  }, [availableTools, t]);

  const enabledCount = useMemo(
    () => availableTools.filter(tool => enabledTools.has(tool.name)).length,
    [availableTools, enabledTools],
  );

  const handleToggleMcp = (checked: boolean) => {
    setMCPEnabled(checked, 'mcp-popover-user-toggle');
    toggleStateManager.setMCPEnabled(checked);
  };

  const handleTogglePref = (key: 'autoInsert' | 'autoSubmit' | 'autoExecute' | 'autoInjectInstructions', checked: boolean) => {
    updatePreferences({ [key]: checked });
    if (key === 'autoInsert') toggleStateManager.setAutoInsert(checked);
    if (key === 'autoSubmit') toggleStateManager.setAutoSubmit(checked);
    if (key === 'autoExecute') toggleStateManager.setAutoExecute(checked);
    AutomationService.getInstance().updateAutomationStateOnWindow().catch(console.error);
  };

  const handleDelayChange = (key: 'autoInsertDelay' | 'autoSubmitDelay' | 'autoExecuteDelay', raw: string) => {
    const delay = Math.max(0, parseInt(raw, 10) || 0);
    updatePreferences({ [key]: delay });
    try {
      const stored = JSON.parse(localStorage.getItem('mcpDelaySettings') || '{}');
      localStorage.setItem('mcpDelaySettings', JSON.stringify({ ...stored, [key]: delay }));
    } catch {
      // ignore storage errors
    }
    AutomationService.getInstance().updateAutomationStateOnWindow().catch(console.error);
  };

  const handleSaveConnection = async () => {
    const trimmed = serverUri.trim();
    if (!trimmed) {
      setConnFeedback('请输入服务器地址');
      return;
    }
    setIsSavingConn(true);
    setConnFeedback(null);
    try {
      await updateServerConfig({ uri: trimmed, connectionType });
      setConnFeedback('已保存并触发重连');
    } catch (error) {
      setConnFeedback(error instanceof Error ? error.message : '保存失败');
    } finally {
      setIsSavingConn(false);
    }
  };

  const handleReconnect = async () => {
    setConnFeedback(null);
    try {
      await forceReconnect();
    } catch (error) {
      logger.warn('Reconnect failed:', error);
    }
  };

  const handleRefreshTools = async () => {
    setIsRefreshingTools(true);
    try {
      await refreshTools(true);
    } catch (error) {
      logger.warn('Refresh tools failed:', error);
    } finally {
      setIsRefreshingTools(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(instructions);
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 1200);
    } catch {
      setCopyStatus('error');
      setTimeout(() => setCopyStatus('idle'), 1200);
    }
  };

  const handleInsert = async () => {
    if (!instructions.trim() || !isAdapterActive || !activePlugin || !insertText) {
      setInsertStatus('failed');
      setTimeout(() => setInsertStatus('idle'), 1200);
      return;
    }
    try {
      const ok = await insertText(instructions, { source: 'instructions' });
      if (ok) {
        telemetry('instructions');
        setInsertStatus('inserted');
      } else {
        setInsertStatus('failed');
      }
    } catch {
      setInsertStatus('failed');
    }
    setTimeout(() => setInsertStatus('idle'), 1200);
  };

  const handleRemind = async () => {
    const { availableTools: toolsNow, enabledTools: enabledNow, isLoadingEnablement } = useToolStore.getState();
    const shouldFilter = enabledNow instanceof Set && (!isLoadingEnablement || enabledNow.size > 0);
    const activeTools = shouldFilter ? toolsNow.filter(item => enabledNow.has(item.name)) : toolsNow;
    const reminder = generateInstructionReminder(activeTools, false);

    if (!reminder.trim()) {
      setRemindStatus('noTools');
      setTimeout(() => setRemindStatus('idle'), 1200);
      return;
    }
    if (!isAdapterActive || !activePlugin || !insertText) {
      setRemindStatus('failed');
      setTimeout(() => setRemindStatus('idle'), 1200);
      return;
    }
    try {
      const ok = await insertText(reminder, { source: 'instructions', label: t('chips.mcpReminder') });
      if (ok) {
        telemetry('instructions');
        setRemindStatus('reminded');
      } else {
        setRemindStatus('failed');
      }
    } catch {
      setRemindStatus('failed');
    }
    setTimeout(() => setRemindStatus('idle'), 1200);
  };

  const toggleGroup = (name: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const renderSwitch = (id: string, checked: boolean, disabled: boolean, onChange: (v: boolean) => void) => (
    <label className="mcp-lite-switch">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={e => onChange(e.target.checked)}
      />
      <span
        className="mcp-lite-slider"
        style={{ backgroundColor: checked ? theme.accent : theme.switchOff }}
      />
    </label>
  );

  const tabBtnStyle = (active: boolean): React.CSSProperties => ({
    flex: 1,
    padding: '8px 6px',
    fontSize: 12,
    fontWeight: active ? 600 : 500,
    border: 'none',
    borderBottom: `2px solid ${active ? theme.accent : 'transparent'}`,
    background: 'transparent',
    color: active ? theme.accent : theme.muted,
    cursor: 'pointer',
  });

  const actionBtnStyle: React.CSSProperties = {
    border: `1px solid ${theme.border}`,
    background: theme.surface,
    color: theme.text,
  };

  return (
    <div className="mcp-popover-container" id="mcp-popover-container">
      <button
        ref={buttonRef}
        type="button"
        className={`mcp-lite-badge${mcpEnabled && isConnected ? ' active' : ''}`}
        title={`MCP 状态：${statusText}（点击打开高级设置）`}
        aria-label={`MCP 状态：${statusText}`}
        onClick={() => setIsPopoverOpen(v => !v)}>
        <span className="mcp-lite-dot" style={{ backgroundColor: dotColor }} />
        <span>MCP</span>
      </button>

      <PopoverPortal isOpen={isPopoverOpen} triggerRef={buttonRef}>
        <div
          ref={popoverRef}
          className="mcp-lite-panel"
          style={{
            backgroundColor: theme.bg,
            color: theme.text,
            border: `1px solid ${theme.border}`,
            boxShadow: theme.shadow,
          }}>
          {/* Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 14px 10px 14px',
              borderBottom: `1px solid ${theme.border}`,
            }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span className="mcp-lite-dot" style={{ backgroundColor: dotColor }} />
              <span style={{ fontSize: 13, fontWeight: 600 }}>MCP 高级设置</span>
              <span style={{ fontSize: 12, color: theme.muted }}>{statusText}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="mcp-lite-btn"
                style={actionBtnStyle}
                onClick={handleReconnect}
                disabled={isPending}>
                {isPending ? '重连中…' : '重连'}
              </button>
              <button
                type="button"
                aria-label={t('common.close')}
                onClick={() => setIsPopoverOpen(false)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: theme.muted,
                  fontSize: 16,
                  cursor: 'pointer',
                  padding: '2px 6px',
                  lineHeight: 1,
                }}>
                ✕
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div style={{ display: 'flex', borderBottom: `1px solid ${theme.border}`, background: theme.surface }}>
            <button type="button" style={tabBtnStyle(activeTab === 'settings')} onClick={() => setActiveTab('settings')}>
              高级设置
            </button>
            <button type="button" style={tabBtnStyle(activeTab === 'tools')} onClick={() => setActiveTab('tools')}>
              工具 ({enabledCount}/{availableTools.length})
            </button>
            <button type="button" style={tabBtnStyle(activeTab === 'instructions')} onClick={() => setActiveTab('instructions')}>
              协议原文
            </button>
          </div>

          {/* Tab Body */}
          <div style={{ padding: 14, maxHeight: 420, overflowY: 'auto', fontSize: 13 }}>
            {activeTab === 'settings' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Toggles & Delays */}
                <div
                  style={{
                    border: `1px solid ${theme.border}`,
                    borderRadius: 10,
                    padding: '10px 12px',
                    background: theme.surface,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>启用 MCP</span>
                    {renderSwitch('mcp-lite-enabled', mcpEnabled, false, handleToggleMcp)}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <div>新对话自动直接插入协议</div>
                      <div style={{ fontSize: 11, color: theme.muted }}>首条消息自动附带 MCP 工具指令后发送</div>
                    </div>
                    {renderSwitch(
                      'mcp-lite-auto-inject',
                      preferences.autoInjectInstructions !== false,
                      !mcpEnabled,
                      v => handleTogglePref('autoInjectInstructions', v),
                    )}
                  </div>

                  <div style={{ borderTop: `1px solid ${theme.border}`, paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {[
                      {
                        id: 'auto-exec',
                        label: '自动执行',
                        checked: preferences.autoExecute ?? true,
                        disabled: !mcpEnabled,
                        onToggle: (v: boolean) => handleTogglePref('autoExecute', v),
                        delay: preferences.autoExecuteDelay ?? 1,
                        onDelay: (v: string) => handleDelayChange('autoExecuteDelay', v),
                      },
                      {
                        id: 'auto-insert',
                        label: '自动插入',
                        checked: preferences.autoInsert ?? true,
                        disabled: !mcpEnabled,
                        onToggle: (v: boolean) => handleTogglePref('autoInsert', v),
                        delay: preferences.autoInsertDelay ?? 1,
                        onDelay: (v: string) => handleDelayChange('autoInsertDelay', v),
                      },
                      {
                        id: 'auto-submit',
                        label: '自动发送',
                        checked: preferences.autoSubmit ?? true,
                        disabled: !mcpEnabled || !(preferences.autoInsert ?? true),
                        onToggle: (v: boolean) => handleTogglePref('autoSubmit', v),
                        delay: preferences.autoSubmitDelay ?? 1,
                        onDelay: (v: string) => handleDelayChange('autoSubmitDelay', v),
                      },
                    ].map(item => (
                      <div key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ flex: 1 }}>{item.label}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 11, color: theme.muted }}>延时(秒)</span>
                          <input
                            type="number"
                            min={0}
                            value={item.delay}
                            onChange={e => item.onDelay(e.target.value)}
                            style={{
                              width: 52,
                              height: 26,
                              padding: '0 6px',
                              borderRadius: 6,
                              border: `1px solid ${theme.border}`,
                              background: theme.bg,
                              color: theme.text,
                              fontSize: 12,
                              textAlign: 'right',
                            }}
                          />
                        </div>
                        {renderSwitch(item.id, item.checked, item.disabled, item.onToggle)}
                      </div>
                    ))}
                  </div>
                </div>

                {/* SSE Connection */}
                <div
                  style={{
                    border: `1px solid ${theme.border}`,
                    borderRadius: 10,
                    padding: '10px 12px',
                    background: theme.surface,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>本地代理连接配置</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <select
                      value={connectionType}
                      onChange={e => setConnectionType(e.target.value as ConnectionType)}
                      style={{
                        height: 30,
                        padding: '0 8px',
                        borderRadius: 6,
                        border: `1px solid ${theme.border}`,
                        background: theme.bg,
                        color: theme.text,
                        fontSize: 12,
                      }}>
                      <option value="sse">SSE</option>
                      <option value="websocket">WebSocket</option>
                      <option value="streamable-http">Streamable HTTP</option>
                    </select>
                    <input
                      type="text"
                      value={serverUri}
                      onChange={e => setServerUri(e.target.value)}
                      placeholder="http://localhost:3006/sse"
                      style={{
                        flex: 1,
                        height: 30,
                        padding: '0 8px',
                        borderRadius: 6,
                        border: `1px solid ${theme.border}`,
                        background: theme.bg,
                        color: theme.text,
                        fontSize: 12,
                      }}
                    />
                    <button
                      type="button"
                      className="mcp-lite-btn"
                      onClick={handleSaveConnection}
                      disabled={isSavingConn}
                      style={{
                        border: 'none',
                        background: theme.accent,
                        color: isDarkMode ? '#202124' : '#ffffff',
                      }}>
                      {isSavingConn ? '连接中…' : '保存'}
                    </button>
                  </div>
                  {connFeedback && <div style={{ fontSize: 11, color: theme.muted }}>{connFeedback}</div>}
                </div>

                {/* Manual Reminder & Actions */}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="mcp-lite-btn" style={{ ...actionBtnStyle, flex: 1 }} onClick={handleRemind}>
                    {remindStatus === 'reminded'
                      ? '已插入提醒 ✓'
                      : remindStatus === 'noTools'
                        ? '无可用工具'
                        : remindStatus === 'failed'
                          ? '插入失败'
                          : '规则提醒'}
                  </button>
                  <button type="button" className="mcp-lite-btn" style={{ ...actionBtnStyle, flex: 1 }} onClick={handleInsert}>
                    {insertStatus === 'inserted' ? '已插入 ✓' : insertStatus === 'failed' ? '插入失败' : '手动直接插入'}
                  </button>
                  <button type="button" className="mcp-lite-btn" style={{ ...actionBtnStyle, flex: 1 }} onClick={handleCopy}>
                    {copyStatus === 'copied' ? '已复制 ✓' : copyStatus === 'error' ? '复制失败' : '复制协议'}
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'tools' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: theme.muted }}>
                    已启用 {enabledCount}/{availableTools.length} 个工具
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="mcp-lite-btn" style={actionBtnStyle} onClick={handleRefreshTools} disabled={isRefreshingTools}>
                      {isRefreshingTools ? '刷新中…' : '刷新'}
                    </button>
                    <button type="button" className="mcp-lite-btn" style={actionBtnStyle} onClick={enableAllTools} disabled={availableTools.length === 0}>
                      全选
                    </button>
                    <button type="button" className="mcp-lite-btn" style={actionBtnStyle} onClick={disableAllTools} disabled={availableTools.length === 0}>
                      全不选
                    </button>
                  </div>
                </div>

                {availableTools.length === 0 ? (
                  <div style={{ padding: 16, textAlign: 'center', color: theme.muted, border: `1px solid ${theme.border}`, borderRadius: 10 }}>
                    暂无工具，请确认本地 MCP Proxy (http://localhost:3006/sse) 已启动。
                  </div>
                ) : (
                  Object.entries(groupedTools).map(([groupName, groupItems]) => {
                    const groupEnabledCount = groupItems.filter(item => isToolEnabled(item.name)).length;
                    const allOn = groupEnabledCount === groupItems.length;
                    const isExpanded = expandedGroups.has(groupName);
                    return (
                      <div key={groupName} style={{ border: `1px solid ${theme.border}`, borderRadius: 10, overflow: 'hidden' }}>
                        <div
                          onClick={() => toggleGroup(groupName)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '8px 10px',
                            background: theme.surface,
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontSize: 12,
                          }}>
                          <span>{isExpanded ? '▾' : '▸'}</span>
                          <input
                            type="checkbox"
                            checked={allOn}
                            onClick={e => e.stopPropagation()}
                            onChange={() => {
                              groupItems.forEach(item => (allOn ? disableTool(item.name) : enableTool(item.name)));
                            }}
                          />
                          <span style={{ flex: 1 }}>{groupName}</span>
                          <span style={{ color: theme.muted, fontWeight: 400 }}>
                            {groupEnabledCount}/{groupItems.length}
                          </span>
                        </div>
                        {isExpanded && (
                          <div style={{ borderTop: `1px solid ${theme.border}` }}>
                            {groupItems.map(item => {
                              const checked = isToolEnabled(item.name);
                              return (
                                <label
                                  key={item.name}
                                  title={item.description}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    padding: '6px 12px',
                                    fontSize: 12,
                                    cursor: 'pointer',
                                    borderBottom: `1px solid ${theme.border}`,
                                  }}>
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => (checked ? disableTool(item.name) : enableTool(item.name))}
                                  />
                                  <span style={{ color: checked ? theme.text : theme.muted }}>{item.displayName}</span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {activeTab === 'instructions' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <pre
                  style={{
                    margin: 0,
                    padding: 10,
                    borderRadius: 8,
                    border: `1px solid ${theme.border}`,
                    background: theme.surface,
                    color: theme.text,
                    fontSize: 11,
                    fontFamily: 'monospace',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    maxHeight: 280,
                    overflowY: 'auto',
                  }}>
                  {instructions || '暂无可用工具指令（请先连接本地 MCP Proxy 并启用工具）'}
                </pre>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="mcp-lite-btn" style={{ ...actionBtnStyle, flex: 1 }} onClick={handleCopy}>
                    {copyStatus === 'copied' ? '已复制 ✓' : '复制协议'}
                  </button>
                  <button type="button" className="mcp-lite-btn" style={{ ...actionBtnStyle, flex: 1 }} onClick={handleInsert}>
                    {insertStatus === 'inserted' ? '已插入 ✓' : '直接插入'}
                  </button>
                  <button type="button" className="mcp-lite-btn" style={{ ...actionBtnStyle, flex: 1 }} onClick={handleRemind}>
                    {remindStatus === 'reminded' ? '已插入提醒 ✓' : '规则提醒'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </PopoverPortal>
    </div>
  );
};

export default MCPPopover;
