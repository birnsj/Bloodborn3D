// Material / prefab / lensflare / skybox / controller asset create + update for the dev asset API.
// Split out of assetFileApi.js; behaviour unchanged.
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { atomicWriteJson, requireSafeEntityId } from './fsSafety.js';
import {
  bakeAndWriteMaterialSpherePreview,
  previewAbsPathForMaterial,
} from '../scripts/lib/materialSphereBake.mjs';
import {
  normalizeMaterialDefinition,
  serializeAttenuationDistance,
} from '../src/materials/MaterialDefinition.js';
import {
  normalizeLensflareDefinition,
  lensflareRegistryMeta,
} from '../src/lensflare/LensflareDefinition.js';
import { normalizeSkyboxDefinition, skyboxRegistryMeta } from '../src/skybox/SkyboxDefinition.js';
import {
  normalizeParticleSystemDefinition,
  particleSystemRegistryMeta,
} from '../src/particles/ParticleSystemDefinition.js';
import {
  getActiveAssetsDir,
  readRegistry,
  alignKindRootCase,
  resolveSafeAssetPath,
  mutateRegistry,
} from './assetRegistryCore.js';

export function materialDefinitionForDisk(definition) {
  return {
    ...definition,
    attenuationDistance: serializeAttenuationDistance(definition.attenuationDistance),
  };
}

/** Public helper for OpenArt (and other) server-side material creation. */
export async function createMaterialAssetFromDefinition(body) {
  return createMaterialAsset(body);
}

/**
 * Backfill lit-sphere PNGs for materials missing previewPath
 * (seeded/legacy assets that never went through create-material).
 */
export async function bakeMissingMaterialPreviews() {
  return mutateRegistry(async (registry) => {
    let baked = 0;
    let skipped = 0;
    let failed = 0;
    const updatedDefs = {};

    for (const entry of registry.assets) {
      if (entry.kind !== 'material') continue;
      const full = resolveSafeAssetPath(entry.path);
      let current;
      try {
        current = JSON.parse(await fs.readFile(full, 'utf8'));
      } catch {
        failed += 1;
        continue;
      }
      const definition = normalizeMaterialDefinition(current);
      if (definition.previewPath || entry.meta?.previewPath) {
        skipped += 1;
        continue;
      }
      const previewPath = bakeMaterialSpherePreview(definition, registry);
      if (!previewPath) {
        failed += 1;
        continue;
      }
      definition.previewPath = previewPath;
      definition.updatedAt = Date.now();
      await atomicWriteJson(full, materialDefinitionForDisk(definition));
      entry.name = definition.name || entry.name;
      entry.updatedAt = definition.updatedAt;
      entry.meta = materialRegistryMeta(definition);
      updatedDefs[definition.id] = definition;
      baked += 1;
    }

    return {
      ok: true,
      baked,
      skipped,
      failed,
      registry,
      definitions: updatedDefs,
    };
  });
}

function resolveTextureAbsPath(registry, textureId) {
  if (!textureId || !registry?.assets) return null;
  const entry = registry.assets.find((a) => a.id === textureId && a.kind === 'texture');
  if (!entry?.path) return null;
  try {
    return resolveSafeAssetPath(entry.path);
  } catch {
    return null;
  }
}

/** Bake lit sphere PNG used by Asset Viewer tiles; non-fatal on failure. */
function bakeMaterialSpherePreview(definition, registry) {
  if (!definition?.id) return definition?.previewPath || null;
  try {
    const { previewPath } = bakeAndWriteMaterialSpherePreview({
      definition,
      resolveTexturePath: (texId) => resolveTextureAbsPath(registry, texId),
      previewAbsPath: previewAbsPathForMaterial(getActiveAssetsDir(), definition.id),
    });
    return previewPath;
  } catch (err) {
    console.warn(`[assets] sphere preview bake failed for ${definition.id}:`, err.message);
    return definition.previewPath || null;
  }
}

