// @vitest-environment jsdom
/** Floating Checklist and Ask panels: closing cleanly and staying on screen. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, Fragment, useEffect, useState } from 'react';
import { cleanupMounted, click, mount } from './helpers/reactTestUtils.js';

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({ mode: 'edit', levelName: 'untitled.json' }),
}));
// The composer needs the whole editor shell; the panel frame is what is under test.
vi.mock('../editor/askChatgpt/AskComposer.jsx', () => ({ AskComposer: () => null }));

const { ChecklistPanel } = await import('../editor/checklists/ChecklistPanel.jsx');
const { AskChatgptPanel } = await import('../editor/askChatgpt/AskChatgptPanel.jsx');
const { CHECKLISTS_CHANGED_EVENT, CHECKLISTS_STORAGE_KEY, resetChecklistsMemoryForTests } =
  await import('../editor/checklists/checklistsApi.js');
const { resetLevelChecklist, resetLevelChecklistCacheForTests } =
  await import('../editor/checklists/levelChecklistApi.js');
const { ASK_CHATGPT_STORAGE_KEY } = await import('../editor/askChatgpt/askChatgptStore.js');

/** Stands in for the Level toolbar, which re-renders when the checklist document changes. */
function Listener() {
  const [, setDoc] = useState(null);
  useEffect(() => {
    const onChanged = (e) => setDoc(e.detail);
    window.addEventListener(CHECKLISTS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(CHECKLISTS_CHANGED_EVENT, onChanged);
  }, []);
  return null;
}

afterEach(async () => {
  await cleanupMounted();
  resetChecklistsMemoryForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('floating panels', () => {
  it('closing the Checklist does not update another component while rendering', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    localStorage.setItem(CHECKLISTS_STORAGE_KEY, JSON.stringify({ visible: true }));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const view = await mount(h(Fragment, null, h(Listener), h(ChecklistPanel)));
    await click(view.container.querySelector('[aria-label="Close checklist"], [title="Close checklist"]'));
    expect(view.container.querySelector('.bb-checklist-panel')).toBeNull();
    expect(errors.mock.calls.flat().join(' ')).not.toContain('while rendering a different component');
  });

  it('an open Checklist empties when New Level replaces the level under the same name', async () => {
    resetLevelChecklistCacheForTests();
    vi.stubGlobal('fetch', vi.fn(async (url) => ({
      ok: true,
      json: async () => (String(url).includes('level-checklist')
        ? { items: [{ id: 'task_1', text: 'Old task', done: false }] }
        : {}),
    })));
    localStorage.setItem(CHECKLISTS_STORAGE_KEY, JSON.stringify({ visible: true }));
    const view = await mount(h(ChecklistPanel));
    const levelTab = [...view.container.querySelectorAll('[role="tab"]')].at(-1);
    await click(levelTab);
    const panel = () => view.container.querySelector('.bb-checklist-panel').innerHTML;
    expect(panel()).toContain('Old task');

    await act(async () => { resetLevelChecklist('untitled.json'); });
    expect(panel()).not.toContain('Old task');
    expect(panel()).toContain('No tasks for this level.');
    resetLevelChecklistCacheForTests();
  });

  it('an Ask panel saved off-screen comes back inside the window', async () => {
    localStorage.setItem(ASK_CHATGPT_STORAGE_KEY, JSON.stringify({
      floatVisible: true, floatX: 5000, floatY: 80,
    }));
    const view = await mount(h(AskChatgptPanel));
    const panel = view.container.querySelector('.bb-ask-panel');
    const left = Number.parseFloat(panel.style.left);
    expect(left + Number.parseFloat(panel.style.width)).toBeLessThanOrEqual(window.innerWidth);
    expect(left).toBeGreaterThanOrEqual(0);
  });
});
