import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import {
  assembleChecklistsDoc,
  checklistsPrefsSlice,
  checklistsSize,
  checklistsVisible,
  clampChecklistHeight,
  clampChecklistWidth,
  createChecklistItem,
  itemsForLevel,
  levelChecklistsFile,
  normalizeChecklistItems,
  normalizeChecklistLevelKey,
  normalizeChecklistsDoc,
  projectChecklistFile,
  projectItems,
  setChecklistsSize,
  setChecklistsVisible,
  setItemsForLevel,
  setProjectItems,
} from '../editor/checklists/checklistsModel.js';
import {
  CHECKLISTS_STORAGE_KEY,
  getChecklistsDocSync,
  loadChecklistsDocFromStorage,
  persistChecklistsDoc,
  resetChecklistsMemoryForTests,
  saveChecklistsDocToStorage,
} from '../editor/checklists/checklistsApi.js';

describe('checklists model', () => {
  it('creates and normalizes items', () => {
    const item = createChecklistItem({ text: 'Bake lights', done: true });
    expect(item.text).toBe('Bake lights');
    expect(item.done).toBe(true);
    expect(item.id).toBeTruthy();
    expect(normalizeChecklistItems([
      { id: 'a', text: '1' },
      { id: 'a', text: 'dup' },
      null,
    ])).toHaveLength(1);
  });

  it('keeps project and per-level lists separate', () => {
    let doc = normalizeChecklistsDoc({});
    doc = setProjectItems(doc, [
      createChecklistItem({ id: 'p1', text: 'Ship vertical slice' }),
    ]);
    doc = setItemsForLevel(doc, 'room-a.json', [
      createChecklistItem({ id: 'l1', text: 'Place spawn' }),
    ]);
    doc = setItemsForLevel(doc, 'room-b.json', [
      createChecklistItem({ id: 'l2', text: 'Add fog' }),
    ]);
    expect(projectItems(doc).map((i) => i.text)).toEqual(['Ship vertical slice']);
    expect(itemsForLevel(doc, 'room-a.json').map((i) => i.text)).toEqual(['Place spawn']);
    expect(itemsForLevel(doc, 'room-b.json').map((i) => i.text)).toEqual(['Add fog']);
    expect(itemsForLevel(doc, 'room-c.json')).toEqual([]);
    expect(doc.schemaVersion).toBe(2);
    expect(checklistsVisible(doc)).toBe(false);
    doc = setChecklistsVisible(doc, true);
    expect(checklistsVisible(doc)).toBe(true);
    expect(projectItems(doc)).toHaveLength(1);
    expect(checklistsSize(doc)).toEqual({ w: 280, h: 360 });
    doc = setChecklistsSize(doc, { w: 400, h: 500 });
    expect(checklistsSize(doc)).toEqual({ w: 400, h: 500 });
    expect(clampChecklistWidth(40)).toBe(200);
    expect(clampChecklistWidth(900)).toBe(640);
    expect(clampChecklistHeight(40)).toBe(180);
    expect(clampChecklistHeight(900)).toBe(720);
  });

  it('normalizes level keys so Level tab stays per file', () => {
    expect(normalizeChecklistLevelKey('test-room.json')).toBe('test-room.json');
    expect(normalizeChecklistLevelKey('test-room')).toBe('test-room.json');
    expect(normalizeChecklistLevelKey('path/to/hall.json')).toBe('hall.json');
    let doc = setItemsForLevel({}, 'test-room', [
      createChecklistItem({ id: 'l1', text: 'Only this level' }),
    ]);
    expect(itemsForLevel(doc, 'test-room.json').map((i) => i.text)).toEqual(['Only this level']);
    expect(itemsForLevel(doc, 'other.json')).toEqual([]);
    expect(projectItems(doc)).toEqual([]);
  });

  it('splits prefs / project / level file payloads', () => {
    let doc = setProjectItems({}, [
      createChecklistItem({ id: 'p1', text: 'Project task' }),
    ]);
    doc = setItemsForLevel(doc, 'a.json', [
      createChecklistItem({ id: 'l1', text: 'Level task' }),
    ]);
    doc = setChecklistsVisible(doc, true);
    doc = setChecklistsSize(doc, { w: 300, h: 400 });
    expect(checklistsPrefsSlice(doc)).toEqual({
      schemaVersion: 2,
      visible: true,
      w: 300,
      h: 400,
    });
    expect(projectChecklistFile(doc).items[0].text).toBe('Project task');
    expect(levelChecklistsFile(doc).byLevel['a.json'][0].text).toBe('Level task');
    const assembled = assembleChecklistsDoc({
      prefs: checklistsPrefsSlice(doc),
      projectFile: projectChecklistFile(doc),
      levelFile: levelChecklistsFile(doc),
    });
    expect(projectItems(assembled)[0].text).toBe('Project task');
    expect(itemsForLevel(assembled, 'a.json')[0].text).toBe('Level task');
  });

  it('migrates legacy scale into width/height', () => {
    const doc = normalizeChecklistsDoc({ scale: 1.25, visible: true });
    expect(doc.w).toBe(Math.round(268 * 1.25));
    expect(doc.h).toBe(Math.round(320 * 1.25));
    expect(doc.scale).toBeUndefined();
  });
});

