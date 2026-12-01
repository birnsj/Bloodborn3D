/**
 * Load a Play controller JSON for standalone player / GameRuntime.
 * Built-ins live at /assets/Controllers/controller_<mode>.json; custom controllers may sit in
 * a Content Browser subfolder, so their path is looked up in /assets/registry.json.
 */

import {
  normalizePlayControllerDefinition,
  playControllerAssetId,
  playControllerRelPath,
} from '../assets/playControllerAssets.js';
import { normalizePlayControllerId } from '../core/worldPlay.js';

const MODE_IDS = ['firstPerson', 'thirdPerson', 'isometric'];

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
    candidates.push(`Controllers/${raw}.json`);
  } else {
    const mode = normalizePlayControllerId(
      raw.startsWith('controller_') ? raw.slice('controller_'.length) : raw,
    );
    candidates.push(playControllerRelPath(mode));
  }

  for (const rel of candidates) {
    try {
      return normalizePlayControllerDefinition(await fetchFn(`/assets/${rel}`));
    } catch {
      // try the registry path below
    }
  }

  if (isCustomAssetId) {
    try {
      const registry = await fetchFn('/assets/registry.json');
      const entry = (registry?.assets || []).find((a) => a.id === raw && a.kind === 'controller');
      if (entry?.path && !candidates.includes(entry.path)) {
        return normalizePlayControllerDefinition(await fetchFn(`/assets/${entry.path}`));
      }
    } catch {
      // fall through
    }
  }
  return null;
}
