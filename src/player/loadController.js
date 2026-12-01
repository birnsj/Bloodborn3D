/**
 * Load a Play controller JSON for standalone player / GameRuntime.
 * Built-ins live at /assets/Controllers/controller_<mode>.json.
 */

import {
  normalizePlayControllerDefinition,
  playControllerAssetId,
  playControllerRelPath,
} from '../assets/playControllerAssets.js';
import { normalizePlayControllerId } from '../core/worldPlay.js';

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

  let relPath;
  if (raw.startsWith('controller_') && !['firstPerson', 'thirdPerson', 'isometric'].some(
    (m) => playControllerAssetId(m) === raw,
  )) {
    // Custom asset id — try Controllers/<id>.json
    relPath = `Controllers/${raw}.json`;
  } else {
    const mode = normalizePlayControllerId(
      raw.startsWith('controller_') ? raw.slice('controller_'.length) : raw,
    );
    relPath = playControllerRelPath(mode);
  }

  try {
    const data = await fetchFn(`/assets/${relPath}`);
    return normalizePlayControllerDefinition(data);
  } catch {
    return null;
  }
}
