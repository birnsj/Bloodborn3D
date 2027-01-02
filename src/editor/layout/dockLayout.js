import { holdKeysForDockEditor } from './editorWindowKeys.js';
import { forceFloatingOverlayLeftTop } from './floatingDragGrab.js';
import { restoreFloatingOverlayFrame, scanFloatingTitlebarChrome } from './floatingTitlebarClose.js';
import { WORKSPACE_TOOL_PANEL_IDS } from './workspaceToolDock.js';
import {
  allowCloseAssetEditor,
  assetEditorNeedsClosePrompt,
} from '../persistence/assetCloseGuard.js';

/** Content Browser stays wide enough for Folders, New, Category, Collapse All, and Gallery. */
export const CONTENT_BROWSER_MIN_WIDTH = 300;

/** Panel ids used by the Level Editor dock workspace. */
export const DOCK_PANELS = {
  viewport: {
    id: 'viewport',
    component: 'viewport',
    title: 'Viewport',
  },
  outliner: {
    id: 'outliner',
    component: 'outliner',
    title: 'Scene Outliner',
  },
  details: {
    id: 'details',
    component: 'details',
    title: 'Details',
  },
  worldSettings: {
    id: 'worldSettings',
    component: 'worldSettings',
    title: 'World Settings',
  },
  content: {
    id: 'content',
    component: 'content',
    title: 'Content Browser',
  },
  assetViewer: {
    id: 'assetViewer',
    component: 'assetViewer',
    title: 'Asset Viewer',
  },
  layers: {
    id: 'layers',
    component: 'layers',
    title: 'Layers',
  },
  askChatgpt: {
    id: 'askChatgpt',
    component: 'askChatgpt',
    title: 'Ask ChatGPT',
  },
  textureEditor: {
    id: 'textureEditor',
    component: 'textureEditor',
    title: 'Texture Editor',
  },
  materialEditor: {
    id: 'materialEditor',
    component: 'materialEditor',
    title: 'Material Editor',
  },
  prefabEditor: {
    id: 'prefabEditor',
    component: 'prefabEditor',
    title: 'Prefab Editor',
  },
  particleEditor: {
    id: 'particleEditor',
    component: 'particleEditor',
    title: 'Visual FX',
  },
  imageEditor: {
    id: 'imageEditor',
    component: 'imageEditor',
    title: 'Image Works',
  },
  skyboxEditor: {
    id: 'skyboxEditor',
    component: 'skyboxEditor',
    title: 'Sky Works',
  },
  lensflareEditor: {
    id: 'lensflareEditor',
    component: 'lensflareEditor',
    title: 'Light Works',
  },
  charactersEditor: {
    id: 'charactersEditor',
    component: 'charactersEditor',
    title: 'Avatars',
  },
  animationEditor: {
    id: 'animationEditor',
    component: 'animationEditor',
    title: 'Motion Shop',
  },
  videoEditor: {
    id: 'videoEditor',
    component: 'videoEditor',
    title: 'Movie Works',
  },
};

/** Legacy dock id — Academy is a floating overlay now, not a dock tab. */
export const LEGACY_TUTORIALS_DOCK_ID = 'tutorials';

export const DOCK_PANEL_IDS = Object.values(DOCK_PANELS).map((p) => p.id);

/** Floor for floating windows — dockview's own default is a tiny 300×300. */
export const MIN_FLOAT_WIDTH = 360;
export const MIN_FLOAT_HEIGHT = 240;

/**
 * Wrap `api.addFloatingGroup` so every float (Shift, context menu, tear-off)
 * gets a usable size and never starts in dockview `inDragMode` (that releases
 * as a minimized 300×300 window).
 */
export function patchDockFloatingGroupApi(api) {
  if (!api?.addFloatingGroup || api.__bbFloatPatched) return api;
  const orig = api.addFloatingGroup.bind(api);
  api.addFloatingGroup = (item, options = {}) => {
    const panel = item?.api && item?.id != null && !item?.panels
      ? item
      : (item?.activePanel || item?.panels?.[0] || item);
    let width = Math.max(
      MIN_FLOAT_WIDTH,
      Number(options?.width) || panel?.api?.width || item?.api?.width || 720,
    );
    let height = Math.max(
      MIN_FLOAT_HEIGHT,
      Number(options?.height) || panel?.api?.height || item?.api?.height || 480,
    );
    const dock = {
      width: Number(api.width) || 0,
      height: Number(api.height) || 0,
    };
    if (dock.width > 0 || dock.height > 0) {
      const fit = undockedFloatSize({
        dock,
        min: { width: MIN_FLOAT_WIDTH, height: MIN_FLOAT_HEIGHT },
        max: { width: Number.POSITIVE_INFINITY, height: Number.POSITIVE_INFINITY },
      });
      if (dock.width > 0 && width > fit.width) width = fit.width;
      if (dock.height > 0 && height > fit.height) height = fit.height;
    }
    return orig(item, {
      ...options,
      width,
      height,
      inDragMode: false,
    });
  };
  api.__bbFloatPatched = true;
  return api;
}

/** Grow tiny floating windows left over from dockview's 300×300 default. */
export function enlargeTinyFloatingGroups(api) {
  if (!api?.groups) return;
  for (const group of api.groups) {
    if (group?.api?.location?.type !== 'floating') continue;
    const width = group.api.width || 0;
    const height = group.api.height || 0;
    if (width >= MIN_FLOAT_WIDTH && height >= MIN_FLOAT_HEIGHT) continue;
    group.api.setSize?.({
      width: Math.max(MIN_FLOAT_WIDTH, width || MIN_FLOAT_WIDTH),
      height: Math.max(MIN_FLOAT_HEIGHT, height || MIN_FLOAT_HEIGHT),
    });
  }
}

/** Visibility keys in layout prefs ↔ dock panel ids. */
export const PANEL_VISIBILITY_KEYS = {
  outliner: 'outlinerVisible',
  details: 'detailsVisible',
  worldSettings: 'worldSettingsVisible',
  content: 'contentVisible',
  assetViewer: 'assetViewerVisible',
  layers: 'layersVisible',
  askChatgpt: 'askChatgptVisible',
  textureEditor: 'textureEditorVisible',
  materialEditor: 'materialEditorVisible',
  prefabEditor: 'prefabEditorVisible',
  particleEditor: 'particleEditorVisible',
  skyboxEditor: 'skyboxEditorVisible',
  lensflareEditor: 'lensflareEditorVisible',
};

/**
 * Build the BloodBound default arrangement:
 * left: Content Browser (folder navigation)
 * center: Viewport over Asset Viewer
 * right: Outliner over Details | World Settings (sibling dock tabs)
 *
 * Asset Viewer is added last, below the viewport, so it sits in the center
 * column between the left and right side panels (not a full-width bottom strip).
 */
