/**
 * Client for sticky-note reminders.
 * Prefers `.editor-local/sticky-notes.json` via localhost API; falls back to localStorage.
 */
import { normalizeStickyNotesDoc } from './stickyNotesModel.js';
import { flushDiskSave, queueDiskSave } from '../persistence/diskSaveQueue.js';
import { readSyncMarker, writeSyncMarker } from '../persistence/syncMarker.js';

export const STICKY_NOTES_STORAGE_KEY = 'bloodbound.editor.stickyNotes.v1';
export const STICKY_NOTES_SYNC_KEY = 'bloodbound.editor.stickyNotes.sync.v1';
const DISK_SAVE_ID = 'sticky-notes';
export const STICKY_NOTES_CHANGED_EVENT = 'bb:sticky-notes-changed';
export const STICKY_NOTES_ADD_EVENT = 'bb:sticky-notes-add';

/** Ask the sticky-notes layer to create a note (notes overlay Add). */
export function requestAddStickyNote() {
  try {
    window.dispatchEvent(new CustomEvent(STICKY_NOTES_ADD_EVENT));
  } catch {
    /* non-browser */
  }
}

/** Latest known doc from localStorage (toolbar toggle; no re-GET). */
export function getStickyNotesDocSync() {
  return loadStickyNotesDocFromStorage();
}

export function getStickyNotesVisibleSync() {
  return getStickyNotesDocSync().visible !== false;
}

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadStickyNotesDocFromStorage() {
  try {
    const raw = storage()?.getItem(STICKY_NOTES_STORAGE_KEY);
    if (!raw) return normalizeStickyNotesDoc({});
    return normalizeStickyNotesDoc(JSON.parse(raw));
  } catch {
    return normalizeStickyNotesDoc({});
  }
}

export function saveStickyNotesDocToStorage(doc) {
  const next = normalizeStickyNotesDoc(doc);
  try {
    storage()?.setItem(STICKY_NOTES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
  return next;
}

async function putStickyNotesDoc(doc) {
  const res = await fetch('/api/sticky-notes', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(doc),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const payload = await res.json();
  return payload?.doc ? normalizeStickyNotesDoc(payload.doc) : doc;
}

/** Keep the doc in this browser now and write it to disk shortly, retrying until it gets there. */
export function scheduleStickyNotesSave(doc) {
  const next = saveStickyNotesDocToStorage(doc);
  writeSyncMarker(STICKY_NOTES_SYNC_KEY, false);
  queueDiskSave({
    id: DISK_SAVE_ID,
    label: 'sticky notes',
    value: next,
    write: putStickyNotesDoc,
    onSaved: (_saved, { latest }) => {
      if (latest) writeSyncMarker(STICKY_NOTES_SYNC_KEY, true);
    },
  });
  // Saves run inside React state updaters; listeners set state, so tell them after the render.
  queueMicrotask(() => {
    try {
      window.dispatchEvent(new CustomEvent(STICKY_NOTES_CHANGED_EVENT, { detail: next }));
    } catch {
      /* non-browser */
    }
  });
  return next;
}

export async function fetchStickyNotesDoc() {
  try {
    const res = await fetch('/api/sticky-notes', { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    if (payload?.ok && payload.doc) {
      // An edit that never reached the disk is newer than the file: keep it and write it again.
      if (readSyncMarker(STICKY_NOTES_SYNC_KEY) === 'unsaved') {
        return scheduleStickyNotesSave(loadStickyNotesDocFromStorage());
      }
      const doc = normalizeStickyNotesDoc(payload.doc);
      saveStickyNotesDocToStorage(doc);
      return doc;
    }
  } catch {
    /* API unavailable — use local cache */
  }
  return loadStickyNotesDocFromStorage();
}

/** Save now and tell the sticky-notes layer about it (toolbar show/hide). */
export async function persistStickyNotesDoc(doc) {
  const next = scheduleStickyNotesSave(doc);
  await flushDiskSave(DISK_SAVE_ID);
  return next;
}
