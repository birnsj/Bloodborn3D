/**
 * Live top-bar workspaces that host a dock so Image Editor / Materials / Textures /
 * Particles can float or dock beside the workspace content (without leaving that workspace).
 */
export const TOOL_DOCK_WORKSPACES = Object.freeze([
  'projectArt',
  'ai',
  'characters',
  'animation',
  'video',
  'canvas',
]);

export const TOOL_DOCK_WORKSPACE_SET = new Set(TOOL_DOCK_WORKSPACES);

export const WORKSPACE_MAIN_PANEL_ID = 'workspaceMain';

export function isToolDockWorkspace(workspaceId) {
  return TOOL_DOCK_WORKSPACE_SET.has(String(workspaceId || ''));
}

/** Tool panels that open in Level dock or a workspace tool dock. */
export const WORKSPACE_TOOL_PANEL_IDS = Object.freeze([
  'imageEditor',
  'materialEditor',
  'textureEditor',
  'particleEditor',
  'skyboxEditor',
  'lensflareEditor',
]);