export function applyDefaultDockLayout(api) {
  if (!api) return;

  api.clear();

  // Do not use renderer:'always' — dockview parks that panel in .dv-render-overlay
  // (absolute, z-index 1), and the WebGL canvas paints over Outliner/Details.
  api.addPanel({
    id: DOCK_PANELS.viewport.id,
    component: DOCK_PANELS.viewport.component,
    title: DOCK_PANELS.viewport.title,
  });

  // Content Browser — left navigation column.
  api.addPanel({
    id: DOCK_PANELS.content.id,
    component: DOCK_PANELS.content.component,
    title: DOCK_PANELS.content.title,
    position: { referencePanel: DOCK_PANELS.viewport.id, direction: 'left' },
    initialWidth: CONTENT_BROWSER_MIN_WIDTH,
    minimumWidth: CONTENT_BROWSER_MIN_WIDTH,
  });

  // Right column: Outliner, with Details + World Settings as sibling tabs under it.
  api.addPanel({
    id: DOCK_PANELS.outliner.id,
    component: DOCK_PANELS.outliner.component,
    title: DOCK_PANELS.outliner.title,
    position: { referencePanel: DOCK_PANELS.viewport.id, direction: 'right' },
    initialWidth: 260,
  });

  api.addPanel({
    id: DOCK_PANELS.details.id,
    component: DOCK_PANELS.details.component,
    title: DOCK_PANELS.details.title,
    position: { referencePanel: DOCK_PANELS.outliner.id, direction: 'below' },
    initialHeight: 280,
  });

  api.addPanel({
    id: DOCK_PANELS.worldSettings.id,
    component: DOCK_PANELS.worldSettings.component,
    title: DOCK_PANELS.worldSettings.title,
    position: { referencePanel: DOCK_PANELS.details.id, direction: 'within' },
  });

  // Center column under Viewport — between Content (left) and Outliner/Details (right).
  api.addPanel({
    id: DOCK_PANELS.assetViewer.id,
    component: DOCK_PANELS.assetViewer.component,
    title: DOCK_PANELS.assetViewer.title,
    position: { referencePanel: DOCK_PANELS.viewport.id, direction: 'below' },
    initialHeight: 220,
  });

  ensureContentBrowserWidth(api);
}

export function isValidDockLayout(data) {
  if (!data || typeof data !== 'object') return false;
  if (!data.grid || typeof data.grid !== 'object') return false;
  if (!data.grid.root || typeof data.grid.root !== 'object') return false;
  if (!data.panels || typeof data.panels !== 'object') return false;
  const viewport = data.panels[DOCK_PANELS.viewport.id];
  if (!viewport) return false;
  if (viewport.contentComponent && viewport.contentComponent !== DOCK_PANELS.viewport.component) {
    return false;
  }
  return true;
}

/**
 * Apply a workspace snapshot to a live dockview API.
 * Falls back to factory arrangement when dockLayout is null/invalid.
 */
export function applyDockSnapshot(api, snapshot = {}) {
  if (!api) return false;

  let dockLayout = snapshot?.dockLayout;
  if (dockLayout && !isValidDockLayout(dockLayout)) {
    dockLayout = null;
  }
  if (isValidDockLayout(dockLayout)) {
    try {
      api.clear();
      api.fromJSON(dockLayout);
      ensureViewportPanel(api);
      stripLegacyTutorialsDockPanel(api);
      enlargeTinyFloatingGroups(api);
      fitOpenAssetEditorWindows(api);
      fitOpenImageEditorWindow(api);
      // Never restore dockview maximize — it hides Outliner/Details/Content.
      setViewportMaximized(api, false);
      ensureContentBrowserWidth(api);
      return true;
    } catch {
      /* fall through to factory */
    }
  }

  applyDefaultDockLayout(api);
  if (snapshot.outlinerVisible === false) closePanelByKey(api, 'outliner');
  if (snapshot.detailsVisible === false) closePanelByKey(api, 'details');
  if (snapshot.worldSettingsVisible === false) closePanelByKey(api, 'worldSettings');
  if (snapshot.contentVisible === false) closePanelByKey(api, 'content');
  if (snapshot.assetViewerVisible === false) closePanelByKey(api, 'assetViewer');
  if (snapshot.layersVisible === true) reopenPanel(api, 'layers');
  if (snapshot.askChatgptVisible === true) reopenPanel(api, 'askChatgpt');
  if (snapshot.textureEditorVisible === true) reopenPanel(api, 'textureEditor');
  if (snapshot.materialEditorVisible === true) reopenPanel(api, 'materialEditor');
  if (snapshot.prefabEditorVisible === true) reopenPanel(api, 'prefabEditor');
  if (snapshot.particleEditorVisible === true) reopenPanel(api, 'particleEditor');
  if (snapshot.skyboxEditorVisible === true) reopenPanel(api, 'skyboxEditor');
  if (snapshot.lensflareEditorVisible === true) reopenPanel(api, 'lensflareEditor');
  if (snapshot.charactersEditorVisible === true) reopenPanel(api, 'charactersEditor');
  if (snapshot.animationEditorVisible === true) reopenPanel(api, 'animationEditor');
  if (snapshot.videoEditorVisible === true) reopenPanel(api, 'videoEditor');
  ensureContentBrowserWidth(api);
  stripLegacyTutorialsDockPanel(api);
  setViewportMaximized(api, false);
  return true;
}

/** Remove old dock-tab Academy if a saved layout still has it. */
export function stripLegacyTutorialsDockPanel(api) {
  if (!api) return;
  const panel = api.getPanel?.(LEGACY_TUTORIALS_DOCK_ID);
  if (panel) api.removePanel(panel);
}

/** Keep the Content Browser wide enough that the Gallery button stays on the header. */
export function ensureContentBrowserWidth(api) {
  const panel = api?.getPanel?.(DOCK_PANELS.content.id);
  if (!panel?.api) return;
  // Dockview applies resize limits on the group, not the panel.
  const constraints = { minimumWidth: CONTENT_BROWSER_MIN_WIDTH };
  panel.api.group?.api?.setConstraints?.(constraints);
  panel.api.setConstraints?.(constraints);
  const width = Number(panel.api.width);
  if (Number.isFinite(width) && width < CONTENT_BROWSER_MIN_WIDTH) {
    panel.api.setSize?.({ width: CONTENT_BROWSER_MIN_WIDTH });
  }
}

export function ensureViewportPanel(api) {
  if (!api || api.getPanel(DOCK_PANELS.viewport.id)) return;
  api.addPanel({
    id: DOCK_PANELS.viewport.id,
    component: DOCK_PANELS.viewport.component,
    title: DOCK_PANELS.viewport.title,
  });
}

