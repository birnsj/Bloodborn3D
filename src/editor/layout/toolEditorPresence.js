/**
 * Which floating/docked tool editors are open in the active dock
 * (Level dock or the current workspace tool dock).
 * Drives top-bar Materials / Textures / Image / Particles / Skybox / Lensflare active state.
 */

import { WORKSPACE_TOOL_PANEL_IDS } from './workspaceToolDock.js';

const EMPTY = Object.freeze({
  materialEditor: false,
  textureEditor: false,
  particleEditor: false,
  skyboxEditor: false,
  lensflareEditor: false,
  imageEditor: false,
  charactersEditor: false,
  animationEditor: false,
  videoEditor: false,
});

/** @type {typeof EMPTY} */
let state = EMPTY;

const listeners = new Set();

function emit() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
}

/**
 * @param {Partial<typeof EMPTY>} partial
 */
export function setToolEditorPresence(partial) {
  const src = partial && typeof partial === 'object' ? partial : {};
  const next = {
    materialEditor: Boolean(src.materialEditor),
    textureEditor: Boolean(src.textureEditor),
    particleEditor: Boolean(src.particleEditor),
    skyboxEditor: Boolean(src.skyboxEditor),
    lensflareEditor: Boolean(src.lensflareEditor),
    imageEditor: Boolean(src.imageEditor),
    charactersEditor: Boolean(src.charactersEditor),
    animationEditor: Boolean(src.animationEditor),
    videoEditor: Boolean(src.videoEditor),
  };
  if (
    next.materialEditor === state.materialEditor
    && next.textureEditor === state.textureEditor
    && next.particleEditor === state.particleEditor
    && next.skyboxEditor === state.skyboxEditor
    && next.lensflareEditor === state.lensflareEditor
    && next.imageEditor === state.imageEditor
    && next.charactersEditor === state.charactersEditor
    && next.animationEditor === state.animationEditor
    && next.videoEditor === state.videoEditor
  ) {
    return;
  }
  state = Object.freeze(next);
  emit();
}

/** Clear all flags (workspace tool dock unmount / leave). */
export function clearToolEditorPresence() {
  setToolEditorPresence(EMPTY);
}

/**
 * @param {{ getPanel?: (id: string) => unknown } | null | undefined} api
 */
export function syncToolEditorPresenceFromApi(api) {
  if (!api?.getPanel) {
    clearToolEditorPresence();
    return;
  }
  /** @type {Record<string, boolean>} */
  const next = {};
  for (const id of WORKSPACE_TOOL_PANEL_IDS) {
    next[id] = Boolean(api.getPanel(id));
  }
  setToolEditorPresence(next);
}

export function getToolEditorPresence() {
  return state;
}

export function subscribeToolEditorPresence(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** True when any Materials / Textures / Image / Particles / Skybox / Lensflare panel is open. */
export function anyToolEditorOpen(presence = state) {
  return Boolean(
    presence?.materialEditor
    || presence?.textureEditor
    || presence?.particleEditor
    || presence?.skyboxEditor
    || presence?.lensflareEditor
    || presence?.imageEditor
    || presence?.charactersEditor
    || presence?.animationEditor
    || presence?.videoEditor,
  );
}
