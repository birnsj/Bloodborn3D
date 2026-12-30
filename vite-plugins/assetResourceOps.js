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
  isMaterialInstance,
  resolveMaterialInstance,
  validateMaterialInstance,
} from '../src/materials/materialInstance.js';
import {
  normalizeLensflareDefinition,
  lensflareRegistryMeta,
} from '../src/lensflare/LensflareDefinition.js';
import { normalizeSkyboxDefinition, skyboxRegistryMeta } from '../src/skybox/SkyboxDefinition.js';
import { copyOwnedSkySceneFromSource, deleteSkySceneIfUnused } from './ownedSkyScenes.js';
import {
  normalizeParticleSystemDefinition,
  particleDefinitionForDisk,
  particleSystemRegistryMeta,
} from '../src/particles/ParticleSystemDefinition.js';
import {
  getActiveAssetsDir,
  readRegistry,
  alignKindRootCase,
  resolveSafeAssetPath,
  mutateRegistry,
} from './assetRegistryCore.js';
import { normalizePrefabDefinition } from '../src/prefabs/PrefabDefinition.js';
import { folderForKind } from '../src/assets/AssetRegistry.js';
import {
  isPrefabInstance,
  prefabInstanceForDisk,
  validatePrefabInstance,
} from '../src/prefabs/prefabInstance.js';

export function materialDefinitionForDisk(definition) {
  if (isMaterialInstance(definition)) {
    // An instance is stored sparse: identity, its parent and only the fields it overrides.
    const overrides = { ...(definition.overrides || {}) };
    if ('attenuationDistance' in overrides) {
      overrides.attenuationDistance = serializeAttenuationDistance(overrides.attenuationDistance);
    }
    return {
      schemaVersion: definition.schemaVersion,
      id: definition.id,
      name: definition.name,
      type: 'material',
      shadingModel: definition.shadingModel,
      parentId: definition.parentId,
      overrides,
      previewPath: definition.previewPath || null,
      createdAt: definition.createdAt,
      updatedAt: definition.updatedAt,
    };
  }
  // A standalone file stays exactly as it was before instances existed.
  const { parentId: _parentId, overrides: _overrides, ...standalone } = definition;
  return {
    ...standalone,
    attenuationDistance: serializeAttenuationDistance(definition.attenuationDistance),
  };
}

async function readRawMaterialDefinition(registry, id) {
  const entry = registry.assets.find((a) => a.id === id && a.kind === 'material');
  if (!entry?.path) return null;
  try {
    return normalizeMaterialDefinition(JSON.parse(await fs.readFile(resolveSafeAssetPath(entry.path), 'utf8')));
  } catch {
    return null;
  }
}

/** The definition the renderer sees: an instance flattened with its parent, anything else unchanged. */
export async function effectiveMaterialDefinition(definition, registry) {
  if (!isMaterialInstance(definition)) return definition;
  const parent = await readRawMaterialDefinition(registry, definition.parentId);
  return resolveMaterialInstance(definition, parent).definition;
}

function materialDependentEntries(registry, parentId) {
  return registry.assets.filter((a) => a.kind === 'material' && a.meta?.parentId === parentId);
}

/**
 * After a parent changes, its instances look different: re-bake their sphere previews and refresh
 * their registry meta. The instance files do not change (they only hold overrides).
 * @returns {string[]} ids of the instances that were refreshed
 */
async function refreshMaterialDependents(registry, parentDefinition) {
  const refreshed = [];
  for (const dep of materialDependentEntries(registry, parentDefinition.id)) {
    const raw = await readRawMaterialDefinition(registry, dep.id);
    if (!raw) continue;
    const effective = resolveMaterialInstance(raw, parentDefinition).definition;
    const previewPath = bakeMaterialSpherePreview(effective, registry) || raw.previewPath;
    dep.meta = materialRegistryMeta({ ...effective, previewPath });
    dep.updatedAt = Date.now();
    refreshed.push(dep.id);
  }
  return refreshed;
}

/** Reject an instance whose parent is missing, itself, or another instance. */
async function assertValidMaterialParent(definition, registry) {
  if (!isMaterialInstance(definition)) return;
  const parent = await readRawMaterialDefinition(registry, definition.parentId);
  const { ok, diagnostics } = validateMaterialInstance(definition, () => parent);
  if (!ok) {
    const err = new Error(diagnostics[0].message);
    err.code = 'INVALID_MATERIAL_PARENT';
    throw err;
  }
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
      const effective = await effectiveMaterialDefinition(definition, registry);
      const previewPath = bakeMaterialSpherePreview(effective, registry);
      if (!previewPath) {
        failed += 1;
        continue;
      }
      definition.previewPath = previewPath;
      definition.updatedAt = Date.now();
      await atomicWriteJson(full, materialDefinitionForDisk(definition));
      entry.name = definition.name || entry.name;
      entry.updatedAt = definition.updatedAt;
      entry.meta = materialRegistryMeta({ ...effective, previewPath });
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
    ...(definition.parentId ? { parentId: definition.parentId } : {}),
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
  await assertValidMaterialParent(definition, registrySnapshot);
  const effective = await effectiveMaterialDefinition(definition, registrySnapshot);
  if (!definition.previewPath) {
    definition.previewPath = bakeMaterialSpherePreview(effective, registrySnapshot);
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
    meta: materialRegistryMeta({ ...effective, previewPath: definition.previewPath }),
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

    await assertValidMaterialParent(definition, registry);
    // A material that others point at must stay standalone, or instances would chain.
    if (isMaterialInstance(definition) && materialDependentEntries(registry, id).length > 0) {
      const err = new Error('This material is the parent of other instances, so it cannot become an instance itself.');
      err.code = 'INVALID_MATERIAL_PARENT';
      throw err;
    }

    const effective = await effectiveMaterialDefinition(definition, registry);
    const mapsChanged = Object.keys(body || {}).some((key) => (
      key !== 'updatedAt' && key !== 'createdAt' && key !== 'id'
    ));
    if (mapsChanged || !definition.previewPath) {
      definition.previewPath = bakeMaterialSpherePreview(effective, registry) || definition.previewPath;
    }

    await atomicWriteJson(full, materialDefinitionForDisk(definition));

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = materialRegistryMeta({ ...effective, previewPath: definition.previewPath });
    const dependents = await refreshMaterialDependents(registry, definition);
    return { ok: true, asset: entry, definition, registry, dependents };
  });
}