/** Brings the Viewport tab forward (e.g. over the Material / Texture Editor tabs beside it). */
export function activateViewportPanel(api) {
  api?.getPanel?.(DOCK_PANELS.viewport.id)?.api?.setActive?.();
}

/** Bring the locked workspaceMain panel forward (AI Assets / Project Art / … tool dock). */
export function activateWorkspaceMainPanel(api) {
  api?.getPanel?.(WORKSPACE_MAIN_DOCK_ID)?.api?.setActive?.();
}

/**
 * Close one dock panel. Floating / popout groups must use group.api.close() —
 * api.removePanel alone often leaves the float on screen in the tool dock.
 */
function closeDockPanelNow(api, panel) {
  if (!api || !panel) return;
  const loc = panel.group?.api?.location?.type;
  if (loc === 'floating' || loc === 'popout') {
    try {
      panel.group.api.close();
      return;
    } catch {
      /* fall through */
    }
    try {
      panel.api?.close?.();
      return;
    } catch {
      /* fall through */
    }
  }
  try {
    api.removePanel?.(panel);
  } catch {
    /* ignore tear-down races */
  }
}

/**
 * Close one dock panel. Dirty asset editors ask first and do not save unless
 * the user chooses Save. Clean panels still close immediately.
 */
export function closeDockPanel(api, panel, { skipPrompt = false } = {}) {
  if (!api || !panel) return true;
  if (!skipPrompt && panel.id && assetEditorNeedsClosePrompt(panel.id)) {
    return allowCloseAssetEditor(panel.id).then((ok) => {
      if (ok) closeDockPanelNow(api, panel);
      return ok;
    });
  }
  closeDockPanelNow(api, panel);
  return true;
}

/**
 * Close floating / popout tool editors (Particles, Materials, Textures, Image)
 * so re-clicking Characters (etc.) actually reveals the workspace again.
 * Docked tool tabs stay; activateWorkspaceMainPanel brings the main surface forward.
 */
function closeFloatingWorkspaceToolPanelsNow(api) {
  for (const id of WORKSPACE_TOOL_PANEL_IDS) {
    const panel = api.getPanel(id);
    if (!panel) continue;
    const loc = panel.group?.api?.location?.type;
    if (loc === 'floating' || loc === 'popout') {
      closeDockPanel(api, panel, { skipPrompt: true });
    }
  }
  return true;
}

export function closeFloatingWorkspaceToolPanels(api) {
  if (!api?.getPanel) return false;
  const dirtyIds = WORKSPACE_TOOL_PANEL_IDS.filter((id) => {
    const panel = api.getPanel(id);
    if (!panel) return false;
    const loc = panel.group?.api?.location?.type;
    return (loc === 'floating' || loc === 'popout') && assetEditorNeedsClosePrompt(id);
  });
  if (!dirtyIds.length) return closeFloatingWorkspaceToolPanelsNow(api);
  return (async () => {
    for (const id of dirtyIds) {
      if (!(await allowCloseAssetEditor(id))) return false;
    }
    return closeFloatingWorkspaceToolPanelsNow(api);
  })();
}

/**
 * Close every tool editor panel (floating or docked). Used when the user
 * re-clicks the current workspace tab to leave Particles / Materials / etc.
 */
function closeAllWorkspaceToolPanelsNow(api) {
  for (const id of WORKSPACE_TOOL_PANEL_IDS) {
    const panel = api.getPanel(id);
    if (!panel) continue;
    closeDockPanel(api, panel, { skipPrompt: true });
  }
  // Same path as the float X button: scan floating groups. getPanel + removePanel
  // alone can leave a tool float on screen in the workspace tool dock.
  for (const group of api.groups || []) {
    const loc = group?.api?.location?.type;
    if (loc !== 'floating' && loc !== 'popout') continue;
    const ids = (group.panels || []).map((p) => p?.id);
    if (!ids.some((id) => WORKSPACE_TOOL_PANEL_IDS.includes(id))) continue;
    try {
      group.api.close();
    } catch {
      for (const panel of [...(group.panels || [])]) {
        try {
          panel.api?.close?.();
        } catch {
          /* ignore */
        }
      }
    }
  }
  return true;
}

/** `skipPrompt`: the caller has already asked about every unsaved editor. */
export function closeAllWorkspaceToolPanels(api, { skipPrompt = false } = {}) {
  if (!api?.getPanel) return false;
  const dirtyIds = skipPrompt
    ? []
    : WORKSPACE_TOOL_PANEL_IDS.filter((id) => api.getPanel(id) && assetEditorNeedsClosePrompt(id));
  if (!dirtyIds.length) return closeAllWorkspaceToolPanelsNow(api);
  return (async () => {
    for (const id of dirtyIds) {
      if (!(await allowCloseAssetEditor(id))) return false;
    }
    return closeAllWorkspaceToolPanelsNow(api);
  })();
}

export function getPanelVisibility(api) {
  return {
    outlinerVisible: Boolean(api?.getPanel(DOCK_PANELS.outliner.id)),
    detailsVisible: Boolean(api?.getPanel(DOCK_PANELS.details.id)),
    worldSettingsVisible: Boolean(api?.getPanel(DOCK_PANELS.worldSettings.id)),
    contentVisible: Boolean(api?.getPanel(DOCK_PANELS.content.id)),
    assetViewerVisible: Boolean(api?.getPanel(DOCK_PANELS.assetViewer.id)),
    layersVisible: Boolean(api?.getPanel(DOCK_PANELS.layers.id)),
    askChatgptVisible: Boolean(api?.getPanel(DOCK_PANELS.askChatgpt.id)),
    textureEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.textureEditor.id)),
    materialEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.materialEditor.id)),
    prefabEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.prefabEditor.id)),
    particleEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.particleEditor.id)),
    imageEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.imageEditor.id)),
    skyboxEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.skyboxEditor.id)),
    lensflareEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.lensflareEditor.id)),
    charactersEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.charactersEditor.id)),
    animationEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.animationEditor.id)),
    videoEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.videoEditor.id)),
    viewportMaximized: Boolean(api?.getPanel(DOCK_PANELS.viewport.id)?.api.isMaximized()),
  };
}

/** Layout + presence flags for top-bar Materials / Textures / Image / Particles / Skybox. */
export function toolEditorVisibilityFromApi(api) {
  return {
    materialEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.materialEditor.id)),
    prefabEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.prefabEditor.id)),
    textureEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.textureEditor.id)),
    particleEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.particleEditor.id)),
    imageEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.imageEditor.id)),
    skyboxEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.skyboxEditor.id)),
    lensflareEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.lensflareEditor.id)),
    charactersEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.charactersEditor.id)),
    animationEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.animationEditor.id)),
    videoEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.videoEditor.id)),
  };
}

