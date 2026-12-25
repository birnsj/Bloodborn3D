/**
 * Writes a confirmed export: folders, then textures and materials, then prefabs.
 */

import { Actor } from '../../core/Actor.js';
import { World } from '../../core/World.js';
import { ModularPieceComponent } from '../../components/ModularPieceComponent.js';
import { createPrefabFromActors } from '../../prefabs/prefabOps.js';
import { gridSignature } from '../../materials/modularGridSpec.js';
import { ensureGridAssets } from './gridAssets.js';
import { actionFor, materialsFolderFor } from './exportPlan.js';

/** A modular piece is a one-actor prefab. */
export function buildPiecePrefab({ row, name, materialId, textureAssetId, prefabId }) {
  const world = new World({ name: 'modular-export' });
  const actor = new Actor({ name });
  actor.addComponent(new ModularPieceComponent({
    shape: row.shape,
    params: structuredClone(row.params),
    color: row.color,
    grid: structuredClone(row.grid),
    materialId,
    textureAssetId,
    naming: { auto: row.autoName },
  }));
  world.addActor(actor);
  const result = createPrefabFromActors(world, [actor.id], { id: prefabId, name });
  if (!result.ok) throw new Error(result.error || 'Could not build the prefab.');
  return result.definition;
}

async function ensureFolder(folder, known, createFolder) {
  const segments = folder.split('/');
  for (let depth = 1; depth < segments.length; depth += 1) {
    const path = segments.slice(0, depth + 1).join('/');
    if (known.has(path)) continue;
    await createFolder({ type: 'create', parent: segments.slice(0, depth).join('/'), name: segments[depth] });
    known.add(path);
  }
}

/**
 * @param {object} args.api createPrefab, updatePrefab, createFolder, importTexture, patchTextureMeta,
 *   createMaterial, updateMaterial, bakeThumbnail
 */
export async function runExport({
  plan,
  actions,
  destinations,
  registry,
  api,
  renderTexture,
  onProgress = () => {},
}) {
  const todo = plan.items.filter((item) => actionFor(item, actions) !== 'skip');
  const result = { exported: [], failed: [], skipped: plan.items.length - todo.length };
  if (!todo.length) return result;

  const materialFolder = materialsFolderFor(destinations);
  const known = new Set(registry?.folders || []);
  const folders = [destinations.pieces, destinations.textures, materialFolder];
  for (const folder of folders) await ensureFolder(folder, known, api.createFolder);

  let latest = registry;
  const grids = new Map();
  for (const [index, item] of todo.entries()) {
    const action = actionFor(item, actions);
    const overwrite = action === 'overwrite';
    const name = overwrite ? item.name : item.createName;
    onProgress({ index, total: todo.length, name });
    try {
      const signature = gridSignature(item.row.grid);
      let grid = grids.get(signature);
      if (!grid) {
        grid = await ensureGridAssets({
          settings: item.row.grid,
          registry: latest,
          scope: plan.scope,
          textureFolder: destinations.textures,
          materialFolder,
          api,
          renderTexture,
        });
        grids.set(signature, grid);
        latest = grid.registry || latest;
      }

      const definition = buildPiecePrefab({
        row: item.row,
        name,
        materialId: grid.materialId,
        textureAssetId: grid.textureId,
        prefabId: overwrite ? item.conflict.prefabId : undefined,
      });
      const saved = overwrite
        ? await api.updatePrefab(item.conflict.prefabId, definition)
        : await api.createPrefab({ ...definition, folder: destinations.pieces });
      latest = saved.registry || latest;
      result.exported.push({
        rowId: item.row.id,
        prefabId: saved.asset.id,
        folder: saved.asset.folder,
        name,
        overwritten: overwrite,
      });
      await api.bakeThumbnail(saved.asset, saved.definition || definition);
    } catch (error) {
      result.failed.push({ name, message: String(error?.message || error) });
    }
  }
  return result;
}
