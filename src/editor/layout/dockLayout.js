import { scanFloatingTitlebarChrome } from './floatingTitlebarClose.js';
import { WORKSPACE_TOOL_PANEL_IDS } from './workspaceToolDock.js';
import { syncToolEditorPresenceFromApi } from './toolEditorPresence.js';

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
  particleEditor: {
    id: 'particleEditor',
    component: 'particleEditor',
    title: 'Particle Editor',
  },
  imageEditor: {
    id: 'imageEditor',
    component: 'imageEditor',
    title: 'Image Editor',
  },
  skyboxEditor: {
    id: 'skyboxEditor',
    component: 'skyboxEditor',
    title: 'Skybox Editor',
  },
  lensflareEditor: {
    id: 'lensflareEditor',
    component: 'lensflareEditor',
    title: 'Lensflare Editor',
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
    const width = Math.max(
      MIN_FLOAT_WIDTH,
      Number(options?.width) || panel?.api?.width || item?.api?.width || 720,
    );
    const height = Math.max(
      MIN_FLOAT_HEIGHT,
      Number(options?.height) || panel?.api?.height || item?.api?.height || 480,
    );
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
    initialWidth: 220,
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
  if (snapshot.particleEditorVisible === true) reopenPanel(api, 'particleEditor');
  if (snapshot.skyboxEditorVisible === true) reopenPanel(api, 'skyboxEditor');
  if (snapshot.lensflareEditorVisible === true) reopenPanel(api, 'lensflareEditor');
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
export function closeDockPanel(api, panel) {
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
 * Close floating / popout tool editors (Particles, Materials, Textures, Image)
 * so re-clicking Characters (etc.) actually reveals the workspace again.
 * Docked tool tabs stay; activateWorkspaceMainPanel brings the main surface forward.
 */
export function closeFloatingWorkspaceToolPanels(api) {
  if (!api?.getPanel) return;
  for (const id of WORKSPACE_TOOL_PANEL_IDS) {
    const panel = api.getPanel(id);
    if (!panel) continue;
    const loc = panel.group?.api?.location?.type;
    if (loc === 'floating' || loc === 'popout') {
      closeDockPanel(api, panel);
    }
  }
}

/**
 * Close every tool editor panel (floating or docked). Used when the user
 * re-clicks the current workspace tab to leave Particles / Materials / etc.
 */
export function closeAllWorkspaceToolPanels(api) {
  if (!api?.getPanel) return;
  for (const id of WORKSPACE_TOOL_PANEL_IDS) {
    const panel = api.getPanel(id);
    if (!panel) continue;
    closeDockPanel(api, panel);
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
    particleEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.particleEditor.id)),
    imageEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.imageEditor.id)),
    skyboxEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.skyboxEditor.id)),
    lensflareEditorVisible: Boolean(api?.getPanel(DOCK_PANELS.lensflareEditor.id)),
    viewportMaximized: Boolean(api?.getPanel(DOCK_PANELS.viewport.id)?.api.isMaximized()),
  };
}

/** Layout + presence flags for top-bar Materials / Textures / Image / Particles / Skybox. */
export function toolEditorVisibilityFromApi(api) {
  return {
    materialEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.materialEditor.id)),
    textureEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.textureEditor.id)),
    particleEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.particleEditor.id)),
    imageEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.imageEditor.id)),
    skyboxEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.skyboxEditor.id)),
    lensflareEditorVisible: Boolean(api?.getPanel?.(DOCK_PANELS.lensflareEditor.id)),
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
      initialWidth: 220,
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

/**
 * Size of a Texture / Material / Particle / Skybox floating window from the browser viewport.
 * Same UI-scale / dock-drag-room rules as the Image Editor.
 * Width is also clamped to the dock: a float almost as wide as the host flips between
 * left/right anchoring on every drag frame (dockview) and feels glitchy / stuck.
 */
