/**
 * Resolve which map the standalone player should load.
 * Prefer explicit `?level=`; otherwise use Game Settings → Starting Map.
 * Never falls back to a hard-coded map.
 */
import {
  normalizeStartingMapRef,
  startingMapToPlayerLevelName,
} from '../core/gameSettings.js';
import { loadGameSettings } from './loadGameSettings.js';

export class PlayerBootError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {{ levelName?: string|null }} [details]
   */
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'PlayerBootError';
    this.code = code;
    this.levelName = details.levelName ?? null;
  }
}

/**
 * @param {{
 *   search?: string|URLSearchParams,
 *   fetchJson?: Function,
 * }} [opts]
 * @returns {Promise<{ levelName: string, source: 'query'|'settings' }>}
 */
export async function resolvePlayerBootLevel({
  search = typeof window !== 'undefined' ? window.location.search : '',
  fetchJson,
} = {}) {
  const params = typeof search === 'string'
    ? new URLSearchParams(search.startsWith('?') ? search : `?${search}`)
    : search;

  const fromQuery = params?.get?.('level');
  if (fromQuery != null && String(fromQuery).trim()) {
    const ref = normalizeStartingMapRef(fromQuery);
    const levelName = startingMapToPlayerLevelName(ref);
    if (!levelName) {
      throw new PlayerBootError(
        'LEVEL_QUERY_INVALID',
        'The level URL parameter is empty. Use Game Settings → Starting Map, or pass ?level=<map>.',
      );
    }
    return { levelName, source: 'query' };
  }

  const settings = await loadGameSettings(fetchJson);
  const ref = normalizeStartingMapRef(settings.startingMap);
  if (!ref) {
    throw new PlayerBootError(
      'STARTING_MAP_UNSET',
      'Starting Map is not set. In Grid Works open Game Settings → Starting Map.',
    );
  }
  return {
    levelName: startingMapToPlayerLevelName(ref),
    source: 'settings',
  };
}
