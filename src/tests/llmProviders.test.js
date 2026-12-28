import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  LLM_PROVIDERS,
  LLM_PROVIDER_META,
  isLocalLlmProvider,
  normalizeLlmBaseUrl,
  llmProviderSupportsVision,
  normalizeLlmProviderId,
  openaiModelSupportsVision,
} from '../providers/llm/llmProviders.js';
import { recommendModelTier, recommendedModelsFor } from '../providers/llm/recommendedModels.js';
import { normalizeLlmPrefs, readLlmPrefs, writeLlmPrefs } from '../dev/llm/llmPrefs.js';
import {
  normalizeModelList,
  normalizeOllamaTags,
  probeProvider,
} from '../dev/llm/llmProbe.js';
import {
  approveAndChat,
  clearLlmChatSessionState,
  createChatEstimate,
} from '../dev/llm/chatSession.js';
import { writeOpenAiKeyDoc } from '../dev/openai/openaiSession.js';

describe('llm providers', () => {
  it('normalizes provider ids and base urls', () => {
    expect(normalizeLlmProviderId('OLLAMA')).toBe(LLM_PROVIDERS.ollama);
    expect(normalizeLlmProviderId('lmstudio')).toBe(LLM_PROVIDERS.ollama);
    expect(normalizeLlmProviderId('nope')).toBe(LLM_PROVIDERS.openai);
    expect(isLocalLlmProvider('ollama')).toBe(true);
    expect(isLocalLlmProvider('openai')).toBe(false);
    expect(llmProviderSupportsVision('openai')).toBe(true);
    expect(llmProviderSupportsVision('ollama')).toBe(true);
    expect(openaiModelSupportsVision('gpt-4o-mini')).toBe(true);
    expect(openaiModelSupportsVision('gpt-4o-2024-08-06')).toBe(true);
    expect(openaiModelSupportsVision('gpt-3.5-turbo')).toBe(false);
    expect(openaiModelSupportsVision('llama3.2:3b')).toBe(false);
    for (const id of ['o1-mini', 'o1-preview', 'o3-mini', 'gpt-4-turbo-preview', 'gpt-4o-audio-preview', 'gpt-4o-mini-transcribe', 'gpt-4o-realtime-preview']) {
      expect(openaiModelSupportsVision(id), id).toBe(false);
    }
    expect(LLM_PROVIDER_META.ollama.vision).toBe(true);
    expect(LLM_PROVIDER_META.lmstudio).toBeUndefined();
    expect(normalizeLlmBaseUrl('', 'ollama')).toBe('http://127.0.0.1:11434/v1');
    expect(normalizeLlmBaseUrl('http://localhost:11434/v1/', 'ollama')).toBe(
      'http://localhost:11434/v1',
    );
    expect(LLM_PROVIDER_META.ollama.downloadUrl).toBe(
      'https://ollama.com/download/OllamaSetup.exe',
    );
  });

  it('recommends model tiers', () => {
    expect(recommendModelTier({ totalMemGb: 8, vramGb: 6 })).toBe('small');
    expect(recommendModelTier({ totalMemGb: 32, vramGb: 12 })).toBe('medium');
    expect(recommendModelTier({ totalMemGb: 64, vramGb: 24 })).toBe('large');
    expect(recommendedModelsFor('ollama', 'small').length).toBeGreaterThan(0);
    expect(recommendedModelsFor('ollama', 'medium')[0].id).toBeTruthy();
  });

  it('normalizes model list payloads', () => {
    expect(normalizeModelList({ data: [{ id: 'a' }, { id: 'a' }, { name: 'b' }] }))
      .toEqual([{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }]);
    expect(normalizeOllamaTags({ models: [{ name: 'llama3.2:3b' }] }))
      .toEqual([{ id: 'llama3.2:3b', label: 'llama3.2:3b' }]);
  });
});

