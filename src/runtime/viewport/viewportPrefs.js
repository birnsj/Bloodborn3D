const STORAGE_KEY_V1 = 'bloodbound.editor.viewport.v1';
const STORAGE_KEY = 'bloodbound.editor.viewport.v2';

export const CAMERA_MODES = [
  'perspective',
  'isometric',
  'top',
  'bottom',
  'front',
  'back',
  'left',
  'right',
];

export const DISPLAY_MODES = [
  'lit',
  'unlit',
  'untextured',
  'wireframe',
  'solid-edges',
];

export const LAYOUT_MODES = [
  'single',
  'dual-h',
  'dual-v',
  'triple',
  'quad',
];

/** Human labels for View / pane layout menus. */
export const LAYOUT_MODE_OPTIONS = [
  { id: 'single', label: 'One Pane' },
  { id: 'dual-h', label: 'Two Panes — Side by Side' },
  { id: 'dual-v', label: 'Two Panes — Stacked' },
  { id: 'triple', label: 'Three Panes' },
  { id: 'quad', label: 'Four Panes' },
];

/** Default pane cameras for a fresh quad layout. */
export const DEFAULT_QUAD_CAMERAS = [
  'perspective',
  'top',
  'front',
  'right',
];

const DEFAULT_POSE = {
  position: [6, 5, 8],
  target: [0, 1.5, 0],
  frustumSize: 12,
};

/** Shading defaults: solid Lit (mesh) for every camera mode, including ortho/iso. */
export function defaultDisplayModeForCameraMode(_cameraMode) {
  return 'lit';
}

/** Fog preview defaults: on for perspective, off for ortho/isometric. */
export function defaultShowFogForCameraMode(cameraMode) {
  return normalizeCameraMode(cameraMode) === 'perspective';
}

/**
 * Mist particles follow World Settings (Fog & Atmosphere → Mist), not a pane chip.
 * Always on in the viewport when authored; Play shows the same.
 */
export function defaultShowMistForCameraMode(_cameraMode) {
  return true;
}

/** Post-processing preview defaults: on for perspective, off otherwise. */
export function defaultShowPostProcessingForCameraMode(cameraMode) {
  return normalizeCameraMode(cameraMode) === 'perspective';
}

/** Lensflare preview defaults: on for perspective, off for ortho/isometric. */
export function defaultShowLensflareForCameraMode(cameraMode) {
  return normalizeCameraMode(cameraMode) === 'perspective';
}

/** Construction grid defaults: on in every pane. */
export function defaultShowGridForCameraMode(_cameraMode) {
  return true;
}

/** Game View defaults: off (editor helpers visible). */
export function defaultGameViewForCameraMode(_cameraMode) {
  return false;
}

/**
 * Per-pane Show flags (Unreal-style viewport Show list). Missing keys stay on
 * so old layouts keep today's look. Game View still hides helpers even when
 * these flags are on; Selection bounds survive Game View.
 */
export const PANE_SHOW_FLAG_KEYS = [
  'showLights',
  'showPlayerStart',
  'showCharacters',
  'showParticles',
  'showEnvironmentHandles',
  'showFolders',
  'showSubtractFill',
  'showSubtractEdges',
  'showCollision',
  'showSelectionBounds',
];

/** Show helper / selection flags default on. */
export function defaultPaneShowFlag(_key) {
  return true;
}

/**
 * Resolve one per-pane Show flag. Explicit pane / paneState wins; missing is on.
 * @param {object|null|undefined} pane
 * @param {string} key
 */
export function resolvePaneShowFlag(pane, key) {
  if (typeof pane?.[key] === 'boolean') return pane[key];
  if (typeof pane?.paneState?.[key] === 'boolean') return pane.paneState[key];
  return defaultPaneShowFlag(key);
}

/** Snapshot of the Show helper flags for a pane (defaults on). */
export function paneShowFlagsFrom(pane) {
  const flags = {};
  for (const key of PANE_SHOW_FLAG_KEYS) {
    flags[key] = resolvePaneShowFlag(pane, key);
  }
  return flags;
}

