import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = dirname(fileURLToPath(import.meta.url));
const packageJson = JSON.parse(readFileSync(join(moduleDir, 'package.json'), 'utf8'));

/** Build-time env var, falling back to the repository .env for bare `tsc` / test invocations. */
function readEnv(name: string): string {
  if (process.env[name] !== undefined) return process.env[name] ?? '';
  try {
    const envText = readFileSync(join(moduleDir, '..', '.env'), 'utf8');
    for (const line of envText.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
      if (match && match[1] === name) return match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch {
    // No .env in a bare checkout; treat as unset.
  }
  return '';
}

const isFirefoxBuild = readEnv('CLI_CEB_FIREFOX') === 'true';

export function hasGaConfigured(_env: (name: string) => string): boolean {
  return false;
}

export function buildHostPermissions(_hasGa: boolean): string[] {
  return ['https://gemini.google.com/*'];
}

export function buildBrowserSpecificSettings(isFirefox: boolean) {
  if (!isFirefox) return {};
  return {
    browser_specific_settings: {
      gecko: {
        id: 'mcp-superassistant-g@andrewngcanton-gif.github.io',
        data_collection_permissions: { required: ['none'], optional: ['technicalAndInteraction'] },
      },
    },
  };
}

const manifest = {
  manifest_version: 3,
  default_locale: 'en',
  name: 'MCP SuperAssistant Lite',
  ...buildBrowserSpecificSettings(isFirefoxBuild),
  version: packageJson.version,
  version_name: `v${packageJson.version}`,
  description: 'Minimal Gemini-only MCP SuperAssistant extension preconfigured for local SSE bridge',
  host_permissions: buildHostPermissions(false),
  permissions: ['storage', 'clipboardWrite', 'tabs'],
  options_page: 'options/index.html',
  background: {
    service_worker: 'background.js',
    type: 'module',
  },
  icons: {
    128: 'icon-128.png',
    34: 'icon-34.png',
    16: 'icon-16.png',
  },
  content_scripts: [
    {
      matches: ['https://gemini.google.com/*'],
      js: ['content/index.iife.js'],
      run_at: 'document_idle',
    },
  ],
  web_accessible_resources: [
    {
      resources: ['*.js', '*.css', 'content/*.css', '*.svg', 'icon-128.png', 'icon-34.png', 'icon-16.png'],
      matches: ['https://gemini.google.com/*'],
    },
  ],
} satisfies chrome.runtime.ManifestV3;

export default manifest;
