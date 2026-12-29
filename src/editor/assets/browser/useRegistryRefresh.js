// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeRegistry } from '../../../assets/AssetRegistry.js';
import { normalizeMaterialDefinition } from '../../../materials/MaterialDefinition.js';
import {
  fetchAssetRegistry,
  fetchMaterialDefinition,
  fetchPrefabDefinition,
  publicAssetUrl,
  uploadMaterialPreview,
  uploadMeshPreview,
  uploadPrefabPreview,
} from '../../../io/assetFileApi.js';
import { normalizePrefabDefinition } from '../../../prefabs/PrefabDefinition.js';
import { enqueueMissingMeshThumbnails } from '../meshThumbnailBake.js';
import { enqueueMissingMaterialThumbnails } from '../materialThumbnailBake.js';
import { enqueueMissingPrefabThumbnails } from '../prefabThumbnailBake.js';
import { versionedTextureUrl } from '../../../assets/assetCatalog.js';
import { normalizeRegistryWithContentCategories, registryRefreshUnchanged } from './registryHelpers.js';

// Survive React Strict Mode remounts and overlapping startup refreshes. The provider
// refs are empty again after a remount, so the next refresh would otherwise refetch
// every material and prefab while the first refresh is still in flight.
const sharedMaterialDefs = {};
const sharedPrefabDefs = {};
const materialFetches = new Map();
const prefabFetches = new Map();
let sharedGeneration = 0;

export function clearSharedDefinitionCaches() {
  sharedGeneration += 1;
  for (const id of Object.keys(sharedMaterialDefs)) delete sharedMaterialDefs[id];
  for (const id of Object.keys(sharedPrefabDefs)) delete sharedPrefabDefs[id];
  materialFetches.clear();
  prefabFetches.clear();
}

export function peekSharedMaterialDefinition(id) {
  return (id && sharedMaterialDefs[id]) || null;
}

export function peekSharedPrefabDefinition(id) {
  return (id && sharedPrefabDefs[id]) || null;
}

export function rememberSharedMaterialDefinition(def) {
  if (def?.id) sharedMaterialDefs[def.id] = def;
}

export function rememberSharedPrefabDefinition(def) {
  if (def?.id) sharedPrefabDefs[def.id] = def;
}

export function forgetSharedMaterialDefinition(id) {
  if (!id) return;
  delete sharedMaterialDefs[id];
  materialFetches.delete(id);
}

export function forgetSharedPrefabDefinition(id) {
  if (!id) return;
  delete sharedPrefabDefs[id];
  prefabFetches.delete(id);
}

function seedCache(target, shared) {
  if (!target) return;
  for (const [id, def] of Object.entries(shared)) {
    if (!target[id]) target[id] = def;
  }
}

export async function loadMaterialDefinition(entry) {
  const stamp = Number(entry?.updatedAt) || 0;
  for (;;) {
    const pending = materialFetches.get(entry.id);
    if (pending) {
      // Same or newer stamp: share the in-flight read. An older read must finish first,
      // then this caller fetches again if that result is still behind the registry.
      if (pending.stamp >= stamp) return pending.promise;
      await pending.promise;
      const cached = sharedMaterialDefs[entry.id];
      if (cached && (Number(cached.updatedAt) || 0) >= stamp) return cached;
      continue;
    }
    const generation = sharedGeneration;
    const task = (async () => {
      try {
        let def;
        try {
          def = normalizeMaterialDefinition(await fetchMaterialDefinition(entry.id));
        } catch {
          if (!entry?.path) return null;
          const res = await fetch(`/assets/${entry.path}`);
          if (!res.ok) return null;
          def = normalizeMaterialDefinition(await res.json());
        }
        if (!def) return null;
        const stamped = {
          ...def,
          updatedAt: Math.max(Number(def.updatedAt) || 0, stamp),
        };
        if (generation === sharedGeneration && materialFetches.get(entry.id)?.promise === task) {
          sharedMaterialDefs[entry.id] = stamped;
        }
        return stamped;
      } catch {
        return null;
      } finally {
        if (materialFetches.get(entry.id)?.promise === task) materialFetches.delete(entry.id);
      }
    })();
    materialFetches.set(entry.id, { promise: task, stamp });
    return task;
  }
}