function clampPaneShowFlags(src = {}) {
  const flags = {};
  for (const key of PANE_SHOW_FLAG_KEYS) {
    flags[key] = typeof src[key] === 'boolean' ? src[key] : defaultPaneShowFlag(key);
  }
  return flags;
}

/**
 * Resolve whether a pane should show fog this frame.
 * Explicit pane.showFog wins; otherwise camera-mode default (ortho off).
 */
export function resolvePaneShowFog(pane) {
  if (typeof pane?.showFog === 'boolean') return pane.showFog;
  if (typeof pane?.paneState?.showFog === 'boolean') return pane.paneState.showFog;
  const mode = pane?.cameraMode || pane?.paneState?.cameraMode;
  return defaultShowFogForCameraMode(mode);
}

/**
 * Mist is always previewed when World Settings has Mist on.
 * Legacy pane.showMist prefs are ignored (chip removed).
 */
export function resolvePaneShowMist(_pane) {
  return true;
}

/**
 * Resolve whether a pane should run the post-processing preview.
 * Explicit pane.showPostProcessing wins; otherwise camera-mode default.
 */
export function resolvePaneShowPostProcessing(pane) {
  if (typeof pane?.showPostProcessing === 'boolean') return pane.showPostProcessing;
  if (typeof pane?.paneState?.showPostProcessing === 'boolean') {
    return pane.paneState.showPostProcessing;
  }
  const mode = pane?.cameraMode || pane?.paneState?.cameraMode;
  return defaultShowPostProcessingForCameraMode(mode);
}

/**
 * Resolve whether a pane should show light lensflares this frame.
 * Explicit pane.showLensflare wins; otherwise camera-mode default (ortho off).
 */
export function resolvePaneShowLensflare(pane) {
  if (typeof pane?.showLensflare === 'boolean') return pane.showLensflare;
  if (typeof pane?.paneState?.showLensflare === 'boolean') return pane.paneState.showLensflare;
  const mode = pane?.cameraMode || pane?.paneState?.cameraMode;
  return defaultShowLensflareForCameraMode(mode);
}

/**
 * Resolve whether a pane should show the construction grid this frame.
 * Explicit pane.showGrid wins; otherwise on.
 */
export function resolvePaneShowGrid(pane) {
  if (typeof pane?.showGrid === 'boolean') return pane.showGrid;
  if (typeof pane?.paneState?.showGrid === 'boolean') return pane.paneState.showGrid;
  const mode = pane?.cameraMode || pane?.paneState?.cameraMode;
  return defaultShowGridForCameraMode(mode);
}

/**
 * Resolve whether a pane is in Game View (hide editor helpers for that display).
 * Explicit pane.gameView wins; otherwise off.
 */
export function resolvePaneGameView(pane) {
  if (typeof pane?.gameView === 'boolean') return pane.gameView;
  if (typeof pane?.paneState?.gameView === 'boolean') return pane.paneState.gameView;
  const mode = pane?.cameraMode || pane?.paneState?.cameraMode;
  return defaultGameViewForCameraMode(mode);
}

/**
 * Canonical home eye/target for a camera mode (plain data — no THREE).
 * Matches `resetPaneCameraView` in viewportCameras.js.
 */
export function homePoseForCameraMode(cameraMode) {
  const mode = normalizeCameraMode(cameraMode);
  if (mode === 'perspective') {
    return {
      position: [...DEFAULT_POSE.position],
      target: [...DEFAULT_POSE.target],
      frustumSize: DEFAULT_POSE.frustumSize,
    };
  }
  const dirs = {
    isometric: [1, 1, 1],
    top: [0, 1, 0],
    bottom: [0, -1, 0],
    front: [0, 0, 1],
    back: [0, 0, -1],
    left: [-1, 0, 0],
    right: [1, 0, 0],
  };
  const dir = dirs[mode] || dirs.isometric;
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const target = (mode === 'isometric' || mode === 'top' || mode === 'bottom')
    ? [0, 0, 0]
    : [0, 1.5, 0];
  const dist = 20;
  return {
    position: [
      target[0] + (dir[0] / len) * dist,
      target[1] + (dir[1] / len) * dist,
      target[2] + (dir[2] / len) * dist,
    ],
    target,
    frustumSize: DEFAULT_POSE.frustumSize,
  };
}

