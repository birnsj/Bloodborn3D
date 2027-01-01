/**
 * Client for the Level checklist. Each level's tasks live in a sidecar file next to its JSON
 * (`Levels/<name>.checklist`) via localhost `/api/level-checklist`. The level JSON is not
 * touched, so a task edit does not mark the level unsaved.
 *
 * The session cache wins over GET so typed tasks are never replaced by a stale read.
 * A failed GET throws: the panel then blocks editing, because a PUT from an empty list
 * would overwrite the file on disk.
 */
import { normalizeChecklistItems } from '../../core/checklistItems.js';
import {
  dropDiskSave,
  flushDiskSaves,
  queueDiskSave,
  resetDiskSavesForTests,
} from '../persistence/diskSaveQueue.js';

const WRITE_DELAY_MS = 250;
const DISK_SAVE_PREFIX = 'level-checklist:';
/** Browser copy of a list that has not reached its sidecar yet, so a reload cannot lose it. */
export const LEVEL_CHECKLIST_UNSAVED_PREFIX = 'bloodbound.editor.levelChecklist.unsaved.v1:';

/** levelKey (e.g. `subractive.json`) → items for this session. */
const cache = new Map();
const resetListeners = new Set();

function endpointFor(levelKey) {
  return `/api/level-checklist?level=${encodeURIComponent(levelKey)}`;
}

function readUnsaved(levelKey) {
  try {
    const raw = localStorage.getItem(LEVEL_CHECKLIST_UNSAVED_PREFIX + levelKey);
    return raw ? normalizeChecklistItems(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** `items` null clears the copy (the sidecar has them now). */
function writeUnsaved(levelKey, items) {
  try {
    const key = LEVEL_CHECKLIST_UNSAVED_PREFIX + levelKey;
    if (items) localStorage.setItem(key, JSON.stringify(items));
    else localStorage.removeItem(key);
  } catch {
    /* storage blocked or full: the queued write still runs */
  }
}

async function putLevelChecklist(levelKey, items) {
  const res = await fetch(endpointFor(levelKey), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export function getLevelChecklistSync(levelKey) {
  return cache.get(levelKey) || [];
}

/** Loads a level's tasks once per session. Throws when the API cannot be read. */
export async function fetchLevelChecklist(levelKey) {
  if (cache.has(levelKey)) return cache.get(levelKey);
  const res = await fetch(endpointFor(levelKey), { method: 'GET' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const payload = await res.json();
  // Edits made while the GET was in flight stay ahead of what was on disk.
  if (cache.has(levelKey)) return cache.get(levelKey);
  const unsaved = readUnsaved(levelKey);
  if (unsaved) return setLevelChecklist(levelKey, unsaved);
  const items = normalizeChecklistItems(payload?.items);
  cache.set(levelKey, items);
  return items;
}

/** Updates the session copy and queues a write of this level's sidecar. */
export function setLevelChecklist(levelKey, items) {
  const next = normalizeChecklistItems(items);
  cache.set(levelKey, next);
  writeUnsaved(levelKey, next);
  queueDiskSave({
    id: DISK_SAVE_PREFIX + levelKey,
    label: `tasks for ${levelKey}`,
    value: next,
    write: (pending) => putLevelChecklist(levelKey, pending),
    onSaved: (_result, { latest }) => {
      if (latest) writeUnsaved(levelKey, null);
    },
    delayMs: WRITE_DELAY_MS,
  });
  return next;
}

/** Calls `listener(levelKey)` when a level's tasks are cleared. Returns unsubscribe. */
export function subscribeLevelChecklistReset(listener) {
  resetListeners.add(listener);
  return () => resetListeners.delete(listener);
}

/** A new level took this name: the old tasks go, on disk and in an open panel. */
export function resetLevelChecklist(levelKey) {
  setLevelChecklist(levelKey, []);
  for (const listener of resetListeners) listener(levelKey);
}

/**
 * Save As: the new file starts with the tasks of the level it was saved from.
 * Call before the editor switches to the new name, so the panel reads the copy.
 */
export async function copyLevelChecklist(fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey) return;
  try {
    await flushLevelChecklists();
    const items = await fetchLevelChecklist(fromKey);
    setLevelChecklist(toKey, items);
  } catch (err) {
    console.warn(`Level checklist for ${fromKey} was not copied to ${toKey}:`, err);
  }
}

/**
 * After a level is renamed or deleted: drop the session copy and any pending write, so a
 * late write cannot recreate the old sidecar. Call after flushLevelChecklists().
 */
export function forgetLevelChecklist(levelKey) {
  dropDiskSave(DISK_SAVE_PREFIX + levelKey);
  writeUnsaved(levelKey, null);
  cache.delete(levelKey);
}

/** Writes any waiting level checklist now. Resolves false if one still is not on disk. */
export function flushLevelChecklists() {
  return flushDiskSaves((id) => id.startsWith(DISK_SAVE_PREFIX));
}

/** Test helper — clear the session cache and pending writes. */
export function resetLevelChecklistCacheForTests() {
  resetDiskSavesForTests();
  cache.clear();
}
