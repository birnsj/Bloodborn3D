/**
 * Which render quality preset the standalone player uses.
 * `?quality=low|medium|high|ultra` wins; otherwise Game Settings -> Default Quality; otherwise null,
 * which the runtime resolves to High. Never throws: a missing settings file just means "default".
 */
import { normalizeRenderQualityId } from '../core/renderQuality.js';
import { loadGameSettings } from './loadGameSettings.js';

/**
 * @param {{ search?: string|URLSearchParams, fetchJson?: Function }} [opts]
 * @returns {Promise<string|null>} a quality id, or null for the engine default
 */
export async function resolvePlayerQuality({
  search = typeof window !== 'undefined' ? window.location.search : '',
  fetchJson,
} = {}) {
  const params = typeof search === 'string'
    ? new URLSearchParams(search.startsWith('?') ? search : `?${search}`)
    : search;
  const fromQuery = normalizeRenderQualityId(params?.get?.('quality'));
  if (fromQuery) return fromQuery;
  try {
    const settings = await loadGameSettings(fetchJson);
    return normalizeRenderQualityId(settings.defaultQuality);
  } catch {
    return null;
  }
}
