/**
 * Editor-start AI provider connect: stored-credential status only, never login or spend.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  connectAllAiProviders,
  getLastLlmStatus,
  getLastOpenAiStatus,
  resetAiProviderConnectForTests,
} from '../editor/aiAssets/connectAiProviders.js';

afterEach(() => {
  resetAiProviderConnectForTests();
});

function fakeDeps(overrides = {}) {
  return {
    openArtConnect: vi.fn(async () => ({ ok: true })),
    meshyConnect: vi.fn(async () => ({ status: { ok: true } })),
    tripoConnect: vi.fn(async () => ({ ok: true })),
    tripoMcpConnect: vi.fn(async () => ({ connected: true })),
    elevenLabsRefreshStatus: vi.fn(async () => ({ ok: true })),
    fetchOpenAiStatus: vi.fn(async () => ({ ok: true, hasKey: true })),
    fetchLlmStatus: vi.fn(async () => ({
      ok: true,
      providers: { ollama: { online: true } },
    })),
    ...overrides,
  };
}

describe('AI provider connect on editor start', () => {
  it('checks every stored provider and keeps OpenAI / Local AI status', async () => {
    const deps = fakeDeps();
    const results = await connectAllAiProviders(deps);
    expect(results).toHaveLength(7);
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    expect(deps.openArtConnect).toHaveBeenCalledTimes(1);
    expect(deps.meshyConnect).toHaveBeenCalledTimes(1);
    expect(deps.tripoConnect).toHaveBeenCalledTimes(1);
    expect(deps.tripoMcpConnect).toHaveBeenCalledTimes(1);
    expect(deps.elevenLabsRefreshStatus).toHaveBeenCalledTimes(1);
    expect(deps.fetchOpenAiStatus).toHaveBeenCalledTimes(1);
    expect(deps.fetchLlmStatus).toHaveBeenCalledTimes(1);
    expect(getLastOpenAiStatus()).toEqual({ ok: true, hasKey: true });
    expect(getLastLlmStatus()?.providers?.ollama?.online).toBe(true);
  });

  it('keeps going when one provider check fails', async () => {
    const deps = fakeDeps({
      meshyConnect: vi.fn(async () => {
        throw new Error('Meshy CLI missing');
      }),
    });
    const results = await connectAllAiProviders(deps);
    expect(results[1].status).toBe('rejected');
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(6);
    expect(deps.openArtConnect).toHaveBeenCalledTimes(1);
    expect(deps.fetchLlmStatus).toHaveBeenCalledTimes(1);
  });

  it('shares one in-flight check across overlapping start and Help refresh', async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const deps = fakeDeps({
      openArtConnect: vi.fn(async () => {
        await gate;
        return { ok: true };
      }),
    });
    const first = connectAllAiProviders(deps);
    const second = connectAllAiProviders(deps);
    expect(second).toBe(first);
    release();
    await first;
    expect(deps.openArtConnect).toHaveBeenCalledTimes(1);
  });
});
