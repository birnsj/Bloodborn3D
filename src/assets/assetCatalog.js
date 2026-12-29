import { ASSET_FOLDERS } from '../data/sampleAssets.js';
import { ASSET_KINDS, findAsset, folderForKind, normalizeRegistry } from './AssetRegistry.js';
import { publicAssetUrl } from '../io/assetFileApi.js';
import { resolvePrefabPreviewPath } from '../prefabs/prefabPreview.js';
import { isSpriteSheetTexture } from './spriteSheet.js';

/** True when a particle registry / catalog entry plays a sprite-sheet flipbook. */
export function particleUsesFlipbook(entry, registry = null) {
  if (!entry) return false;
  if (entry.meta?.flipbook === true) return true;
  if ((entry.tags || []).includes('flipbook') || (entry.meta?.tags || []).includes('flipbook')) return true;
  const ids = [];
  if (entry.meta?.textureAssetId) ids.push(entry.meta.textureAssetId);
  if (Array.isArray(entry.meta?.textureAssetIds)) ids.push(...entry.meta.textureAssetIds);
  if (!ids.length || !registry?.assets) return false;
  return ids.some((id) => isSpriteSheetTexture(registry.assets.find((asset) => asset.id === id)));
}

/** Particle picker / list label. Flipbook effects keep their name and add the word Flipbook. */
export function particleListLabel(entry, registry = null) {
  const name = entry?.name || entry?.id || '';
  if (!particleUsesFlipbook(entry, registry)) return name;
  return /\bflipbook\b/i.test(name) ? name : `${name} · Flipbook`;
}

export { ASSET_FOLDERS };
export const ASSET_DRAG_MIME = 'application/x-bloodbound-asset';

/**
 * Texture URL shared by catalog previews, editors, material loads, and the player.
 * The `?v=` stamp is the texture-cache key; an unversioned copy of the same file
 * would upload twice.
 */
