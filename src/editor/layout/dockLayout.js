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
    viewportMaximized: Boolean(api?.getPanel(DOCK_PANELS.viewport.id)?.api.isMaximized()),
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
function floatNewPanel(api, panel, { width = MIN_FLOAT_WIDTH, height = MIN_FLOAT_HEIGHT } = {}) {
  if (!api?.addFloatingGroup) return;
  // Anchored to the top-right corner of the dock, so it does not depend on pixel offsets.
  api.addFloatingGroup(panel, {
    position: { top: 96, right: 24 },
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
 * Texture / Material editors dock as tabs in the Viewport's group, next to the
 * Viewport tab, so one click switches between the viewport and each editor.
 */
function assetEditorPlacement() {
  return { position: { referencePanel: DOCK_PANELS.viewport.id, direction: 'within' } };
}

/**
 * Open or focus an asset editor (Texture / Material) as a tab beside the Viewport tab.
 * One already floating (older saved layout) is docked again.
 */
function openDockedAssetEditorPanel(api, panelKey, asset) {
  if (!api) return null;
  const def = DOCK_PANELS[panelKey];
  const title = asset?.name
    ? `${asset.name}`
    : def.title;
  const existing = api.getPanel(def.id);
  if (existing) {
    existing.api?.setTitle?.(title);
    if (existing.group?.api?.location?.type !== 'floating') {
      existing.api?.setActive?.();
      return existing;
    }
    api.removePanel(existing);
  }
  return api.addPanel({
    id: def.id,
    component: def.component,
    title,
    ...assetEditorPlacement(),
  });
}

export function openTextureEditorPanel(api, asset = null) {
  return openDockedAssetEditorPanel(api, 'textureEditor', asset);
}

export function openMaterialEditorPanel(api, asset = null) {
  return openDockedAssetEditorPanel(api, 'materialEditor', asset);
}

export function closePanelByKey(api, panelKey) {
  if (!api) return;
  const def = DOCK_PANELS[panelKey];
  if (!def || panelKey === 'viewport') return;
  const panel = api.getPanel(def.id);
  if (panel) api.removePanel(panel);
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
