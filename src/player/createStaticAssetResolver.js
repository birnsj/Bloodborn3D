/**
 * Asset resolver for the standalone player.
 *
 * Same shape the editor's AssetBrowserContext hands to GameRuntime, but built from static files only
 * (`/assets/registry.json` and the asset paths inside it): no React, no dev file API, no editor code.
 * This is what lets a finished level run without the editor.
 */
import { findAsset, normalizeRegistry } from '../assets/AssetRegistry.js';
import { normalizeMaterialDefinition } from '../materials/MaterialDefinition.js';
import { isMaterialInstance, resolveMaterialInstance } from '../materials/materialInstance.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { isPrefabInstance, resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { normalizeParticleSystemDefinition } from '../particles/ParticleSystemDefinition.js';
import { versionedTextureUrl } from '../assets/assetCatalog.js';
import { publicAssetUrl } from '../assets/publicAssetUrl.js';

import { skyboxFromRegistryEntry } from '../skybox/SkyboxDefinition.js';
import { normalizeLensflareDefinition } from '../lensflare/LensflareDefinition.js';

export async function defaultFetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return res.json();
}

function finiteVec3(v, { positive = false } = {}) {
  if (!v || typeof v !== 'object') return null;
  const x = Number(v.x);
  const y = Number(v.y);
  const z = Number(v.z);
  const ok = [x, y, z].every((n) => Number.isFinite(n) && (!positive || n > 0));
  return ok ? { x, y, z } : null;
}

/**
 * @param {{ fetchJson?: (url: string) => Promise<any>, registryUrl?: string }} [options]
 */
export async function createStaticAssetResolver({
  fetchJson = defaultFetchJson,
  registryUrl = '/assets/registry.json',
} = {}) {
  const registry = normalizeRegistry(await fetchJson(registryUrl));
  const materialCache = new Map();
  const lensflareCache = new Map();
  const particleCache = new Map();
  const prefabCache = new Map();
  const prefabRawCache = new Map();

  const getTextureUrl = (id) => {
    const entry = findAsset(registry, id);
    if (!entry || entry.kind !== 'texture') return null;
    return versionedTextureUrl(entry.path, entry.updatedAt);
  };

  const getAudioUrl = (id) => {
    const entry = findAsset(registry, id);
    if (!entry || entry.kind !== 'audio') return null;
    return publicAssetUrl(entry.path);
  };

  // A Skybox keeps its full definition in registry meta, so the player needs no extra fetch.
  const getSkyboxDefinition = (id) => {
    const entry = findAsset(registry, id);
    return entry?.kind === 'skybox' ? skyboxFromRegistryEntry(entry) : null;
  };

  const getTextureAsset = (id) => {
    const entry = findAsset(registry, id);
    if (!entry || entry.kind !== 'texture') return null;
    const url = getTextureUrl(id);
    if (!url) return null;
    return {
      id: entry.id,
      url,
      path: entry.path,
      meta: entry.meta || {},
      format: entry.meta?.format || null,
      name: entry.name,
    };
  };

  const getMeshUrl = (id) => {
    const entry = findAsset(registry, id);
    if (!entry || entry.kind !== 'mesh') return null;
    return publicAssetUrl(entry.path);
  };

  const getMeshBoundsMeters = (id) =>
    finiteVec3(findAsset(registry, id)?.meta?.boundingBoxMeters, { positive: true });

  const getMeshBoundsCenterMeters = (id) =>
    finiteVec3(findAsset(registry, id)?.meta?.boundingBoxCenterMeters);

  async function loadJsonAsset(id, cache, normalize) {
    if (!id) return null;
    if (cache.has(id)) return cache.get(id);
    const entry = findAsset(registry, id);
    if (!entry?.path) return null;
    try {
      const def = normalize(await fetchJson(publicAssetUrl(entry.path)));
      // Only successes are cached, so a transient failure can be retried.
      if (def) cache.set(id, def);
      return def || null;
    } catch {
      return null;
    }
  }

  // An instance is flattened with its parent here, so the runtime only ever sees a plain definition.
  // Parent files load on demand through the same cache, so no separate reference walk is needed.
  const getMaterialDefinition = async (id) => {
    const raw = await loadJsonAsset(id, materialCache, normalizeMaterialDefinition);
    if (!isMaterialInstance(raw)) return raw;
    const parent = await loadJsonAsset(raw.parentId, materialCache, normalizeMaterialDefinition);
    return resolveMaterialInstance(raw, parent).definition;
  };
  const getLensflareDefinition = (id) => loadJsonAsset(id, lensflareCache, normalizeLensflareDefinition);
  const getParticleDefinition = (id) => loadJsonAsset(id, particleCache, normalizeParticleSystemDefinition);
  const getPrefabDefinition = async (id) => {
    if (!id) return null;
    if (prefabCache.has(id)) return prefabCache.get(id);
    const raw = await loadJsonAsset(id, prefabRawCache, normalizePrefabDefinition);
    if (!raw) return null;
    if (!isPrefabInstance(raw)) {
      prefabCache.set(id, raw);
      return raw;
    }
    const parent = await loadJsonAsset(raw.parentId, prefabRawCache, normalizePrefabDefinition);
    const resolved = resolvePrefabInstance(raw, parent).definition;
    if (resolved) prefabCache.set(id, resolved);
    return resolved;
  };
  const getPrefabDefinitionSync = (id) => prefabCache.get(id) || null;

  // Prefab definitions are read synchronously during world sync, so load them up front.
  const prefabIds = (registry.assets || [])
    .filter((a) => a.kind === 'prefab')
    .map((a) => a.id);
  await Promise.all(prefabIds.map((id) => getPrefabDefinition(id)));

  return {
    registry,
    getSkyboxDefinition,
    getTextureUrl,
    getAudioUrl,
    getTextureAsset,
    getMeshUrl,
    getMeshBoundsMeters,
    getMeshBoundsCenterMeters,
    getMaterialDefinition,
    getLensflareDefinition,
    getParticleDefinition,
    getPrefabDefinition,
    getPrefabDefinitionSync,
  };
}