/**
 * Reopen a closed panel. `floating` opens it as a window over the editor instead of docking it
 * (used by Show Layers). Restore-from-layout calls leave it false so saved placement wins.
 */
export function reopenPanel(api, panelKey, { floating = false } = {}) {
  if (!api) return;
  if (panelKey === 'tutorials') return; // Academy is a floating overlay, not a dock panel
  const def = DOCK_PANELS[panelKey];
  if (!def) return;
  if (api.getPanel(def.id)) {
    api.getPanel(def.id).api.setActive();
    return;
  }

  const hasViewport = Boolean(api.getPanel(DOCK_PANELS.viewport.id));
  if (!hasViewport) {
    ensureViewportPanel(api);
  }

  const positionByKey = {
    outliner: {
      position: { referencePanel: DOCK_PANELS.viewport.id, direction: 'right' },
      initialWidth: 260,
    },
    details: {
      position: {
        referencePanel: api.getPanel(DOCK_PANELS.outliner.id)
          ? DOCK_PANELS.outliner.id
          : DOCK_PANELS.viewport.id,
        direction: api.getPanel(DOCK_PANELS.outliner.id) ? 'below' : 'right',
      },
      initialWidth: 260,
      initialHeight: 280,
    },
    worldSettings: {
      position: {
        referencePanel: api.getPanel(DOCK_PANELS.details.id)
          ? DOCK_PANELS.details.id
          : api.getPanel(DOCK_PANELS.outliner.id)
            ? DOCK_PANELS.outliner.id
            : DOCK_PANELS.viewport.id,
        direction: api.getPanel(DOCK_PANELS.details.id)
          ? 'within'
          : (api.getPanel(DOCK_PANELS.outliner.id) ? 'below' : 'right'),
      },
      initialWidth: 260,
      initialHeight: 280,
    },
    content: {
      position: { referencePanel: DOCK_PANELS.viewport.id, direction: 'left' },
      initialWidth: CONTENT_BROWSER_MIN_WIDTH,
      minimumWidth: CONTENT_BROWSER_MIN_WIDTH,
    },
    assetViewer: {
      position: { referencePanel: DOCK_PANELS.viewport.id, direction: 'below' },
      initialHeight: 220,
    },
    layers: {
      position: {
        referencePanel: api.getPanel(DOCK_PANELS.outliner.id)
          ? DOCK_PANELS.outliner.id
          : DOCK_PANELS.viewport.id,
        direction: api.getPanel(DOCK_PANELS.outliner.id) ? 'below' : 'right',
      },
      initialWidth: 260,
      initialHeight: 220,
    },
    askChatgpt: {
      position: {
        referencePanel: api.getPanel(DOCK_PANELS.details.id)
          ? DOCK_PANELS.details.id
          : api.getPanel(DOCK_PANELS.outliner.id)
            ? DOCK_PANELS.outliner.id
            : DOCK_PANELS.viewport.id,
        direction: api.getPanel(DOCK_PANELS.details.id) || api.getPanel(DOCK_PANELS.outliner.id)
          ? 'below'
          : 'right',
      },
      initialWidth: 280,
      initialHeight: 260,
    },
    // Asset editors are tabs beside the Viewport tab.
    textureEditor: assetEditorPlacement(),
    materialEditor: assetEditorPlacement(),
    prefabEditor: assetEditorPlacement(),
    particleEditor: assetEditorPlacement(),
    skyboxEditor: assetEditorPlacement(),
    lensflareEditor: assetEditorPlacement(),
  };

  const extras = positionByKey[panelKey] || {};
  const panel = api.addPanel({
    id: def.id,
    component: def.component,
    title: def.title,
    ...extras,
  });
  if (panelKey === 'content') ensureContentBrowserWidth(api);
  if (floating && panel) floatNewPanel(api, panel, FLOATING_OPEN_SIZE[panelKey] || {});
}

/** Default size for panels that open as floating windows. */
const FLOATING_OPEN_SIZE = {
  layers: { width: 360, height: 240 },
};

/** Move a just-added docked panel into a floating window near the top-right of the editor. */
function floatNewPanel(api, panel, {
  width = MIN_FLOAT_WIDTH,
  height = MIN_FLOAT_HEIGHT,
  position = { top: 96, right: 24 },
} = {}) {
  if (!api?.addFloatingGroup) return;
  // Anchored to a corner of the dock (top-right unless told otherwise), so it does not depend on pixel offsets.
  api.addFloatingGroup(panel, {
    position,
    width: Math.max(MIN_FLOAT_WIDTH, width),
    height: Math.max(MIN_FLOAT_HEIGHT, height),
    inDragMode: false,
  });
}

/** Minimum pointer travel before a tab drag becomes a tear-off (float) gesture. */
export const TAB_TEAR_OFF_MIN_DIST_PX = 40;
export const TAB_TEAR_OFF_MIN_DIST_SQ = TAB_TEAR_OFF_MIN_DIST_PX * TAB_TEAR_OFF_MIN_DIST_PX;

export function tabDragDistanceSq(drag, clientX, clientY) {
  if (!drag) return 0;
  const dx = (clientX ?? 0) - drag.startX;
  const dy = (clientY ?? 0) - drag.startY;
  return (dx * dx) + (dy * dy);
}

export function isTabTearOffDrag(drag, clientX, clientY) {
  return Boolean(drag)
    && !drag.settled
    && tabDragDistanceSq(drag, clientX, clientY) >= TAB_TEAR_OFF_MIN_DIST_SQ;
}

/**
 * Float an existing docked panel at a client pointer position.
 * Viewport stays grid-only. Returns true when floated.
 *
 * Always passes explicit width/height and never uses dockview `inDragMode`
 * (Shift+float defaults to 300×300 and inDragMode leaves a “minimized” window).
 */
export function floatPanelAt(api, panel, clientX, clientY, {
  skipPanelIds = [DOCK_PANELS.viewport.id],
} = {}) {
  if (!api || !panel) return false;
  if (skipPanelIds.includes(panel.id)) return false;
  const loc = panel.group?.api?.location?.type;
  if (loc === 'floating' || loc === 'popout') return false;
  if (!api.addFloatingGroup) return false;

  const host = api.element?.getBoundingClientRect?.();
  const x = clientX != null && host ? clientX - host.left - 40 : 80;
  const y = clientY != null && host ? clientY - host.top - 16 : 80;
  const width = Math.max(MIN_FLOAT_WIDTH, panel.api?.width || panel.group?.api?.width || 720);
  const height = Math.max(MIN_FLOAT_HEIGHT, panel.api?.height || panel.group?.api?.height || 480);

  api.addFloatingGroup(panel, {
    x: Math.max(0, x),
    y: Math.max(0, y),
    width,
    height,
    inDragMode: false,
  });
  return true;
}