export function assetEditorFloatSize(viewport = viewportSize(), scale = 1, dock = null) {
  const k = Number(scale) > 0 ? Number(scale) : 1;
  const width = (Number(viewport?.width) || 0) / k;
  const height = (Number(viewport?.height) || 0) / k;
  let maxWidth = Math.min(
    ASSET_EDITOR_MAX_SIZE.width,
    Math.max(ASSET_EDITOR_MIN_SIZE.width, width - 96),
  );
  let maxHeight = Math.min(
    ASSET_EDITOR_MAX_SIZE.height,
    Math.max(ASSET_EDITOR_MIN_SIZE.height, height - 160),
  );
  if (dock?.height > 0) {
    maxHeight = Math.min(
      maxHeight,
      Math.max(ASSET_EDITOR_MIN_SIZE.height, dock.height - ASSET_EDITOR_DRAG_ROOM),
    );
  }
  if (dock?.width > 0) {
    // Prefer drag room over the soft min width when the dock is narrow — a 720 px
    // float in an ~800 px host flips left/right anchoring every drag frame.
    const dockMax = dock.width - ASSET_EDITOR_DRAG_ROOM;
    if (dockMax > 0) maxWidth = Math.min(maxWidth, dockMax);
  }
  return {
    width: Math.round(maxWidth),
    height: Math.round(maxHeight),
  };
}

function fitAssetEditorWindow(group, scale, dock) {
  if (group?.api?.location?.type !== 'floating') return;
  const width = group.api.width || 0;
  const height = group.api.height || 0;
  const fit = assetEditorFloatSize(viewportSize(), scale, dock);
  const tooSmall = width < ASSET_EDITOR_MIN_SIZE.width || height < ASSET_EDITOR_MIN_SIZE.height;
  const tooTall = Boolean(dock) && height > fit.height;
  const tooWide = Boolean(dock) && width > fit.width;
  if (tooSmall || tooTall || tooWide) group.api.setSize?.(fit);
}

function scheduleAssetEditorFit(api, panelKey, scale) {
  const raf = globalThis.requestAnimationFrame;
  if (typeof raf !== 'function') return;
  raf(() => raf(() => {
    const existing = api?.getPanel?.(DOCK_PANELS[panelKey]?.id);
    if (existing) fitAssetEditorWindow(existing.group, scale, dockAreaSize(api));
  }));
}

const ASSET_EDITOR_PANEL_KEYS = [
  'materialEditor', 'textureEditor', 'particleEditor', 'skyboxEditor', 'lensflareEditor',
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

function openFloatingAssetEditorPanel(api, panelKey, asset, { scale = 1, openAlreadyTabbed = false } = {}) {
  if (!api) return null;
  const def = DOCK_PANELS[panelKey];
  const title = asset?.name
    ? `${asset.name}`
    : def.title;
  const size = assetEditorFloatSize(viewportSize(), scale, dockAreaSize(api));
  // Keep the open corner on the near side of dockview's left/right and top/bottom
  // flip midpoints so the first drag does not immediately switch to right/bottom
  // anchoring (style left/top → auto), which feels sticky and glitchy.
  // Cascade when other tool floats are already open so the new one is not buried.
  const cascade = countFloatingAssetEditors(api) * ASSET_EDITOR_FLOAT_CASCADE_STEP;
  const floatOpts = {
    ...size,
    position: { top: 24 + cascade, left: 24 + cascade },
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
        scheduleAssetEditorFit(api, panelKey, scale);
      } else {
        fitAssetEditorWindow(existing.group, scale, dockAreaSize(api));
      }
      existing.api?.setActive?.();
      bringFloatingPanelToFront(existing);
      scheduleBringFloatingPanelToFront(existing);
      scheduleFloatingChromeScan();
      syncToolEditorPresenceFromApi(api);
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
    syncToolEditorPresenceFromApi(api);
    return panel;
  }
  if (panel) {
    floatNewPanel(api, panel, floatOpts);
    // setActive triggers dockview overlay.bringToFront (z-index). Without it the
    // new float stays under Materials/Textures until a second Tools click.
    panel.api?.setActive?.();
    scheduleAssetEditorFit(api, panelKey, scale);
    scheduleBringFloatingPanelToFront(panel);
  }
  scheduleFloatingChromeScan();
  syncToolEditorPresenceFromApi(api);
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
  // The editor shell is drawn at its UI scale, so a layout unit is `scale` screen pixels.
  const k = Number(scale) > 0 ? Number(scale) : 1;
  const width = (Number(viewport?.width) || 0) / k;
  const height = (Number(viewport?.height) || 0) / k;
  let maxWidth = Math.min(IMAGE_EDITOR_MAX_SIZE.width, Math.max(IMAGE_EDITOR_MIN_SIZE.width, width - 96));
  let maxHeight = Math.min(IMAGE_EDITOR_MAX_SIZE.height, Math.max(IMAGE_EDITOR_MIN_SIZE.height, height - 160));
  // Dockview keeps a floating window inside the dock, so a window as tall/wide as the dock
  // cannot be dragged. Leave room to move it (and avoid left/right anchor flipping).
  if (dock?.height > 0) {
    maxHeight = Math.min(maxHeight, Math.max(IMAGE_EDITOR_MIN_SIZE.height, dock.height - IMAGE_EDITOR_DRAG_ROOM));
  }
  if (dock?.width > 0) {
    const dockMax = dock.width - IMAGE_EDITOR_DRAG_ROOM;
    if (dockMax > 0) maxWidth = Math.min(maxWidth, dockMax);
  }
  return {
    width: Math.round(maxWidth),
    height: Math.round(maxHeight),
  };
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
  const width = group.api.width || 0;
  const height = group.api.height || 0;
  const fit = imageEditorFloatSize(viewportSize(), scale, dock);
  const tooSmall = width < IMAGE_EDITOR_MIN_SIZE.width || height < IMAGE_EDITOR_MIN_SIZE.height;
  // Taller than the dock: it could not be dragged vertically (see imageEditorFloatSize).
  const tooTall = Boolean(dock) && height > fit.height;
  if (tooSmall || tooTall) group.api.setSize?.(fit);
}

