/**
 * Paid OpenAI image routes behind the real dev-API middleware: localhost-only, an estimate
 * never needs the key, and nothing is sent upstream without an explicit approved estimate.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startDevApi } from './helpers/devApiHarness.js';

const readOpenAiKeyDoc = vi.fn(async () => { throw new Error('key must not be read'); });

vi.mock('../dev/openai/openaiSession.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, readOpenAiKeyDoc: (...a) => readOpenAiKeyDoc(...a) };
});

const { openaiApiPlugin } = await import('../../vite-plugins/openaiApi.js');
const { clearOpenAiImageState } = await import('../dev/openai/openaiImage.js');
const { estimateOpenAiImage, generateOpenAiImage } = await import('../io/openaiClient.js');

let api;
let upstream;

beforeAll(async () => {
  api = await startDevApi(openaiApiPlugin());
});
afterAll(async () => {
  await api.close();
});
beforeEach(() => {
  clearOpenAiImageState();
  readOpenAiKeyDoc.mockClear();
  readOpenAiKeyDoc.mockImplementation(async () => { throw new Error('key must not be read'); });
});

const post = (action, body, headers) => api.request(`/api/openai?action=${action}`, { method: 'POST', body, headers });

describe('OpenAI image routes: localhost + spend gate', () => {
  it('rejects cross-origin and cross-site requests before doing anything', async () => {
    const origin = await post('image-estimate', { prompt: 'sky', size: '2048x1024' }, { Origin: 'https://evil.example' });
    expect(origin.status).toBe(403);
    expect(origin.json.code).toBe('LOCALHOST_ONLY');
    const site = await post('image-estimate', { prompt: 'sky', size: '2048x1024' }, { 'Sec-Fetch-Site': 'cross-site' });
    expect(site.status).toBe(403);
    expect(readOpenAiKeyDoc).not.toHaveBeenCalled();
  });

  it('estimating returns a cost and an id without ever reading the API key', async () => {
    const res = await post('image-estimate', { prompt: 'sky', size: '2048x1024' });
    expect(res.status).toBe(200);
    expect(typeof res.json.estimateId).toBe('string');
    expect(res.json.estimatedUsd).toBeGreaterThan(0);
    expect(readOpenAiKeyDoc).not.toHaveBeenCalled();
  });

  it('validates the estimate request (empty prompt, bad size, bad JSON)', async () => {
    expect((await post('image-estimate', { prompt: '  ', size: '2048x1024' })).json.code).toBe('EMPTY_PROMPT');
    expect((await post('image-estimate', { prompt: 'sky', size: '10x10' })).json.code).toBe('BAD_SIZE');
    const bad = await api.request('/api/openai?action=image-estimate', { method: 'POST', rawBody: '{nope' });
    expect(bad.status).toBe(400);
    expect(bad.json.code).toBe('INVALID_JSON');
  });

  it('generate without confirmSpend is refused (400) before the key or network is touched', async () => {
    const est = (await post('image-estimate', { prompt: 'sky', size: '2048x1024' })).json;
    upstream = vi.spyOn(globalThis, 'fetch');
    const res = await post('image-generate', { estimateId: est.estimateId });
    expect(res.status).toBe(400);
    expect(res.json.code).toBe('APPROVAL_REQUIRED');
    // (The spy also sees this test's own request to the local server.)
    expect(upstream.mock.calls.some((c) => String(c[0]).includes('api.openai.com'))).toBe(false);
    expect(readOpenAiKeyDoc).not.toHaveBeenCalled();
    upstream.mockRestore();
  });

  it('generate with an unknown estimate is a 409 and never reads the key', async () => {
    const res = await post('image-generate', { estimateId: 'does-not-exist', confirmSpend: true });
    expect(res.status).toBe(409);
    expect(res.json.code).toBe('ESTIMATE_NOT_FOUND');
    expect(readOpenAiKeyDoc).not.toHaveBeenCalled();
  });

  it('with an approved estimate but no saved key it reports NO_API_KEY and sends nothing upstream', async () => {
    readOpenAiKeyDoc.mockResolvedValue({ apiKey: '' });
    const est = (await post('image-estimate', { prompt: 'sky', size: '2048x1024' })).json;
    upstream = vi.spyOn(globalThis, 'fetch');
    const res = await post('image-generate', { estimateId: est.estimateId, confirmSpend: true });
    expect(res.status).toBe(400);
    expect(res.json.code).toBe('NO_API_KEY');
    // Only this test's own request to the local server happened; no call to api.openai.com.
    const hosts = upstream.mock.calls.map((c) => String(c[0]));
    expect(hosts.some((u) => u.includes('api.openai.com'))).toBe(false);
    upstream.mockRestore();
  });
});

describe('OpenAI client helpers: what the browser sends', () => {
  const captured = [];
  beforeEach(() => {
    captured.length = 0;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      captured.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
      return new Response(JSON.stringify({ ok: true, estimateId: 'e1' }), { status: 200 });
    }));
  });

  it('estimate never carries confirmSpend; generate always does, with the estimate id', async () => {
    await estimateOpenAiImage({ prompt: 'sky', size: '2048x1024' });
    await generateOpenAiImage({ estimateId: 'e1' });
    expect(captured[0].url).toContain('action=image-estimate');
    expect(captured[0].body).toEqual({ prompt: 'sky', size: '2048x1024' });
    expect(captured[1].url).toContain('action=image-generate');
    expect(captured[1].body).toEqual({ estimateId: 'e1', confirmSpend: true });
    vi.unstubAllGlobals();
  });
});
