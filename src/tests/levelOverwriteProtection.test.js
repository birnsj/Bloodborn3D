// @vitest-environment jsdom
/**
 * Save Level As and tutorial save ask before replacing a level, and write to the
 * subfolder the designer chose. Save on a never-saved level goes through the same
 * picker, and New Level starts the replaced level's checklist empty.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';

const io = vi.hoisted(() => ({ levels: {}, saveLevelFile: null, pickSaveLevelFile: null }));

vi.mock('../io/levelFileApi.js', () => {
  io.saveLevelFile = vi.fn(async () => ({ ok: true }));
  io.pickSaveLevelFile = vi.fn();
  return {
    loadLevelFile: async (name) => structuredClone(io.levels[name]),
    saveLevelFile: io.saveLevelFile,
    listLevels: async () => Object.keys(io.levels),
    pickSaveLevelFile: io.pickSaveLevelFile,
  };
});
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    assetResolver: {},
    revision: 0,
    getPrefabDefinition: async () => null,
    getPrefabDefinitionSync: () => null,
  }),
}));

const { EditorProvider, useEditor } = await import('../editor/EditorContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { World } = await import('../core/World.js');
const { serializeLevel } = await import('../serialization/LevelSerializer.js');
const checklists = await import('../editor/checklists/levelChecklistApi.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const level = (name) => serializeLevel(new World({ name, schemaVersion: 2 }));

describe('level overwrite protection', () => {
  let container;
  let root;
  let api;

  const editor = () => api;
  const Probe = () => { api = useEditor(); return null; };
  const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(300); });
  const dialogText = () => document.querySelector('.bb-dialog-root')?.textContent || '';
  const writtenNames = () => io.saveLevelFile.mock.calls.map(([name]) => name);

  /** Start an action that may wait on a dialog; returns once the dialog (if any) is up. */
  async function start(action) {
    let done;
    await act(async () => { done = action(); });
    await settle();
    return () => act(async () => { await done; });
  }

  async function click(label) {
    const button = [...document.querySelectorAll('.bb-dialog-root button')]
      .find((b) => b.textContent.trim() === label);
    expect(button, `dialog button "${label}"`).toBeTruthy();
    await act(async () => { button.click(); });
    await settle();
  }

  const picks = (name, exists) => io.pickSaveLevelFile.mockResolvedValueOnce({
    ok: true, cancelled: false, name, exists,
  });

  async function mount(levels = { 'test-room.json': level('Test Room') }) {
    io.levels = levels;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(h(EditorDialogProvider, null, h(EditorProvider, null, h(Probe))));
    });
    await settle();
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    localStorage.clear();
    io.saveLevelFile.mockClear();
    io.pickSaveLevelFile.mockReset();
  });

  afterEach(async () => {
    await act(async () => { root?.unmount(); });
    container?.remove();
    document.body.querySelectorAll('.bb-dialog-root').forEach((n) => n.remove());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('writes nothing when Replace is cancelled', async () => {
    await mount();
    picks('Dungeons/crypt.json', true);
    const finish = await start(() => editor().saveLevelAs());
    expect(dialogText()).toContain('“Dungeons/crypt.json” already exists');
    await click('Cancel');
    await finish();
    expect(writtenNames()).toEqual([]);
    expect(editor().levelName).toBe('test-room.json');
  });

  it('replaces the chosen level, in its subfolder, once confirmed', async () => {
    await mount();
    picks('Dungeons/crypt.json', true);
    const finish = await start(() => editor().saveLevelAs());
    await click('Replace');
    await finish();
    expect(writtenNames()).toEqual(['Dungeons/crypt.json']);
    expect(editor().levelName).toBe('Dungeons/crypt.json');
  });

  it('saves a new file in a subfolder without asking, then saves onto it without asking', async () => {
    await mount();
    picks('Dungeons/new.json', false);
    await (await start(() => editor().saveLevelAs()))();
    picks('Dungeons/new.json', true);
    await (await start(() => editor().saveLevelAs()))();
    await (await start(() => editor().saveLevel()))();
    expect(dialogText()).toBe('');
    expect(writtenNames()).toEqual(['Dungeons/new.json', 'Dungeons/new.json', 'Dungeons/new.json']);
  });

  it('does not ask when Save Level As picks the level that is open', async () => {
    await mount();
    picks('test-room.json', true);
    await (await start(() => editor().saveLevelAs()))();
    expect(dialogText()).toBe('');
    expect(writtenNames()).toEqual(['test-room.json']);
  });

  it('asks before an unsaved starter world replaces a file with the same name', async () => {
    // No game map is restorable, so the editor boots a starter world called untitled.json.
    await mount({ 'acceptance-x.json': level('X') });
    expect(editor().levelName).toBe('untitled.json');
    picks('untitled.json', true);
    const finish = await start(() => editor().saveLevelAs());
    expect(dialogText()).toContain('already exists');
    await click('Cancel');
    await finish();
    expect(writtenNames()).toEqual([]);
  });

  it('asks before tutorial work replaces a level, including the one it started from', async () => {
    await mount();
    await act(async () => {
      await editor().beginTutorialSession({ lessonId: 'lesson', levelData: level('Lesson') });
    });
    for (const save of [() => editor().saveLevel(), () => editor().saveLevelAs()]) {
      picks('test-room.json', true);
      const finish = await start(save);
      expect(dialogText()).toContain('already exists');
      await click('Cancel');
      await finish();
    }
    expect(writtenNames()).toEqual([]);

    picks('Lessons/mine.json', false);
    await (await start(() => editor().saveLevel()))();
    expect(writtenNames()).toEqual(['Lessons/mine.json']);
  });

  it('Save on a never-saved level opens the picker instead of writing its placeholder name', async () => {
    // No game map is restorable, so the editor boots a starter world called untitled.json.
    await mount({ 'acceptance-x.json': level('X') });
    expect(editor().levelName).toBe('untitled.json');
    io.pickSaveLevelFile.mockResolvedValueOnce({ ok: true, cancelled: true, name: null });
    await (await start(() => editor().saveLevel()))();
    expect(io.pickSaveLevelFile).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'untitled.json' }));
    expect(writtenNames()).toEqual([]);

    picks('untitled.json', true);
    const finish = await start(() => editor().saveLevel());
    expect(dialogText()).toContain('already exists');
    await click('Cancel');
    await finish();
    expect(writtenNames()).toEqual([]);

    picks('mine.json', false);
    await (await start(() => editor().saveLevel()))();
    await (await start(() => editor().saveLevel()))();
    expect(writtenNames()).toEqual(['mine.json', 'mine.json']);
    expect(io.pickSaveLevelFile).toHaveBeenCalledTimes(3);
  });

  it('Save All reports a cancelled or failed save as not saved', async () => {
    await mount();
    await act(async () => {
      await editor().createNewMap({ fileName: 'room.json', skipDiscardConfirm: true });
    });
    await act(async () => { editor().setGridSize(50); editor().world.name = 'Edited'; });
    io.saveLevelFile.mockRejectedValueOnce(new Error('disk full'));
    let result;
    await act(async () => { result = await editor().saveAll(); });
    expect(result.saved).toEqual([]);
    expect(result.errors).toEqual([{ label: 'room.json', error: 'not saved' }]);
    await act(async () => { result = await editor().saveAll(); });
    expect(result.saved).toEqual(['room.json']);
  });

  it('New Level starts with an empty checklist, and a failed write keeps the old one', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ items: [] }) }));
    vi.stubGlobal('fetch', fetchMock);
    checklists.resetLevelChecklistCacheForTests();
    await mount();
    const old = [{ id: 'task_1', text: 'Old task', done: false }];
    checklists.setLevelChecklist('Dungeons/crypt.json', old);

    io.saveLevelFile.mockRejectedValueOnce(new Error('disk full'));
    await act(async () => {
      await editor().createNewMap({ fileName: 'Dungeons/crypt.json', skipDiscardConfirm: true });
    });
    expect(checklists.getLevelChecklistSync('Dungeons/crypt.json')).toHaveLength(1);

    await act(async () => {
      await editor().createNewMap({ fileName: 'Dungeons/crypt.json', skipDiscardConfirm: true });
    });
    expect(checklists.getLevelChecklistSync('Dungeons/crypt.json')).toEqual([]);
    await act(async () => { await checklists.flushLevelChecklists(); });
    const puts = fetchMock.mock.calls.filter(([url, init]) => (
      String(url).includes('level-checklist') && init?.method === 'PUT'
    ));
    expect(JSON.parse(puts.at(-1)[1].body)).toEqual({ items: [] });
  });

  it('New Level writes into the chosen subfolder', async () => {
    await mount();
    await act(async () => {
      await editor().createNewMap({ fileName: 'Dungeons/crypt.json', skipDiscardConfirm: true });
    });
    expect(writtenNames()).toEqual(['Dungeons/crypt.json']);
    expect(editor().levelName).toBe('Dungeons/crypt.json');
    expect(editor().world.name).toBe('crypt');
  });
});