/** Fit again after two frames, when the dock has been laid out (no-op outside a browser). */
function scheduleImageEditorFit(api, scale) {
  const raf = globalThis.requestAnimationFrame;
  if (typeof raf !== 'function') return;
  raf(() => raf(() => fitOpenImageEditorWindow(api, scale)));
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
export function openImageEditorPanel(api, { scale = 1, openAlreadyTabbed = false } = {}) {
  if (!api) return null;
  const def = DOCK_PANELS.imageEditor;
  const size = imageEditorFloatSize(viewportSize(), scale, dockAreaSize(api));
  const cascade = countFloatingAssetEditors(api, { excludePanelId: def.id }) * ASSET_EDITOR_FLOAT_CASCADE_STEP;
  const floatOpts = { ...size, position: { top: 24 + cascade, left: 24 + cascade } };
  const existing = api.getPanel(def.id);
  if (existing) {
    if (openAlreadyTabbed && existing.group?.api?.location?.type === 'floating') {
      api.removePanel(existing);
    } else {
      const loc = existing.group?.api?.location?.type;
      if (!openAlreadyTabbed && loc !== 'floating' && loc !== 'popout') {
        floatNewPanel(api, existing, floatOpts);
        scheduleImageEditorFit(api, scale);
        scheduleFloatingChromeScan();
      } else {
        fitImageEditorWindow(existing.group, scale, dockAreaSize(api));
      }
      existing.api?.setActive?.();
      bringFloatingPanelToFront(existing);
      scheduleBringFloatingPanelToFront(existing);
      syncToolEditorPresenceFromApi(api);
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
    syncToolEditorPresenceFromApi(api);
    return panel;
  }
  // Left-anchored near the top, so the window does not depend on the dock's size when it opens.
  if (panel) {
    floatNewPanel(api, panel, floatOpts);
    panel.api?.setActive?.();
    // The dock may not be laid out yet when a request arrives from another workspace, so fit again once it is.
    scheduleImageEditorFit(api, scale);
    scheduleBringFloatingPanelToFront(panel);
    scheduleFloatingChromeScan();
  }
  syncToolEditorPresenceFromApi(api);
  return panel;
}

export function closePanelByKey(api, panelKey) {
  if (!api) return;
  const def = DOCK_PANELS[panelKey];
  if (!def || panelKey === 'viewport') return;
  const panel = api.getPanel(def.id);
  if (panel) closeDockPanel(api, panel);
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
