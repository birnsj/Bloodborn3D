// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback, useRef } from 'react';
import {
  normalizeRegistry,
  findAsset,
} from '../../../assets/AssetRegistry.js';
import {
  normalizeLensflareDefinition,
  lensflareDefinitionForDuplicate,
} from '../../../lensflare/LensflareDefinition.js';
import {
  normalizeParticleSystemDefinition,
  particleSystemDefinitionForDuplicate,
} from '../../../particles/ParticleSystemDefinition.js';
import { skyboxDefinitionForDuplicate } from '../../../skybox/SkyboxDefinition.js';
import {
  createLensflare,
  createParticle,
  createSkybox,
  updateSkybox,
  deleteSkybox,
  createController,
  fetchLensflareDefinition,
  fetchParticleDefinition,
  fetchControllerDefinition,
  updateLensflare,
  updateParticle,
  updateController,
} from '../../../io/assetFileApi.js';
import {
  normalizePlayControllerDefinition,
  playControllerDefinitionForDuplicate,
} from '../../../assets/playControllerAssets.js';

export function useDefinitionAssets({
  registry,
  setRegistry,
  setRevision,
  setStatus,
  notify,
  selectAsset,
  getSkyboxDefinition,
}) {
  // Lensflare, skybox and controller assets: small definition-backed kinds.
  const lensflareCacheRef = useRef({});

  const getLensflareDefinition = useCallback(async (id) => {
    if (!id) return null;
    if (lensflareCacheRef.current[id]) return lensflareCacheRef.current[id];
    try {
      let def;
      try {
        def = normalizeLensflareDefinition(await fetchLensflareDefinition(id));
      } catch {
        const entry = findAsset(registry, id);
        if (!entry?.path) return null;
        const res = await fetch(`/assets/${entry.path}`);
        if (!res.ok) return null;
        def = normalizeLensflareDefinition(await res.json());
      }
      if (def) lensflareCacheRef.current[def.id] = def;
      return def;
    } catch {
      return null;
    }
  }, [registry]);

  const createNewLensflare = useCallback(async (partial = {}) => {
    setStatus('Creating lensflare…');
    const result = await createLensflare(partial);
    const def = normalizeLensflareDefinition(result.definition);
    if (def) lensflareCacheRef.current[def.id] = def;
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    selectAsset(result.asset.id);
    notify(`Created lensflare ${result.asset.name}`);
    return { asset: result.asset, definition: def };
  }, [notify, setStatus, selectAsset, setRegistry, setRevision]);

  const duplicateLensflare = useCallback(async (id) => {
    const source = await (async () => {
      if (lensflareCacheRef.current[id]) return lensflareCacheRef.current[id];
      return normalizeLensflareDefinition(await fetchLensflareDefinition(id));
    })();
    const payload = lensflareDefinitionForDuplicate(source);
    setStatus(`Duplicating ${source.name}…`);
    return createNewLensflare(payload);
  }, [createNewLensflare, setStatus]);

  const saveLensflareDefinition = useCallback(async (id, partial) => {
    const result = await updateLensflare(id, partial);
    const def = normalizeLensflareDefinition(result.definition);
    if (def) lensflareCacheRef.current[def.id] = def;
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    notify(`Updated lensflare ${result.asset.name}`);
    return { asset: result.asset, definition: def };
  }, [notify, setRegistry, setRevision]);

  const particleCacheRef = useRef({});

  const getParticleDefinition = useCallback(async (id) => {
    if (!id) return null;
    if (particleCacheRef.current[id]) return particleCacheRef.current[id];
    try {
      let def;
      try {
        def = normalizeParticleSystemDefinition(await fetchParticleDefinition(id));
      } catch {
        const entry = findAsset(registry, id);
        if (!entry?.path) return null;
        const res = await fetch(`/assets/${entry.path}`);
        if (!res.ok) return null;
        def = normalizeParticleSystemDefinition(await res.json());
      }
      if (def) particleCacheRef.current[def.id] = def;
      return def;
    } catch {
      return null;
    }
  }, [registry]);

  const createNewParticle = useCallback(async (partial = {}) => {
    setStatus('Creating particle system…');
    const result = await createParticle(partial);
    const def = normalizeParticleSystemDefinition(result.definition);
    if (def) particleCacheRef.current[def.id] = def;
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    selectAsset(result.asset.id);
    notify(`Created particle system ${result.asset.name}`);
    return { asset: result.asset, definition: def };
  }, [notify, setStatus, selectAsset, setRegistry, setRevision]);

  const duplicateParticle = useCallback(async (id) => {
    const source = await (async () => {
      if (particleCacheRef.current[id]) return particleCacheRef.current[id];
      return normalizeParticleSystemDefinition(await fetchParticleDefinition(id));
    })();
    const payload = particleSystemDefinitionForDuplicate(source);
    setStatus(`Duplicating ${source.name}…`);
    return createNewParticle(payload);
  }, [createNewParticle, setStatus]);

  const saveParticleDefinition = useCallback(async (id, partial) => {
    const result = await updateParticle(id, partial);
    const def = normalizeParticleSystemDefinition(result.definition);
    if (def) particleCacheRef.current[def.id] = def;
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    notify(`Updated particle system ${result.asset.name}`);
    return def;
  }, [notify, setRegistry, setRevision]);

  const createNewSkybox = useCallback(async (partial = {}) => {
    setStatus('Creating skybox…');
    const result = await createSkybox(partial);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    selectAsset(result.asset.id);
    notify(`Created skybox ${result.asset.name}`);
    return { asset: result.asset, definition: result.definition };
  }, [notify, setStatus, selectAsset, setRegistry, setRevision]);

  const duplicateSkybox = useCallback(async (id) => {
    const source = getSkyboxDefinition(id);
    if (!source) throw new Error('Skybox not found');
    setStatus(`Duplicating ${source.name}…`);
    return createNewSkybox({
      ...skyboxDefinitionForDuplicate(source),
      copySkySceneFrom: source.id,
    });
  }, [createNewSkybox, getSkyboxDefinition, setStatus]);

  const removeSkybox = useCallback(async (id) => {
    setStatus('Deleting skybox…');
    const result = await deleteSkybox(id);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    notify('Deleted skybox');
    return result;
  }, [notify, setStatus, setRegistry, setRevision]);

  const saveSkyboxDefinition = useCallback(async (id, partial) => {
    const result = await updateSkybox(id, partial);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    notify(`Updated skybox ${result.asset.name}`);
    return { asset: result.asset, definition: result.definition };
  }, [notify, setRegistry, setRevision]);

  const controllerCacheRef = useRef({});

  const createNewController = useCallback(async (partial = {}) => {
    setStatus('Creating controller…');
    const result = await createController(partial);
    const def = normalizePlayControllerDefinition(result.definition);
    if (def) controllerCacheRef.current[def.id] = def;
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    selectAsset(result.asset.id);
    notify(`Created controller ${result.asset.name}`);
    return { asset: result.asset, definition: def };
  }, [notify, setStatus, selectAsset, setRegistry, setRevision]);

  const duplicateController = useCallback(async (id) => {
    const source = await (async () => {
      if (controllerCacheRef.current[id]) return controllerCacheRef.current[id];
      return normalizePlayControllerDefinition(await fetchControllerDefinition(id));
    })();
    const payload = playControllerDefinitionForDuplicate(source);
    setStatus(`Duplicating ${source.name}…`);
    return createNewController(payload);
  }, [createNewController, setStatus]);

  const saveControllerDefinition = useCallback(async (id, partial) => {
    const result = await updateController(id, partial);
    const def = normalizePlayControllerDefinition(result.definition);
    if (def) controllerCacheRef.current[def.id] = def;
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    notify(`Updated controller ${result.asset.name}`);
    return { asset: result.asset, definition: def };
  }, [notify, setRegistry, setRevision]);

  const getControllerDefinition = useCallback(async (id) => {
    if (!id) return null;
    if (controllerCacheRef.current[id]) return controllerCacheRef.current[id];
    try {
      const def = normalizePlayControllerDefinition(await fetchControllerDefinition(id));
      if (def) controllerCacheRef.current[id] = def;
      return def;
    } catch {
      return null;
    }
  }, []);

  const forgetDefinitionCache = useCallback((id) => {
    if (!id) return;
    delete lensflareCacheRef.current[id];
    delete particleCacheRef.current[id];
    delete controllerCacheRef.current[id];
  }, []);

  const clearDefinitionCaches = useCallback(() => {
    lensflareCacheRef.current = {};
    particleCacheRef.current = {};
    controllerCacheRef.current = {};
  }, []);

  return {
    createNewLensflare,
    duplicateLensflare,
    saveLensflareDefinition,
    getLensflareDefinition,
    createNewParticle,
    duplicateParticle,
    saveParticleDefinition,
    getParticleDefinition,
    forgetDefinitionCache,
    clearDefinitionCaches,
    createNewSkybox,
    duplicateSkybox,
    removeSkybox,
    saveSkyboxDefinition,
    createNewController,
    duplicateController,
    saveControllerDefinition,
    getControllerDefinition,
  };
}
