/**
 * Persistent project asset registry (engine-neutral).
 * IDs are stable; file paths are storage details.
 */

import { isLdrSkyImagePath } from '../skybox/skyImage.js';
import {
  emptyMaterialLibrary,
  normalizeMaterialLibrary,
} from './materialLibraryLayout.js';
import {
  emptyTextureLibrary,
  normalizeTextureLibrary,
} from './textureLibraryLayout.js';
import { ensurePlayControllerAssets } from './playControllerAssets.js';
import {
  canonicalizeContentFolderPath,
  dedupeCanonicalRegistryFolders,
} from './assetDiskLayout.js';

export const ASSET_REGISTRY_SCHEMA_VERSION = 1;

export const ASSET_KINDS = {
  texture: 'texture',
  mesh: 'mesh',
  material: 'material',
  prefab: 'prefab',
  lensflare: 'lensflare',
  skybox: 'skybox',
  particle: 'particle',
  controller: 'controller',
  level: 'level',
  audio: 'audio',
  video: 'video',
  timeline: 'timeline',
  canvas: 'canvas',
};

export function createEmptyRegistry() {
  return {
    schemaVersion: ASSET_REGISTRY_SCHEMA_VERSION,
    folders: [],
    folderMeta: {},
    materialLibrary: emptyMaterialLibrary(),
    textureLibrary: emptyTextureLibrary(),
    assets: [],
  };
}

export function normalizeRegistry(raw) {
  const empty = createEmptyRegistry();
  if (!raw || typeof raw !== 'object') return empty;
  const assets = Array.isArray(raw.assets)
    ? raw.assets.map(normalizeAssetEntry).filter(Boolean)
    : [];
  const folders = Array.isArray(raw.folders)
    ? raw.folders.map((f) => String(f || '').trim()).filter(Boolean)
    : [];
  const folderMeta = raw.folderMeta && typeof raw.folderMeta === 'object' && !Array.isArray(raw.folderMeta)
    ? { ...raw.folderMeta }
    : {};
  const materialIds = assets
    .filter((a) => a.kind === ASSET_KINDS.material)
    .map((a) => a.id);
  const textureIds = assets
    .filter((a) => a.kind === ASSET_KINDS.texture)
    .map((a) => a.id);
  return dedupeCanonicalRegistryFolders(ensurePlayControllerAssets({
    schemaVersion: ASSET_REGISTRY_SCHEMA_VERSION,
    folders,
    folderMeta,
    materialLibrary: normalizeMaterialLibrary(raw.materialLibrary, materialIds),
    textureLibrary: normalizeTextureLibrary(raw.textureLibrary, textureIds),
    assets,
  }));
}

export function normalizeAssetEntry(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id || !raw.kind) return null;
  const folderRaw = String(raw.folder || folderForKind(raw.kind));
  return {
    id: String(raw.id),
    kind: String(raw.kind),
    name: String(raw.name || raw.id),
    folder: canonicalizeContentFolderPath(folderRaw) || folderRaw,
    /** Relative URL under /assets/… */
    path: String(raw.path || ''),
    /** Original filename preserved on import */
    originalName: String(raw.originalName || raw.name || ''),
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    meta: raw.meta && typeof raw.meta === 'object' ? { ...raw.meta } : {},
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export function folderForKind(kind) {
  // Defaults land under Project Content; engine-owned kinds use Engine Content.
  switch (kind) {
    case ASSET_KINDS.texture: return 'Project Content/Textures';
    case ASSET_KINDS.mesh: return 'Project Content/Meshes';
    case ASSET_KINDS.material: return 'Project Content/Materials';
    case ASSET_KINDS.prefab: return 'Project Content/Prefabs';
    case ASSET_KINDS.lensflare: return 'Engine Content/Lensflares';
    case ASSET_KINDS.skybox: return 'Engine Content/Skyboxes';
    case ASSET_KINDS.particle: return 'Project Content/Particles';
    case ASSET_KINDS.controller: return 'Engine Content/Controllers';
    case ASSET_KINDS.level: return 'Project Content/Levels';
    case ASSET_KINDS.audio: return 'Project Content/Sounds';
    case ASSET_KINDS.video: return 'Project Content/Videos';
    case ASSET_KINDS.timeline: return 'Project Content/Timelines';
    case ASSET_KINDS.canvas: return 'Project Content/Canvases';
    default: return 'Project Content/Misc';
  }
}

/**
 * True when a texture asset is an environment map: HDR/EXR, or a PNG/JPG the author flagged
 * (meta `environmentMap`, set by the World Settings import). Unflagged PNG/JPG are not listed.
 */
export function isEnvironmentMapAsset(entry) {
  if (!entry || entry.kind !== ASSET_KINDS.texture) return false;
  const format = String(entry.meta?.format || '').toLowerCase();
  if (format === 'hdr' || format === 'exr') return true;
  if (entry.meta?.environmentMap) return true;
  const path = String(entry.path || entry.originalName || '').toLowerCase();
  return path.endsWith('.hdr') || path.endsWith('.exr');
}

/**
 * Textures a Skybox can use as its image: HDR/EXR environment maps, plus PNG/JPG textures the
 * author has marked as a sky image (meta `skyImage`, see src/skybox/skyImage.js).
 */
export function isSkyImageAsset(entry) {
  if (!entry || entry.kind !== ASSET_KINDS.texture) return false;
  if (isEnvironmentMapAsset(entry)) return true;
  return entry.meta?.skyImage === true && isLdrSkyImagePath(entry.path || entry.originalName);
}

export function listByKind(registry, kind) {
  return (registry?.assets || []).filter((a) => a.kind === kind);
}

export function findAsset(registry, id) {
  return (registry?.assets || []).find((a) => a.id === id) || null;
}

/** The parent a material instance points at, from registry meta (no file read). Null for a standalone material. */
export function materialParentId(entry) {
  if (!entry || entry.kind !== ASSET_KINDS.material) return null;
  const id = entry.meta?.parentId;
  return typeof id === 'string' && id ? id : null;
}

/** Material assets that are instances of `parentId`. */
export function getMaterialDependents(registry, parentId) {
  if (!parentId) return [];
  return (registry?.assets || []).filter((a) => materialParentId(a) === parentId);
}