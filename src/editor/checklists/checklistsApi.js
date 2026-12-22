/**
 * Client for the editor workspace checklist (prefs + Project tasks).
 * Disk (via localhost API) splits into: checklists.json / project-checklist.json.
 * Level tasks are not here; they live on the level (`world.levelChecklist`).
 * Falls back to localStorage with the same doc shape.
 *
 * Edits write localStorage (+ in-memory) immediately; the disk PUT goes through diskSaveQueue,
 * which retries until it succeeds, and a sync marker keeps an unwritten copy ahead of the file.
 */
import { normalizeChecklistsDoc } from './checklistsModel.js';
import { flushDiskSave, queueDiskSave, resetDiskSavesForTests } from '../persistence/diskSaveQueue.js';
import { readSyncMarker, writeSyncMarker } from '../persistence/syncMarker.js';

export const CHECKLISTS_STORAGE_KEY = 'bloodbound.editor.checklists.v2';
/** Pre-split combined cache — migrated once into v2. */
const CHECKLISTS_STORAGE_KEY_LEGACY = 'bloodbound.editor.checklists.v1';
export const CHECKLISTS_CHANGED_EVENT = 'bb:checklists-changed';
export const CHECKLISTS_SYNC_KEY = 'bloodbound.editor.checklists.sync.v1';
const DISK_SAVE_ID = 'checklist';

/** Page-lifetime cache — wins over a stale GET while edits are in flight. */
let memoryDoc = null;
let memoryGen = 0;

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
  writeSyncMarker(CHECKLISTS_SYNC_KEY, false);
  queueDiskSave({
    id: DISK_SAVE_ID,
    label: 'checklist',
    value: { doc, gen },
    write: (pending) => putChecklistsDoc(pending.doc),
    onSaved: (saved, { latest, value }) => {
      if (!latest) return;
      // Keep newer in-memory edits that landed during the PUT.
      if (memoryGen === value.gen) {
        remember(saved);
        saveChecklistsDocToStorage(saved);
      }
      writeSyncMarker(CHECKLISTS_SYNC_KEY, true);
    },
  });
}

/** Write any debounced or previously failed change now (unmount / page hide / tests). */
export async function flushChecklistsToDisk() {
  await flushDiskSave(DISK_SAVE_ID);
  return memoryDoc || loadChecklistsDocFromStorage();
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
      // 'unsaved': an edit never reached disk, so this browser's copy is newer. No marker at all means
      // a cache from before the marker existed; for those, keep the copy that has more tasks.
      const marker = readSyncMarker(CHECKLISTS_SYNC_KEY);
      const preferLocal = marker === 'unsaved'
        || (marker === null && countChecklistItems(local) > countChecklistItems(remote));
      const doc = preferLocal ? local : remote;
      remember(doc);
      saveChecklistsDocToStorage(doc);
      if (preferLocal) scheduleDiskWrite(doc, memoryGen);
      else writeSyncMarker(CHECKLISTS_SYNC_KEY, true);
      return doc;
    }
  } catch {
    /* API unavailable — use local cache */
  }
  remember(local);
  return local;
}

function countChecklistItems(doc) {
  return normalizeChecklistsDoc(doc).project.length;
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
  resetDiskSavesForTests();
}
