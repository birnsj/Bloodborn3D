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

const WRITE_DELAY_MS = 250;

/** levelKey (e.g. `subractive.json`) → items for this session. */
const cache = new Map();
/** levelKey → debounce timer for the next PUT. */
const pendingWrites = new Map();

function endpointFor(levelKey) {
  return `/api/level-checklist?level=${encodeURIComponent(levelKey)}`;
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
  const items = normalizeChecklistItems(payload?.items);
  cache.set(levelKey, items);
  return items;
}

/** Updates the session copy and schedules a debounced write of this level's sidecar. */
export function setLevelChecklist(levelKey, items) {
  const next = normalizeChecklistItems(items);
  cache.set(levelKey, next);
  clearTimeout(pendingWrites.get(levelKey));
  pendingWrites.set(levelKey, setTimeout(() => {
    pendingWrites.delete(levelKey);
    void putLevelChecklist(levelKey);
  }, WRITE_DELAY_MS));
  return next;
}

async function putLevelChecklist(levelKey) {
  const items = cache.get(levelKey) || [];
  try {
    const res = await fetch(endpointFor(levelKey), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    // The session copy is kept, so the next edit retries the whole list.
    console.warn(`Level checklist for ${levelKey} was not saved:`, err);
  }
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
  clearTimeout(pendingWrites.get(levelKey));
  pendingWrites.delete(levelKey);
  cache.delete(levelKey);
}

/** Writes any debounced level checklist now (page hide / unmount). */
export async function flushLevelChecklists() {
  const keys = [...pendingWrites.keys()];
  for (const key of keys) {
    clearTimeout(pendingWrites.get(key));
    pendingWrites.delete(key);
  }
  await Promise.all(keys.map((key) => putLevelChecklist(key)));
}

/** Test helper — clear the session cache and pending writes. */
export function resetLevelChecklistCacheForTests() {
  for (const timer of pendingWrites.values()) clearTimeout(timer);
  pendingWrites.clear();
  cache.clear();
}
