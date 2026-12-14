/**
 * Keeps Game Settings' Starting Map pointing at a real level when that level is renamed or deleted.
 * Without this, renaming the starting level left `startingMap` naming a file that no longer exists and
 * Launch Game could not find its level.
 */
import fs from 'node:fs/promises';
import { normalizeGameSettings, normalizeStartingMapRef } from '../src/core/gameSettings.js';
import { atomicWriteJson } from './fsSafety.js';

/**
 * @param {string} settingsFile absolute path of `game-settings.json`
 * @param {string} fromLevel level file as the Levels API names it (`sub/a.json`)
 * @param {string|null} toLevel new file name, or null to clear the Starting Map (level deleted)
 * @returns {Promise<boolean>} true when the file was changed
 */
export async function retargetStartingMap(settingsFile, fromLevel, toLevel) {
  let raw;
  try {
    raw = JSON.parse(await fs.readFile(settingsFile, 'utf8'));
  } catch (err) {
    if (err?.code === 'ENOENT') return false;
    throw err;
  }
  const current = normalizeStartingMapRef(raw?.startingMap);
  const from = normalizeStartingMapRef(fromLevel);
  if (!current || !from || current.toLowerCase() !== from.toLowerCase()) return false;
  await atomicWriteJson(settingsFile, normalizeGameSettings({
    ...raw,
    startingMap: toLevel == null ? null : normalizeStartingMapRef(toLevel),
  }));
  return true;
}
