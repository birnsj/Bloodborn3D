/**
 * Checklist items (id / text / done). Plain data, engine-neutral.
 * Used by the editor notepad for the Project list (`.editor-local/`) and the Level list
 * (`Levels/<name>.checklist` sidecar). Not read by the game or the standalone player.
 */

export function createChecklistItem(partial = {}) {
  return {
    id: partial.id || `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    text: typeof partial.text === 'string' ? partial.text : '',
    done: Boolean(partial.done),
  };
}

export function normalizeChecklistItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  if (!id) return null;
  return createChecklistItem({ ...raw, id });
}

/** Drops malformed entries and duplicate ids (first wins). */
export function normalizeChecklistItems(list = []) {
  const out = [];
  const seen = new Set();
  for (const entry of Array.isArray(list) ? list : []) {
    const item = normalizeChecklistItem(entry);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}