export function materialRegistryMeta(definition) {
  return {
    baseColor: definition.baseColor,
    roughness: definition.roughness,
    metalness: definition.metalness,
    shadingModel: definition.shadingModel || 'standard',
    hasBaseMap: Boolean(definition.baseColorMapId),
    hasNormalMap: Boolean(definition.normalMapId),
    hasRoughnessMap: Boolean(definition.roughnessMapId),
    ...(definition.previewPath ? { previewPath: definition.previewPath } : {}),
    ...(definition.pbrGenerator
      ? {
        pbrSourceTextureId: definition.pbrGenerator.sourceTextureId || null,
        tileHorizontal: Boolean(definition.pbrGenerator.tileHorizontal),
        tileVertical: Boolean(definition.pbrGenerator.tileVertical),
      }
      : {}),
  };
}

export async function createMaterialAsset(body) {
  if (body.id) requireSafeEntityId(body.id);
  const id = body.id || `mat_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const now = Date.now();
  const definition = normalizeMaterialDefinition({
    ...body,
    id,
    createdAt: now,
    updatedAt: now,
  });

  const registrySnapshot = await readRegistry();
  if (!definition.previewPath) {
    definition.previewPath = bakeMaterialSpherePreview(definition, registrySnapshot);
  }

  const entryFolder = (typeof body.folder === 'string' && body.folder.trim())
    ? body.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Materials';
  const { assetPathInFolder: matPathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(matPathInFolder(entryFolder, `${id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await atomicWriteJson(full, materialDefinitionForDisk(definition));

  const entry = {
    id,
    kind: 'material',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${id}.json`,
    tags: [],
    meta: materialRegistryMeta(definition),
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  try {
    return await mutateRegistry(async (registry) => {
      const existingIdx = registry.assets.findIndex((a) => a.id === id);
      if (existingIdx >= 0) registry.assets[existingIdx] = entry;
      else registry.assets.push(entry);
      return { ok: true, asset: entry, definition, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

export async function updateMaterialAsset(id, body) {
  if (!id) throw new Error('Missing material id');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'material');
    if (!entry) throw new Error('Material not found');

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = normalizeMaterialDefinition({
      ...current,
      ...body,
      id,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
      previewPath: body.previewPath ?? current.previewPath ?? null,
    });

    const mapsChanged = Object.keys(body || {}).some((key) => (
      key !== 'updatedAt' && key !== 'createdAt' && key !== 'id'
    ));
    if (mapsChanged || !definition.previewPath) {
      definition.previewPath = bakeMaterialSpherePreview(definition, registry) || definition.previewPath;
    }

    await atomicWriteJson(full, materialDefinitionForDisk(definition));

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = materialRegistryMeta(definition);
    return { ok: true, asset: entry, definition, registry };
  });
}

export async function createPrefabAsset(body) {
  if (body.id) requireSafeEntityId(body.id);
  const id = body.id || `prefab_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const definition = {
    schemaVersion: 1,
    id,
    name: body.name || 'Prefab',
    type: 'prefab',
    rootTemplateIds: Array.isArray(body.rootTemplateIds) ? body.rootTemplateIds : [],
    actors: Array.isArray(body.actors) ? body.actors : [],
    nestedPrefabIds: Array.isArray(body.nestedPrefabIds) ? body.nestedPrefabIds : [],
    createdAt: body.createdAt || Date.now(),
    updatedAt: Date.now(),
  };

  const entryFolder = (typeof body.folder === 'string' && body.folder.trim())
    ? body.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Prefabs';
  const { assetPathInFolder: prefabPathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(prefabPathInFolder(entryFolder, `${id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });

  const entry = {
    id,
    kind: 'prefab',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${id}.json`,
    tags: Array.isArray(body.tags) ? body.tags : [],
    meta: {
      actorCount: definition.actors.length,
      nestedCount: definition.nestedPrefabIds.length,
      rootCount: definition.rootTemplateIds.length,
    },
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  await atomicWriteJson(full, definition);

  try {
    return await mutateRegistry(async (registry) => {
      const existingIdx = registry.assets.findIndex((a) => a.id === id);
      if (existingIdx >= 0) registry.assets[existingIdx] = entry;
      else registry.assets.push(entry);
      return { ok: true, asset: entry, definition, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

export async function updatePrefabAsset(id, body) {
  if (!id) throw new Error('Missing prefab id');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'prefab');
    if (!entry) throw new Error('Prefab not found');

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = {
      ...current,
      ...body,
      id,
      type: 'prefab',
      schemaVersion: 1,
      updatedAt: Date.now(),
    };
    await atomicWriteJson(full, definition);

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = {
      actorCount: Array.isArray(definition.actors) ? definition.actors.length : 0,
      nestedCount: Array.isArray(definition.nestedPrefabIds)
        ? definition.nestedPrefabIds.length
        : 0,
      rootCount: Array.isArray(definition.rootTemplateIds)
        ? definition.rootTemplateIds.length
        : 0,
    };
    return { ok: true, asset: entry, definition, registry };
  });
}

export async function createLensflareAsset(body) {
  if (body.id) requireSafeEntityId(body.id);
  const id = body.id || `flare_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const now = Date.now();
  const definition = normalizeLensflareDefinition({
    ...body,
    id,
    createdAt: now,
    updatedAt: now,
  });

  const entryFolder = (typeof body.folder === 'string' && body.folder.trim())
    ? body.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Lensflares';
  const { assetPathInFolder: flarePathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(flarePathInFolder(entryFolder, `${id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteJson(full, definition);

  const entry = {
    id,
    kind: 'lensflare',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${id}.json`,
    tags: Array.isArray(body.tags) ? body.tags : ['lensflare'],
    meta: lensflareRegistryMeta(definition),
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  try {
    return await mutateRegistry(async (registry) => {
      entry.meta = lensflareRegistryMeta(definition, registry);
      const existingIdx = registry.assets.findIndex((a) => a.id === id);
      if (existingIdx >= 0) registry.assets[existingIdx] = entry;
      else registry.assets.push(entry);
      return { ok: true, asset: entry, definition, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

export async function updateLensflareAsset(id, body) {
  if (!id) throw new Error('Missing lensflare id');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'lensflare');
    if (!entry) throw new Error('Lensflare not found');

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = normalizeLensflareDefinition({
      ...current,
      ...body,
      id,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    });
    await atomicWriteJson(full, definition);

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = lensflareRegistryMeta(definition, registry);
    return { ok: true, asset: entry, definition, registry };
  });
}

export async function createParticleAsset(body) {
  if (body.id) requireSafeEntityId(body.id);
  const id = body.id || `fx_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const now = Date.now();
  const definition = normalizeParticleSystemDefinition({
    ...body,
    id,
    createdAt: now,
    updatedAt: now,
  });

  const entryFolder = (typeof body.folder === 'string' && body.folder.trim())
    ? body.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Project Content/Particles';
  const { assetPathInFolder: particlePathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(particlePathInFolder(entryFolder, `${id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteJson(full, definition);

  const entry = {
    id,
    kind: 'particle',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${id}.json`,
    tags: Array.isArray(body.tags) ? body.tags : ['particle'],
    meta: particleSystemRegistryMeta(definition),
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  try {
    return await mutateRegistry(async (registry) => {
      entry.meta = particleSystemRegistryMeta(definition);
      const existingIdx = registry.assets.findIndex((a) => a.id === id);
      if (existingIdx >= 0) registry.assets[existingIdx] = entry;
      else registry.assets.push(entry);
      return { ok: true, asset: entry, definition, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

export async function updateParticleAsset(id, body) {
  if (!id) throw new Error('Missing particle id');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'particle');
    if (!entry) throw new Error('Particle system not found');

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = normalizeParticleSystemDefinition({
      ...current,
      ...body,
      id,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    });
    await atomicWriteJson(full, definition);

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = particleSystemRegistryMeta(definition);
    return { ok: true, asset: entry, definition, registry };
  });
}

export async function createSkyboxAsset(body) {
  if (body.id) requireSafeEntityId(body.id);
  const id = body.id || `sky_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const now = Date.now();
  const definition = normalizeSkyboxDefinition({
    ...body,
    id,
    createdAt: now,
    updatedAt: now,
  });

  const entryFolder = (typeof body.folder === 'string' && body.folder.trim())
    ? body.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Skyboxes';
  const { assetPathInFolder: skyPathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(skyPathInFolder(entryFolder, `${id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteJson(full, definition);

  const entry = {
    id,
    kind: 'skybox',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${id}.json`,
    tags: Array.isArray(body.tags) ? body.tags : ['skybox'],
    meta: skyboxRegistryMeta(definition),
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  try {
    return await mutateRegistry(async (registry) => {
      entry.meta = skyboxRegistryMeta(definition, registry);
      const existingIdx = registry.assets.findIndex((a) => a.id === id);
      if (existingIdx >= 0) registry.assets[existingIdx] = entry;
      else registry.assets.push(entry);
      return { ok: true, asset: entry, definition, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

export async function updateSkyboxAsset(id, body) {
  if (!id) throw new Error('Missing skybox id');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'skybox');
    if (!entry) throw new Error('Skybox not found');

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = normalizeSkyboxDefinition({
      ...current,
      ...body,
      id,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    });
    await atomicWriteJson(full, definition);

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = skyboxRegistryMeta(definition, registry);
    return { ok: true, asset: entry, definition, registry };
  });
}

export async function createControllerAsset(body) {
  const {
    createPlayControllerDefinition,
    playControllerRegistryMeta,
    PLAY_CONTROLLER_FOLDER,
  } = await import('../src/assets/playControllerAssets.js');
  const { assetPathInFolder } = await import('../src/assets/assetDiskLayout.js');

  const { normalizeFolderPath } = await import('../src/assets/contentFolders.js');

  // A client-supplied id could replace a built-in or another kind's registry entry.
  const definition = createPlayControllerDefinition({ ...(body || {}), id: undefined, builtin: false });
  // normalizeFolderPath drops `..` segments, so label and disk path cannot disagree.
  const entryFolder = (typeof body?.folder === 'string' && normalizeFolderPath(body.folder))
    || PLAY_CONTROLLER_FOLDER;
  const relPath = alignKindRootCase(assetPathInFolder(entryFolder, `${definition.id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteJson(full, definition);

  const entry = {
    id: definition.id,
    kind: 'controller',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${definition.id}.json`,
    tags: Array.isArray(body?.tags) ? body.tags : ['controller', 'play', definition.controllerId],
    meta: playControllerRegistryMeta(definition),
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  try {
    return await mutateRegistry(async (registry) => {
      const existingIdx = registry.assets.findIndex((a) => a.id === definition.id);
      if (existingIdx >= 0) registry.assets[existingIdx] = entry;
      else registry.assets.push(entry);
      if (!registry.folders.includes(entryFolder)) {
        registry.folders = [...registry.folders, entryFolder];
      }
      return { ok: true, asset: entry, definition, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

export async function updateControllerAsset(id, body) {
  if (!id) throw new Error('Missing controller id');
  const {
    normalizePlayControllerDefinition,
    playControllerRegistryMeta,
  } = await import('../src/assets/playControllerAssets.js');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'controller');
    if (!entry) throw new Error('Controller not found');

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = normalizePlayControllerDefinition({
      ...current,
      ...body,
      id,
      builtin: current.builtin === true || entry.meta?.builtin === true,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
      // Deep-ish merge for nested play / pawn when patching partially.
      play: body?.play != null ? body.play : current.play,
      pawn: body?.pawn != null ? body.pawn : current.pawn,
    });
    await atomicWriteJson(full, definition);

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = playControllerRegistryMeta(definition);
    return { ok: true, asset: entry, definition, registry };
  });
}
