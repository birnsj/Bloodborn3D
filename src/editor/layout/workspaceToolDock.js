/**
 * Fullscreen shells that host a dock so editor windows can float over them
 * or dock beside their content. Level Editor uses its own dock.
 * Avatars / Motion Shop / Movie Works are dockable windows, not hosts.
 */
export const TOOL_DOCK_WORKSPACES = Object.freeze([
  'projectArt',
  'ai',
  'canvas',
]);

export const TOOL_DOCK_WORKSPACE_SET = new Set(TOOL_DOCK_WORKSPACES);

export const WORKSPACE_MAIN_PANEL_ID = 'workspaceMain';

export function isToolDockWorkspace(workspaceId) {
  return TOOL_DOCK_WORKSPACE_SET.has(String(workspaceId || ''));
}

/** True when the current workspace can host floating / docked editor windows. */
export function isDockHostWorkspace(workspaceId) {
  const id = String(workspaceId || '');
  return id === 'level' || isToolDockWorkspace(id);
}

/**
 * Top-bar ids that open as floating dockable windows instead of replacing the screen.
 * Values are dock panel ids.
 */
export const DOCKABLE_WORKSPACE_PANELS = Object.freeze({
  characters: 'charactersEditor',
  animation: 'animationEditor',
  video: 'videoEditor',
});

export function dockablePanelForWorkspace(workspaceId) {
  return DOCKABLE_WORKSPACE_PANELS[String(workspaceId || '')] || null;
}

export function isDockableWorkspace(workspaceId) {
  return Boolean(dockablePanelForWorkspace(workspaceId));
}

/** Tool panels that open in Level dock or a workspace tool dock. */
export const WORKSPACE_TOOL_PANEL_IDS = Object.freeze([
  'imageEditor',
  'materialEditor',
  'prefabEditor',
  'textureEditor',
  'particleEditor',
  'skyboxEditor',
  'lensflareEditor',
  'charactersEditor',
  'animationEditor',
  'videoEditor',
]);
