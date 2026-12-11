// Copyright (c) 2026 andrewngcanton-gif
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { test } from 'node:test';
import manifest, { buildBrowserSpecificSettings, buildHostPermissions, hasGaConfigured } from './manifest';

const envOf = (values: Record<string, string>) => (name: string) => values[name] ?? '';

test('lite manifest disables GA telemetry and restricts host permissions to Gemini only', () => {
  assert.equal(hasGaConfigured(envOf({ CEB_GA_MEASUREMENT_ID: 'G-TEST', CEB_GA_API_SECRET: 'secret' })), false);
  assert.deepEqual(buildHostPermissions(false), ['https://gemini.google.com/*']);
  assert.deepEqual(manifest.content_scripts.map(cs => cs.matches), [['https://gemini.google.com/*']]);
});

test('shipped manifest uses the package version and carries no upstream admin address', () => {
  assert.equal(manifest.version_name, `v${manifest.version}`);
  assert.ok(!JSON.stringify(manifest).includes('admin@mcpsuperassistant.ai'));
});

test('Chrome builds omit browser_specific_settings entirely', () => {
  assert.deepEqual(buildBrowserSpecificSettings(false), {});
});
