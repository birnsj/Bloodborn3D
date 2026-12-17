import { normalizeAnimationClip } from '../animation/animationClipSchema.js';
import { defaultFetchJson } from './createStaticAssetResolver.js';

/** Animation JSON lives under /animations/<id>.json (public/animations). */
export function animationUrlFor(id) {
  return `/animations/${encodeURIComponent(id)}.json`;
}

/**
 * Load an Animation clip document for standalone Play NPC looping.
 * @returns {Promise<object|null>}
 */
export async function loadAnimationDoc(id, fetchJson = defaultFetchJson) {
  const safe = String(id || '').trim();
  if (!safe) return null;
  try {
    const raw = await fetchJson(animationUrlFor(safe));
    return normalizeAnimationClip(raw);
  } catch {
    return null;
  }
}
