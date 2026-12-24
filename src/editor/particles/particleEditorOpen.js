/**
 * Which particle Visual FX opens. A missing remembered id falls back to Engine Content.
 */
import { ASSET_KINDS, findAsset, listByKind } from '../../assets/AssetRegistry.js';
import { isEngineContentFolder } from '../../assets/contentFolders.js';

const missingParticleIds = new Set();

export function markParticleEditorAssetMissing(id) {
  if (id) missingParticleIds.add(String(id));
}

export function resetParticleEditorMissingIds() {
  missingParticleIds.clear();
}

export function particleAssetExists(registry, id) {
  if (!id || missingParticleIds.has(String(id))) return false;
  const entry = findAsset(registry, id);
  return Boolean(entry && entry.kind === ASSET_KINDS.particle);
}

function isEngineParticle(entry) {
  if (!entry || entry.kind !== ASSET_KINDS.particle) return false;
  return isEngineContentFolder(entry.folder) || String(entry.path || '').startsWith('Engine Content/');
}

/** First Engine Content particle by name, or null. */
export function pickEngineParticleAssetId(registry) {
  const engine = listByKind(registry, ASSET_KINDS.particle)
    .filter((entry) => isEngineParticle(entry) && particleAssetExists(registry, entry.id))
    .sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id)));
  return engine[0]?.id || null;
}

/** Engine Content particle when one exists, otherwise the first particle in the library. */
export function pickDefaultParticleAssetId(registry) {
  return pickEngineParticleAssetId(registry)
    || listByKind(registry, ASSET_KINDS.particle).find((entry) => particleAssetExists(registry, entry.id))?.id
    || null;
}

/**
 * First preferred id that still exists. If the library is loaded and none exist,
 * fall back to an engine particle.
 * @param {object} registry
 * @param {(string|null|undefined)[]} preferredIds
 */
export function resolveParticleEditorAssetId(registry, preferredIds = []) {
  const preferred = preferredIds.map((id) => String(id || '').trim()).filter(Boolean);
  if (!registry?.assets?.length) return preferred[0] || null;
  for (const id of preferred) {
    if (particleAssetExists(registry, id)) return id;
  }
  return pickDefaultParticleAssetId(registry);
}
