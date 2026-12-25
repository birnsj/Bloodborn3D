/**
 * Creates the shared grid texture and material for one grid setting, reusing any that
 * already exist. An Engine Content export never reuses a Project Content asset.
 */

import { CONTENT_SCOPE_ENGINE, classifyContentScope } from '../../assets/projectEngineContent.js';
import {
  MODULAR_GRID_SIGNATURE_KEY,
  gridAssetName,
  gridMaterialDefinition,
  gridMaterialId,
  gridSignature,
  gridTextureLayout,
} from '../../materials/modularGridSpec.js';

const usableIn = (asset, scope) => (
  scope !== CONTENT_SCOPE_ENGINE || classifyContentScope(asset) === CONTENT_SCOPE_ENGINE
);

/** What an export would reuse, without writing anything. */
export function planGridAssets({ settings, registry, scope }) {
  const assets = registry?.assets || [];
  const needsTexture = Boolean(gridTextureLayout(settings));
  const signature = gridSignature(settings);
  const texture = needsTexture
    ? assets.find((a) => a.kind === 'texture'
      && a.meta?.[MODULAR_GRID_SIGNATURE_KEY] === signature
      && usableIn(a, scope)) || null
    : null;

  const baseId = gridMaterialId(settings);
  let materialId = baseId;
  let material = assets.find((a) => a.id === materialId) || null;
  if (material && !usableIn(material, scope)) {
    materialId = `${baseId}_engine`;
    material = assets.find((a) => a.id === materialId) || null;
  }

  return { signature, needsTexture, texture, material, materialId };
}

/**
 * @param {object} args
 * @param {{ importTexture: Function, patchTextureMeta: Function, createMaterial: Function,
 *   updateMaterial: Function }} args.api
 * @param {(settings: object) => Promise<File>} args.renderTexture
 */
export async function ensureGridAssets({
  settings,
  registry,
  scope,
  textureFolder,
  materialFolder,
  api,
  renderTexture,
}) {
  const plan = planGridAssets({ settings, registry, scope });
  let latest = registry;
  let textureId = plan.texture?.id || null;
  const createdTexture = plan.needsTexture && !textureId;

  if (createdTexture) {
    const file = await renderTexture(settings);
    const imported = await api.importTexture(file, {
      name: gridAssetName(settings),
      tags: ['modular-grid'],
      folder: textureFolder,
    });
    textureId = imported.asset.id;
    const patched = await api.patchTextureMeta(textureId, {
      [MODULAR_GRID_SIGNATURE_KEY]: plan.signature,
    });
    latest = patched?.registry || imported.registry || latest;
  }

  const definition = gridMaterialDefinition(settings, { id: plan.materialId, textureId });
  let createdMaterial = false;
  if (!plan.material) {
    const created = await api.createMaterial({ ...definition, folder: materialFolder });
    latest = created?.registry || latest;
    createdMaterial = true;
  } else if (createdTexture) {
    // The material outlived its texture; point it at the replacement.
    const updated = await api.updateMaterial(plan.materialId, definition);
    latest = updated?.registry || latest;
  }

  return {
    materialId: plan.materialId,
    textureId,
    registry: latest,
    createdTexture,
    createdMaterial,
  };
}
