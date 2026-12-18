import { prefetchRapier } from '../../runtime/physics/rapierModule.js';

/**
 * Editor-only workspaces are loaded on first open instead of with the editor entry.
 * The Level Editor (default workspace) and everything the shell needs at boot stay static.
 * Nothing here touches the standalone player: it never imports the editor.
 */
export const WORKSPACE_LOADERS = {
  projectArt: () => import('../projectArt/ProjectArtWorkspace.jsx').then((m) => ({ default: m.ProjectArtWorkspace })),
  ai: () => import('../aiAssets/AiAssetsWorkspace.jsx').then((m) => ({ default: m.AiAssetsWorkspace })),
  characters: () => import('../characters/CharactersWorkspace.jsx').then((m) => ({ default: m.CharactersWorkspace })),
  animation: () => import('../animation/AnimationWorkspace.jsx').then((m) => ({ default: m.AnimationWorkspace })),
  video: () => import('../videoEditor/VideoEditorWorkspace.jsx').then((m) => ({ default: m.VideoEditorWorkspace })),
  canvas: () => import('../canvas/CanvasWorkspace.jsx').then((m) => ({ default: m.CanvasWorkspace })),
};

export const LAZY_WORKSPACE_IDS = Object.freeze(Object.keys(WORKSPACE_LOADERS));

/**
 * Warm the module cache for the remaining workspaces once the editor is idle, so the first
 * click on a tab rarely waits on the network. Failures are ignored here: a real open reports them.
 */
export function preloadWorkspacesWhenIdle({ delayMs = 1500 } = {}) {
  if (typeof window === 'undefined') return () => {};
  const run = () => {
    for (const id of LAZY_WORKSPACE_IDS) WORKSPACE_LOADERS[id]().catch(() => {});
    // Play needs Rapier; fetch the code (not the WASM init) so the first Play does not wait on the network.
    void prefetchRapier();
  };
  const idle = window.requestIdleCallback
    ? (cb) => window.requestIdleCallback(cb, { timeout: 8000 })
    : (cb) => window.setTimeout(cb, 0);
  const timer = window.setTimeout(() => idle(run), delayMs);
  return () => window.clearTimeout(timer);
}

