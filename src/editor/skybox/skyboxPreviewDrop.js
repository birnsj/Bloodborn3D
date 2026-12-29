import {
  ASSET_DRAG_MIME,
  ASSET_DRAG_MIME_SKYBOX,
  ASSET_DRAG_MIME_TEXTURE,
} from '../../assets/assetCatalog.js';
import { ASSET_KINDS, findAsset, isSkyImageAsset } from '../../assets/AssetRegistry.js';
import { skyboxFromRegistryEntry } from '../../skybox/SkyboxDefinition.js';
import {
  dataTransferHasOwnedMapDrop,
  ownedMapDropFromDataTransfer,
} from '../ownedMap/ownedMapPlacement.js';

/** Skyboxes and sky textures change the draft look instead of placing an actor. */
export const SKY_SCENE_DROP_OPTIONS = Object.freeze({
  targetLabel: 'sky scene',
  ignoreKinds: Object.freeze(['skybox', 'texture']),
});

/** True when a drag may place onto the sky scene. Look drops are left to the stage. */
export function dataTransferHasSkySceneDrop(dataTransfer) {
  const types = [...(dataTransfer?.types || [])];
  if (types.includes(ASSET_DRAG_MIME_SKYBOX) || types.includes(ASSET_DRAG_MIME_TEXTURE)) return false;
  return dataTransferHasOwnedMapDrop(dataTransfer);
}

/** True when the drag can set the Preview sky or place a mesh/prefab into the sky scene. */
export function dataTransferHasSkyPreviewDrop(dataTransfer) {
  const types = [...(dataTransfer?.types || [])];
  return types.includes(ASSET_DRAG_MIME_SKYBOX)
    || types.includes(ASSET_DRAG_MIME_TEXTURE)
    || types.includes(ASSET_DRAG_MIME);
}

/**
 * Resolve a draft patch from a Content Browser / Asset Viewer drop onto the Skybox preview.
 * Sky image textures set `imageAssetId`. Skybox assets copy their look (image, colours, exposure,
 * rotation, lights) onto the open draft so the preview display updates without switching assets.
 * @returns {{ patch: object, label: string } | { error: string } | null}
 */
export function skyPreviewDropFromDataTransfer(dataTransfer, registry) {
  if (!dataTransfer || !registry) return null;

  const skyboxId = String(dataTransfer.getData(ASSET_DRAG_MIME_SKYBOX) || '').trim();
  if (skyboxId) {
    const entry = findAsset(registry, skyboxId);
    if (entry?.kind !== ASSET_KINDS.skybox) {
      return { error: `Skybox “${skyboxId}” was not found.` };
    }
    const def = skyboxFromRegistryEntry(entry);
    return {
      label: def.name || skyboxId,
      patch: {
        imageAssetId: def.imageAssetId || null,
        backgroundColor: def.backgroundColor,
        groundColor: def.groundColor,
        rotation: def.rotation,
        exposure: def.exposure,
        lighting: { ...def.lighting },
      },
    };
  }

  let textureId = String(dataTransfer.getData(ASSET_DRAG_MIME_TEXTURE) || '').trim();
  if (!textureId) {
    try {
      const raw = dataTransfer.getData(ASSET_DRAG_MIME);
      if (raw) {
        const payload = JSON.parse(raw);
        const kind = payload?.kind || payload?.type;
        if (kind === 'skybox' && payload?.id) {
          return skyPreviewDropFromDataTransfer(
            { getData: (mime) => (mime === ASSET_DRAG_MIME_SKYBOX ? payload.id : '') },
            registry,
          );
        }
        if (kind === 'texture' && payload?.id) textureId = String(payload.id);
      }
    } catch {
      /* ignore */
    }
  }
  if (!textureId) return null;

  const tex = findAsset(registry, textureId);
  if (!tex || tex.kind !== ASSET_KINDS.texture) {
    return { error: `Texture “${textureId}” was not found.` };
  }
  if (!isSkyImageAsset(tex)) {
    return { error: 'Drop a sky image (HDR/EXR or marked sky texture) onto the preview.' };
  }
  return {
    label: tex.name || textureId,
    patch: { imageAssetId: textureId },
  };
}

/**
 * Resolve a mesh, prefab, or particle FX to place into the sky scene.
 * Returns null for a look drop so the caller can try skyPreviewDropFromDataTransfer.
 */
export function skyPreviewPlaceableFromDataTransfer(dataTransfer, registry) {
  return ownedMapDropFromDataTransfer(dataTransfer, registry, SKY_SCENE_DROP_OPTIONS);
}
