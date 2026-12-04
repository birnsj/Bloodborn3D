import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import {
  assembleChecklistsDoc,
  checklistsPrefsSlice,
  checklistsSize,
  checklistsVisible,
  clampChecklistHeight,
  clampChecklistWidth,
  createChecklistItem,
  normalizeChecklistItems,
  normalizeChecklistsDoc,
  projectChecklistFile,
  projectItems,
  setChecklistsSize,
  setChecklistsVisible,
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

  it('keeps prefs and project tasks in the workspace doc', () => {
    let doc = normalizeChecklistsDoc({});
    doc = setProjectItems(doc, [
      createChecklistItem({ id: 'p1', text: 'Ship vertical slice' }),
    ]);
    expect(projectItems(doc).map((i) => i.text)).toEqual(['Ship vertical slice']);
    expect(doc.schemaVersion).toBe(2);
    expect(doc.byLevel).toBeUndefined();
    expect(checklistsVisible(doc)).toBe(false);
    doc = setChecklistsVisible(doc, true);
    expect(checklistsVisible(doc)).toBe(true);
    expect(checklistsSize(doc)).toEqual({ w: 280, h: 360 });
    doc = setChecklistsSize(doc, { w: 400, h: 500 });
    expect(checklistsSize(doc)).toEqual({ w: 400, h: 500 });
    expect(clampChecklistWidth(40)).toBe(200);
    expect(clampChecklistWidth(900)).toBe(640);
    expect(clampChecklistHeight(40)).toBe(180);
    expect(clampChecklistHeight(900)).toBe(720);
  });

  it('splits prefs / project file payloads and reassembles them', () => {
    let doc = setProjectItems({}, [
      createChecklistItem({ id: 'p1', text: 'Project task' }),
    ]);
    doc = setChecklistsVisible(doc, true);
    doc = setChecklistsSize(doc, { w: 300, h: 400 });
    expect(checklistsPrefsSlice(doc)).toEqual({
      schemaVersion: 2,
      visible: true,
      w: 300,
      h: 400,
    });
    expect(projectChecklistFile(doc)).toEqual({
      schemaVersion: 1,
      items: [{ id: 'p1', text: 'Project task', done: false }],
    });
    const assembled = assembleChecklistsDoc({
      prefs: checklistsPrefsSlice(doc),
      projectFile: projectChecklistFile(doc),
    });
    expect(projectItems(assembled)[0].text).toBe('Project task');
    expect(checklistsVisible(assembled)).toBe(true);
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

  it('round-trips the workspace doc through localStorage fallback', () => {
    let doc = setProjectItems({}, [
      createChecklistItem({ id: 'p1', text: 'Project task', done: false }),
    ]);
    doc = setChecklistsVisible(doc, true);
    doc = setChecklistsSize(doc, { w: 320, h: 420 });
    saveChecklistsDocToStorage(doc);
    expect(mem.has(CHECKLISTS_STORAGE_KEY)).toBe(true);
    const loaded = loadChecklistsDocFromStorage();
    expect(checklistsVisible(loaded)).toBe(true);
    expect(checklistsSize(loaded)).toEqual({ w: 320, h: 420 });
    expect(projectItems(loaded)[0]).toMatchObject({ id: 'p1', text: 'Project task', done: false });
  });

  it('persistChecklistsDoc updates sync cache so toggles cannot clobber typed edits', async () => {
    let doc = setProjectItems({}, [
      createChecklistItem({ id: 'p1', text: 'first project task', done: false }),
    ]);
    doc = setChecklistsVisible(doc, true);
    await persistChecklistsDoc(doc);

    const richer = setProjectItems(getChecklistsDocSync(), [
      createChecklistItem({ id: 'p1', text: 'first project task', done: false }),
      createChecklistItem({ id: 'p2', text: 'second task', done: false }),
    ]);
    await persistChecklistsDoc(richer);

    // Toolbar-style visibility toggle must read the session cache, not a stale GET.
    const toggled = setChecklistsVisible(getChecklistsDocSync(), false);
    await persistChecklistsDoc(toggled);
    const latest = getChecklistsDocSync();
    expect(checklistsVisible(latest)).toBe(false);
    expect(projectItems(latest).map((i) => i.text)).toEqual([
      'first project task',
      'second task',
    ]);
  });
});