/** True when a pane still has the factory ¾ perspective eye (common broken ortho default). */
export function isFactoryPerspectiveHomePose(pane) {
  const p = pane?.position;
  const t = pane?.target;
  if (!Array.isArray(p) || !Array.isArray(t) || p.length < 3 || t.length < 3) return false;
  return p[0] === 6 && p[1] === 5 && p[2] === 8
    && t[0] === 0 && t[1] === 1.5 && t[2] === 0;
}

function defaultPane(id, cameraMode) {
  const mode = normalizeCameraMode(cameraMode);
  const home = homePoseForCameraMode(mode);
  return {
    id,
    cameraMode: mode,
    displayMode: defaultDisplayModeForCameraMode(mode),
    showFog: defaultShowFogForCameraMode(mode),
    showMist: defaultShowMistForCameraMode(mode),
    showPostProcessing: defaultShowPostProcessingForCameraMode(mode),
    showLensflare: defaultShowLensflareForCameraMode(mode),
    showGrid: defaultShowGridForCameraMode(mode),
    gameView: defaultGameViewForCameraMode(mode),
    ...clampPaneShowFlags(),
    position: [...home.position],
    target: [...home.target],
    frustumSize: home.frustumSize,
  };
}

export const DEFAULT_VIEWPORT_PREFS = {
  /** Single perspective by default — multi-pane is opt-in via the layout toolbar. */
  layoutMode: 'single',
  /** Vertical divider (left | right) 0–1 */
  splitX: 0.5,
  /** Horizontal divider 0–1: full width in dual-v, left column in quad */
  splitY: 0.5,
  /** Right-column horizontal divider (quad / triple) — independent of splitY */
  splitY2: 0.5,
  activePaneId: 'pane-0',
  maximizedPaneId: null,
  /** Snapshot taken when maximizing so restore is exact */
  maximizeRestore: null,
  /** Editor-only: preview map post-processing in perspective lit panes. */
  postProcessingPreview: true,
  panes: [
    defaultPane('pane-0', 'perspective'),
    defaultPane('pane-1', 'top'),
    defaultPane('pane-2', 'front'),
    defaultPane('pane-3', 'right'),
  ],
};

function clamp01(n, fallback) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(0.85, Math.max(0.15, v));
}

function clampFrustum(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return DEFAULT_POSE.frustumSize;
  return Math.min(500, Math.max(0.5, v));
}

function clampVec3(arr, fallback) {
  if (!Array.isArray(arr) || arr.length < 3) return [...fallback];
  const out = [];
  for (let i = 0; i < 3; i += 1) {
    const n = Number(arr[i]);
    out.push(Number.isFinite(n) ? n : fallback[i]);
  }
  return out;
}

export function normalizeCameraMode(mode) {
  return CAMERA_MODES.includes(mode) ? mode : 'perspective';
}

export function normalizeDisplayMode(mode) {
  // Older pane prefs stored the clay view as "textured".
  if (mode === 'textured') return 'untextured';
  return DISPLAY_MODES.includes(mode) ? mode : 'lit';
}

export function normalizeLayoutMode(mode) {
  return LAYOUT_MODES.includes(mode) ? mode : 'single';
}

export function paneCountForLayout(layoutMode) {
  switch (normalizeLayoutMode(layoutMode)) {
    case 'single':
      return 1;
    case 'dual-h':
    case 'dual-v':
      return 2;
    case 'triple':
      return 3;
    case 'quad':
    default:
      return 4;
  }
}