export async function loadPrefabDefinition(entry) {
  const stamp = Number(entry?.updatedAt) || 0;
  for (;;) {
    const pending = prefabFetches.get(entry.id);
    if (pending) {
      if (pending.stamp >= stamp) return pending.promise;
      await pending.promise;
      const cached = sharedPrefabDefs[entry.id];
      if (cached && (Number(cached.updatedAt) || 0) >= stamp) return cached;
      continue;
    }
    const generation = sharedGeneration;
    const task = (async () => {
      try {
        let def;
        try {
          def = normalizePrefabDefinition(await fetchPrefabDefinition(entry.id));
        } catch {
          if (!entry?.path) return null;
          const res = await fetch(`/assets/${entry.path}`);
          if (!res.ok) return null;
          def = normalizePrefabDefinition(await res.json());
        }
        if (!def) return null;
        const stamped = { ...def, updatedAt: Math.max(Number(def.updatedAt) || 0, stamp) };
        if (generation === sharedGeneration && prefabFetches.get(entry.id)?.promise === task) {
          sharedPrefabDefs[entry.id] = stamped;
        }
        return stamped;
      } catch {
        return null;
      } finally {
        if (prefabFetches.get(entry.id)?.promise === task) prefabFetches.delete(entry.id);
      }
    })();
    prefabFetches.set(entry.id, { promise: task, stamp });
    return task;
  }
}

