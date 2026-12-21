import { normalizeCharacter } from '../characters/characterSchema.js';
import { characterPrefabRelPath } from '../characters/characterPrefab.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { defaultFetchJson } from './createStaticAssetResolver.js';

/** Character JSON lives under /characters/<id>.json (public/characters). */
export function characterUrlFor(id) {
  return `/characters/${encodeURIComponent(id)}.json`;
}

/**
 * Load a Character document for standalone Play binding.
 * @returns {Promise<object|null>}
 */
export async function loadCharacterDoc(id, fetchJson = defaultFetchJson) {
  const safe = String(id || '').trim();
  if (!safe) return null;
  try {
    const raw = await fetchJson(characterUrlFor(safe));
    return normalizeCharacter(raw);
  } catch {
    return null;
  }
}

/** Character Prefab JSON lives under /characters/prefabs/<prefabId>.json. */
export function characterPrefabUrlFor(prefabId) {
  const rel = characterPrefabRelPath(prefabId);
  return rel ? `/${rel}` : null;
}

export async function loadCharacterPrefabDoc(prefabId, fetchJson = defaultFetchJson) {
  const url = characterPrefabUrlFor(prefabId);
  if (!url) return null;
  try {
    return normalizePrefabDefinition(await fetchJson(url));
  } catch {
    return null;
  }
}
