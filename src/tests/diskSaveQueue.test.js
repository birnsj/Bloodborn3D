// @vitest-environment jsdom
/**
 * Editor saves that must not be lost: the retrying disk queue, note and checklist recovery after a failed
 * write, and the warning before closing a tab with unsaved work.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  RETRY_DELAYS_MS,
  dropDiskSave,
  failedDiskSaves,
  flushDiskSave,
  hasPendingDiskSaves,
  queueDiskSave,
  resetDiskSavesForTests,
} from '../editor/persistence/diskSaveQueue.js';
import {
  hasUnsavedWork,
  installUnsavedWorkGuard,
  registerUnsavedProbe,
} from '../editor/persistence/unsavedWork.js';
import { registerSaveAllModule } from '../editor/saveAllRegistry.js';
import {
  STICKY_NOTES_SYNC_KEY,
  fetchStickyNotesDoc,
  persistStickyNotesDoc,
} from '../editor/stickyNotes/stickyNotesApi.js';
import {
  CHECKLISTS_SYNC_KEY,
  fetchChecklistsDoc,
  flushChecklistsToDisk,
  persistChecklistsDoc,
  resetChecklistsMemoryForTests,
} from '../editor/checklists/checklistsApi.js';
import {
  fetchLevelChecklist,
  flushLevelChecklists,
  resetLevelChecklistCacheForTests,
  setLevelChecklist,
} from '../editor/checklists/levelChecklistApi.js';

/** A fake dev API: `down` makes every write fail; `disk` is what the files hold. */
function fakeServer() {
  const server = { down: false, disk: {}, puts: 0 };
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const method = options.method || 'GET';
    if (method === 'PUT') {
      if (server.down) return { ok: false, status: 500, json: async () => ({}) };
      server.puts += 1;
      server.disk[url] = JSON.parse(options.body);
    }
    const stored = server.disk[url];
    return {
      ok: true,
      status: 200,
      json: async () => (url.startsWith('/api/level-checklist')
        ? { ok: true, items: stored?.items || [] }
        : { ok: true, doc: stored || {} }),
    };
  }));
  return server;
}

/** Stands in for a page reload: memory is gone, localStorage and the disk remain. */
function reload() {
  resetDiskSavesForTests();
  resetChecklistsMemoryForTests();
  resetLevelChecklistCacheForTests();
}

const noteDoc = (text) => ({
  byLevel: { 'room.json': [{ id: 'n1', text, x: 10, y: 10, w: 180, h: 120 }] },
});
const noteText = (doc) => doc.byLevel['room.json'][0].text;
const task = (id, text, done = false) => ({ id, text, done });

