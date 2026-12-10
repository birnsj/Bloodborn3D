/**
 * Load project game settings for the standalone player (no editor).
 */
import {
  DEFAULT_GAME_SETTINGS,
  GAME_SETTINGS_PUBLIC_URL,
  normalizeGameSettings,
} from '../core/gameSettings.js';
import { defaultFetchJson } from './createStaticAssetResolver.js';

/**
 * @param {typeof defaultFetchJson} [fetchJson]
 * @returns {Promise<{ schemaVersion: number, startingMap: string|null }>}
 */
export async function loadGameSettings(fetchJson = defaultFetchJson) {
  try {
    const raw = await fetchJson(GAME_SETTINGS_PUBLIC_URL);
    if (!raw || typeof raw !== 'object') {
      return { ...DEFAULT_GAME_SETTINGS };
    }
    return normalizeGameSettings(raw);
  } catch (err) {
    // Missing file, SPA HTML fallback, or other fetch failure → unset Starting Map.
    const msg = String(err?.message || err);
    if (
      /\b404\b/.test(msg)
      || /Failed to load/i.test(msg)
      || /Unexpected token/i.test(msg)
      || /not valid JSON/i.test(msg)
      || /is not valid JSON/i.test(msg)
    ) {
      return { ...DEFAULT_GAME_SETTINGS };
    }
    throw err;
  }
}
