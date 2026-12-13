/**
 * Project game settings (engine-neutral).
 * Persisted as `game-settings.json` under the active project's assets root.
 * Starting Map uses the same short level name as the editor Levels list (`test-room.json`).
 */

import { normalizeRenderQualityId } from './renderQuality.js';

export const GAME_SETTINGS_SCHEMA_VERSION = 1;

/** Asset-relative path under the active project assets directory. */
export const GAME_SETTINGS_REL = 'game-settings.json';

/** Public URL the standalone player and editor both fetch. */
export const GAME_SETTINGS_PUBLIC_URL = '/assets/game-settings.json';

export const DEFAULT_GAME_SETTINGS = Object.freeze({
  schemaVersion: GAME_SETTINGS_SCHEMA_VERSION,
  /** Short level file name with `.json`, or null when unset. */
  startingMap: null,
  /** Render quality preset id for Launch Game and the player, or null for the engine default (High). */
  defaultQuality: null,
});

function toPosix(value) {
  return String(value || '').replace(/\\/g, '/').replace(/^\/+/, '').trim();
}

/**
 * Normalize a Levels-list / registry short name to `name.json` (or nested `tutorials/x.json`).
 * Empty input → null.
 */
export function normalizeStartingMapRef(value) {
  const raw = toPosix(value);
  if (!raw) return null;
  if (raw === '.' || raw.includes('..')) return null;
  const withExt = raw.toLowerCase().endsWith('.json') ? raw : `${raw}.json`;
  return withExt;
}

/** Label for UI selects (strip trailing `.json`). */
export function startingMapDisplayName(value) {
  const ref = normalizeStartingMapRef(value);
  if (!ref) return '';
  return ref.replace(/\.json$/i, '');
}

/** Player `?level=` / startPlayer name (no `.json` suffix). */
export function startingMapToPlayerLevelName(value) {
  return startingMapDisplayName(value);
}

/**
 * Clamp / migrate a raw game-settings object.
 * @param {unknown} raw
 * @returns {{ schemaVersion: number, startingMap: string|null, defaultQuality: string|null }}
 */
export function normalizeGameSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const startingMap = normalizeStartingMapRef(src.startingMap ?? src.startingLevel ?? src.bootLevel);
  return {
    schemaVersion: GAME_SETTINGS_SCHEMA_VERSION,
    startingMap,
    defaultQuality: normalizeRenderQualityId(src.defaultQuality),
  };
}

export function mergeGameSettings(base, patch) {
  const current = normalizeGameSettings(base);
  if (!patch || typeof patch !== 'object') return current;
  const next = { ...current };
  if ('startingMap' in patch || 'startingLevel' in patch || 'bootLevel' in patch) {
    next.startingMap = normalizeStartingMapRef(
      patch.startingMap ?? patch.startingLevel ?? patch.bootLevel,
    );
  }
  if ('defaultQuality' in patch) {
    next.defaultQuality = normalizeRenderQualityId(patch.defaultQuality);
  }
  return normalizeGameSettings(next);
}
