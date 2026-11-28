import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import {
  ASK_CHATGPT_URL,
  ASK_HISTORY_MAX,
  askFloatSize,
  askFloatVisible,
  clampAskFloatHeight,
  clampAskFloatWidth,
  normalizeAskChatgptState,
  rememberAskPrompt,
  setAskFloatVisible,
  setAskPrompt,
} from '../editor/askChatgpt/askChatgptModel.js';
import {
  ASK_CHATGPT_STORAGE_KEY,
  getAskFloatVisibleSync,
  loadAskChatgptStateFromStorage,
  persistAskChatgptState,
  saveAskChatgptStateToStorage,
  toggleAskFloatVisible,
} from '../editor/askChatgpt/askChatgptStore.js';
import { copyAskPrompt, sendPromptToChatGPT } from '../editor/askChatgpt/askChatgptSend.js';
import {
  ASK_ATTACHMENT_MAX,
  addAskAttachment,
  clearAskAttachments,
  getAskAttachments,
  removeAskAttachment,
} from '../editor/askChatgpt/askChatgptAttachments.js';
import { DOCK_PANELS, getPanelVisibility, reopenPanel } from '../editor/layout/dockLayout.js';

describe('askChatgpt model', () => {
  it('normalizes prefs and clamps float size', () => {
    const state = normalizeAskChatgptState({
      floatVisible: true,
      floatW: 40,
      floatH: 900,
      prompt: 'Hello',
      history: ['a', 'a', '', null, 'b'],
    });
    expect(state.floatVisible).toBe(true);
    expect(state.floatW).toBe(clampAskFloatWidth(40));
    expect(state.floatH).toBe(clampAskFloatHeight(900));
    expect(state.prompt).toBe('Hello');
    expect(state.history).toEqual(['a', 'b']);
    expect(askFloatVisible(state)).toBe(true);
    expect(askFloatSize(state)).toEqual({ w: state.floatW, h: state.floatH });
  });

  it('remembers recent prompts without duplicates', () => {
    let state = normalizeAskChatgptState({});
    state = rememberAskPrompt(state, ' first ');
    state = rememberAskPrompt(state, 'second');
    state = rememberAskPrompt(state, 'first');
    expect(state.history[0]).toBe('first');
    expect(state.history).toEqual(['first', 'second']);
    const many = Array.from({ length: ASK_HISTORY_MAX + 3 }, (_, i) => `q${i}`);
    state = normalizeAskChatgptState({ history: many });
    expect(state.history).toHaveLength(ASK_HISTORY_MAX);
  });

  it('toggles float visibility via setters', () => {
    let state = setAskFloatVisible({}, true);
    expect(askFloatVisible(state)).toBe(true);
    state = setAskPrompt(state, 'Why is my fog flat?');
    expect(state.prompt).toBe('Why is my fog flat?');
    state = setAskFloatVisible(state, false);
    expect(askFloatVisible(state)).toBe(false);
  });
});

describe('askChatgpt local cache', () => {
  const mem = new Map();
  beforeEach(() => {
    mem.clear();
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); },
      removeItem: (k) => { mem.delete(k); },
    };
  });

  afterEach(() => {
    delete globalThis.localStorage;
  });

  it('persists and toggles float visibility', () => {
    expect(getAskFloatVisibleSync()).toBe(false);
    const next = toggleAskFloatVisible();
    expect(next.floatVisible).toBe(true);
    expect(getAskFloatVisibleSync()).toBe(true);
    expect(loadAskChatgptStateFromStorage().floatVisible).toBe(true);
    const saved = saveAskChatgptStateToStorage({ prompt: 'test', floatVisible: true });
    expect(JSON.parse(mem.get(ASK_CHATGPT_STORAGE_KEY)).prompt).toBe('test');
    expect(persistAskChatgptState({ ...saved, prompt: 'updated' }).prompt).toBe('updated');
  });
});

