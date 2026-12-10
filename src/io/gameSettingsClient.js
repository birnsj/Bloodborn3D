/**
 * Browser client for project game settings (`/api/game-settings` + static `/assets/game-settings.json`).
 */
import {
  GAME_SETTINGS_PUBLIC_URL,
  mergeGameSettings,
  normalizeGameSettings,
} from '../core/gameSettings.js';

async function parseJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    const err = new Error(data?.error || res.statusText || 'Game settings request failed');
    err.code = data?.code || `HTTP_${res.status}`;
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Read via localhost API (creates defaults when the file is missing). */
export async function fetchGameSettings() {
  const data = await parseJson(await fetch('/api/game-settings'));
  return normalizeGameSettings(data.settings);
}

/** Patch and persist Starting Map / other game settings. */
export async function saveGameSettings(patch) {
  const data = await parseJson(await fetch('/api/game-settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ settings: patch }),
  }));
  return normalizeGameSettings(data.settings);
}

/**
 * Prefer the API; fall back to the static assets URL (same file the player reads).
 * Useful when the API is briefly unavailable but `/assets` still serves.
 */
export async function loadGameSettingsPreferStatic() {
  try {
    return await fetchGameSettings();
  } catch {
    const res = await fetch(GAME_SETTINGS_PUBLIC_URL, { cache: 'no-store' });
    if (res.status === 404) {
      return normalizeGameSettings({});
    }
    if (!res.ok) {
      throw new Error(`Failed to load game settings: ${res.status}`);
    }
    return normalizeGameSettings(await res.json());
  }
}

export { mergeGameSettings, normalizeGameSettings };
