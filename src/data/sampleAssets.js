/**
 * Lightweight sample asset catalog for Content Browser / Asset Viewer.
 * Not a production asset pipeline — descriptors only.
 */

export const ASSET_FOLDERS = [
  'Project Content/Meshes',
  'Project Content/Materials',
  'Project Content/Textures',
  'Project Content/Environments',
  'Project Content/Prefabs',
  'Project Content/Particles',
  'Project Content/Levels',
  'Project Content/Sounds',
  'Project Content/Videos',
  'Project Content/AI Assets',
  'Engine Content/Lensflares',
  'Engine Content/Skyboxes',
  'Engine Content/Controllers',
  'Engine Content/Levels',
];

/** @typedef {'mesh'|'material'|'texture'|'prefab'|'lensflare'|'skybox'|'particle'|'controller'|'level'|'audio'|'video'|'ai'} AssetType */

export const ASSET_DRAG_MIME = 'application/x-bloodbound-asset';
