/**
 * Which tools are enabled, given what is stored. External MCP server tools never seen before
 * start enabled, while built-in `browser_*` tools default to disabled on first sight so only
 * external MCP tools (e.g. filesystem) are active out of the box. User overrides in `stored`
 * always persist once recorded in `known`.
 */
export function resolveEnablement(stored: Set<string>, known: Set<string> | null, current: string[]) {
  const seen = known ?? new Set(current.some(n => stored.has(n)) ? [...stored, ...current] : stored);
  const enabled = new Set(stored);
  const nextKnown = new Set(seen);
  for (const name of current) {
    if (seen.has(name)) continue;
    if (!name.startsWith('browser_')) {
      enabled.add(name);
    }
    nextKnown.add(name);
  }
  return { enabled, known: nextKnown };
}
