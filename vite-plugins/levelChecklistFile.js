/**
 * Level checklist sidecar files: `Levels/<name>.checklist` sits next to `Levels/<name>.json`.
 * Not level data (the game never reads it), and the extension is not `.json` so the
 * level list never shows it as a level. An empty checklist deletes the file.
 */
import fs from 'node:fs/promises';
import { atomicWriteJson } from './fsSafety.js';
import { normalizeChecklistItems } from '../src/core/checklistItems.js';

export const LEVEL_CHECKLIST_EXT = '.checklist';

/** `Levels/tutorials/x.json` → `Levels/tutorials/x.checklist`. */
export function sidecarPathForLevel(levelJsonPath) {
  return levelJsonPath.replace(/\.json$/i, LEVEL_CHECKLIST_EXT);
}

export async function readLevelChecklist(sidecarPath) {
  try {
    const raw = JSON.parse(await fs.readFile(sidecarPath, 'utf8'));
    return normalizeChecklistItems(raw?.items);
  } catch (err) {
    if (err?.code === 'ENOENT') return [];
    throw err;
  }
}

/** Rename/move a level: its sidecar follows. No sidecar → nothing to move. */
export async function moveLevelChecklist(fromJsonPath, toJsonPath) {
  try {
    await fs.rename(sidecarPathForLevel(fromJsonPath), sidecarPathForLevel(toJsonPath));
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
}

/** Delete a level: its sidecar goes with it. */
export async function removeLevelChecklist(levelJsonPath) {
  await fs.rm(sidecarPathForLevel(levelJsonPath), { force: true });
}

export async function writeLevelChecklist(sidecarPath, items) {
  const normalized = normalizeChecklistItems(items);
  if (normalized.length === 0) {
    await fs.rm(sidecarPath, { force: true });
    return [];
  }
  await atomicWriteJson(sidecarPath, { schemaVersion: 1, items: normalized });
  return normalized;
}
