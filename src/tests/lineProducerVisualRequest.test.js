import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { llmApiPlugin } from '../../vite-plugins/llmApi.js';
import { writeLlmPrefs } from '../dev/llm/llmPrefs.js';
import { writeOpenAiKeyDoc } from '../dev/openai/openaiSession.js';
import { clearLlmChatSessionState } from '../dev/llm/chatSession.js';
import { requestLineProducerVisualSuggestions } from '../editor/lineProducer/lineProducerVisualActions.js';
import { defaultLineProducerRules } from '../assets/lineProducerRules.js';

const IMAGE = 'data:image/jpeg;base64,cHJldmlldy1ieXRlcw==';

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function closeServer(server) {
  return new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(() => resolve());
  });
}

function mountLlmApi(options) {
  let handler = null;
  llmApiPlugin(options).configureServer({
    middlewares: {
      use(_path, fn) { handler = fn; },
    },
  });
  return http.createServer((req, res) => {
    void handler(req, res);
  });
}

describe('Line Producer visual request path', () => {
  /** @type {http.Server[]} */
  const servers = [];
  let root = '';
  const originalFetch = globalThis.fetch;

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    clearLlmChatSessionState();
    while (servers.length) await closeServer(servers.pop());
    if (root) await fs.rm(root, { recursive: true, force: true });
    root = '';
  });

  async function runPath(provider) {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-lp-visual-'));
    const captured = [];
    const providerServer = http.createServer((req, res) => {
      if (req.url === '/api/show' || req.url === '/api/tags') {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(req.url === '/api/show'
          ? { capabilities: ['vision'] }
          : { models: [{ name: 'llava' }] }));
        return;
      }
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        captured.push({ url: req.url, body: JSON.parse(body || '{}') });
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ suggestions: [{ id: 'a1', name: 'Stone Wall', folder: 'Project Content/Textures' }] }) } }],
        }));
      });
    });
    servers.push(providerServer);
    const providerPort = await listen(providerServer);

    if (provider === 'ollama') {
      await writeLlmPrefs(root, {
        provider: 'ollama',
        model: 'llava',
        baseUrls: { ollama: `http://127.0.0.1:${providerPort}/v1` },
      });
    } else {
      await writeLlmPrefs(root, { provider: 'openai', model: 'gpt-4o-mini' });
      await writeOpenAiKeyDoc(root, 'sk-test-key-abcdefgh');
    }

    const api = mountLlmApi({
      projectRoot: root,
      fetchImpl: async (url, init) => {
        const href = String(url);
        if (provider === 'openai' && href.includes('api.openai.com')) {
          return originalFetch(`http://127.0.0.1:${providerPort}/v1/chat/completions`, init);
        }
        return originalFetch(url, init);
      },
    });
    servers.push(api);
    const apiPort = await listen(api);

    globalThis.fetch = (url, init) => {
      const href = String(url);
      if (href.startsWith('/api/llm')) return originalFetch(`http://127.0.0.1:${apiPort}${href}`, init);
      return originalFetch(url, init);
    };

    const texture = {
      id: 'tex_abc123456789',
      kind: 'texture',
      name: 'output_003',
      folder: 'Project Content/Textures',
      path: 'Project Content/Textures/tex_abc123456789.png',
      originalName: '',
      tags: [],
      provider: '',
      prompt: '',
      needsReview: true,
      asset: {
        id: 'tex_abc123456789',
        kind: 'texture',
        name: 'output_003',
        folder: 'Project Content/Textures',
        path: 'Project Content/Textures/tex_abc123456789.png',
        meta: {},
      },
      meta: {},
    };

    const result = await requestLineProducerVisualSuggestions({
      rows: [texture],
      rules: defaultLineProducerRules(),
      proposals: {},
      registryAssets: [],
      scope: 'all',
      loadPreview: async () => ({ dataUrl: IMAGE, mime: 'image/jpeg', width: 8, height: 4 }),
    });
    return { result, captured };
  }

  it('sends the preview image through the local API to Ollama', async () => {
    const { result, captured } = await runPath('ollama');
    expect(result.errors).toEqual([]);
    expect(result.generated.tex_abc123456789.proposedName).toBe('T_Stone Wall');
    expect(captured).toHaveLength(1);
    const user = captured[0].body.messages.find((message) => message.role === 'user');
    expect(Array.isArray(user.content)).toBe(true);
    expect(user.content.some((part) => part.type === 'image_url' && part.image_url.url === IMAGE)).toBe(true);
  });

  it('sends the preview image through the local API to OpenAI', async () => {
    const { result, captured } = await runPath('openai');
    expect(result.errors).toEqual([]);
    expect(result.generated.tex_abc123456789.proposedName).toBe('T_Stone Wall');
    expect(captured).toHaveLength(1);
    const user = captured[0].body.messages.find((message) => message.role === 'user');
    expect(Array.isArray(user.content)).toBe(true);
    expect(user.content.some((part) => part.type === 'image_url' && part.image_url.url === IMAGE)).toBe(true);
  });

  it('aborts the provider request when the browser cancels', async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-lp-visual-'));
    let providerAborted = false;
    const providerServer = http.createServer((req, res) => {
      if (req.url === '/api/show' || req.url === '/api/tags') {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ capabilities: ['vision'] }));
        return;
      }
      req.on('data', () => {});
      req.on('end', () => {
        req.on('close', () => { providerAborted = true; });
      });
    });
    servers.push(providerServer);
    const providerPort = await listen(providerServer);
    await writeLlmPrefs(root, {
      provider: 'ollama',
      model: 'llava',
      baseUrls: { ollama: `http://127.0.0.1:${providerPort}/v1` },
    });
    const api = mountLlmApi({ projectRoot: root });
    servers.push(api);
    const apiPort = await listen(api);

    const estimate = await originalFetch(`http://127.0.0.1:${apiPort}/api/llm?action=estimate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Host: '127.0.0.1' },
      body: JSON.stringify({
        provider: 'ollama',
        model: 'llava',
        messages: [{ role: 'user', content: 'identify' }],
        imageCount: 1,
      }),
    }).then((res) => res.json());

    const controller = new AbortController();
    const pending = originalFetch(`http://127.0.0.1:${apiPort}/api/llm?action=chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ estimateId: estimate.estimateId, confirmSpend: true, images: [{ dataUrl: IMAGE }] }),
      signal: controller.signal,
    }).catch((err) => err);
    await new Promise((resolve) => setTimeout(resolve, 150));
    controller.abort();
    await pending;
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(providerAborted).toBe(true);
  });
});