export function clampViewportPrefs(partial = {}) {
  const base = { ...DEFAULT_VIEWPORT_PREFS, ...partial };
  const layoutMode = normalizeLayoutMode(base.layoutMode);
  const count = paneCountForLayout(layoutMode);

  const srcPanes = Array.isArray(base.panes) ? base.panes : [];
  const panes = [];
  for (let i = 0; i < 4; i += 1) {
    const src = srcPanes[i] || {};
    const fallbackCam = DEFAULT_QUAD_CAMERAS[i] || 'perspective';
    const cameraMode = normalizeCameraMode(src.cameraMode || fallbackCam);
    const home = homePoseForCameraMode(cameraMode);
    const hasPose = Array.isArray(src.position) && src.position.length >= 3;
    // Heal ortho/iso panes that still carry the factory perspective ¾ eye.
    const healPose = hasPose
      && cameraMode !== 'perspective'
      && isFactoryPerspectiveHomePose(src);
    panes.push({
      id: typeof src.id === 'string' && src.id ? src.id : `pane-${i}`,
      cameraMode,
      displayMode: src.displayMode
        ? normalizeDisplayMode(src.displayMode)
        : defaultDisplayModeForCameraMode(cameraMode),
      showFog: typeof src.showFog === 'boolean'
        ? src.showFog
        : defaultShowFogForCameraMode(cameraMode),
      showMist: typeof src.showMist === 'boolean'
        ? src.showMist
        : defaultShowMistForCameraMode(cameraMode),
      showPostProcessing: typeof src.showPostProcessing === 'boolean'
        ? src.showPostProcessing
        : defaultShowPostProcessingForCameraMode(cameraMode),
      showLensflare: typeof src.showLensflare === 'boolean'
        ? src.showLensflare
        : defaultShowLensflareForCameraMode(cameraMode),
      showGrid: typeof src.showGrid === 'boolean'
        ? src.showGrid
        : defaultShowGridForCameraMode(cameraMode),
      gameView: typeof src.gameView === 'boolean'
        ? src.gameView
        : defaultGameViewForCameraMode(cameraMode),
      ...clampPaneShowFlags(src),
      position: healPose || !hasPose
        ? [...home.position]
        : clampVec3(src.position, home.position),
      target: healPose || !Array.isArray(src.target) || src.target.length < 3
        ? [...home.target]
        : clampVec3(src.target, home.target),
      frustumSize: clampFrustum(src.frustumSize ?? home.frustumSize),
    });
  }

  let activePaneId = typeof base.activePaneId === 'string' ? base.activePaneId : 'pane-0';
  if (!panes.slice(0, count).some((p) => p.id === activePaneId)) {
    activePaneId = panes[0].id;
  }

  let maximizedPaneId = base.maximizedPaneId;
  if (maximizedPaneId != null) {
    if (typeof maximizedPaneId !== 'string' || !panes.some((p) => p.id === maximizedPaneId)) {
      maximizedPaneId = null;
    }
  }

  let maximizeRestore = null;
  if (base.maximizeRestore && typeof base.maximizeRestore === 'object') {
    maximizeRestore = {
      layoutMode: normalizeLayoutMode(base.maximizeRestore.layoutMode),
      splitX: clamp01(base.maximizeRestore.splitX, 0.5),
      splitY: clamp01(base.maximizeRestore.splitY, 0.5),
      splitY2: clamp01(base.maximizeRestore.splitY2, 0.5),
    };
  }

  return {
    layoutMode,
    splitX: clamp01(base.splitX, 0.5),
    splitY: clamp01(base.splitY, 0.5),
    splitY2: clamp01(base.splitY2, 0.5),
    activePaneId,
    maximizedPaneId,
    maximizeRestore: maximizedPaneId ? maximizeRestore : null,
    postProcessingPreview: base.postProcessingPreview !== false,
    panes,
  };
}

/**
 * `storageKey` lets a nested viewport (see editor/viewport/viewportScope.js) keep its own prefs.
 * Omitted, it reads and writes the Level editor's key, and only that key has the v1 migration.
 */