describe('llm prefs', () => {
  /** @type {string} */
  let root;

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-llm-'));
  });

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  it('reads defaults and writes prefs', async () => {
    expect(normalizeLlmPrefs(null).provider).toBe('openai');
    const empty = await readLlmPrefs(root);
    expect(empty.schemaVersion).toBe(1);
    const saved = await writeLlmPrefs(root, {
      provider: 'ollama',
      model: 'llama3.2:3b',
      baseUrls: { ollama: 'http://127.0.0.1:11434/v1/' },
    });
    expect(saved.provider).toBe('ollama');
    expect(saved.model).toBe('llama3.2:3b');
    expect(saved.baseUrls.ollama).toBe('http://127.0.0.1:11434/v1');
    expect((await readLlmPrefs(root)).model).toBe('llama3.2:3b');
    const migrated = normalizeLlmPrefs({ provider: 'lmstudio', model: 'qwen2.5:3b' });
    expect(migrated.provider).toBe('ollama');
    expect(migrated.model).toBe('qwen2.5:3b');
  });
});

describe('llm probe', () => {
  it('reports offline when fetch fails', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    });
    const result = await probeProvider({
      provider: 'ollama',
      fetchImpl,
      timeoutMs: 100,
    });
    expect(result.online).toBe(false);
    expect(result.message).toMatch(/ECONNREFUSED/);
  });

  it('lists models from OpenAI-compatible /models', async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (String(url).includes('/api/tags')) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      return {
        ok: true,
        json: async () => ({ data: [{ id: 'local-model' }] }),
      };
    });
    const result = await probeProvider({
      provider: 'ollama',
      fetchImpl,
      timeoutMs: 500,
    });
    expect(result.online).toBe(true);
    expect(result.models).toEqual([{ id: 'local-model', label: 'local-model' }]);
  });
});

