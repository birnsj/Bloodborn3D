/**
 * Client for editor project + per-level checklists.
 * Disk (via localhost API) splits into:
 *   checklists.json / project-checklist.json / level-checklists.json
 * Falls back to localStorage with the combined in-memory doc shape.
 *
 * Edits write localStorage (+ in-memory) immediately; disk API PUT is debounced and
 * flushed on unmount / page hide so toggles and workspace switches cannot drop tasks.
 */
import { normalizeChecklistsDoc } from './checklistsModel.js';

export const CHECKLISTS_STORAGE_KEY = 'bloodbound.editor.checklists.v2';
/** Pre-split combined cache — migrated once into v2. */
const CHECKLISTS_STORAGE_KEY_LEGACY = 'bloodbound.editor.checklists.v1';
export const CHECKLISTS_CHANGED_EVENT = 'bb:checklists-changed';

/** Page-lifetime cache — wins over a stale GET while edits are in flight. */
let memoryDoc = null;
let memoryGen = 0;
let diskTimer = null;
let diskPending = null;
let diskPendingGen = 0;
let diskFlushPromise = null;

export function getChecklistsVisibleSync() {
  return getChecklistsDocSync().visible === true;
}

/** Latest known doc: memory → localStorage → empty. */
export function getChecklistsDocSync() {
  if (memoryDoc) return memoryDoc;
  return loadChecklistsDocFromStorage();
}

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadChecklistsDocFromStorage() {
  try {
    const store = storage();
    if (!store) return normalizeChecklistsDoc({});
    let raw = store.getItem(CHECKLISTS_STORAGE_KEY);
    if (!raw) {
      raw = store.getItem(CHECKLISTS_STORAGE_KEY_LEGACY);
      if (raw) {
        const migrated = normalizeChecklistsDoc(JSON.parse(raw));
        store.setItem(CHECKLISTS_STORAGE_KEY, JSON.stringify(migrated));
        store.removeItem(CHECKLISTS_STORAGE_KEY_LEGACY);
        return migrated;
      }
      return normalizeChecklistsDoc({});
    }
    return normalizeChecklistsDoc(JSON.parse(raw));
  } catch {
    return normalizeChecklistsDoc({});
  }
}

export function saveChecklistsDocToStorage(doc) {
  const next = normalizeChecklistsDoc(doc);
  try {
    storage()?.setItem(CHECKLISTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
  return next;
}

function remember(doc) {
  memoryDoc = normalizeChecklistsDoc(doc);
  memoryGen += 1;
  return memoryDoc;
}

async function putChecklistsDoc(doc) {
  const res = await fetch('/api/checklists', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(doc),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const payload = await res.json();
  if (payload?.doc) return normalizeChecklistsDoc(payload.doc);
  return doc;
}

function scheduleDiskWrite(doc, gen) {
  diskPending = doc;
  diskPendingGen = gen;
  if (diskTimer) clearTimeout(diskTimer);
  diskTimer = setTimeout(() => {
    diskTimer = null;
    void flushChecklistsToDisk();
  }, 200);
}

/** Awaitable flush of any debounced disk write (unmount / beforeunload / tests). */
export async function flushChecklistsToDisk() {
  if (diskTimer) {
    clearTimeout(diskTimer);
    diskTimer = null;
  }
  const pending = diskPending;
  const pendingGen = diskPendingGen;
  diskPending = null;
  if (!pending) return memoryDoc || loadChecklistsDocFromStorage();
  if (diskFlushPromise) {
    await diskFlushPromise;
    if (diskPending) return flushChecklistsToDisk();
    return memoryDoc || pending;
  }
  diskFlushPromise = (async () => {
    try {
      const saved = await putChecklistsDoc(pending);
      // Keep newer in-memory edits that landed during the PUT.
      if (memoryGen === pendingGen) {
        remember(saved);
        saveChecklistsDocToStorage(saved);
      }
      return memoryDoc || saved;
    } catch {
      return pending;
    } finally {
      diskFlushPromise = null;
    }
  })();
  return diskFlushPromise;
}

export async function fetchChecklistsDoc() {
  // Keep session edits: never replace memory with a GET mid-edit.
  if (memoryDoc) return memoryDoc;

  const local = loadChecklistsDocFromStorage();
  try {
    const res = await fetch('/api/checklists', { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    if (payload?.ok && payload.doc) {
      const remote = normalizeChecklistsDoc(payload.doc);
      // Prefer local when it has more tasks (debounced disk write not flushed yet).
      const preferLocal = countChecklistItems(local) > countChecklistItems(remote);
      const doc = preferLocal ? local : remote;
      remember(doc);
      saveChecklistsDocToStorage(doc);
      if (preferLocal) scheduleDiskWrite(doc, memoryGen);
      return doc;
    }
  } catch {
    /* API unavailable — use local cache */
  }
  remember(local);
  return local;
}

function countChecklistItems(doc) {
  const n = normalizeChecklistsDoc(doc);
  let total = n.project.length;
  for (const list of Object.values(n.byLevel)) {
    total += Array.isArray(list) ? list.length : 0;
  }
  return total;
}

export async function persistChecklistsDoc(doc) {
  const next = remember(doc);
  const gen = memoryGen;
  saveChecklistsDocToStorage(next);
  try {
    window.dispatchEvent(new CustomEvent(CHECKLISTS_CHANGED_EVENT, { detail: next }));
  } catch {
    /* non-browser */
  }
  scheduleDiskWrite(next, gen);
  return next;
}

/** Test helper — clear page-lifetime cache. */
export function resetChecklistsMemoryForTests() {
  memoryDoc = null;
  memoryGen = 0;
  diskPending = null;
  diskPendingGen = 0;
  if (diskTimer) {
    clearTimeout(diskTimer);
    diskTimer = null;
  }
  diskFlushPromise = null;
}