export function loadViewportPrefs(storageKey = null) {
  try {
    const rawV2 = localStorage.getItem(storageKey || STORAGE_KEY);
    if (rawV2) return clampViewportPrefs(JSON.parse(rawV2));
    if (storageKey) return clampViewportPrefs();

    // v1 → v2: keep camera poses, but force single-view (multi-pane is opt-in).
    const rawV1 = localStorage.getItem(STORAGE_KEY_V1);
    if (rawV1) {
      const old = JSON.parse(rawV1);
      const migrated = clampViewportPrefs({
        ...old,
        layoutMode: 'single',
        maximizedPaneId: null,
        maximizeRestore: null,
        activePaneId: 'pane-0',
      });
      saveViewportPrefs(migrated);
      return migrated;
    }

    return clampViewportPrefs();
  } catch {
    return clampViewportPrefs();
  }
}

export function saveViewportPrefs(prefs, storageKey = null) {
  try {
    const clamped = clampViewportPrefs(prefs);
    localStorage.setItem(storageKey || STORAGE_KEY, JSON.stringify(clamped));
    return clamped;
  } catch {
    return clampViewportPrefs(prefs);
  }
}

/**
 * Layout-catalog slice of viewport prefs (mode / splits / camera+display per pane).
 * Excludes freelook poses — those stay in personal viewport prefs.
 */
export function viewportViewFromPrefs(prefs) {
  const p = clampViewportPrefs(prefs || {});
  return {
    layoutMode: p.layoutMode,
    splitX: p.splitX,
    splitY: p.splitY,
    splitY2: p.splitY2,
    activePaneId: p.activePaneId,
    panes: p.panes.map((pane) => ({
      id: pane.id,
      cameraMode: pane.cameraMode,
      displayMode: pane.displayMode,
      showFog: pane.showFog,
      showMist: pane.showMist,
      showPostProcessing: pane.showPostProcessing,
      showLensflare: pane.showLensflare,
      showGrid: pane.showGrid,
      gameView: pane.gameView,
      ...paneShowFlagsFrom(pane),
    })),
  };
}

export function normalizeViewportView(raw) {
  return viewportViewFromPrefs(raw || DEFAULT_VIEWPORT_PREFS);
}

/** Merge a layout viewportView into full prefs, keeping camera poses. */
export function mergeViewportViewIntoPrefs(prefs, view) {
  const current = clampViewportPrefs(prefs || {});
  const normalized = normalizeViewportView(view);
  const panes = current.panes.map((pane, i) => {
    const fromView = normalized.panes[i] || {};
    const cameraMode = fromView.cameraMode || pane.cameraMode;
    return {
      ...pane,
      id: fromView.id || pane.id,
      cameraMode,
      displayMode: fromView.displayMode || pane.displayMode,
      showFog: typeof fromView.showFog === 'boolean'
        ? fromView.showFog
        : pane.showFog,
      showMist: typeof fromView.showMist === 'boolean'
        ? fromView.showMist
        : pane.showMist,
      showPostProcessing: typeof fromView.showPostProcessing === 'boolean'
        ? fromView.showPostProcessing
        : pane.showPostProcessing,
      showLensflare: typeof fromView.showLensflare === 'boolean'
        ? fromView.showLensflare
        : pane.showLensflare,
      showGrid: typeof fromView.showGrid === 'boolean'
        ? fromView.showGrid
        : pane.showGrid,
      gameView: typeof fromView.gameView === 'boolean'
        ? fromView.gameView
        : pane.gameView,
      ...clampPaneShowFlags({ ...pane, ...fromView }),
    };
  });
  return clampViewportPrefs({
    ...current,
    layoutMode: normalized.layoutMode,
    splitX: normalized.splitX,
    splitY: normalized.splitY,
    splitY2: normalized.splitY2,
    activePaneId: normalized.activePaneId,
    maximizedPaneId: null,
    maximizeRestore: null,
    panes,
  });
}

export const DEFAULT_VIEWPORT_VIEW = viewportViewFromPrefs(DEFAULT_VIEWPORT_PREFS);

/**
 * Compute CSS pixel rects for each visible pane inside a shell of size (width, height).
 * Rects use top-left origin (DOM style). Returns [{ paneId, x, y, width, height }].
 */
