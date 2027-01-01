/**
 * Keeps Game Settings' Starting Map pointing at a real level when that level is renamed or deleted,
 * or a level folder holding it is renamed or moved.
 * Without this, renaming the starting level left `startingMap` naming a file that no longer exists and
 * Launch Game could not find its level.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { levelDiskPathCandidates } from '../src/assets/levelRoots.js';
import { GAME_SETTINGS_REL, normalizeGameSettings, normalizeStartingMapRef } from '../src/core/gameSettings.js';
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

const LEVELS_FOLDER_RE = /^(?:(?:Project|Engine) Content\/)?Levels\/(.+)$/i;

/**
 * Call after a Content Browser folder has been renamed or moved on disk.
 * @param {string} assetsDir
 * @param {string} fromFolder e.g. `Project Content/Levels/Dungeons`
 * @param {string} toFolder
 * @returns {Promise<boolean>} true when the Starting Map was repointed
 */
export async function followLevelFolderMove(assetsDir, fromFolder, toFolder) {
  const from = LEVELS_FOLDER_RE.exec(String(fromFolder || ''))?.[1];
  const to = LEVELS_FOLDER_RE.exec(String(toFolder || ''))?.[1];
  if (!from || !to || from === to) return false;
  const settingsFile = path.join(assetsDir, GAME_SETTINGS_REL);
  let current;
  try {
    current = normalizeStartingMapRef(JSON.parse(await fs.readFile(settingsFile, 'utf8'))?.startingMap);
  } catch {
    return false;
  }
  if (!current || !current.toLowerCase().startsWith(`${from.toLowerCase()}/`)) return false;
  // Another Levels root may hold the same path: then the Starting Map still finds its level.
  for (const rel of levelDiskPathCandidates(current)) {
    try {
      await fs.access(path.join(assetsDir, rel));
      return false;
    } catch {
      /* not there */
    }
  }
  return retargetStartingMap(settingsFile, current, `${to}${current.slice(from.length)}`);
}