/**
 * Tear a docked tab off into a floating window (drop handler).
 * Viewport stays grid-only. Returns true when handled.
 */
export function floatPanelFromDrop(api, event, options) {
  const data = event?.getData?.();
  if (!api || !data) return false;
  const panel = data.panelId ? api.getPanel(data.panelId) : null;
  if (!panel) return false;
  const native = event.nativeEvent;
  const ok = floatPanelAt(
    api,
    panel,
    native?.clientX,
    native?.clientY,
    options,
  );
  if (ok) event.preventDefault?.();
  return ok;
}

/**
 * If a tab drag ends without docking onto a tab strip, float it (drag off).
 * `drag` is `{ panelId, startX, startY, settled }`.
 */
export function finishTabTearOff(api, drag, clientX, clientY, options) {
  if (!api || !drag || drag.settled) return false;
  if (!isTabTearOffDrag(drag, clientX, clientY) && !drag.tearOff) return false;
  const panel = api.getPanel(drag.panelId);
  if (!panel) return false;
  return floatPanelAt(api, panel, clientX, clientY, options);
}

/**
 * Texture / Material / Image editors can dock as tabs in the Viewport's group.
 * Used when placing before float, and when a layout restore asks for a docked tab.
 */
/** Level Viewport, or workspaceMain in a non-Level tool dock. */
export const WORKSPACE_MAIN_DOCK_ID = 'workspaceMain';

function editorAnchorPanelId(api) {
  if (api?.getPanel?.(DOCK_PANELS.viewport.id)) return DOCK_PANELS.viewport.id;
  if (api?.getPanel?.(WORKSPACE_MAIN_DOCK_ID)) return WORKSPACE_MAIN_DOCK_ID;
  return null;
}

function ensureEditorAnchorPanel(api) {
  if (!api || editorAnchorPanelId(api)) return;
  ensureViewportPanel(api);
}

function assetEditorPlacement(api) {
  const referencePanel = editorAnchorPanelId(api) || DOCK_PANELS.viewport.id;
  return { position: { referencePanel, direction: 'within' } };
}

/** Opening size for Texture / Material floating tool windows (layout units). */
export const ASSET_EDITOR_MIN_SIZE = { width: 720, height: 480 };
const ASSET_EDITOR_MAX_SIZE = { width: 1400, height: 900 };
const ASSET_EDITOR_DRAG_ROOM = 96;
/** Undocked windows stay large, with the dock still visible around them. Maximize fills the host. */
export const UNDOCKED_FLOAT_FRACTION = 0.70;
const UNDOCKED_FLOAT_EDGE = 8;

/**
 * Large undocked size that still leaves the host visible around the window.
 * Maximize is the path that fills the dock.
 */
export function undockedFloatSize({
  viewport = viewportSize(),
  scale = 1,
  dock = null,
  min = ASSET_EDITOR_MIN_SIZE,
  max = ASSET_EDITOR_MAX_SIZE,
  dragRoom = ASSET_EDITOR_DRAG_ROOM,
} = {}) {
  const k = Number(scale) > 0 ? Number(scale) : 1;
  const viewW = (Number(viewport?.width) || 0) / k;
  const viewH = (Number(viewport?.height) || 0) / k;
  const hostW = dock?.width > 0 ? dock.width : viewW;
  const hostH = dock?.height > 0 ? dock.height : viewH;
  let width = Math.min(max.width, Math.max(min.width, hostW * UNDOCKED_FLOAT_FRACTION));
  let height = Math.min(max.height, Math.max(min.height, hostH * UNDOCKED_FLOAT_FRACTION));
  if (dock?.width > 0) {
    // Prefer drag room over the soft min width when the dock is narrow — a 720 px
    // float in an ~800 px host flips left/right anchoring every drag frame.
    const dockMax = dock.width - dragRoom;
    if (dockMax > 0) width = Math.min(width, dockMax);
  }
  if (dock?.height > 0) {
    const dockMax = dock.height - dragRoom;
    if (dockMax > 0) height = Math.min(height, Math.max(min.height, dockMax));
  }
  return {
    width: Math.round(width),
    height: Math.round(height),
  };
}

/**
 * Center an undocked window in the dock, then cascade later opens down and right.
 * Nudge one pixel up and left of the midpoint so Dockview keeps left/top anchoring.
 */
export function undockedFloatPosition(size, dock, cascade = 0) {
  const hostW = Number(dock?.width) || 0;
  const hostH = Number(dock?.height) || 0;
  const width = Math.max(1, Number(size?.width) || 0);
  const height = Math.max(1, Number(size?.height) || 0);
  const step = Math.max(0, Number(cascade) || 0);
  let left = hostW > 0 ? Math.round((hostW - width) / 2) + step : 24 + step;
  let top = hostH > 0 ? Math.round((hostH - height) / 2) + step : 24 + step;
  if (hostW > 0 && Math.abs((left - step) * 2 + width - hostW) <= 1) left -= 1;
  if (hostH > 0 && Math.abs((top - step) * 2 + height - hostH) <= 1) top -= 1;
  if (hostW > 0) left = Math.max(UNDOCKED_FLOAT_EDGE, Math.min(left, hostW - width - UNDOCKED_FLOAT_EDGE));
  if (hostH > 0) top = Math.max(UNDOCKED_FLOAT_EDGE, Math.min(top, hostH - height - UNDOCKED_FLOAT_EDGE));
  return { left, top };
}

function floatingGroupPanelOf(api, group) {
  const list = api?.floatingGroups;
  if (!list || typeof list[Symbol.iterator] !== 'function') return null;
  for (const entry of list) {
    if (entry?.group === group) return entry;
  }
  return null;
}

/**
 * Dockview reports a placeholder group size (often 100px) until the float is laid out.
 * Prefer the overlay's real box so a new window is not centered as if it were tiny.
 */
export function measureUndockedFloatSize(group, overlay) {
  const overlayW = Number(overlay?.offsetWidth) || 0;
  const overlayH = Number(overlay?.offsetHeight) || 0;
  const apiW = Number(group?.api?.width) || 0;
  const apiH = Number(group?.api?.height) || 0;
  return {
    width: overlayW > 0 ? overlayW : apiW,
    height: overlayH > 0 ? overlayH : apiH,
  };
}

