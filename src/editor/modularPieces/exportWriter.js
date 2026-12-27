/**
 * Writes a confirmed export: the pieces folder, then prefabs that use the saved measuring maps.
 */

import { Actor } from '../../core/Actor.js';
import { World } from '../../core/World.js';
import { ModularPieceComponent } from '../../components/ModularPieceComponent.js';
import { createPrefabFromActors } from '../../prefabs/prefabOps.js';
import {
  LEGACY_GRID_MATERIAL_PREFIX,
  normalizeGridSettings,
  resolveMeasureAssets,
} from '../../materials/modularGridSpec.js';
import { actionFor } from './exportPlan.js';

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

const isPieceComponent = (component) => component?.type === ModularPieceComponent.componentType;

/**
 * A material assigned to the saved prefab outlives an overwrite while the measuring grid is
 * unchanged. Retired generated-grid materials still move to the saved measuring map.
 */
function savedMaterial(piece, fresh) {
  const sameGrid = normalizeGridSettings(piece.grid).measure === normalizeGridSettings(fresh.grid).measure;
  if (!sameGrid || String(piece.materialId || '').startsWith(LEGACY_GRID_MATERIAL_PREFIX)) return {};
  return { materialId: piece.materialId ?? null, textureAssetId: piece.textureAssetId ?? null };
}

/**
 * Lay a freshly built piece over the saved prefab. Placed instances are matched by template id,
 * so ids must survive an overwrite, and so must anything the list row does not carry.
 */
export function mergePieceIntoDefinition(existing, built) {
  const fresh = built.actors[0];
  const freshPiece = fresh.components.find(isPieceComponent);
  const next = structuredClone(existing);
  const target = next.actors.find((actor) => actor.components?.some(isPieceComponent))
    || next.actors.find((actor) => !actor.parentId);
  if (!target) return { ...built, createdAt: existing.createdAt };

  const piece = target.components?.find(isPieceComponent);
  if (piece) {
    target.name = fresh.name;
    target.components = target.components.map((component) => (component === piece
      ? {
        ...component,
        ...freshPiece,
        ...savedMaterial(component, freshPiece),
        id: component.id,
        enabled: component.enabled,
        collidable: component.collidable,
      }
      : component));
  } else {
    // A same-named prefab that was never a piece: replace it, but keep the root linked.
    next.actors = [{ ...fresh, id: target.id, parentId: null }];
    next.rootTemplateIds = [target.id];
    next.nestedPrefabIds = [];
  }
  return { ...next, name: built.name, updatedAt: built.updatedAt };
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
 * @param {object} args.api createPrefab, fetchPrefab, updatePrefab, createFolder, bakeThumbnail
 */
export async function runExport({
  plan,
  actions,
  destinations,
  registry,
  api,
  onProgress = () => {},
}) {
  const todo = plan.items.filter((item) => actionFor(item, actions) !== 'skip');
  const result = { exported: [], failed: [], skipped: plan.items.length - todo.length };
  if (!todo.length) return result;

  const known = new Set(registry?.folders || []);
  await ensureFolder(destinations.pieces, known, api.createFolder);

  let latest = registry;
  for (const [index, item] of todo.entries()) {
    const action = actionFor(item, actions);
    const overwrite = action === 'overwrite';
    const name = overwrite ? item.name : item.createName;
    onProgress({ index, total: todo.length, name });
    try {
      const assets = resolveMeasureAssets(item.row.grid, latest);
      const definition = buildPiecePrefab({
        row: item.row,
        name,
        materialId: assets.materialId,
        textureAssetId: assets.textureId,
        prefabId: overwrite ? item.conflict.prefabId : undefined,
      });
      const saved = overwrite
        ? await api.updatePrefab(
          item.conflict.prefabId,
          mergePieceIntoDefinition(await api.fetchPrefab(item.conflict.prefabId), definition),
        )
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
