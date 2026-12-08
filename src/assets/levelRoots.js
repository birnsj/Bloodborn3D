/**
 * Level disk roots under public/assets after Project/Engine Content split.
 * Short level names (test-room.json, tutorials/empty.json) resolve across these roots.
 */

import {
  PROJECT_CONTENT_ROOT,
  ENGINE_CONTENT_ROOT,
} from './projectEngineContent.js';

export const PROJECT_LEVELS_FOLDER = `${PROJECT_CONTENT_ROOT}/Levels`;
export const ENGINE_LEVELS_FOLDER = `${ENGINE_CONTENT_ROOT}/Levels`;
/** Pre-migration flat root — kept as a resolve fallback only. */
export const LEGACY_LEVELS_FOLDER = 'Levels';

/** Default folder for new / saved game levels. */
export const LEVELS_FOLDER = PROJECT_LEVELS_FOLDER;

export const LEVEL_SEARCH_FOLDERS = Object.freeze([
  PROJECT_LEVELS_FOLDER,
  ENGINE_LEVELS_FOLDER,
  LEGACY_LEVELS_FOLDER,
]);

function toPosix(p) {
  return String(p || '').replace(/\\/g, '/').replace(/^\/+/, '');
}

function withJsonExt(name) {
  const n = toPosix(name);
  return n.toLowerCase().endsWith('.json') ? n : `${n}.json`;
}

function encodeAssetUrlPath(rel) {
  return `/assets/${toPosix(rel).split('/').map(encodeURIComponent).join('/')}`;
}

/** True when rel already includes a Levels bucket under assets. */
export function isAbsoluteLevelsRel(rel) {
  const p = toPosix(rel);
  if (/^(Project|Engine) Content\/Levels\//i.test(p)) return true;
  if (/^Levels\//i.test(p)) return true;
  return false;
}

/**
 * Prefer Engine for tutorials / tool acceptance / verify levels; Project otherwise.
 * Matches projectEngineContent classification for common short names.
 */
export function preferredLevelsFolderForName(relInsideLevels) {
  const inside = toPosix(relInsideLevels).replace(/\.json$/i, '');
  const hay = inside.toLowerCase();
  if (hay.startsWith('tutorials/') || hay === 'tutorials') return ENGINE_LEVELS_FOLDER;
  if (/gothic-mansion|gothic.mansion/.test(hay)) return PROJECT_LEVELS_FOLDER;
  const base = inside.split('/').pop() || inside;
  if (/^acceptance-/i.test(base) || /^verify-/i.test(base) || /^open-sky-acceptance$/i.test(base)) {
    return ENGINE_LEVELS_FOLDER;
  }
  return PROJECT_LEVELS_FOLDER;
}

/**
 * Candidate asset-relative paths for a short or absolute level name.
 * @param {string} relName short (`test-room`) or rooted (`Project Content/Levels/x.json`)
 */
export function levelDiskPathCandidates(relName) {
  const raw = toPosix(relName);
  if (!raw) return [];
  if (isAbsoluteLevelsRel(raw)) {
    return [withJsonExt(raw)];
  }
  const inside = withJsonExt(raw);
  const preferred = preferredLevelsFolderForName(inside);
  const ordered = [
    preferred,
    ...LEVEL_SEARCH_FOLDERS.filter((f) => f !== preferred),
  ];
  return ordered.map((folder) => `${folder}/${inside}`);
}

/** Public URL for the preferred location of a level name. */
export function levelPublicUrl(relName) {
  const candidates = levelDiskPathCandidates(relName);
  if (!candidates.length) return encodeAssetUrlPath(`${LEVELS_FOLDER}/untitled.json`);
  return encodeAssetUrlPath(candidates[0]);
}

/** All public URLs to try when loading by short name. */
export function levelPublicUrlCandidates(relName) {
  return levelDiskPathCandidates(relName).map(encodeAssetUrlPath);
}
