/**
 * Browser client for localhost Characters API.
 */

async function charactersFetch(action, {
  method = 'GET',
  body = null,
  query = {},
} = {}) {
  const qs = new URLSearchParams({ action, ...query });
  const res = await fetch(`/api/characters?${qs}`, {
    method,
    headers: body != null ? { 'Content-Type': 'application/json' } : undefined,
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || `Characters API failed (${res.status})`);
    err.code = json.code || 'CHARACTERS_ERROR';
    err.status = res.status;
    err.payload = json;
    throw err;
  }
  return json;
}

export function listCharacters() {
  return charactersFetch('list');
}

export function getCharacter(id) {
  return charactersFetch('get', { query: { id } });
}

export function createCharacter(payload) {
  return charactersFetch('create', { method: 'POST', body: payload });
}

export function updateCharacter(payload) {
  return charactersFetch('update', { method: 'POST', body: payload });
}

export function deleteCharacter(id) {
  return charactersFetch('delete', { method: 'POST', body: { id } });
}

export function loadCharacterPrefab(id) {
  return charactersFetch('prefab', { query: { id } });
}

export async function loadCharacterPrefabDoc(prefabId) {
  const id = String(prefabId || '').trim();
  if (!id) return null;
  try {
    const res = await fetch(`/characters/prefabs/${encodeURIComponent(id)}.json`);
    if (!res.ok) return null;
    const { normalizePrefabDefinition } = await import('../prefabs/PrefabDefinition.js');
    return normalizePrefabDefinition(await res.json());
  } catch {
    return null;
  }
}

export function saveCharacterPrefab(id, prefab) {
  return charactersFetch('save-prefab', { method: 'POST', body: { id, prefab } });
}

export function loadCharacterMap(id) {
  return loadCharacterPrefab(id);
}

export function saveCharacterMap(id, map) {
  return charactersFetch('save-map', { method: 'POST', body: { id, map } });
}

export function setCharacterLibrary(library) {
  return charactersFetch('set-library', { method: 'POST', body: { library } });
}

export function listRagdollPresets() {
  return charactersFetch('list-ragdoll-presets');
}

export function createRagdollPreset(payload) {
  return charactersFetch('create-ragdoll-preset', { method: 'POST', body: payload });
}

export function deleteRagdollPreset(id) {
  return charactersFetch('delete-ragdoll-preset', { method: 'POST', body: { id } });
}
