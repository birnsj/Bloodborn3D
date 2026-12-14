/**
 * Client for the development-only asset dependency API (/api/asset-references).
 * The graph is rebuilt from disk on every call: nothing is cached here, so a save, rename, duplicate
 * or project switch is always reflected the next time it is asked for.
 */
export async function fetchAssetReferenceGraph() {
  const res = await fetch('/api/asset-references', { cache: 'no-store' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body?.graph) {
    throw new Error(body?.error || `Could not load asset references: ${res.status}`);
  }
  return body.graph;
}
