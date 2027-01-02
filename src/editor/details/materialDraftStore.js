/**
 * Unsaved material edits made in Details. They stay with the material, not with the panel, until
 * Save or Cancel, and count as unsaved work through the Save All list.
 */
import { useSyncExternalStore } from 'react';
import { materialDraftToSavePayload } from '../materials/materialDraft.js';
import { registerSaveAllModule } from '../saveAllRegistry.js';

/**
 * `saved` is the definition the edits started from; `load` and `persist` read and write it.
 * @typedef {{ draft: object, saved: object, load: (id: string) => Promise<object|null>, persist: (id: string, payload: object) => Promise<unknown> }} KeptDraft
 */

/** @type {Map<string, KeptDraft>} */
const drafts = new Map();
const listeners = new Set();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getMaterialDraft(id) {
  return drafts.get(id) || null;
}

export function useKeptMaterialDraft(id) {
  return useSyncExternalStore(subscribe, () => getMaterialDraft(id));
}

export function keepMaterialDraft(id, entry) {
  drafts.set(id, entry);
  notify();
}

export function dropMaterialDraft(id) {
  if (drafts.delete(id)) notify();
}

export function discardAllMaterialDrafts() {
  if (!drafts.size) return;
  drafts.clear();
  notify();
}

export async function saveKeptMaterialDrafts() {
  for (const [id, entry] of [...drafts]) {
    const current = await entry.load(id);
    // A material deleted since has nothing to save into.
    if (current) {
      // A rename made elsewhere wins unless the name was edited here.
      const name = entry.draft.name === entry.saved.name ? current.name : entry.draft.name;
      const payload = materialDraftToSavePayload({ ...entry.draft, name });
      if (!payload) throw new Error(`Could not save the material ${entry.draft.name}`);
      await entry.persist(id, payload);
    }
    if (drafts.get(id) === entry) dropMaterialDraft(id);
  }
}

registerSaveAllModule({
  id: 'details-material-drafts',
  label: 'Material edits in Details',
  isDirty: () => drafts.size > 0,
  save: saveKeptMaterialDrafts,
});
