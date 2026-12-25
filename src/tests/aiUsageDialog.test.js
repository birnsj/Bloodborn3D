// @vitest-environment jsdom
/**
 * Help → AI Usage dialog lists providers and official usage links after a status check.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('../editor/aiAssets/connectAiProviders.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    connectAllAiProviders: vi.fn(async () => []),
  };
});

vi.mock('../editor/aiAssets/aiUsageSnapshot.js', async () => {
  const actual = await vi.importActual('../editor/aiAssets/aiUsageSnapshot.js');
  return {
    ...actual,
    readAiUsageSources: () => ({
      openArt: { status: { ok: true, account: { credits: 42 } } },
      meshy: { status: { ok: true, balance: { balance: 7 } } },
      tripo: { status: { ok: false } },
      tripoMcp: { connected: false },
      elevenLabs: { status: { ok: false } },
      openai: { hasKey: false },
      llm: { providers: { ollama: { online: false } } },
    }),
  };
});

const { connectAllAiProviders } = await import('../editor/aiAssets/connectAiProviders.js');
const { AiUsageDialog } = await import('../editor/aiAssets/AiUsageDialog.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('AI Usage dialog', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    connectAllAiProviders.mockClear();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('lists remaining credits and official usage links', async () => {
    await act(async () => {
      root.render(h(AiUsageDialog, { open: true, onClose: () => {} }));
    });
    await act(async () => {
      await Promise.resolve();
    });
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toContain('AI Usage');
    expect(dialog.textContent).toContain('42 credits');
    expect(dialog.textContent).toContain('7 credits');
    expect(dialog.textContent).toContain('OpenAI usage page');
    const openai = [...dialog.querySelectorAll('a')].find((a) => a.textContent === 'OpenAI usage');
    expect(openai?.getAttribute('href')).toBe('https://platform.openai.com/usage');
    expect(openai?.getAttribute('target')).toBe('_blank');
    expect(connectAllAiProviders).toHaveBeenCalledTimes(1);
    expect(dialog.querySelector('[aria-label^="Log in to "]')).toBeNull();
  });

  it('Refresh re-checks status without spending', async () => {
    await act(async () => {
      root.render(h(AiUsageDialog, { open: true, onClose: () => {} }));
    });
    await act(async () => {
      await Promise.resolve();
    });
    const refresh = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Refresh');
    expect(refresh).toBeTruthy();
    await act(async () => {
      refresh.click();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(connectAllAiProviders).toHaveBeenCalledTimes(2);
  });
});
