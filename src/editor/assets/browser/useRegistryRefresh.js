// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback, useEffect } from 'react';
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
import { normalizeRegistryWithContentCategories } from './registryHelpers.js';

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
      const mats = next.assets.filter((a) => a.kind === 'material');
      const defs = { ...materialCacheRef.current };
      await Promise.all(mats.map(async (m) => {
        const cached = defs[m.id];
        if (cached && Number(cached.updatedAt) >= Number(m.updatedAt || 0)) return;
        try {
          let def;
          try {
            def = normalizeMaterialDefinition(await fetchMaterialDefinition(m.id));
          } catch {
            const res = await fetch(`/assets/${m.path}`);
            if (!res.ok) return;
            def = normalizeMaterialDefinition(await res.json());
          }
          if (def) defs[m.id] = def;
        } catch {
          /* ignore missing */
        }
      }));
      materialCacheRef.current = defs;
      setMaterialDefs({ ...defs });

      const prefabs = next.assets.filter((a) => a.kind === 'prefab');
      const pdefs = { ...prefabCacheRef.current };
      await Promise.all(prefabs.map(async (p) => {
        // Re-read a prefab rewritten in place (a modular piece re-export with Overwrite).
        const cached = pdefs[p.id];
        if (cached && Number(cached.updatedAt) >= Number(p.updatedAt || 0)) return;
        try {
          let def;
          try {
            def = normalizePrefabDefinition(await fetchPrefabDefinition(p.id));
          } catch {
            const res = await fetch(`/assets/${p.path}`);
            if (!res.ok) return;
            def = normalizePrefabDefinition(await res.json());
          }
          // A thumbnail upload moves the registry stamp alone; carry it so this is read only once.
          if (def) pdefs[p.id] = { ...def, updatedAt: Math.max(def.updatedAt, Number(p.updatedAt) || 0) };
        } catch {
          /* ignore */
        }
      }));
      prefabCacheRef.current = pdefs;
      setPrefabDefs({ ...pdefs });

      // A save that landed while this refresh was reading is newer than `next`. The updater
      // runs after any write already queued, so it sees that save and keeps it. The next
      // refresh (focus, or the next save) picks up anything else.
      setRegistry((current) => (current === registryAtStart ? next : current));
      setRevision((r) => r + 1);
      // Browser-only: bake PNG thumbs for meshes that still show the glyph.
      const missingThumbs = next.assets.some(
        (a) => a.kind === 'mesh' && !a.meta?.previewPath,
      );
      if (missingThumbs) {
        void enqueueMissingMeshThumbnails(next, uploadMeshPreview, publicAssetUrl)
          .then(async () => {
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
          const base = publicAssetUrl(entry.path);
          if (!base) return null;
          const v = Number(entry.updatedAt) || 0;
          const sep = base.includes('?') ? '&' : '?';
          return `${base}${sep}v=${v}`;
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
                      if (def) matDefs[m.id] = def;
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

  useEffect(() => {
    refreshRegistry();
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
  };
}
