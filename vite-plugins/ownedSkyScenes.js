/**
 * Exclusive sky-map ownership: each Skybox owns `<id>-scene`. Duplicate / Save As
 * copy that file. Shared scenes from before this rule are copied onto each extra owner.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeSkyboxDefinition, ownedSkySceneLevel, skyboxRegistryMeta } from '../src/skybox/SkyboxDefinition.js';
import { atomicWriteJson } from './fsSafety.js';
import { getActiveAssetsDir } from './assetRegistryCore.js';

const SKY_FOLDERS = ['Engine Content/Skyboxes', 'skyboxes'];

function scenePath(assetsDir, name) {
  return path.join(assetsDir, 'Engine Content', 'Skyboxes', `${name}.json`);
}

async function readJson(file) {
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export async function copySkySceneFile({ assetsDir = getActiveAssetsDir(), fromName, toName }) {
  const from = String(fromName || '').trim();
  const to = String(toName || '').trim();
  if (!from || !to || from === to) return false;
  const src = scenePath(assetsDir, from);
  const dest = scenePath(assetsDir, to);
  if (!(await exists(src))) return false;
  if (await exists(dest)) return true;
  await fs.mkdir(path.dirname(dest), { recursive: true });
  const json = await readJson(src);
  if (json && typeof json === 'object') json.name = to;
  await atomicWriteJson(dest, json);
  return true;
}

export async function deleteSkySceneIfUnused({
  assetsDir = getActiveAssetsDir(),
  sceneName,
  keepSkyboxId = null,
}) {
  const name = String(sceneName || '').trim();
  if (!name) return false;
  const users = await skySceneUsers(assetsDir, name, keepSkyboxId);
  if (users.length) return false;
  try {
    await fs.unlink(scenePath(assetsDir, name));
    return true;
  } catch (err) {
    if (err?.code === 'ENOENT') return false;
    throw err;
  }
}

async function listSkyboxFiles(assetsDir) {
  const out = [];
  for (const folder of SKY_FOLDERS) {
    const dir = path.join(assetsDir, folder);
    let names = [];
    try {
      names = await fs.readdir(dir);
    } catch (err) {
      if (err?.code === 'ENOENT') continue;
      throw err;
    }
    for (const name of names) {
      if (!name.endsWith('.json')) continue;
      out.push(path.join(dir, name));
    }
  }
  return out;
}

async function skySceneUsers(assetsDir, sceneName, keepSkyboxId) {
  const users = [];
  for (const file of await listSkyboxFiles(assetsDir)) {
    let json;
    try {
      json = await readJson(file);
    } catch {
      continue;
    }
    if (json?.type !== 'skybox' || !json.id) continue;
    if (keepSkyboxId && json.id === keepSkyboxId) continue;
    if (json.skySceneLevel === sceneName) users.push(json.id);
  }
  return users;
}

export async function copyOwnedSkySceneFromSource({
  assetsDir = getActiveAssetsDir(),
  sourceSkyboxId,
  newSkyboxId,
}) {
  const sourceId = String(sourceSkyboxId || '').trim();
  const nextId = String(newSkyboxId || '').trim();
  const owned = ownedSkySceneLevel(nextId);
  if (!sourceId || !owned) return null;
  let sourceDef = null;
  for (const file of await listSkyboxFiles(assetsDir)) {
    try {
      const json = await readJson(file);
      if (json?.type === 'skybox' && json.id === sourceId) {
        sourceDef = json;
        break;
      }
    } catch {
      /* skip */
    }
  }
  const fromName = sourceDef?.skySceneLevel || null;
  if (!fromName) return null;
  const copied = await copySkySceneFile({ assetsDir, fromName, toName: owned });
  return copied ? owned : null;
}

/**
 * Point every Skybox at its owned scene name. When two Skyboxes shared one file,
 * extra owners get a copy. The first owner whose id already matches keeps the file.
 */
export async function migrateOwnedSkyScenes(assetsDir = getActiveAssetsDir()) {
  let changed = 0;
  for (const file of await listSkyboxFiles(assetsDir)) {
    let raw;
    try {
      raw = await readJson(file);
    } catch {
      continue;
    }
    if (raw?.type !== 'skybox' || !raw.id) continue;
    const owned = ownedSkySceneLevel(raw.id);
    const current = raw.skySceneLevel;
    if (!owned || !current || current === owned) continue;
    await copySkySceneFile({ assetsDir, fromName: current, toName: owned });
    const next = normalizeSkyboxDefinition({ ...raw, skySceneLevel: owned, updatedAt: Date.now() });
    await atomicWriteJson(file, next);
    changed += 1;
  }
  if (!changed) return 0;
  const registryPath = path.join(assetsDir, 'registry.json');
  try {
    const registry = await readJson(registryPath);
    let dirty = false;
    for (const asset of registry.assets || []) {
      if (asset.kind !== 'skybox') continue;
      const owned = ownedSkySceneLevel(asset.id);
      if (!owned || asset.meta?.skySceneLevel === owned) continue;
      if (!asset.meta?.skySceneLevel && !owned) continue;
      const file = path.join(assetsDir, asset.path || '');
      try {
        const def = normalizeSkyboxDefinition(await readJson(file));
        asset.meta = skyboxRegistryMeta(def, registry);
        dirty = true;
      } catch {
        if (asset.meta) {
          asset.meta = { ...asset.meta, skySceneLevel: owned };
          dirty = true;
        }
      }
    }
    if (dirty) await atomicWriteJson(registryPath, registry);
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  return changed;
}
