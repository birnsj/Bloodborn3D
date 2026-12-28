/**
 * Reads the documents of one project from disk and builds its asset dependency graph.
 *
 * Pure of server state: the caller passes the roots, so tests can point it at a temp project and the
 * `assets:deps` script can point it at any project. Nothing is written and nothing is cached: the
 * graph always reflects what is on disk now (save, rename, duplicate, move and project switch need no
 * bookkeeping).
 *
 * Characters and animations are global today (`public/characters`, `public/animations`), not per
 * project, so they are scanned from their own roots and show up in every project. A character whose
 * mesh is not in the open project is reported as a missing reference, which is accurate.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildDependencyGraph } from '../src/assets/assetDependencies.js';
import { normalizeRegistry } from '../src/assets/AssetRegistry.js';
import { GAME_SETTINGS_REL } from '../src/core/gameSettings.js';
import { resolveContainedPath } from './fsSafety.js';

/** Registry kinds whose file is a JSON document that can hold references. */
const DOCUMENT_KINDS = new Set([
  'material', 'prefab', 'lensflare', 'particle', 'skybox', 'controller', 'timeline', 'canvas', 'level',
]);

async function readJson(file) {
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

async function readLibraryDir(dir) {
  const out = [];
  let names = [];
  try {
    names = await fs.readdir(dir);
  } catch (err) {
    if (err?.code === 'ENOENT') return { docs: out, unreadable: [] };
    throw err;
  }
  const unreadable = [];
  for (const name of names) {
    if (!name.endsWith('.json') || name === 'index.json') continue;
    const id = name.slice(0, -'.json'.length);
    try {
      const json = await readJson(path.join(dir, name));
      out.push({ id: String(json?.id || id), name: json?.name || id, json });
    } catch (err) {
      unreadable.push({ id, reason: err?.message || 'unreadable' });
    }
  }
  return { docs: out, unreadable };
}

/**
 * @param {object} options
 * @param {object} options.registry raw or normalized registry of the project
 * @param {string} options.assetsDir the project's assets root
 * @param {string} [options.charactersDir]
 * @param {string} [options.animationsDir]
 */
export async function scanAssetReferences({
  registry,
  assetsDir,
  charactersDir = null,
  animationsDir = null,
}) {
  const reg = normalizeRegistry(registry);
  const documents = [];
  const unreadable = [];

  for (const asset of reg.assets) {
    if (!DOCUMENT_KINDS.has(asset.kind)) continue;
    const rel = String(asset.path || '');
    if (!rel.toLowerCase().endsWith('.json') || rel.startsWith('previews/')) continue;
    let json;
    try {
      json = await readJson(resolveContainedPath(assetsDir, rel));
    } catch (err) {
      unreadable.push({ id: asset.id, reason: err?.code === 'ENOENT' ? 'file missing' : (err?.message || 'unreadable') });
      continue;
    }
    documents.push({ ownerId: asset.id, json });

    // A skybox can name a sky scene: a level-format file beside it. Its meshes and materials are the
    // skybox's dependencies.
    const sceneName = asset.kind === 'skybox' ? (json?.skySceneLevel || asset.meta?.skySceneLevel) : null;
    if (typeof sceneName === 'string' && /^[A-Za-z0-9_-]+$/.test(sceneName)) {
      try {
        const scene = await readJson(resolveContainedPath(assetsDir, `Engine Content/Skyboxes/${sceneName}.json`));
        documents.push({ ownerId: asset.id, json: scene, via: 'sky scene' });
      } catch (err) {
        if (err?.code !== 'ENOENT') unreadable.push({ id: `${asset.id}:sky-scene`, reason: err?.message || 'unreadable' });
      }
    }
  }

  const chars = charactersDir ? await readLibraryDir(charactersDir) : { docs: [], unreadable: [] };
  if (charactersDir) {
    for (const character of chars.docs) {
      const prefabId = String(character.json?.prefabId || `prefab_${character.id}`);
      try {
        const prefab = await readJson(path.join(charactersDir, 'prefabs', `${prefabId}.json`));
        documents.push({ ownerId: character.id, json: prefab, via: 'character prefab' });
      } catch (err) {
        if (err?.code !== 'ENOENT') {
          unreadable.push({ id: `${character.id}:prefab`, reason: err?.message || 'unreadable' });
        } else {
          try {
            const map = await readJson(path.join(charactersDir, 'maps', `${character.id}.json`));
            documents.push({ ownerId: character.id, json: map, via: 'character map' });
          } catch (mapErr) {
            if (mapErr?.code !== 'ENOENT') {
              unreadable.push({ id: `${character.id}:map`, reason: mapErr?.message || 'unreadable' });
            }
          }
        }
      }
    }
  }
  const anims = animationsDir ? await readLibraryDir(animationsDir) : { docs: [], unreadable: [] };
  unreadable.push(...chars.unreadable, ...anims.unreadable);

  let gameSettings = null;
  try {
    gameSettings = await readJson(path.join(assetsDir, GAME_SETTINGS_REL));
  } catch (err) {
    if (err?.code !== 'ENOENT') unreadable.push({ id: 'game-settings', reason: err?.message || 'unreadable' });
  }

  return buildDependencyGraph({
    registry: reg,
    documents,
    characters: chars.docs,
    animations: anims.docs,
    gameSettings,
    unreadable,
  });
}
