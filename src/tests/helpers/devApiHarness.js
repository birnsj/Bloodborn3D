/**
 * Runs a vite dev-API plugin (the `configureServer` middleware kind) behind a real loopback
 * HTTP server, so route tests exercise the same request path as `npm run dev`: Host / Origin
 * checks, body reading and JSON error mapping, without Vite.
 *
 * Usage:
 *   const api = await startDevApi(openaiApiPlugin());
 *   const res = await api.request('/api/openai?action=image-estimate', { method: 'POST', body: {...} });
 *   await api.close();
 */
import http from 'node:http';

export async function startDevApi(plugin) {
  const handlers = [];
  plugin.configureServer({
    middlewares: { use: (p, fn) => handlers.push({ p, fn }) },
    config: { root: process.cwd() },
    watcher: { on() {}, add() {} },
    ws: { send() {}, on() {} },
    httpServer: null,
  });
  const server = http.createServer((req, res) => {
    const match = handlers.find((h) => req.url === h.p || req.url.startsWith(`${h.p}?`) || req.url.startsWith(`${h.p}/`));
    if (!match) {
      res.statusCode = 404;
      res.end('no route');
      return;
    }
    // Connect strips the mount path before calling the middleware.
    req.url = req.url.slice(match.p.length) || '/';
    Promise.resolve(match.fn(req, res, () => { res.statusCode = 404; res.end('next'); })).catch((err) => {
      res.statusCode = 500;
      res.end(String(err?.message || err));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  /**
   * @param {string} urlPath path including query, e.g. `/api/openai?action=status`
   * @param {{ method?: string, body?: unknown, rawBody?: string, headers?: Record<string,string> }} [opts]
   */
  async function request(urlPath, { method = 'GET', body, rawBody, headers = {} } = {}) {
    const payload = rawBody ?? (body === undefined ? undefined : JSON.stringify(body));
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method,
      headers: { ...(payload !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: payload,
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
    return { status: res.status, json, text };
  }

  return {
    port,
    request,
    close: () => new Promise((resolve) => { server.close(() => resolve()); server.closeAllConnections?.(); }),
  };
}
