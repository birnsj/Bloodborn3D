/**
 * Open the standalone game window (`/player.html`) for the project's Starting Map.
 * Does not pass editor world state — the player loads from disk / game-settings.json.
 */

import {
  normalizeStartingMapRef,
  startingMapDisplayName,
  startingMapToPlayerLevelName,
} from '../../core/gameSettings.js';
import { loadGameSettingsPreferStatic } from '../../io/gameSettingsClient.js';
import { listLevels } from '../../io/levelFileApi.js';
import {
  outerSizeForClientArea,
  resizePlayWindowToClient,
} from '../../player/playWindowSize.js';
import {
  PLAY_WINDOW_FULL_ID,
  resolvePlayWindowTarget,
} from './playWindowPresets.js';

export const LAUNCH_GAME_WINDOW_NAME = 'bloodbound-game';

/** Canonical standalone game URL (no query). Player reads Starting Map from game-settings.json. */
export function gamePlayerUrl(origin = typeof window !== 'undefined' ? window.location.origin : '') {
  const base = String(origin || '').replace(/\/$/, '');
  return `${base}/player.html`;
}

export class LaunchGameError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {{ startingMap?: string|null }} [details]
   */
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'LaunchGameError';
    this.code = code;
    this.startingMap = details.startingMap ?? null;
  }
}

/**
 * Resolve and validate the Starting Map for Launch Game.
 * @param {{
 *   settings?: { startingMap?: string|null }|null,
 *   levels?: string[]|null,
 * }} [opts]
 * @returns {Promise<{ startingMap: string, levelName: string, displayName: string }>}
 */
export async function resolveLaunchStartingMap({
  settings = null,
  levels = null,
} = {}) {
  const gameSettings = settings
    ? { startingMap: normalizeStartingMapRef(settings.startingMap) }
    : await loadGameSettingsPreferStatic();
  const startingMap = normalizeStartingMapRef(gameSettings.startingMap);
  if (!startingMap) {
    throw new LaunchGameError(
      'STARTING_MAP_UNSET',
      'Starting Map is not set. Open Game Settings → Starting Map.',
      { startingMap: null },
    );
  }

  const available = Array.isArray(levels) ? levels : await listLevels();
  const match = available.find((name) => normalizeStartingMapRef(name) === startingMap);
  if (!match) {
    const label = startingMapDisplayName(startingMap) || startingMap;
    throw new LaunchGameError(
      'STARTING_MAP_MISSING',
      `Starting Map "${label}" was not found in this project's saved maps. Open Game Settings → Starting Map.`,
      { startingMap },
    );
  }

  return {
    startingMap,
    levelName: startingMapToPlayerLevelName(startingMap),
    displayName: startingMapDisplayName(startingMap),
  };
}

function clampToScreen(width, height) {
  const availW = Number(window.screen?.availWidth) || width;
  const availH = Number(window.screen?.availHeight) || height;
  const w = Math.max(320, Math.min(Math.round(width), availW));
  const h = Math.max(240, Math.min(Math.round(height), availH));
  return { width: w, height: h };
}

/**
 * Open a game-only window at `/player.html` (Starting Map from project settings).
 * @param {{
 *   editorSettings?: object,
 *   gameSettings?: { startingMap?: string|null }|null,
 *   levels?: string[]|null,
 * }} [opts]
 * @returns {Promise<{ url: string, startingMap: string, width: number, height: number, window: Window }>}
 */
export async function openLaunchGameWindow({
  editorSettings = {},
  gameSettings = null,
  levels = null,
} = {}) {
  const resolved = await resolveLaunchStartingMap({ settings: gameSettings, levels });
  const url = gamePlayerUrl();

  let width = 1280;
  let height = 720;
  const target = resolvePlayWindowTarget(editorSettings || {});
  if (!target.full && target.presetId !== PLAY_WINDOW_FULL_ID && target.width && target.height) {
    width = target.width;
    height = target.height;
  }
  const clamped = clampToScreen(width, height);
  const outer = outerSizeForClientArea(clamped.width, clamped.height);
  const features = [
    `width=${outer.width}`,
    `height=${outer.height}`,
    'menubar=no',
    'toolbar=no',
    'location=yes',
    'status=no',
    'resizable=yes',
  ].join(',');

  const popup = window.open(url, LAUNCH_GAME_WINDOW_NAME, features);
  if (!popup) {
    throw new LaunchGameError(
      'POPUP_BLOCKED',
      'Could not open the game window. Allow pop-ups for this site, then try Launch Game again.',
      { startingMap: resolved.startingMap },
    );
  }

  try {
    resizePlayWindowToClient(popup, clamped.width, clamped.height);
  } catch {
    /* ignore — some browsers delay resize until load */
  }

  try {
    popup.focus();
  } catch {
    /* ignore */
  }

  return {
    url,
    startingMap: resolved.startingMap,
    levelName: resolved.levelName,
    width: clamped.width,
    height: clamped.height,
    window: popup,
  };
}
