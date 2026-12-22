/**
 * Dev server safety — secret files are not served over HTTP, and OAuth callback pages cannot run injected script.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import viteConfig from '../../vite.config.js';
import { DEV_SERVER_FS_DENY } from '../../vite-plugins/devServerFsDeny.js';
import { tripoMcpApiPlugin } from '../../vite-plugins/tripoMcpApi.js';
import { escapeHtml, jsonForInlineScript } from '../dev/oauthPages.js';
import { finishTripoMcpAuth } from '../dev/tripoMcp/tripoMcpSession.js';

vi.mock('../dev/tripoMcp/tripoMcpSession.js', async (importOriginal) => ({
  ...(await importOriginal()),
  ensureTripoMcpStaging: vi.fn(async () => {}),
  finishTripoMcpAuth: vi.fn(),
}));

const MARKER = 'FAKE-SECRET-MARKER';

const SECRET_FILES = [
  '.env',
  '.env.local',
  '.google-drive-oauth.json',
  '.google-drive-tokens.json',
  '..google-drive-tokens.json.123.456.tmp',
  '.meshy-credentials.json',
  '.editor-local/openai.json',
  '.editor-local/llm.json',
  '.tripo-mcp/tokens.json',
  '.tripo/context.json',
  'private.pem',
];

describe('dev server does not serve secret files', () => {
  let root;
  let vite;
  let server;
  let base;

  beforeAll(async () => {
    root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'bb-dev-deny-')));
    for (const rel of [...SECRET_FILES, 'ordinary.json']) {
      await fs.mkdir(path.dirname(path.join(root, rel)), { recursive: true });
      await fs.writeFile(path.join(root, rel), JSON.stringify({ value: MARKER }));
    }
    vite = await createServer({
      configFile: false,
      root,
      logLevel: 'silent',
      optimizeDeps: { noDiscovery: true, include: [] },
      server: { middlewareMode: true, hmr: false, watch: null, fs: { deny: DEV_SERVER_FS_DENY } },
    });
    server = http.createServer(vite.middlewares);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  }, 30_000);

  afterAll(async () => {
    await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
    await vite?.close();
    if (root) await fs.rm(root, { recursive: true, force: true, maxRetries: 5 });
  });

  async function bodyOf(urlPath) {
    const res = await fetch(`${base}${urlPath}`);
    return res.text();
  }

  it('serves an ordinary file, so the refusals below mean something', async () => {
    expect(await bodyOf('/ordinary.json')).toContain(MARKER);
  });

  it.each(SECRET_FILES)('refuses %s by direct, query, /@fs and upper-case URLs', async (rel) => {
    const absolute = `${root.replace(/\\/g, '/')}/${rel}`.replace(/^\//, '');
    const urls = [
      `/${rel}`,
      `/${rel}?raw`,
      `/${rel}?url`,
      `/${rel}?import&raw`,
      `/@fs/${absolute}`,
    ];
    if (process.platform === 'win32') urls.push(`/${rel.toUpperCase()}`);
    for (const url of urls) {
      expect(await bodyOf(url), url).not.toContain(MARKER);
    }
  });

  it('is the deny list the project dev server actually uses', () => {
    expect(viteConfig.server.fs.deny).toBe(DEV_SERVER_FS_DENY);
  });
});

describe('Tripo Studio OAuth callback page', () => {
  const HOSTILE = '</script><img src=x onerror=alert(1)>';
  let handler;

  beforeAll(async () => {
    await tripoMcpApiPlugin().configureServer({
      middlewares: { use: (_route, fn) => { handler = fn; } },
    });
  });

  async function callback(query) {
    const headers = {};
    let body = '';
    const res = {
      statusCode: 0,
      setHeader: (name, value) => { headers[name.toLowerCase()] = value; },
      end: (chunk) => { body = String(chunk ?? ''); },
    };
    await handler({
      method: 'GET',
      url: `/?action=oauth-callback&${query}`,
      headers: { host: 'localhost:5173', 'sec-fetch-site': 'cross-site' },
    }, res);
    return { status: res.statusCode, headers, body };
  }

  it('shows a hostile error value as text and only allows its own script', async () => {
    const page = await callback(`error=${encodeURIComponent(HOSTILE)}`);
    expect(page.status).toBe(400);
    expect(page.body).not.toContain('<img');
    expect(page.body).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(page.headers['content-security-policy']).toContain("default-src 'none'");
    expect(page.headers['content-security-policy']).not.toContain('unsafe-inline');
  });

  it('keeps a failed code exchange message from closing the script', async () => {
    finishTripoMcpAuth.mockRejectedValueOnce(new Error(HOSTILE));
    const page = await callback('code=abc');
    expect(page.status).toBe(500);
    expect(page.body).not.toContain('<img');
    expect(page.body.match(/<\/script>/g)).toHaveLength(1);
    const nonce = page.body.match(/<script nonce="([^"]+)">/)[1];
    expect(page.headers['content-security-policy']).toContain(`script-src 'nonce-${nonce}'`);
  });

  it('still reports a successful sign-in to the editor', async () => {
    finishTripoMcpAuth.mockResolvedValueOnce({ connected: true });
    const page = await callback('code=abc');
    expect(page.status).toBe(200);
    expect(page.body).toContain("localStorage.setItem('bb.tripoMcp.oauth'");
    expect(page.body).toContain('"status":"connected"');
  });
});

describe('OAuth page escaping', () => {
  it('escapes markup characters', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`))
      .toBe('&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });

  it('round-trips inline script JSON without a closing tag', () => {
    const value = { message: '</script><!--\u2028' };
    const json = jsonForInlineScript(value);
    expect(json).not.toMatch(/[<>\u2028]/);
    expect(JSON.parse(json)).toEqual(value);
  });
});
