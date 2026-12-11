// Run: pnpm dlx tsx --test pages/content/src/stores/toolEnablement.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveEnablement } from './toolEnablement';

const s = (...n: string[]) => new Set(n);
const sorted = (x: Set<string>) => [...x].sort();

test('fresh install: external tools on, built-in browser_* tools disabled by default', () => {
  const r = resolveEnablement(s(), null, ['a.x', 'a.y', 'browser_list_tabs', 'browser_read_tab']);
  assert.deepEqual(sorted(r.enabled), ['a.x', 'a.y']);
});

test('upgrade with stale names from another server: current external tools on, stale kept', () => {
  const r = resolveEnablement(s('old.1', 'old.2'), null, ['b.x', 'b.y', 'browser_wait']);
  assert.deepEqual(sorted(r.enabled), ['b.x', 'b.y', 'old.1', 'old.2']);
});

test('upgrade with real choices: a disabled current tool stays off', () => {
  const r = resolveEnablement(s('a.x'), null, ['a.x', 'a.y']);
  assert.deepEqual(sorted(r.enabled), ['a.x']);
});

test('disconnected server keeps its choices; new external tools start on while new browser_* stay off', () => {
  const r = resolveEnablement(s('browser_a', 'mcp.x'), s('browser_a', 'mcp.x', 'mcp.y'), ['browser_a', 'browser_b', 'mcp.z']);
  assert.deepEqual(sorted(r.enabled), ['browser_a', 'mcp.x', 'mcp.z']);
  const back = resolveEnablement(r.enabled, r.known, ['browser_a', 'browser_b', 'mcp.x', 'mcp.y', 'mcp.z']);
  assert.deepEqual(sorted(back.enabled), ['browser_a', 'mcp.x', 'mcp.z']); // mcp.y and browser_b stay off
});

test('disable all survives a reload', () => {
  const r = resolveEnablement(s(), s('a.x', 'a.y'), ['a.x', 'a.y']);
  assert.deepEqual(sorted(r.enabled), []);
});
