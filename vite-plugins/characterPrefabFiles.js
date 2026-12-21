/**
 * Character-owned Prefabs on disk: public/characters/prefabs/<prefabId>.json
 * A leftover characters/maps/<characterId>.json migrates into the Prefab on first load.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizePrefabDefinition } from '../src/prefabs/PrefabDefinition.js';
import {
  characterPrefabFromMap,
  characterPrefabRelPath,
  createEmptyCharacterPrefab,
  ownedCharacterPrefabId,
} from '../src/characters/characterPrefab.js';
import { atomicWriteJson, isSafeEntityId } from './fsSafety.js';
import { readCharacterMap } from './characterMapFiles.js';

export function characterPrefabsDir(charRoot) {
  return path.join(charRoot, 'prefabs');
}

export function characterPrefabFile(charRoot, prefabId) {
  if (!isSafeEntityId(prefabId)) return null;
  return path.join(characterPrefabsDir(charRoot), `${prefabId}.json`);
}

export async function readCharacterPrefab(charRoot, prefabId) {
  const file = characterPrefabFile(charRoot, prefabId);
  if (!file) return null;
  try {
    return normalizePrefabDefinition(JSON.parse(await fs.readFile(file, 'utf8')));
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

export async function writeCharacterPrefab(charRoot, prefabId, definition) {
  const file = characterPrefabFile(charRoot, prefabId);
  if (!file) {
    const err = new Error('valid id required');
    err.code = 'INVALID_ID';
    throw err;
  }
  const normalized = normalizePrefabDefinition({ ...definition, id: prefabId });
  if (!normalized) {
    const err = new Error('Invalid Character Prefab');
    err.code = 'INVALID_PREFAB';
    throw err;
  }
  await fs.mkdir(characterPrefabsDir(charRoot), { recursive: true });
  await atomicWriteJson(file, normalized);
  return normalized;
}

export async function loadOrCreateCharacterPrefab(charRoot, character) {
  const prefabId = String(character?.prefabId || '').trim() || ownedCharacterPrefabId(character?.id);
  if (!prefabId) return null;
  const existing = await readCharacterPrefab(charRoot, prefabId);
  if (existing) return existing;
  const leftoverMap = character?.id ? await readCharacterMap(charRoot, character.id) : null;
  const created = leftoverMap
    ? characterPrefabFromMap(leftoverMap, { id: prefabId, name: character.name || prefabId })
    : createEmptyCharacterPrefab({ id: prefabId, name: character?.name || prefabId });
  await writeCharacterPrefab(charRoot, prefabId, created);
  return created;
}

export async function deleteCharacterPrefab(charRoot, prefabId) {
  const file = characterPrefabFile(charRoot, prefabId);
  if (!file) return;
  try {
    await fs.unlink(file);
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
}

export async function copyCharacterPrefab(charRoot, fromCharacter, toCharacter) {
  const fromId = String(fromCharacter?.prefabId || '').trim() || ownedCharacterPrefabId(fromCharacter?.id);
  const toId = String(toCharacter?.prefabId || '').trim() || ownedCharacterPrefabId(toCharacter?.id);
  const src = fromId ? await readCharacterPrefab(charRoot, fromId) : null;
  const data = src
    ? { ...src, id: toId, name: toCharacter?.name || src.name }
    : createEmptyCharacterPrefab({ id: toId, name: toCharacter?.name || toId });
  await writeCharacterPrefab(charRoot, toId, data);
  return data;
}

export { characterPrefabRelPath };
