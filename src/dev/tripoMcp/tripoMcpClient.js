/**
 * Tripo Studio MCP client — Streamable HTTP + OAuth via @modelcontextprotocol/sdk.
 * Node-only (src/dev).
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import { TRIPO_MCP_SERVER_URL } from '../../providers/tripoMcp/tripoMcpModels.js';

export { UnauthorizedError };

export function createTripoMcpSdkClient() {
  return new Client(
    { name: 'bloodbound3d-tripo-studio-mcp', version: '0.1.0' },
    { capabilities: {} },
  );
}

export function createTripoMcpTransport(authProvider, serverUrl = TRIPO_MCP_SERVER_URL) {
  return new StreamableHTTPClientTransport(new URL(serverUrl), {
    authProvider,
  });
}

/**
 * Parse MCP CallToolResult into a plain object when possible.
 * @param {import('@modelcontextprotocol/sdk/types.js').CallToolResult} result
 */
export function parseMcpToolResult(result) {
  if (!result) return { ok: false, error: 'Empty MCP tool result' };
  if (result.isError) {
    const text = (result.content || [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('\n');
    return { ok: false, error: text || 'MCP tool returned an error', raw: result };
  }
  const texts = (result.content || [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text);
  const joined = texts.join('\n').trim();
  if (!joined) return { ok: true, data: null, raw: result };
  try {
    return { ok: true, data: JSON.parse(joined), raw: result };
  } catch {
    return { ok: true, data: { text: joined }, raw: result };
  }
}

export async function listTripoMcpToolNames(client) {
  const listed = await client.listTools();
  return (listed.tools || []).map((t) => t.name);
}

export async function callTripoMcpTool(client, name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  return parseMcpToolResult(result);
}