async function loadPrefabDefinitionById(registry, id) {
  const entry = (registry.assets || []).find((a) => a.id === id && a.kind === 'prefab');
  if (!entry?.path) return null;
  try {
    const full = resolveSafeAssetPath(entry.path);
    return normalizePrefabDefinition(JSON.parse(await fs.readFile(full, 'utf8')));
  } catch {
    return null;
  }
}

async function assertValidPrefabParent(definition, registry) {
  if (!isPrefabInstance(definition)) return;
  const parent = await loadPrefabDefinitionById(registry, definition.parentId);
  const check = validatePrefabInstance(definition, () => parent);
  if (!check.ok) {
    const err = new Error(check.diagnostics[0]?.message || 'Invalid prefab parent');
    err.code = 'INVALID_PREFAB_PARENT';
    throw err;
  }
}

function prefabDefinitionForDisk(definition) {
  return isPrefabInstance(definition) ? prefabInstanceForDisk(definition) : definition;
}

function prefabRegistryMeta(definition, effective) {
  const source = effective || definition;
  return {
    actorCount: Array.isArray(source.actors) ? source.actors.length : 0,
    nestedCount: Array.isArray(source.nestedPrefabIds) ? source.nestedPrefabIds.length : 0,
    rootCount: Array.isArray(source.rootTemplateIds) ? source.rootTemplateIds.length : 0,
  };
}

export async function createPrefabAsset(body) {
  if (body.id) requireSafeEntityId(body.id);
  const id = body.id || `prefab_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const definition = normalizePrefabDefinition({
    ...body,
    id,
    name: body.name || 'Prefab',
    createdAt: body.createdAt || Date.now(),
    updatedAt: Date.now(),
  });
  if (!definition) throw new Error('Invalid prefab definition');

  const entryFolder = (typeof body.folder === 'string' && body.folder.trim())
    ? body.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : folderForKind('prefab');
  const { assetPathInFolder: prefabPathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(prefabPathInFolder(entryFolder, `${id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });

  const registrySnapshot = await readRegistry();
  await assertValidPrefabParent(definition, registrySnapshot);

  const entry = {
    id,
    kind: 'prefab',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${id}.json`,
    tags: Array.isArray(body.tags) ? body.tags : [],
    meta: prefabRegistryMeta(definition),
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  await atomicWriteJson(full, prefabDefinitionForDisk(definition));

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
    const definition = normalizePrefabDefinition({
      ...current,
      ...body,
      id,
      type: 'prefab',
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    });
    if (!definition) throw new Error('Invalid prefab definition');
    await assertValidPrefabParent(definition, registry);
    await atomicWriteJson(full, prefabDefinitionForDisk(definition));

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = prefabRegistryMeta(definition);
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
  const diskDef = particleDefinitionForDisk(definition);
  await atomicWriteJson(full, diskDef);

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
      if (Array.isArray(registry.folders) && !registry.folders.includes(entryFolder)) {
        registry.folders = [...registry.folders, entryFolder];
      }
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
    await atomicWriteJson(full, particleDefinitionForDisk(definition));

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
  const copyFrom = typeof body.copySkySceneFrom === 'string' ? body.copySkySceneFrom.trim() : '';
  const copiedScene = copyFrom
    ? await copyOwnedSkySceneFromSource({ sourceSkyboxId: copyFrom, newSkyboxId: id })
    : null;
  const definition = normalizeSkyboxDefinition({
    ...body,
    id,
    skySceneLevel: copiedScene || body.skySceneLevel,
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

export async function deleteSkyboxAsset(id) {
  if (!id) throw new Error('Missing skybox id');
  return mutateRegistry(async (registry) => {
    const idx = registry.assets.findIndex((a) => a.id === id && a.kind === 'skybox');
    if (idx < 0) throw new Error('Skybox not found');
    const entry = registry.assets[idx];
    const full = resolveSafeAssetPath(entry.path);
    let sceneName = null;
    try {
      const current = JSON.parse(await fs.readFile(full, 'utf8'));
      sceneName = current?.skySceneLevel || null;
    } catch {
      /* missing file still leaves the registry entry to remove */
    }
    try { await fs.unlink(full); } catch (err) {
      if (err?.code !== 'ENOENT') throw err;
    }
    registry.assets.splice(idx, 1);
    if (sceneName) {
      await deleteSkySceneIfUnused({ sceneName, keepSkyboxId: id });
    }
    return { ok: true, registry };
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
