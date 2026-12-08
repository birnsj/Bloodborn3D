import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ENGINE_LEVELS_FOLDER,
  PROJECT_LEVELS_FOLDER,
  LEGACY_LEVELS_FOLDER,
  levelDiskPathCandidates,
} from '../../assets/levelRoots.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ASSETS = path.join(ROOT, 'public', 'assets');

/** Absolute path to a level JSON under Project/Engine/legacy Levels roots. */
export function levelFixturePath(relName) {
  const candidates = levelDiskPathCandidates(relName);
  for (const rel of candidates) {
    const abs = path.join(ASSETS, ...rel.split('/'));
    if (existsSync(abs)) return abs;
  }
  // Prefer project path for error messages / write probes.
  return path.join(ASSETS, ...`${PROJECT_LEVELS_FOLDER}/${String(relName).replace(/\.json$/i, '')}.json`.replace(/\.json\.json$/i, '.json').split('/'));
}

export function levelsFixtureDir(scope = 'project') {
  if (scope === 'engine') return path.join(ASSETS, ...ENGINE_LEVELS_FOLDER.split('/'));
  if (scope === 'legacy') return path.join(ASSETS, LEGACY_LEVELS_FOLDER);
  return path.join(ASSETS, ...PROJECT_LEVELS_FOLDER.split('/'));
}

/** Resolve a registry/disk asset under Project or Engine content (or legacy flat roots). */
export function assetFixturePath(...segments) {
  const rel = segments.join('/').replace(/\\/g, '/');
  const candidates = [
    rel,
    rel.startsWith('Project Content/') || rel.startsWith('Engine Content/')
      ? null
      : `Project Content/${rel}`,
    rel.startsWith('Project Content/') || rel.startsWith('Engine Content/')
      ? null
      : `Engine Content/${rel}`,
  ].filter(Boolean);
  for (const c of candidates) {
    const abs = path.join(ASSETS, ...c.split('/'));
    if (existsSync(abs)) return abs;
  }
  return path.join(ASSETS, ...candidates[0].split('/'));
}

export { ASSETS as assetsFixtureDir, ROOT as projectRootDir };