describe('checklists local cache', () => {
  const mem = new Map();
  beforeEach(() => {
    mem.clear();
    resetChecklistsMemoryForTests();
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); },
      removeItem: (k) => { mem.delete(k); },
    };
  });
  afterEach(() => {
    mem.clear();
    resetChecklistsMemoryForTests();
    delete globalThis.localStorage;
  });

  it('round-trips the doc through localStorage fallback', () => {
    let doc = setProjectItems({}, [
      createChecklistItem({ id: 'p1', text: 'Project task', done: false }),
    ]);
    doc = setItemsForLevel(doc, 'test-room.json', [
      createChecklistItem({ id: 'l1', text: 'Level task', done: true }),
    ]);
    doc = setChecklistsVisible(doc, true);
    doc = setChecklistsSize(doc, { w: 320, h: 420 });
    saveChecklistsDocToStorage(doc);
    expect(mem.has(CHECKLISTS_STORAGE_KEY)).toBe(true);
    const loaded = loadChecklistsDocFromStorage();
    expect(checklistsVisible(loaded)).toBe(true);
    expect(checklistsSize(loaded)).toEqual({ w: 320, h: 420 });
    expect(projectItems(loaded)[0]).toMatchObject({ id: 'p1', text: 'Project task', done: false });
    expect(itemsForLevel(loaded, 'test-room.json')[0]).toMatchObject({
      id: 'l1',
      text: 'Level task',
      done: true,
    });
  });

  it('persistChecklistsDoc updates sync cache so toggles cannot clobber typed edits', async () => {
    let doc = setItemsForLevel({}, 'subractive.json', [
      createChecklistItem({ id: 'l1', text: 'why are my tasks not saving', done: false }),
    ]);
    doc = setChecklistsVisible(doc, true);
    await persistChecklistsDoc(doc);

    const richer = setItemsForLevel(getChecklistsDocSync(), 'subractive.json', [
      createChecklistItem({ id: 'l1', text: 'why are my tasks not saving', done: false }),
      createChecklistItem({ id: 'l2', text: 'second task', done: false }),
    ]);
    await persistChecklistsDoc(richer);

    // Toolbar-style visibility toggle must read the session cache, not a stale GET.
    const toggled = setChecklistsVisible(getChecklistsDocSync(), false);
    await persistChecklistsDoc(toggled);
    const latest = getChecklistsDocSync();
    expect(checklistsVisible(latest)).toBe(false);
    expect(itemsForLevel(latest, 'subractive.json')).toHaveLength(2);
    expect(itemsForLevel(latest, 'subractive.json').map((i) => i.text)).toEqual([
      'why are my tasks not saving',
      'second task',
    ]);
  });
});