/** Place a newly opened float in the dock and keep left/top anchoring. */
function placeUndockedFloat(api, group, dock, cascade = 0, sizeHint = null) {
  if (!group || isMaximizedFloat(group)) return;
  const overlay = floatingOverlayOfGroup(group);
  const measured = measureUndockedFloatSize(group, overlay);
  const size = {
    width: Math.max(measured.width, Number(sizeHint?.width) || 0),
    height: Math.max(measured.height, Number(sizeHint?.height) || 0),
  };
  if (!(size.width >= MIN_FLOAT_WIDTH) || !(size.height >= MIN_FLOAT_HEIGHT)) return;
  const pos = undockedFloatPosition(size, dock, cascade);
  const floating = floatingGroupPanelOf(api, group);
  if (typeof floating?.position === 'function') {
    floating.position({ left: pos.left, top: pos.top });
  }
  if (overlay) forceFloatingOverlayLeftTop(overlay, pos.left, pos.top);
}

function schedulePlaceUndockedFloat(api, group, dock, cascade = 0, sizeHint = null) {
  const apply = () => placeUndockedFloat(api, group, dockAreaSize(api) || dock, cascade, sizeHint);
  apply();
  queueMicrotask(apply);
  const raf = globalThis.requestAnimationFrame;
  if (typeof raf === 'function') raf(apply);
}

function floatingOverlayOfGroup(group) {
  const el = group?.element || group?.activePanel?.element || group?.panels?.[0]?.element;
  return el?.closest?.('.dv-resize-container') || null;
}

function isMaximizedFloat(group) {
  return Boolean(floatingOverlayOfGroup(group)?.classList?.contains('bb-float-maximized'));
}

/**
 * Size of a Texture / Material / Particle / Skybox floating window from the browser viewport.
 * Same UI-scale / dock-drag-room rules as the Image Editor.
 * Width is also clamped to the dock: a float almost as wide as the host flips between
 * left/right anchoring on every drag frame (dockview) and feels glitchy / stuck.
 */
export function assetEditorFloatSize(viewport = viewportSize(), scale = 1, dock = null) {
  return undockedFloatSize({
    viewport,
    scale,
    dock,
    min: ASSET_EDITOR_MIN_SIZE,
    max: ASSET_EDITOR_MAX_SIZE,
    dragRoom: ASSET_EDITOR_DRAG_ROOM,
  });
}

function fitAssetEditorWindow(group, scale, dock) {
  if (group?.api?.location?.type !== 'floating') return;
  if (isMaximizedFloat(group)) return;
  const width = group.api.width || 0;
  const height = group.api.height || 0;
  const fit = assetEditorFloatSize(viewportSize(), scale, dock);
  const tooSmall = width < ASSET_EDITOR_MIN_SIZE.width || height < ASSET_EDITOR_MIN_SIZE.height;
  const tooTall = Boolean(dock) && height > fit.height;
  const tooWide = Boolean(dock) && width > fit.width;
  if (tooSmall || tooTall || tooWide) group.api.setSize?.(fit);
}

function scheduleAssetEditorFit(api, panelKey, scale, cascade = 0) {
  const raf = globalThis.requestAnimationFrame;
  const place = () => {
    const existing = api?.getPanel?.(DOCK_PANELS[panelKey]?.id);
    if (!existing) return;
    fitAssetEditorWindow(existing.group, scale, dockAreaSize(api));
    schedulePlaceUndockedFloat(
      api,
      existing.group,
      dockAreaSize(api),
      cascade * ASSET_EDITOR_FLOAT_CASCADE_STEP,
      assetEditorFloatSize(viewportSize(), scale, dockAreaSize(api)),
    );
  };
  if (typeof raf !== 'function') {
    place();
    return;
  }
  raf(() => raf(place));
}

const ASSET_EDITOR_PANEL_KEYS = [
  'materialEditor', 'prefabEditor', 'textureEditor', 'particleEditor', 'skyboxEditor', 'lensflareEditor',
  'charactersEditor', 'animationEditor', 'videoEditor',
];

/** Cascade step so a newly opened tool float is not stacked under an existing one. */
export const ASSET_EDITOR_FLOAT_CASCADE_STEP = 28;

/** How many asset-editor panels are already floating (Materials / Textures / …). */
export function countFloatingAssetEditors(api, { excludePanelId = null } = {}) {
  if (!api?.getPanel) return 0;
  let n = 0;
  const keys = ASSET_EDITOR_PANEL_KEYS.includes('imageEditor')
    ? ASSET_EDITOR_PANEL_KEYS
    : [...ASSET_EDITOR_PANEL_KEYS, 'imageEditor'];
  for (const key of keys) {
    const panel = api.getPanel(DOCK_PANELS[key]?.id);
    if (!panel || panel.id === excludePanelId) continue;
    if (panel.group?.api?.location?.type === 'floating') n += 1;
  }
  return n;
}

/** Dockview float overlay element for a panel, or null. */
export function floatingPanelOverlay(panel) {
  const el = panel?.group?.element || panel?.element;
  if (!el?.closest) return null;
  return el.closest('.dv-resize-container-with-titlebar')
    || el.closest('.dv-resize-container')
    || null;
}

/** Sibling dockview float overlays under the same parent (DOM order). */
function floatingOverlaySiblings(overlay) {
  const parent = overlay?.parentElement;
  if (!parent?.children) return [];
  return [...parent.children].filter((el) => (
    typeof el.className === 'string' && el.className.includes('dv-resize-container')
  ));
}

/**
 * Mirror dockview AriaLevelTracker: z-index follows overlay order, not DOM alone.
 * appendChild without this leaves Materials visually on top after Particles opens.
 */
function syncFloatingOverlayStackOrder(parent) {
  if (!parent?.children) return;
  const siblings = floatingOverlaySiblings({ parentElement: parent });
  for (let i = 0; i < siblings.length; i += 1) {
    const el = siblings[i];
    el.setAttribute?.('aria-level', String(i));
    el.style.zIndex = `calc(var(--dv-overlay-z-index, 999) + ${i * 2})`;
  }
}

/** True when this float is already the topmost sibling overlay (z-index / stack order). */
export function isFloatingPanelFrontmost(panel) {
  const overlay = floatingPanelOverlay(panel);
  if (!overlay?.parentElement) return false;
  if (overlay.classList?.contains('bb-float-minimized')) return false;
  const siblings = floatingOverlaySiblings(overlay);
  return siblings.length > 0 && siblings[siblings.length - 1] === overlay;
}

/**
 * Raise a floating panel's overlay above siblings. Dockview stacks floats by z-index
 * (AriaLevelTracker); DOM append alone is not enough — without a z-index sync,
 * opening Particles under Materials looks like “nothing happened” until a second click.
 */
export function bringFloatingPanelToFront(panel) {
  const overlay = floatingPanelOverlay(panel);
  if (!overlay?.parentElement) return false;
  try {
    restoreFloatingOverlayFrame(null, overlay);
    overlay.parentElement.appendChild(overlay);
    syncFloatingOverlayStackOrder(overlay.parentElement);
    return true;
  } catch {
    return false;
  }
}