beforeEach(() => {
  localStorage.clear();
  reload();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  reload();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('disk save queue', () => {
  it('keeps a failed value, reports it, and retries until it is written', async () => {
    vi.useFakeTimers();
    const written = [];
    let fail = true;
    queueDiskSave({
      id: 'thing',
      label: 'thing',
      value: 'v1',
      write: async (value) => {
        if (fail) throw new Error('offline');
        written.push(value);
      },
    });
    await vi.advanceTimersByTimeAsync(200);
    expect(failedDiskSaves()).toEqual(['thing']);
    expect(hasPendingDiskSaves()).toBe(true);

    fail = false;
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    expect(written).toEqual(['v1']);
    expect(failedDiskSaves()).toEqual([]);
    expect(hasPendingDiskSaves()).toBe(false);
  });

  it('writes a value queued while the previous write was still in flight', async () => {
    const written = [];
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const write = async (value) => {
      if (value === 'first') await gate;
      written.push(value);
    };
    queueDiskSave({ id: 'thing', label: 'thing', value: 'first', write });
    const done = flushDiskSave('thing');
    queueDiskSave({ id: 'thing', label: 'thing', value: 'second', write });
    release();
    await done;
    expect(written).toEqual(['first', 'second']);
    expect(hasPendingDiskSaves()).toBe(false);
  });

  it('forgets a dropped value instead of writing it later', async () => {
    vi.useFakeTimers();
    const write = vi.fn(async () => { throw new Error('offline'); });
    queueDiskSave({ id: 'thing', label: 'thing', value: 1, write });
    await vi.advanceTimersByTimeAsync(200);
    dropDiskSave('thing');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(write).toHaveBeenCalledTimes(1);
  });
});

describe('a failed save survives a reload', () => {
  it('keeps the unsaved sticky note over the older disk copy and writes it again', async () => {
    const server = fakeServer();
    await persistStickyNotesDoc(noteDoc('old'));
    server.down = true;
    await persistStickyNotesDoc(noteDoc('new'));
    expect(failedDiskSaves()).toEqual(['sticky notes']);
    expect(localStorage.getItem(STICKY_NOTES_SYNC_KEY)).toBe('unsaved');

    reload();
    server.down = false;
    expect(noteText(await fetchStickyNotesDoc())).toBe('new');
    await flushDiskSave('sticky-notes');
    expect(noteText(server.disk['/api/sticky-notes'])).toBe('new');
    expect(localStorage.getItem(STICKY_NOTES_SYNC_KEY)).toBe('saved');
  });

  it('takes the disk copy of sticky notes when nothing is waiting', async () => {
    const server = fakeServer();
    await persistStickyNotesDoc(noteDoc('mine'));
    server.disk['/api/sticky-notes'] = noteDoc('from git');
    expect(noteText(await fetchStickyNotesDoc())).toBe('from git');
  });

  it('keeps a ticked task that never reached disk, although the task count is unchanged', async () => {
    const server = fakeServer();
    await persistChecklistsDoc({ project: [task('t1', 'Ship')] });
    await flushChecklistsToDisk();
    server.down = true;
    await persistChecklistsDoc({ project: [task('t1', 'Ship', true)] });
    await flushChecklistsToDisk();
    expect(failedDiskSaves()).toEqual(['checklist']);
    expect(localStorage.getItem(CHECKLISTS_SYNC_KEY)).toBe('unsaved');

    reload();
    server.down = false;
    expect((await fetchChecklistsDoc()).project[0].done).toBe(true);
    await flushChecklistsToDisk();
    expect(server.disk['/api/checklists'].project[0].done).toBe(true);
    expect(localStorage.getItem(CHECKLISTS_SYNC_KEY)).toBe('saved');
  });

  it('lets the disk win once saved, even if the browser copy has more tasks', async () => {
    const server = fakeServer();
    await persistChecklistsDoc({ project: [task('t1', 'a'), task('t2', 'b')] });
    await flushChecklistsToDisk();
    server.disk['/api/checklists'] = { project: [task('t1', 'a')] };
    reload();
    expect((await fetchChecklistsDoc()).project).toHaveLength(1);
  });

  it('restores level tasks whose sidecar write failed', async () => {
    const server = fakeServer();
    const url = '/api/level-checklist?level=room.json';
    server.down = true;
    setLevelChecklist('room.json', [task('t1', 'Place spawn')]);
    expect(await flushLevelChecklists()).toBe(false);
    expect(failedDiskSaves()).toEqual(['tasks for room.json']);

    reload();
    server.down = false;
    expect((await fetchLevelChecklist('room.json')).map((i) => i.text)).toEqual(['Place spawn']);
    expect(await flushLevelChecklists()).toBe(true);
    expect(server.disk[url].items).toHaveLength(1);

    reload();
    server.disk[url] = { items: [] };
    expect(await fetchLevelChecklist('room.json')).toEqual([]);
  });
});

describe('closing the tab', () => {
  function tryToLeave() {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it('asks only while a Save All module, a probe or a queued write is unsaved', async () => {
    const onLeaving = vi.fn();
    const remove = installUnsavedWorkGuard({ onLeaving });
    let dirty = false;
    let boardDirty = false;
    const offModule = registerSaveAllModule({ id: 'test', label: 'Test', isDirty: () => dirty, save: () => {} });
    const offProbe = registerUnsavedProbe(() => boardDirty);
    try {
      expect(tryToLeave()).toBe(false);
      dirty = true;
      expect(tryToLeave()).toBe(true);
      dirty = false;
      boardDirty = true;
      expect(tryToLeave()).toBe(true);
      boardDirty = false;
      expect(hasUnsavedWork()).toBe(false);
      queueDiskSave({ id: 'thing', label: 'thing', value: 1, write: async () => {} });
      expect(tryToLeave()).toBe(true);
      await flushDiskSave('thing');
      expect(tryToLeave()).toBe(false);
      expect(onLeaving).toHaveBeenCalledTimes(3);
    } finally {
      offModule();
      offProbe();
      remove();
    }
  });
});
