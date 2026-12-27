// @vitest-environment jsdom
/**
 * Controls of the draft editors: Ctrl+Z stays inside the editor that has focus, paired min / max
 * sliders stop at each other, Character sliders save once, and Visual FX drafts undo and discard.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, useRef, useState } from 'react';
import { cleanupMounted, mount, setValue } from './helpers/reactTestUtils.js';
import { resetWorldSettingFieldMemory } from '../editor/details/worldSettingFieldMemory.js';

const SAVED = {
  id: 'fx_test',
  name: 'Test FX',
  emitters: [{ id: 'em1', name: 'Smoke', speedMin: 1, speedMax: 2 }],
};

const assetBrowser = {
  registry: { schemaVersion: 1, assets: [] },
  getParticleDefinition: async () => SAVED,
  saveParticleDefinition: async (def) => def,
  notify: () => {},
  setStatus: () => {},
};

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({ levelName: 'draft-controls-test' }),
}));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => assetBrowser,
}));
vi.mock('../ui/dialogs/EditorDialogContext.jsx', () => ({
  useEditorDialogs: () => ({ confirm: async () => true }),
}));

const { useDraftUndoHotkey } = await import('../editor/useDraftUndoHotkey.js');
const { DraftSliderField } = await import('../editor/details/draftSliderField.jsx');
const { ReleaseRange } = await import('../editor/characters/CharacterSliderFields.jsx');
const { useParticleDraft } = await import('../editor/particles/useParticleDraft.js');
const { PlayCameraFields } = await import('../editor/play/PlayCameraFields.jsx');
const { DEFAULT_WORLD_PLAY } = await import('../core/World.js');
const {
  readLatestParticleOpenArt,
  shouldRestoreLatestParticleOpenArt,
  writeLatestParticleOpenArt,
} = await import('../editor/particles/particleOpenArtLatest.js');

afterEach(async () => {
  await cleanupMounted();
  resetWorldSettingFieldMemory();
});

function ctrlKey(target, key, init = {}) {
  const event = new KeyboardEvent('keydown', {
    key, ctrlKey: true, bubbles: true, cancelable: true, ...init,
  });
  act(() => { target.dispatchEvent(event); });
  return event;
}

describe('draft editor Ctrl+Z', () => {
  function Editor({ undo, redo }) {
    const rootRef = useRef(null);
    useDraftUndoHotkey({ rootRef, undo, redo });
    return h('div', { ref: rootRef, className: 'root' },
      h('input', { type: 'text' }),
      h('input', { type: 'range' }),
      h('p', null, 'preview'));
  }

  async function setup() {
    const calls = { undo: vi.fn(), redo: vi.fn(), level: vi.fn() };
    const view = await mount(h(Editor, calls));
    window.addEventListener('keydown', calls.level);
    const find = (selector) => view.container.querySelector(selector);
    return { calls, find, done: () => window.removeEventListener('keydown', calls.level) };
  }

  it('undoes and redoes the draft, including from a range slider, without reaching the level', async () => {
    const { calls, find, done } = await setup();
    ctrlKey(find('input[type="range"]'), 'z');
    ctrlKey(find('.root'), 'y');
    ctrlKey(find('.root'), 'Z', { shiftKey: true });
    expect(calls.undo).toHaveBeenCalledTimes(1);
    expect(calls.redo).toHaveBeenCalledTimes(2);
    expect(calls.level).not.toHaveBeenCalled();
    done();
  });

  it('leaves native undo to text fields and leaves keys from outside alone', async () => {
    const { calls, find, done } = await setup();
    const typed = ctrlKey(find('input[type="text"]'), 'z');
    expect(typed.defaultPrevented).toBe(false);
    expect(calls.level).not.toHaveBeenCalled();
    ctrlKey(document.body, 'z');
    expect(calls.level).toHaveBeenCalledTimes(1);
    expect(calls.undo).not.toHaveBeenCalled();
    done();
  });

  it('keeps Ctrl+Z when a used button loses focus, until something outside is used', async () => {
    const { calls, find, done } = await setup();
    act(() => { find('p').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); });
    // What a button that disables itself leaves behind: focus on the page.
    act(() => { find('.root').blur(); });
    ctrlKey(document.body, 'z');
    expect(calls.undo).toHaveBeenCalledTimes(1);
    act(() => { document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); });
    ctrlKey(document.body, 'z');
    expect(calls.undo).toHaveBeenCalledTimes(1);
    expect(calls.level).toHaveBeenCalledTimes(1);
    done();
  });

  it('takes focus when empty space inside the editor is clicked', async () => {
    const { find, done } = await setup();
    act(() => { find('p').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); });
    expect(document.activeElement).toBe(find('.root'));
    done();
  });
});

describe('paired and save-on-release sliders', () => {
  it('stops a minimum at its partner', async () => {
    const onChange = vi.fn();
    const view = await mount(h(DraftSliderField, {
      label: 'Speed min', value: 1, min: 0, max: 50, limitMax: 2, step: 0.05, onChange,
    }));
    await setValue(view.container.querySelector('input[type="range"]'), 40);
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it('saves a hand-laid-out range once, on release', async () => {
    const onSave = vi.fn();
    const view = await mount(h(ReleaseRange, { value: 1, onSave }, (shown, range) => (
      h('input', { type: 'range', min: 0, max: 10, value: shown, ...range })
    )));
    const range = view.container.querySelector('input');
    await setValue(range, 3);
    await setValue(range, 5);
    expect(onSave).not.toHaveBeenCalled();
    expect(range.value).toBe('5');
    await act(async () => { range.dispatchEvent(new Event('pointerup', { bubbles: true })); });
    expect(onSave.mock.calls).toEqual([[5]]);
  });
});

describe('Play / Camera sliders', () => {
  async function openFields(extra = {}) {
    const onChange = vi.fn();
    const view = await mount(h(PlayCameraFields, {
      play: structuredClone(DEFAULT_WORLD_PLAY), sliders: true, onChange, ...extra,
    }));
    const find = (selector) => view.container.querySelector(selector);
    return { onChange, find, range: find('input[type="range"][aria-label="Move speed"]') };
  }
  const fire = (element, type) => act(async () => {
    element.dispatchEvent(new Event(type, { bubbles: true }));
  });

  it('puts the value back on cancel without a preview handler', async () => {
    const { onChange, range } = await openFields();
    await setValue(range, 900);
    await fire(range, 'pointercancel');
    expect(onChange.mock.calls).toEqual([
      [{ moveSpeed: 900 }],
      [{ moveSpeed: DEFAULT_WORLD_PLAY.moveSpeed }],
    ]);
  });

  it('saves a plain number from the field Undo button', async () => {
    const preview = { onPreview: () => {}, onCommitGesture: () => {} };
    const { range } = await openFields(preview);
    await setValue(range, 900);
    await fire(range, 'pointerup');
    // Reopen on the edited value, as the parent would after saving it.
    await cleanupMounted();
    const after = await openFields({
      ...preview, play: { ...structuredClone(DEFAULT_WORLD_PLAY), moveSpeed: 900 },
    });
    await act(async () => { after.find('button[aria-label="Undo Move speed"]').click(); });
    expect(after.onChange.mock.calls).toEqual([[{ moveSpeed: DEFAULT_WORLD_PLAY.moveSpeed }]]);
  });
});

describe('Visual FX draft', () => {
  async function openDraft() {
    const api = { current: null };
    function Harness() {
      const draftApi = useParticleDraft('fx_test');
      const [, setSeen] = useState(0);
      api.current = draftApi;
      return h('button', { onClick: () => setSeen((n) => n + 1) });
    }
    await mount(h(Harness));
    await act(async () => {});
    return api;
  }

  it('records an edit that begins, changes and commits in one event', async () => {
    const api = await openDraft();
    const start = api.current.draft.name;
    await act(async () => {
      api.current.beginGesture();
      api.current.setDraft({ ...api.current.draft, name: 'Renamed' });
      api.current.commitGesture();
    });
    expect(api.current.canUndo).toBe(true);
    await act(async () => { api.current.undo(); });
    expect(api.current.draft.name).toBe(start);
    await act(async () => { api.current.redo(); });
    expect(api.current.draft.name).toBe('Renamed');
  });

  it('does not restore discarded OpenArt art', async () => {
    const record = { particleId: 'fx_test', definition: { ...SAVED, name: 'Unsaved art' } };
    writeLatestParticleOpenArt(record);
    const api = await openDraft();
    expect(api.current.draft.name).toBe('Unsaved art');
    await act(async () => { api.current.cancel(); });
    expect(shouldRestoreLatestParticleOpenArt(readLatestParticleOpenArt(), SAVED, null)).toBe(false);

    writeLatestParticleOpenArt(record);
    expect(shouldRestoreLatestParticleOpenArt(readLatestParticleOpenArt(), SAVED, null)).toBe(true);
  });
});