export function computePaneRects(prefs, width, height) {
  const p = clampViewportPrefs(prefs);
  const w = Math.max(1, width);
  const h = Math.max(1, height);

  if (p.maximizedPaneId) {
    const pane = p.panes.find((x) => x.id === p.maximizedPaneId) || p.panes[0];
    return [{ paneId: pane.id, x: 0, y: 0, width: w, height: h }];
  }

  const sx = Math.round(w * p.splitX);
  const sy = Math.round(h * p.splitY);
  const sy2 = Math.round(h * p.splitY2);

  switch (p.layoutMode) {
    case 'single':
      return [{ paneId: p.panes[0].id, x: 0, y: 0, width: w, height: h }];
    case 'dual-h':
      return [
        { paneId: p.panes[0].id, x: 0, y: 0, width: sx, height: h },
        { paneId: p.panes[1].id, x: sx, y: 0, width: w - sx, height: h },
      ];
    case 'dual-v':
      return [
        { paneId: p.panes[0].id, x: 0, y: 0, width: w, height: sy },
        { paneId: p.panes[1].id, x: 0, y: sy, width: w, height: h - sy },
      ];
    case 'triple':
      return [
        { paneId: p.panes[0].id, x: 0, y: 0, width: sx, height: h },
        { paneId: p.panes[1].id, x: sx, y: 0, width: w - sx, height: sy2 },
        { paneId: p.panes[2].id, x: sx, y: sy2, width: w - sx, height: h - sy2 },
      ];
    case 'quad':
    default:
      // splitX = vertical divider; splitY = left-column horizontal;
      // splitY2 = right-column horizontal — columns resize independently.
      return [
        { paneId: p.panes[0].id, x: 0, y: 0, width: sx, height: sy },
        { paneId: p.panes[1].id, x: sx, y: 0, width: w - sx, height: sy2 },
        { paneId: p.panes[2].id, x: 0, y: sy, width: sx, height: h - sy },
        { paneId: p.panes[3].id, x: sx, y: sy2, width: w - sx, height: h - sy2 },
      ];
  }
}

/** Hit-test which pane contains a point in shell-local CSS pixels. */
export function paneIdAtPoint(prefs, width, height, localX, localY) {
  const rects = computePaneRects(prefs, width, height);
  for (const r of rects) {
    if (
      localX >= r.x
      && localX < r.x + r.width
      && localY >= r.y
      && localY < r.y + r.height
    ) {
      return r.paneId;
    }
  }
  return rects[0]?.paneId || null;
}

/**
 * Convert shell-local CSS pointer coords to NDC relative to a pane rect.
 * @returns {{ x: number, y: number } | null}
 */
export function pointerToPaneNdc(rect, localX, localY) {
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  const u = (localX - rect.x) / rect.width;
  const v = (localY - rect.y) / rect.height;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return {
    x: u * 2 - 1,
    y: -(v * 2 - 1),
  };
}

/** Ortho view plane axes (world) for axis-constrained editing. */
export function orthoPlaneAxes(cameraMode) {
  switch (normalizeCameraMode(cameraMode)) {
    case 'top':
    case 'bottom':
      return ['x', 'z'];
    case 'front':
    case 'back':
      return ['x', 'y'];
    case 'left':
    case 'right':
      return ['z', 'y'];
    default:
      return ['x', 'y', 'z'];
  }
}

export function isOrthographicMode(cameraMode) {
  const mode = normalizeCameraMode(cameraMode);
  return mode !== 'perspective';
}

/** Show → Flare is usable only in perspective (runtime hides flares in ortho/iso). */
export function paneFlareChipAvailable(cameraMode) {
  return normalizeCameraMode(cameraMode) === 'perspective';
}

/**
 * Show → Post Processing is usable only in perspective Lit (matches `_shouldUsePostProcessing` camera/display gates).
 * Map PP enable / Editor Preview still apply at draw time.
 */
export function panePostProcessingChipAvailable(cameraMode, displayMode) {
  return normalizeCameraMode(cameraMode) === 'perspective'
    && normalizeDisplayMode(displayMode) === 'lit';
}
