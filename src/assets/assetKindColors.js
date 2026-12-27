/**
 * Shared icon tints for asset kinds — Content Browser folders, Asset Viewer
 * icon thumbs, workspace tabs, and the creation toolbox.
 * Keep hex values in sync with `.bb-asset-thumb--*` in `src/styles/editor.css`.
 */

import { normalizeIconColor } from '../core/iconColor.js';

/** @type {Readonly<Record<string, string>>} */
export const ASSET_KIND_ICON_COLORS = Object.freeze({
  mesh: '#8eb6e0',
  prefab: '#7dcaa0',
  material: '#d4a574',
  texture: '#d4788a',
  particle: '#ffb060',
  level: '#5cb8ff',
  skybox: '#7ec8ff',
  controller: '#5cb8ff',
  lensflare: '#ffe0a0',
  audio: '#c49be0',
  video: '#7ec4e8',
  timeline: '#c8a0e0',
  canvas: '#9ad4c0',
  ai: '#e0b87a',
  characters: '#e0d070',
  animation: '#b09ae8',
  light: '#f0c060',
  environment: '#7ec8ff',
  image: '#d4788a',
});

/** Creation toolbox category id → tint. */
export const CREATION_CATEGORY_ICON_COLORS = Object.freeze({
  geometry: ASSET_KIND_ICON_COLORS.mesh,
  environment: ASSET_KIND_ICON_COLORS.environment,
  lights: ASSET_KIND_ICON_COLORS.light,
  actors: ASSET_KIND_ICON_COLORS.controller,
  assets: ASSET_KIND_ICON_COLORS.prefab,
});

/** Workspace / editor-tab id → tint (Materials/Textures/Particles are dock panels). */
export const WORKSPACE_ICON_COLORS = Object.freeze({
  materials: ASSET_KIND_ICON_COLORS.material,
  prefabs: ASSET_KIND_ICON_COLORS.prefab,
  textures: ASSET_KIND_ICON_COLORS.texture,
  imageEdit: ASSET_KIND_ICON_COLORS.image,
  particles: ASSET_KIND_ICON_COLORS.particle,
  characters: ASSET_KIND_ICON_COLORS.characters,
  animation: ASSET_KIND_ICON_COLORS.animation,
  projectArt: ASSET_KIND_ICON_COLORS.ai,
  ai: ASSET_KIND_ICON_COLORS.ai,
  lensflare: ASSET_KIND_ICON_COLORS.lensflare,
  skybox: ASSET_KIND_ICON_COLORS.skybox,
  video: ASSET_KIND_ICON_COLORS.video,
  canvas: ASSET_KIND_ICON_COLORS.canvas,
  level: ASSET_KIND_ICON_COLORS.level,
});

const KIND_ROOT_NAMES = Object.freeze({
  Meshes: 'mesh',
  Materials: 'material',
  Textures: 'texture',
  Prefabs: 'prefab',
  Particles: 'particle',
  Levels: 'level',
  Sounds: 'audio',
  Videos: 'video',
  Timelines: 'timeline',
  Canvases: 'canvas',
  Controllers: 'controller',
  Lensflares: 'lensflare',
  Skyboxes: 'skybox',
  Environments: 'environment',
  Characters: 'characters',
  'AI Assets': 'ai',
});

/**
 * @param {string} kind
 * @returns {string|null}
 */
export function iconColorForAssetKind(kind) {
  const key = String(kind || '').trim().toLowerCase();
  if (!key) return null;
  return normalizeIconColor(ASSET_KIND_ICON_COLORS[key] || null);
}

/**
 * Default tint for a Content Browser folder from its kind-root segment
 * (e.g. `Project Content/Materials/Stone` → material). Custom folderMeta wins.
 * @param {string} path
 * @returns {string|null}
 */
export function defaultIconColorForFolderPath(path) {
  const parts = String(path || '')
    .replace(/\\/g, '/')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    const kind = KIND_ROOT_NAMES[part];
    if (kind) return iconColorForAssetKind(kind);
  }
  return null;
}
