/**
 * Load a Play controller JSON for standalone player / GameRuntime.
 * Built-ins live at /assets/Engine Content/Controllers/controller_<mode>.json;
 * legacy Controllers/ is still tried. Custom controllers may sit in a Content Browser
 * subfolder, so their path is looked up in /assets/registry.json.
 */

import {
  normalizePlayControllerDefinition,
  playControllerAssetId,
  playControllerRelPath,
  PLAY_CONTROLLER_FOLDER,
} from '../assets/playControllerAssets.js';
import { normalizePlayControllerId } from '../core/worldPlay.js';

const MODE_IDS = ['firstPerson', 'thirdPerson', 'isometric'];
const LEGACY_CONTROLLER_FOLDER = 'Controllers';

/**
 * @param {string} controllerIdOrAssetId mode id (firstPerson) or asset id (controller_…)
 * @param {typeof fetch} [fetchJson]
 */
export async function loadControllerDoc(controllerIdOrAssetId, fetchJson = null) {
  const fetchFn = fetchJson || (async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
    return res.json();
  });

  const raw = String(controllerIdOrAssetId || '').trim();
  if (!raw) return null;

  const isCustomAssetId = raw.startsWith('controller_')
    && !MODE_IDS.some((m) => playControllerAssetId(m) === raw);

  const candidates = [];
  if (isCustomAssetId) {
    candidates.push(`${PLAY_CONTROLLER_FOLDER}/${raw}.json`);
    candidates.push(`${LEGACY_CONTROLLER_FOLDER}/${raw}.json`);
  } else {
    const mode = normalizePlayControllerId(
      raw.startsWith('controller_') ? raw.slice('controller_'.length) : raw,
    );
    candidates.push(playControllerRelPath(mode));
    candidates.push(`${LEGACY_CONTROLLER_FOLDER}/${playControllerAssetId(mode)}.json`);
  }

  for (const rel of candidates) {
    try {
      return normalizePlayControllerDefinition(await fetchFn(`/assets/${rel.split('/').map(encodeURIComponent).join('/')}`));
    } catch {
      // try the registry path below
    }
  }

  try {
    const registry = await fetchFn('/assets/registry.json');
    const entry = (registry?.assets || []).find((a) => {
      if (a?.kind !== 'controller') return false;
      if (a.id === raw) return true;
      if (!isCustomAssetId && a.id === playControllerAssetId(
        normalizePlayControllerId(raw.startsWith('controller_') ? raw.slice('controller_'.length) : raw),
      )) return true;
      return false;
    });
    if (entry?.path && !candidates.includes(entry.path)) {
      return normalizePlayControllerDefinition(
        await fetchFn(`/assets/${entry.path.split('/').map(encodeURIComponent).join('/')}`),
      );
    }
  } catch {
    // fall through
  }
  return null;
}