export function useRegistryRefresh({
  notify,
  registryRef,
  setRegistry,
  setRevision,
  setMaterialDefs,
  setPrefabDefs,
  materialCacheRef,
  prefabCacheRef,
}) {
  // Last registry this hook committed. A later refresh may replace that commit.
  // A save writes a different object, and that save must win.
  const lastRefreshRegistryRef = useRef(null);
  const refreshRegistry = useCallback(async () => {
    const registryAtStart = registryRef.current;
    try {
      let data;
      try {
        data = await fetchAssetRegistry();
      } catch {
        // Production / preview: read static registry (import API is serve-only).
        const res = await fetch('/assets/registry.json');
        if (!res.ok) throw new Error(`Failed to load static registry: ${res.status}`);
        data = await res.json();
      }
      const next = normalizeRegistryWithContentCategories(data);

      // Prefetch material definitions before bumping revision so SceneView
      // resync (driven by assetRevision) reads the updated cache. Re-fetch when
      // the registry entry is newer than the cached definition (external API edits).
      seedCache(materialCacheRef.current, sharedMaterialDefs);
      const mats = next.assets.filter((a) => a.kind === 'material');
      const defs = { ...materialCacheRef.current };
      let materialsUpdated = false;
      await Promise.all(mats.map(async (m) => {
        const cached = defs[m.id];
        if (cached && Number(cached.updatedAt) >= Number(m.updatedAt || 0)) return;
        const def = await loadMaterialDefinition(m);
        // A thumbnail upload moves the registry stamp alone; carry it so this is read only once.
        if (def) {
          defs[m.id] = def;
          materialsUpdated = true;
        }
      }));
      materialCacheRef.current = defs;

      seedCache(prefabCacheRef.current, sharedPrefabDefs);
      const prefabs = next.assets.filter((a) => a.kind === 'prefab');
      const pdefs = { ...prefabCacheRef.current };
      let prefabsUpdated = false;
      await Promise.all(prefabs.map(async (p) => {
        // Re-read a prefab rewritten in place (a modular piece re-export with Overwrite).
        const cached = pdefs[p.id];
        if (cached && Number(cached.updatedAt) >= Number(p.updatedAt || 0)) return;
        const def = await loadPrefabDefinition(p);
        // A thumbnail upload moves the registry stamp alone; carry it so this is read only once.
        if (def) {
          pdefs[p.id] = def;
          prefabsUpdated = true;
        }
      }));
      prefabCacheRef.current = pdefs;

      const registryChanged = !registryRefreshUnchanged(registryAtStart, next);
      const defsChanged = materialsUpdated || prefabsUpdated;
      if (registryChanged || defsChanged) {
        if (materialsUpdated) setMaterialDefs({ ...defs });
        if (prefabsUpdated) setPrefabDefs({ ...pdefs });
        // A save that landed while this refresh was reading is newer than `next`. The updater
        // runs after any write already queued, so it sees that save and keeps it.
        // Another refresh may have committed first. That commit is not a save, so a newer
        // read still replaces it.
        if (registryChanged) {
          setRegistry((current) => {
            if (current === registryAtStart || current === lastRefreshRegistryRef.current) {
              lastRefreshRegistryRef.current = next;
              return next;
            }
            return current;
          });
        }
        setRevision((r) => r + 1);
      }
      // Browser-only: bake PNG thumbs for meshes that still show the glyph.
      const missingThumbs = next.assets.some(
        (a) => a.kind === 'mesh' && !a.meta?.previewPath,
      );
      if (missingThumbs) {
        void enqueueMissingMeshThumbnails(next, uploadMeshPreview, publicAssetUrl)
          .then(async (uploaded) => {
            if (!uploaded) return;
            try {
              const data = await fetchAssetRegistry();
              setRegistry(normalizeRegistry(data));
              setRevision((r) => r + 1);
            } catch {
              /* ignore — glyph thumbs remain until next refresh */
            }
          });
      }
      // Browser WebGL thumbs (studio IBL) — upgrades CPU/script spheres that lack metal look.
      const needsMaterialWebglThumbs = next.assets.some(
        (a) => a.kind === 'material' && (
          !a.meta?.previewPath
          || a.meta?.previewRenderer !== 'webgl'
          || a.meta?.previewStyle !== 'sphere-fill'
        ),
      );
      if (needsMaterialWebglThumbs) {
        const resolveTexUrl = (id) => {
          const entry = next.assets.find((a) => a.id === id && a.kind === 'texture');
          if (!entry) return null;
          return versionedTextureUrl(entry.path, entry.updatedAt);
        };
        void enqueueMissingMaterialThumbnails(
          next,
          defs,
          uploadMaterialPreview,
          resolveTexUrl,
        )
          .then(async () => {
            try {
              const data = await fetchAssetRegistry();
              const refreshed = normalizeRegistry(data);
              setRegistry(refreshed);
              // Refresh material defs so previewPath + updatedAt stay in sync.
              const matDefs = { ...materialCacheRef.current };
              await Promise.all(
                refreshed.assets
                  .filter((a) => a.kind === 'material')
                  .map(async (m) => {
                    try {
                      const def = normalizeMaterialDefinition(await fetchMaterialDefinition(m.id));
                      if (def) {
                        const stamped = {
                          ...def,
                          updatedAt: Math.max(Number(def.updatedAt) || 0, Number(m.updatedAt) || 0),
                        };
                        matDefs[m.id] = stamped;
                        rememberSharedMaterialDefinition(stamped);
                      }
                    } catch {
                      /* ignore */
                    }
                  }),
              );
              materialCacheRef.current = matDefs;
              setMaterialDefs({ ...matDefs });
              setRevision((r) => r + 1);
            } catch {
              /* ignore — CPU spheres remain until next refresh */
            }
          });
      }
      const missingPrefabThumbs = next.assets.some(
        (a) => a.kind === 'prefab' && !a.meta?.previewPath,
      );
      if (missingPrefabThumbs) {
        const resolveMeshUrl = (meshAssetId) => {
          const mesh = next.assets.find((a) => a.id === meshAssetId && a.kind === 'mesh');
          return mesh ? publicAssetUrl(mesh.path) : null;
        };
        void enqueueMissingPrefabThumbnails(
          next,
          pdefs,
          uploadPrefabPreview,
          resolveMeshUrl,
        )
          .then(async () => {
            try {
              const data = await fetchAssetRegistry();
              setRegistry(normalizeRegistry(data));
              setRevision((r) => r + 1);
            } catch {
              /* ignore — badge thumbs remain until next refresh */
            }
          });
      }
      return next;
    } catch (err) {
      notify(`Asset registry: ${err.message}`);
      return null;
    }
  }, [notify, registryRef, setRevision, prefabCacheRef, setRegistry, materialCacheRef, setMaterialDefs, setPrefabDefs]);

  const [assetsReady, setAssetsReady] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.resolve(refreshRegistry()).finally(() => {
      if (live) setAssetsReady(true);
    });
    return () => {
      live = false;
    };
  }, [refreshRegistry]);

  // External tooling (scripts /api/assets import) writes registry on disk while the
  // editor is open. Refresh when the window regains focus so new textures/materials
  // resolve without requiring a full restart.
  useEffect(() => {
    const onFocus = () => {
      void refreshRegistry();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onFocus();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshRegistry]);

  return {
    refreshRegistry,
    assetsReady,
  };
}