describe('askChatgpt send helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('refuses empty prompts', async () => {
    expect(await sendPromptToChatGPT('   ')).toEqual({
      ok: false,
      reason: 'empty',
      copied: false,
      opened: false,
      imageCount: 0,
      imageCopied: false,
    });
    expect(await copyAskPrompt('')).toEqual({ ok: false, reason: 'empty' });
  });

  it('copies and opens chatgpt.com without storing credentials', async () => {
    const writeText = vi.fn(async () => {});
    const open = vi.fn(() => ({ focus() {} }));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.stubGlobal('window', { open });

    const result = await sendPromptToChatGPT('How do I bake lights?');
    expect(result.ok).toBe(true);
    expect(result.copied).toBe(true);
    expect(result.opened).toBe(true);
    expect(result.imageCount).toBe(0);
    expect(writeText).toHaveBeenCalledWith('How do I bake lights?');
    expect(open).toHaveBeenCalledWith(ASK_CHATGPT_URL, '_blank', 'noopener,noreferrer');
  });

  it('allows image-only send (opens tab; copies image when alone)', async () => {
    const write = vi.fn(async () => {});
    const open = vi.fn(() => ({ focus() {} }));
    vi.stubGlobal('ClipboardItem', class ClipboardItem {
      constructor(items) { this.items = items; }
    });
    vi.stubGlobal('navigator', { clipboard: { write, writeText: vi.fn() } });
    vi.stubGlobal('window', { open });

    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    const result = await sendPromptToChatGPT('', [{ blob, mime: 'image/png' }]);
    expect(result.ok).toBe(true);
    expect(result.copied).toBe(false);
    expect(result.opened).toBe(true);
    expect(result.imageCount).toBe(1);
    expect(result.imageCopied).toBe(true);
    expect(write).toHaveBeenCalled();
  });
});

describe('askChatgpt attachments', () => {
  beforeEach(() => {
    clearAskAttachments();
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:test',
      revokeObjectURL: () => {},
    });
  });

  afterEach(() => {
    clearAskAttachments();
    vi.unstubAllGlobals();
  });

  it('accepts images up to the limit and rejects bad types', () => {
    const png = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
    expect(addAskAttachment(png).ok).toBe(true);
    expect(getAskAttachments()).toHaveLength(1);

    const txt = new File([new Uint8Array([1])], 'a.txt', { type: 'text/plain' });
    expect(addAskAttachment(txt).ok).toBe(false);
    expect(addAskAttachment(txt).reason).toBe('type');

    for (let i = 1; i < ASK_ATTACHMENT_MAX; i += 1) {
      const f = new File([new Uint8Array([i])], `n${i}.png`, { type: 'image/png' });
      expect(addAskAttachment(f).ok).toBe(true);
    }
    expect(getAskAttachments()).toHaveLength(ASK_ATTACHMENT_MAX);
    expect(addAskAttachment(png).reason).toBe('limit');

    const id = getAskAttachments()[0].id;
    removeAskAttachment(id);
    expect(getAskAttachments()).toHaveLength(ASK_ATTACHMENT_MAX - 1);
  });
});

describe('askChatgpt dock registration', () => {
  it('registers Ask ChatGPT as a dock panel', () => {
    expect(DOCK_PANELS.askChatgpt).toEqual({
      id: 'askChatgpt',
      component: 'askChatgpt',
      title: 'Ask ChatGPT',
    });
  });

  it('reports askChatgptVisible from the live dock api', () => {
    const panels = new Map([
      ['viewport', { api: { isMaximized: () => false } }],
      ['askChatgpt', {}],
    ]);
    const api = {
      getPanel: (id) => panels.get(id) || null,
    };
    expect(getPanelVisibility(api).askChatgptVisible).toBe(true);

    const added = [];
    const emptyApi = {
      getPanel: (id) => (id === 'viewport' ? { api: { isMaximized: () => false } } : null),
      addPanel: (def) => { added.push(def); panels.set(def.id, def); },
    };
    reopenPanel(emptyApi, 'askChatgpt');
    expect(added[0]).toEqual(expect.objectContaining({
      id: 'askChatgpt',
      component: 'askChatgpt',
      title: 'Ask ChatGPT',
    }));
  });
});