/**
 * Float attach is async; raise after paint so the overlay exists, then retry a few
 * frames in case dockview reassigns z-index after setActive.
 */
function scheduleBringFloatingPanelToFront(panel) {
  const raise = () => {
    bringFloatingPanelToFront(panel);
    panel?.api?.setActive?.();
  };
  const raf = globalThis.requestAnimationFrame;
  if (typeof raf !== 'function') {
    queueMicrotask(raise);
    return;
  }
  let tries = 0;
  const tick = () => {
    raise();
    tries += 1;
    if (tries < 4 && !isFloatingPanelFrontmost(panel)) raf(tick);
  };
  raf(() => raf(tick));
}

/**
 * Grow squashed Material / Texture / Particle floats after a layout restore.
 * Same problem as Image Editor: dockview persists on-screen (UI-scaled) size, so a return
 * from another workspace often left these at ~300–360 px.
 */
export function fitOpenAssetEditorWindows(api, scale = 1) {
  if (!api) return;
  const dock = dockAreaSize(api);
  for (const key of ASSET_EDITOR_PANEL_KEYS) {
    const panel = api.getPanel?.(DOCK_PANELS[key]?.id);
    if (panel) fitAssetEditorWindow(panel.group, scale, dock);
  }
}

/**
 * Open or focus Texture / Material.
 * Default (`openAlreadyTabbed` false): floating tool window (Windows-style docking).
 * With the setting on: dock tab beside the Viewport (and redock a floating one on open).
 * A docked editor is floated again when the preference is off (saved layouts often left these tabbed).
 * Layers is not opened through this path — it always floats from Show Layers.
 */
export function openFloatingEditorByKey(api, panelKey, options = {}) {
  return openFloatingAssetEditorPanel(api, panelKey, null, options);
}

function openFloatingAssetEditorPanel(api, panelKey, asset, options) {
  const panel = placeAssetEditorPanel(api, panelKey, asset, options);
  holdKeysForDockEditor(api, panel);
  return panel;
}

function placeAssetEditorPanel(api, panelKey, asset, { scale = 1, openAlreadyTabbed = false } = {}) {
  if (!api) return null;
  const def = DOCK_PANELS[panelKey];
  const title = asset?.name
    ? `${asset.name}`
    : def.title;
  const size = assetEditorFloatSize(viewportSize(), scale, dockAreaSize(api));
  // Center in the dock, then cascade later opens so each title bar stays visible.
  const cascade = countFloatingAssetEditors(api);
  const floatOpts = {
    ...size,
    position: undockedFloatPosition(size, dockAreaSize(api), cascade * ASSET_EDITOR_FLOAT_CASCADE_STEP),
  };

  const existing = api.getPanel(def.id);
  if (existing) {
    if (openAlreadyTabbed && existing.group?.api?.location?.type === 'floating') {
      api.removePanel(existing);
    } else {
      // Keep the current asset caption when focusing an already-open float (nav raise).
      if (asset?.name) existing.api?.setTitle?.(title);
      const loc = existing.group?.api?.location?.type;
      if (!openAlreadyTabbed && loc !== 'floating' && loc !== 'popout') {
        floatNewPanel(api, existing, floatOpts);
        fitAssetEditorWindow(existing.group, scale, dockAreaSize(api));
        schedulePlaceUndockedFloat(api, existing.group, dockAreaSize(api), cascade * ASSET_EDITOR_FLOAT_CASCADE_STEP, floatOpts);
        scheduleAssetEditorFit(api, panelKey, scale, cascade);
      } else {
        fitAssetEditorWindow(existing.group, scale, dockAreaSize(api));
      }
      existing.api?.setActive?.();
      bringFloatingPanelToFront(existing);
      scheduleBringFloatingPanelToFront(existing);
      scheduleFloatingChromeScan();
      return existing;
    }
  }
  ensureEditorAnchorPanel(api);
  const panel = api.addPanel({
    id: def.id,
    component: def.component,
    title,
    ...assetEditorPlacement(api),
  });
  if (openAlreadyTabbed) {
    return panel;
  }
  if (panel) {
    floatNewPanel(api, panel, floatOpts);
    fitAssetEditorWindow(panel.group, scale, dockAreaSize(api));
    // setActive triggers dockview overlay.bringToFront (z-index). Without it the
    // new float stays under Materials/Textures until a second Tools click.
    panel.api?.setActive?.();
    schedulePlaceUndockedFloat(api, panel.group, dockAreaSize(api), cascade * ASSET_EDITOR_FLOAT_CASCADE_STEP, floatOpts);
    scheduleAssetEditorFit(api, panelKey, scale, cascade);
    scheduleBringFloatingPanelToFront(panel);
  }
  scheduleFloatingChromeScan();
  return panel;
}

/** Caption chrome attaches via MutationObserver; nudge after float in case HMR soft-disposed it. */
function scheduleFloatingChromeScan() {
  queueMicrotask(() => {
    try {
      scanFloatingTitlebarChrome();
    } catch {
      /* ignore */
    }
  });
}

export function openTextureEditorPanel(api, asset = null, options = {}) {
  return openFloatingAssetEditorPanel(api, 'textureEditor', asset, options);
}

export function openMaterialEditorPanel(api, asset = null, options = {}) {
  return openFloatingAssetEditorPanel(api, 'materialEditor', asset, options);
}

export function openPrefabEditorPanel(api, asset = null, options = {}) {
  return openFloatingAssetEditorPanel(api, 'prefabEditor', asset, options);
}

export function openParticleEditorPanel(api, asset = null, options = {}) {
  return openFloatingAssetEditorPanel(api, 'particleEditor', asset, options);
}

export function openSkyboxEditorPanel(api, asset = null, options = {}) {
  return openFloatingAssetEditorPanel(api, 'skyboxEditor', asset, options);
}

export function openLensflareEditorPanel(api, asset = null, options = {}) {
  return openFloatingAssetEditorPanel(api, 'lensflareEditor', asset, options);
}

/**
 * Size of the Image Editor window, from the browser viewport. The dock's own size is not used: when the
 * window is opened from another workspace the dock is still laying out and reports a tiny width, which
 * made the window the 360 px minimum. Room is left around the window so it never fills the whole screen.
 */
export function imageEditorFloatSize(viewport = viewportSize(), scale = 1, dock = null) {
  return undockedFloatSize({
    viewport,
    scale,
    dock,
    min: IMAGE_EDITOR_MIN_SIZE,
    max: IMAGE_EDITOR_MAX_SIZE,
    dragRoom: IMAGE_EDITOR_DRAG_ROOM,
  });
}

