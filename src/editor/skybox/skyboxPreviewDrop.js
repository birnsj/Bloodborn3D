import {
  ASSET_DRAG_MIME,
  ASSET_DRAG_MIME_SKYBOX,
  ASSET_DRAG_MIME_TEXTURE,
} from '../../assets/assetCatalog.js';
import { ASSET_KINDS, findAsset, isSkyImageAsset } from '../../assets/AssetRegistry.js';
import { skyboxFromRegistryEntry } from '../../skybox/SkyboxDefinition.js';

/** Kinds that place into the sky scene Level world when dropped on the Skybox Preview. */
export const SKY_PREVIEW_PLACEABLE_KINDS = Object.freeze(['mesh', 'prefab', 'particle']);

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
 * Resolve a mesh/prefab to place into the sky scene from an Asset Viewer drop on the Preview.
 * Returns null when the payload is not a placeable (caller should try sky look drop first).
 * @returns {{ assetId: string, assetKind: 'mesh'|'prefab', label: string, entry: object } | { error: string } | null}
 */
export function skyPreviewPlaceableFromDataTransfer(dataTransfer, registry) {
  if (!dataTransfer || !registry) return null;

  let payload = null;
  try {
    const raw = dataTransfer.getData(ASSET_DRAG_MIME);
    if (raw) payload = JSON.parse(raw);
  } catch {
    payload = null;
  }
  const id = String(payload?.id || dataTransfer.getData('text/plain') || '').trim();
  if (!id) return null;

  const entry = findAsset(registry, id);
  const kind = payload?.kind || payload?.type || entry?.kind;
  if (!SKY_PREVIEW_PLACEABLE_KINDS.includes(kind)) {
    if (kind === 'skybox' || kind === 'texture') return null;
    return { error: `Drop a mesh, prefab, or particle FX to place it in the sky scene (got ${kind || 'unknown'}).` };
  }
  if (!entry || entry.kind !== kind) {
    const label = kind === 'prefab' ? 'Prefab' : kind === 'particle' ? 'Particle' : 'Mesh';
    return { error: `${label} “${id}” was not found.` };
  }
  return {
    assetId: id,
    assetKind: kind,
    label: payload?.name || entry.name || id,
    entry,
  };
}
