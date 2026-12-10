/**
 * Cross-window signal when Tripo Studio OAuth finishes in the callback tab.
 * Pure constants — safe for browser and Node.
 */

export const TRIPO_MCP_OAUTH_CHANNEL = 'bloodbound-tripo-mcp-oauth';
export const TRIPO_MCP_OAUTH_STORAGE_KEY = 'bb.tripoMcp.oauth';

/** @param {'connected'|'failed'} status */
export function publishTripoMcpOAuthResult(status, detail = {}) {
  const payload = {
    status,
    at: Date.now(),
    ...detail,
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TRIPO_MCP_OAUTH_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {
    // ignore quota / private mode
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(TRIPO_MCP_OAUTH_CHANNEL);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // ignore
  }
  return payload;
}