export function versionedTextureUrl(path, updatedAt) {
  const base = publicAssetUrl(path);
  if (!base) return null;
  const v = Number(updatedAt) || 0;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}v=${v}`;
}

/** Present in dataTransfer.types during dragover (getData is empty until drop). */
export const ASSET_DRAG_MIME_MATERIAL = 'application/x-bloodbound-asset-material';
/** Present in dataTransfer.types during dragover for texture assets. */
export const ASSET_DRAG_MIME_TEXTURE = 'application/x-bloodbound-asset-texture';
/** Present in dataTransfer.types during dragover for lensflare assets. */
export const ASSET_DRAG_MIME_LENSFLARE = 'application/x-bloodbound-asset-lensflare';
/** Present in dataTransfer.types during dragover for play controller assets. */
export const ASSET_DRAG_MIME_CONTROLLER = 'application/x-bloodbound-asset-controller';
/** Present in dataTransfer.types during dragover for Skybox assets. */
export const ASSET_DRAG_MIME_SKYBOX = 'application/x-bloodbound-asset-skybox';
/** Present in dataTransfer.types during dragover for particle system assets. */
export const ASSET_DRAG_MIME_PARTICLE = 'application/x-bloodbound-asset-particle';
/** Materials workspace Texture Library reorder drag (also usable as a texture drop). */
export const TEXTURE_LIBRARY_DRAG_MIME = 'application/x-bloodbound-texture-library';

/**
 * Convert a registry entry into Content Browser / Asset Viewer view model.
 * @param {object} entry
 * @param {object|null} [materialDef]
 * @param {{ registry?: object, prefabDef?: object|null }} [opts]
 */
export function toCatalogAsset(entry, materialDef = null, opts = {}) {
  if (!entry) return null;
  const type = entry.kind;
  const preview = buildPreview(entry, materialDef, opts);
  return {
    id: entry.id,
    name: entry.name,
    type,
    kind: entry.kind,
    folder: entry.folder || folderForKind(entry.kind),
    path: entry.path,
    url: entry.kind === ASSET_KINDS.texture
      ? versionedTextureUrl(entry.path, entry.updatedAt)
      : publicAssetUrl(entry.path),
    originalName: entry.originalName,
    tags: entry.tags || [],
    meta: {
      ...(entry.meta || {}),
      ...(entry.kind === ASSET_KINDS.particle && particleUsesFlipbook(entry, opts.registry)
        ? { flipbook: true }
        : {}),
      // An instance's raw definition holds only overrides, so its registry meta (effective values) wins.
      ...(materialDef && !materialDef.parentId
        ? {
            baseColor: materialDef.baseColor,
            roughness: materialDef.roughness,
            metalness: materialDef.metalness,
          }
        : {}),
    },
    preview,
    definition: entry.kind === ASSET_KINDS.prefab
      ? (opts.prefabDef || null)
      : (materialDef || null),
  };
}

function buildPreview(entry, materialDef, opts = {}) {
  if (entry.kind === ASSET_KINDS.texture) {
    return {
      kind: 'image',
      url: versionedTextureUrl(entry.path, entry.updatedAt),
    };
  }
  if (entry.kind === ASSET_KINDS.material) {
    const previewPath = materialDef?.previewPath || entry.meta?.previewPath;
    const baseColor = materialDef?.parentId ? entry.meta?.baseColor : materialDef?.baseColor;
    if (previewPath) {
      const base = publicAssetUrl(previewPath);
      const v = Number(entry.updatedAt) || 0;
      const sep = base?.includes('?') ? '&' : '?';
      return {
        kind: 'image',
        url: base && v ? `${base}${sep}v=${v}` : base,
        color: baseColor || entry.meta?.baseColor || '#8a9099',
      };
    }
    return {
      kind: 'swatch',
      color: baseColor || entry.meta?.baseColor || '#8a9099',
      secondary: '#2a3038',
    };
  }
  if (entry.kind === ASSET_KINDS.mesh) {
    const previewPath = entry.meta?.previewPath;
    if (previewPath) {
      const base = publicAssetUrl(previewPath);
      const v = Number(entry.updatedAt) || 0;
      const sep = base?.includes('?') ? '&' : '?';
      return {
        kind: 'image',
        url: base && v ? `${base}${sep}v=${v}` : base,
        note: 'glTF / GLB model',
      };
    }
    return {
      kind: 'mesh',
      url: publicAssetUrl(entry.path),
      note: 'glTF / GLB model',
    };
  }
  if (entry.kind === ASSET_KINDS.prefab) {
    const note = entry.meta?.actorCount != null
      ? `Prefab · ${entry.meta.actorCount} actors`
      : 'Prefab';
    const previewPath = resolvePrefabPreviewPath(
      entry,
      opts.prefabDef || null,
      opts.registry || null,
    );
    if (previewPath) {
      const base = publicAssetUrl(previewPath);
      const v = Number(entry.updatedAt) || 0;
      const sep = base?.includes('?') ? '&' : '?';
      return {
        kind: 'image',
        url: base && v ? `${base}${sep}v=${v}` : base,
        note,
      };
    }
    return {
      kind: 'badge',
      note,
    };
  }
  if (entry.kind === ASSET_KINDS.lensflare) {
    const previewPath = entry.meta?.previewPath;
    const note = entry.meta?.elementCount != null
      ? `Lensflare · ${entry.meta.elementCount} elements`
      : 'Lensflare';
    if (previewPath) {
      const base = publicAssetUrl(previewPath);
      const v = Number(entry.updatedAt) || 0;
      const sep = base?.includes('?') ? '&' : '?';
      return {
        kind: 'image',
        url: base && v ? `${base}${sep}v=${v}` : base,
        color: entry.meta?.previewColor || '#ffffff',
        note,
      };
    }
    return {
      kind: 'swatch',
      color: entry.meta?.previewColor || '#ffffff',
      secondary: '#1a2030',
      note,
    };
  }
  if (entry.kind === ASSET_KINDS.particle) {
    const rate = entry.meta?.emissionRate;
    const emitters = entry.meta?.emitterCount;
    const flipbook = particleUsesFlipbook(entry, opts.registry);
    const emitterNote = emitters != null
      ? `${emitters} emitter${emitters === 1 ? '' : 's'}`
      : (rate != null ? `${rate}/s` : '');
    const note = flipbook
      ? (emitterNote ? `Flipbook · ${emitterNote}` : 'Flipbook')
      : (emitterNote ? `Particles · ${emitterNote}` : 'Particle system');
    // Same icon-tile pattern as level / skybox / controller (SVG glyph). Engine Content
    // still ships `tex_icon_particle` as the shared raster source for the glyph bake.
    return {
      kind: 'icon',
      icon: 'particle',
      color: entry.meta?.previewColor || '#ffe9a8',
      note,
    };
  }
  if (entry.kind === ASSET_KINDS.skybox) {
    // Browsers cannot draw .hdr; Asset Viewer uses the Sky icon (same pattern as levels).
    return {
      kind: 'icon',
      icon: 'skybox',
      color: entry.meta?.backgroundColor || entry.meta?.previewColor || '#7ec8ff',
      note: entry.meta?.imageName ? `Skybox · ${entry.meta.imageName}` : 'Skybox · flat color',
    };
  }
  if (entry.kind === ASSET_KINDS.audio) {
    return {
      kind: 'icon',
      icon: 'audio',
      color: entry.meta?.previewColor || '#7ec8a0',
      note: entry.meta?.format ? `Audio · ${entry.meta.format}` : 'Audio',
    };
  }
  if (entry.kind === ASSET_KINDS.video) {
    return {
      kind: 'icon',
      icon: 'video',
      color: entry.meta?.previewColor || '#8aa0ce',
      note: entry.meta?.format ? `Video · ${entry.meta.format}` : 'Video',
    };
  }
  if (entry.kind === ASSET_KINDS.timeline) {
    const clips = entry.meta?.clipCount;
    return {
      kind: 'icon',
      icon: 'timeline',
      color: entry.meta?.previewColor || '#c8a0e0',
      note: clips != null ? `Timeline · ${clips} clip${clips === 1 ? '' : 's'}` : 'Timeline',
    };
  }
  if (entry.kind === ASSET_KINDS.canvas) {
    const items = entry.meta?.itemCount;
    return {
      kind: 'icon',
      icon: 'canvas',
      color: entry.meta?.previewColor || '#9ad4c0',
      note: items != null ? `Canvas · ${items} item${items === 1 ? '' : 's'}` : 'Canvas',
    };
  }
  if (entry.kind === ASSET_KINDS.controller) {
    return {
      kind: 'icon',
      icon: 'controller',
      color: entry.meta?.previewColor || '#5cb8ff',
      note: entry.meta?.description || 'Play controller',
    };
  }
  if (entry.kind === ASSET_KINDS.level) {
    return {
      kind: 'icon',
      icon: 'level',
      color: entry.meta?.previewColor || '#5cb8ff',
      note: 'Level',
    };
  }
  return { kind: 'badge', note: entry.kind };
}

export function listCatalogAssets(registry, {
  folder,
  query,
  materialDefs = {},
  prefabDefs = {},
} = {}) {
  const reg = normalizeRegistry(registry);
  const q = String(query || '').trim().toLowerCase();
  return reg.assets
    .map((entry) => toCatalogAsset(entry, materialDefs[entry.id] || null, {
      registry: reg,
      prefabDef: prefabDefs[entry.id] || null,
    }))
    .filter((asset) => {
      if (folder && asset.folder !== folder) return false;
      if (!q) return true;
      return (
        asset.name.toLowerCase().includes(q)
        || asset.id.toLowerCase().includes(q)
        || asset.type.toLowerCase().includes(q)
        || (asset.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
}

export function getCatalogAsset(registry, id, materialDefs = {}, prefabDefs = {}) {
  const reg = normalizeRegistry(registry);
  const entry = findAsset(reg, id);
  if (!entry) return null;
  return toCatalogAsset(entry, materialDefs[id] || null, {
    registry: reg,
    prefabDef: prefabDefs[id] || null,
  });
}

/**
 * Validate imported mesh scale assumptions.
 * glTF is meters; editor uses 100 units/meter. No arbitrary rescale.
 */
export function validateMeshScale(meta = {}) {
  const warnings = [];
  const unit = meta.unitAssumption || 'meters';
  if (unit !== 'meters') {
    warnings.push(`Unexpected unit assumption "${unit}"; expected meters.`);
  }
  if (meta.editorUnitsPerMeter && meta.editorUnitsPerMeter !== 100) {
    warnings.push(`editorUnitsPerMeter is ${meta.editorUnitsPerMeter}; BloodBound uses 100.`);
  }
  const size = meta.boundingBoxMeters;
  if (size) {
    const maxDim = Math.max(size.x || 0, size.y || 0, size.z || 0);
    if (maxDim > 50) {
      warnings.push(`Model bounding box is very large (${maxDim.toFixed(1)} m). Check export units.`);
    }
    if (maxDim > 0 && maxDim < 0.01) {
      warnings.push(`Model bounding box is very small (${maxDim.toFixed(4)} m). Check export units.`);
    }
  }
  return {
    ok: warnings.length === 0,
    warnings,
    editorUnitsPerMeter: 100,
    threeUnits: 'meters',
  };
}

export function metersToEditorSize(metersVec) {
  return {
    x: (metersVec?.x || 0) * 100,
    y: (metersVec?.y || 0) * 100,
    z: (metersVec?.z || 0) * 100,
  };
}
