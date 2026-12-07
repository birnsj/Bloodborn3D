import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  OPENAI_ASK_MODEL,
  costUsdFromUsage,
  estimateAskCostUsd,
  estimateAskTokens,
  fingerprintAskRequest,
  formatAskCostUsd,
  maskOpenAiKey,
  normalizeAskMessages,
} from '../providers/openai/openaiModels.js';
import {
  approveAndChatOpenAi,
  clearOpenAiSessionState,
  createAskEstimate,
  getOpenAiStatus,
  writeOpenAiKeyDoc,
} from '../dev/openai/openaiSession.js';

describe('openai ask models', () => {
  it('normalizes messages and masks keys', () => {
    expect(normalizeAskMessages([
      { role: 'user', content: 'Hello' },
      { role: 'nope', content: 'x' },
      null,
      { role: 'assistant', content: 'Hi' },
    ])).toEqual([
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi' },
    ]);
    expect(maskOpenAiKey('sk-abcdefghijklmnop')).toBe('…mnop');
    expect(maskOpenAiKey('')).toBeNull();
  });

  it('estimates tokens and cost', () => {
    const tokens = estimateAskTokens([{ role: 'user', content: 'a'.repeat(400) }], 2);
    expect(tokens.imageCount).toBe(2);
    expect(tokens.inputTokens).toBeGreaterThan(100);
    const usd = estimateAskCostUsd(tokens);
    expect(usd).toBeGreaterThan(0);
    expect(formatAskCostUsd(usd)).toMatch(/^~/);
    expect(costUsdFromUsage({ prompt_tokens: 1000, completion_tokens: 500 })).toBeGreaterThan(0);
    expect(fingerprintAskRequest({
      messages: [{ role: 'user', content: 'x' }],
      imageCount: 1,
      model: OPENAI_ASK_MODEL,
    })).toMatch(/^ask-/);
  });
});

describe('openai ask session', () => {
  /** @type {string} */
  let root;

  beforeEach(async () => {
    clearOpenAiSessionState();
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-openai-'));
  });

  afterEach(async () => {
    clearOpenAiSessionState();
    await fs.rm(root, { recursive: true, force: true });
  });

  it('stores and reports masked key status', async () => {
    expect((await getOpenAiStatus(root)).hasKey).toBe(false);
    const saved = await writeOpenAiKeyDoc(root, 'sk-test-key-12345678');
    expect(saved.hasKey).toBe(true);
    expect(saved.maskedKey).toBe('…5678');
    const st = await getOpenAiStatus(root);
    expect(st.hasKey).toBe(true);
    expect(st.maskedKey).toBe('…5678');
    await writeOpenAiKeyDoc(root, '');
    expect((await getOpenAiStatus(root)).hasKey).toBe(false);
  });

  it('requires confirmSpend and rejects missing estimate', async () => {
    await writeOpenAiKeyDoc(root, 'sk-test-key-12345678');
    await expect(approveAndChatOpenAi({
      projectRoot: root,
      estimateId: 'missing',
      confirmSpend: true,
      fetchImpl: vi.fn(),
    })).rejects.toMatchObject({ code: 'ESTIMATE_NOT_FOUND' });

    const estimate = createAskEstimate({
      messages: [{ role: 'user', content: 'What is fog?' }],
    });
    await expect(approveAndChatOpenAi({
      projectRoot: root,
      estimateId: estimate.estimateId,
      confirmSpend: false,
      fetchImpl: vi.fn(),
    })).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' });
  });

  it('chats with confirmSpend using injected fetch', async () => {
    await writeOpenAiKeyDoc(root, 'sk-test-key-12345678');
    const estimate = createAskEstimate({
      messages: [{ role: 'user', content: 'Hello' }],
      imageCount: 0,
    });
    expect(estimate.ok).toBe(true);
    expect(estimate.model).toBe(OPENAI_ASK_MODEL);

    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '  World  ' } }],
        usage: { prompt_tokens: 10, completion_tokens: 2 },
      }),
    }));

    const result = await approveAndChatOpenAi({
      projectRoot: root,
      estimateId: estimate.estimateId,
      confirmSpend: true,
      fetchImpl,
    });
    expect(result.reply).toBe('World');
    expect(fetchImpl).toHaveBeenCalledOnce();
    const init = fetchImpl.mock.calls[0][1];
    expect(init.headers.Authorization).toBe('Bearer sk-test-key-12345678');
    const body = JSON.parse(init.body);
    expect(body.model).toBe(OPENAI_ASK_MODEL);
    expect(body.messages[0].role).toBe('system');
    expect(body.messages.some((m) => m.role === 'user' && m.content === 'Hello')).toBe(true);

    await expect(approveAndChatOpenAi({
      projectRoot: root,
      estimateId: estimate.estimateId,
      confirmSpend: true,
      fetchImpl,
    })).rejects.toMatchObject({ code: 'ESTIMATE_NOT_FOUND' });
  });
});