describe('llm chat session', () => {
  /** @type {string} */
  let root;

  beforeEach(async () => {
    clearLlmChatSessionState();
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-llm-chat-'));
  });

  afterEach(async () => {
    clearLlmChatSessionState();
    await fs.rm(root, { recursive: true, force: true });
  });

  it('local estimate is $0 and requires confirmSpend', async () => {
    const estimate = createChatEstimate({
      provider: 'ollama',
      model: 'llama3.2:3b',
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect(estimate.local).toBe(true);
    expect(estimate.estimatedUsd).toBe(0);
    expect(estimate.estimatedUsdLabel).toMatch(/Local/);

    await expect(approveAndChat({
      projectRoot: root,
      estimateId: estimate.estimateId,
      confirmSpend: false,
    })).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' });
  });

  it('ollama chat with mocked fetch', async () => {
    await writeLlmPrefs(root, { provider: 'ollama', model: 'llama3.2:3b' });
    const estimate = createChatEstimate({
      provider: 'ollama',
      model: 'llama3.2:3b',
      messages: [{ role: 'user', content: 'ping' }],
    });
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'pong' } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }),
    }));
    const result = await approveAndChat({
      projectRoot: root,
      estimateId: estimate.estimateId,
      confirmSpend: true,
      fetchImpl,
    });
    expect(result.reply).toBe('pong');
    expect(result.local).toBe(true);
    expect(fetchImpl).toHaveBeenCalled();
    const url = fetchImpl.mock.calls[0][0];
    expect(String(url)).toMatch(/11434.*chat\/completions/);
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body.messages[0].role).toBe('system');
    expect(body.messages[0].content).toMatch(/BloodBound3D/);
  });

  it('attaches the image when the request also carries a system prompt', async () => {
    await writeLlmPrefs(root, { provider: 'ollama', model: 'llava' });
    const dataUrl = 'data:image/jpeg;base64,cHJldmlldw==';
    for (const provider of ['ollama', 'openai']) {
      if (provider === 'openai') await writeOpenAiKeyDoc(root, 'sk-test-key-abcdefgh');
      const estimate = createChatEstimate({
        provider,
        model: provider === 'openai' ? 'gpt-4o-mini' : 'llava',
        messages: [
          { role: 'system', content: 'Identify the asset.' },
          { role: 'user', content: '{"id":"a1"}' },
        ],
        imageCount: 1,
        systemPrompt: 'Identify the asset.',
      });
      let sent = null;
      await approveAndChat({
        projectRoot: root,
        estimateId: estimate.estimateId,
        confirmSpend: true,
        images: [{ mime: 'image/jpeg', dataUrl }],
        fetchImpl: vi.fn(async (url, init) => {
          if (String(url).endsWith('/api/show')) {
            return { ok: true, json: async () => ({ capabilities: ['vision'] }) };
          }
          sent = JSON.parse(init.body);
          return { ok: true, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) };
        }),
      });
      const user = sent.messages.find((m) => m.role === 'user');
      expect(Array.isArray(user.content), provider).toBe(true);
      expect(user.content.some((part) => part.image_url?.url === dataUrl), provider).toBe(true);
    }
  });

  it('ollama chat attaches vision images', async () => {
    await writeLlmPrefs(root, { provider: 'ollama', model: 'llava' });
    const estimate = createChatEstimate({
      provider: 'ollama',
      model: 'llava',
      messages: [{ role: 'user', content: 'describe this' }],
      imageCount: 1,
    });
    expect(estimate.imageCount).toBe(1);
    expect(estimate.local).toBe(true);
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'a stone wall' } }],
      }),
    }));
    const dataUrl = 'data:image/png;base64,aaa';
    await approveAndChat({
      projectRoot: root,
      estimateId: estimate.estimateId,
      confirmSpend: true,
      images: [{ mime: 'image/png', dataUrl }],
      fetchImpl,
    });
    const chatCall = fetchImpl.mock.calls.find(([url]) => String(url).endsWith('/chat/completions'));
    const body = JSON.parse(chatCall[1].body);
    const user = body.messages.find((m) => m.role === 'user');
    expect(Array.isArray(user.content)).toBe(true);
    expect(user.content.some((part) => part.type === 'image_url' && part.image_url?.url === dataUrl)).toBe(true);
  });

  it('refuses images for an Ollama model whose card has no vision', async () => {
    await writeLlmPrefs(root, { provider: 'ollama', model: 'llama3.2:3b' });
    const estimate = createChatEstimate({
      provider: 'ollama',
      model: 'llama3.2:3b',
      messages: [{ role: 'user', content: 'describe this' }],
      imageCount: 1,
    });
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ capabilities: ['completion'] }),
    }));
    await expect(approveAndChat({
      projectRoot: root,
      estimateId: estimate.estimateId,
      confirmSpend: true,
      images: [{ mime: 'image/png', dataUrl: 'data:image/png;base64,aaa' }],
      fetchImpl,
    })).rejects.toMatchObject({ code: 'VISION_NEEDS_MODEL' });
    expect(fetchImpl.mock.calls.map(([url]) => String(url))).toEqual([
      expect.stringMatching(/\/api\/show$/),
    ]);
  });

  it('keeps domain system messages and does not inject Ask system', async () => {
    await writeLlmPrefs(root, { provider: 'ollama', model: 'llama3.2:3b' });
    const estimate = createChatEstimate({
      provider: 'ollama',
      model: 'llama3.2:3b',
      messages: [
        { role: 'system', content: 'You are a BloodBound particle effect authoring assistant.' },
        { role: 'user', content: 'Create smoke. Respond with JSON only.' },
      ],
    });
    const fetchImpl = vi.fn(async (_url, init) => {
      const body = JSON.parse(init.body);
      expect(body.messages.filter((m) => m.role === 'system')).toHaveLength(1);
      expect(body.messages[0].content).toMatch(/particle effect authoring/);
      expect(body.messages[0].content).not.toMatch(/editorContext snapshot/);
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '{"type":"particleSystem","emitters":[]}' } }],
        }),
      };
    });
    const result = await approveAndChat({
      projectRoot: root,
      estimateId: estimate.estimateId,
      confirmSpend: true,
      fetchImpl,
    });
    expect(result.reply).toMatch(/particleSystem/);
  });

  it('openai path still needs key', async () => {
    const estimate = createChatEstimate({
      provider: 'openai',
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect(estimate.local).toBe(false);
    expect(estimate.estimatedUsd).toBeGreaterThan(0);
    await expect(approveAndChat({
      projectRoot: root,
      estimateId: estimate.estimateId,
      confirmSpend: true,
      fetchImpl: vi.fn(),
    })).rejects.toMatchObject({ code: 'NO_API_KEY' });

    await writeOpenAiKeyDoc(root, 'sk-test-key-abcdefgh');
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'cloud ok' } }],
      }),
    }));
    const again = createChatEstimate({
      provider: 'openai',
      messages: [{ role: 'user', content: 'hi' }],
    });
    const result = await approveAndChat({
      projectRoot: root,
      estimateId: again.estimateId,
      confirmSpend: true,
      fetchImpl,
    });
    expect(result.reply).toBe('cloud ok');
    expect(String(fetchImpl.mock.calls[0][0])).toMatch(/api\.openai\.com/);
  });
});