/** Room left under a floating Image Editor so it can be dragged vertically (layout units). */
const IMAGE_EDITOR_DRAG_ROOM = 96;

/**
 * The dock's own size in layout units, or null before it has been laid out. Dockview reports
 * its unscaled layout size (the UI scale transform is not included), the same units as the window.
 */
function dockAreaSize(api) {
  const height = Number(api?.height) || 0;
  if (!(height > 0)) return null;
  return { width: Number(api?.width) || 0, height };
}

function viewportSize() {
  return { width: globalThis.innerWidth, height: globalThis.innerHeight };
}
const IMAGE_EDITOR_MIN_SIZE = { width: 720, height: 520 };
const IMAGE_EDITOR_MAX_SIZE = { width: 1400, height: 960 };

/**
 * A floating window restored from the saved layout can come back squashed (dockview saves its
 * on-screen size, which the UI scale shrinks on every save), so the Image Editor reopened from
 * another workspace was tiny.
 */
function fitImageEditorWindow(group, scale, dock) {
  if (group?.api?.location?.type !== 'floating') return;
  if (isMaximizedFloat(group)) return;
  const width = group.api.width || 0;
  const height = group.api.height || 0;
  const fit = imageEditorFloatSize(viewportSize(), scale, dock);
  const tooSmall = width < IMAGE_EDITOR_MIN_SIZE.width || height < IMAGE_EDITOR_MIN_SIZE.height;
  // Taller or wider than the large undocked size: shrink so the window is not full-size.
  const tooTall = Boolean(dock) && height > fit.height;
  const tooWide = Boolean(dock) && width > fit.width;
  if (tooSmall || tooTall || tooWide) group.api.setSize?.(fit);
}

/** Fit and center again after two frames, when the dock has been laid out. */
function scheduleImageEditorFit(api, scale, cascade = 0) {
  const place = () => {
    fitOpenImageEditorWindow(api, scale);
    const existing = api?.getPanel?.(DOCK_PANELS.imageEditor.id);
    if (existing) {
      schedulePlaceUndockedFloat(
        api,
        existing.group,
        dockAreaSize(api),
        cascade * ASSET_EDITOR_FLOAT_CASCADE_STEP,
        imageEditorFloatSize(viewportSize(), scale, dockAreaSize(api)),
      );
    }
  };
  const raf = globalThis.requestAnimationFrame;
  if (typeof raf !== 'function') {
    place();
    return;
  }
  raf(() => raf(place));
}

/** Fit an Image Editor window that is already open (e.g. restored from a saved layout) to the dock. */
export function fitOpenImageEditorWindow(api, scale = 1) {
  const existing = api?.getPanel?.(DOCK_PANELS.imageEditor.id);
  if (existing) fitImageEditorWindow(existing.group, scale, dockAreaSize(api));
}

/**
 * Open or focus the Image Editor.
 * Default (`openAlreadyTabbed` false): floating tool window like Texture / Material.
 * With the setting on: dock tab beside the Viewport (and redock a floating one on open).
 * Same preference as Texture / Material; Layers always floats and ignores it.
 */
export function openImageEditorPanel(api, options) {
  const panel = placeImageEditorPanel(api, options);
  holdKeysForDockEditor(api, panel);
  return panel;
}

function placeImageEditorPanel(api, { scale = 1, openAlreadyTabbed = false } = {}) {
  if (!api) return null;
  const def = DOCK_PANELS.imageEditor;
  const size = imageEditorFloatSize(viewportSize(), scale, dockAreaSize(api));
  const cascade = countFloatingAssetEditors(api, { excludePanelId: def.id });
  const floatOpts = {
    ...size,
    position: undockedFloatPosition(size, dockAreaSize(api), cascade * ASSET_EDITOR_FLOAT_CASCADE_STEP),
  };
  const existing = api.getPanel(def.id);
  if (existing) {
    if (openAlreadyTabbed && existing.group?.api?.location?.type === 'floating') {
      api.removePanel(existing);
    } else {
      const loc = existing.group?.api?.location?.type;
      if (!openAlreadyTabbed && loc !== 'floating' && loc !== 'popout') {
        floatNewPanel(api, existing, floatOpts);
        fitImageEditorWindow(existing.group, scale, dockAreaSize(api));
        schedulePlaceUndockedFloat(api, existing.group, dockAreaSize(api), cascade * ASSET_EDITOR_FLOAT_CASCADE_STEP, floatOpts);
        scheduleImageEditorFit(api, scale, cascade);
        scheduleFloatingChromeScan();
      } else {
        fitImageEditorWindow(existing.group, scale, dockAreaSize(api));
      }
      existing.api?.setActive?.();
      bringFloatingPanelToFront(existing);
      scheduleBringFloatingPanelToFront(existing);
      return existing;
    }
  }
  ensureEditorAnchorPanel(api);
  const panel = api.addPanel({
    id: def.id,
    component: def.component,
    title: def.title,
    ...assetEditorPlacement(api),
  });
  if (openAlreadyTabbed) {
    return panel;
  }
  // Centered in the dock once its size is known; the scheduled fit centers again after layout.
  if (panel) {
    floatNewPanel(api, panel, floatOpts);
    fitImageEditorWindow(panel.group, scale, dockAreaSize(api));
    panel.api?.setActive?.();
    schedulePlaceUndockedFloat(api, panel.group, dockAreaSize(api), cascade * ASSET_EDITOR_FLOAT_CASCADE_STEP, floatOpts);
    // The dock may not be laid out yet when a request arrives from another workspace, so fit again once it is.
    scheduleImageEditorFit(api, scale, cascade);
    scheduleBringFloatingPanelToFront(panel);
    scheduleFloatingChromeScan();
  }
  return panel;
}

export function closePanelByKey(api, panelKey, options) {
  if (!api) return true;
  const def = DOCK_PANELS[panelKey];
  if (!def || panelKey === 'viewport') return true;
  const panel = api.getPanel(def.id);
  if (panel) return closeDockPanel(api, panel, options);
  return true;
}

export function setViewportMaximized(api, maximized) {
  const panel = api?.getPanel(DOCK_PANELS.viewport.id);
  if (!panel) return;
  if (maximized) {
    if (!panel.api.isMaximized()) panel.api.maximize();
  } else if (panel.api.isMaximized()) {
    panel.api.exitMaximized();
  }
}

/** Pure helper for tests — strips volatile size fields for stable compare keys. */
export function dockLayoutFingerprint(data) {
  if (!isValidDockLayout(data)) return null;
  return {
    panelIds: Object.keys(data.panels).sort(),
    hasFloating: Array.isArray(data.floatingGroups) && data.floatingGroups.length > 0,
    orientation: data.grid.orientation,
  };
}
