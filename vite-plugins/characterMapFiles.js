/**
 * Character editor maps on disk: public/characters/maps/<characterId>.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { World } from '../src/core/World.js';
import { serializeLevel } from '../src/serialization/LevelSerializer.js';
import { assertLevelGeometry, deserializeLevel, validateLevelData } from '../src/serialization/LevelDeserializer.js';
import { atomicWriteJson, isSafeEntityId } from './fsSafety.js';

export function characterMapsDir(charRoot) {
  return path.join(charRoot, 'maps');
}

export function characterMapFile(charRoot, id) {
  if (!isSafeEntityId(id)) return null;
  return path.join(characterMapsDir(charRoot), `${id}.json`);
}

export function emptyCharacterMap(id) {
  return serializeLevel(new World({ name: `${id}-map`, schemaVersion: 2 }));
}

export async function readCharacterMap(charRoot, id) {
  const file = characterMapFile(charRoot, id);
  if (!file) return null;
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

export async function loadOrCreateCharacterMap(charRoot, id) {
  const existing = await readCharacterMap(charRoot, id);
  if (existing) return existing;
  const empty = emptyCharacterMap(id);
  await writeCharacterMap(charRoot, id, empty);
  return empty;
}

export async function writeCharacterMap(charRoot, id, levelData) {
  const file = characterMapFile(charRoot, id);
  if (!file) {
    const err = new Error('valid id required');
    err.code = 'INVALID_ID';
    throw err;
  }
  validateLevelData(levelData);
  assertLevelGeometry(levelData);
  deserializeLevel(levelData);
  await fs.mkdir(characterMapsDir(charRoot), { recursive: true });
  await atomicWriteJson(file, levelData);
  return levelData;
}

export async function deleteCharacterMap(charRoot, id) {
  const file = characterMapFile(charRoot, id);
  if (!file) return;
  try {
    await fs.unlink(file);
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
}

export async function copyCharacterMap(charRoot, fromId, toId) {
  const src = await readCharacterMap(charRoot, fromId);
  const data = src || emptyCharacterMap(toId);
  if (data && typeof data === 'object') data.name = `${toId}-map`;
  await writeCharacterMap(charRoot, toId, data);
  return data;
}
