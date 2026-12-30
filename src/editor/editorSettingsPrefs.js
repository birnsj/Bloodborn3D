import {
  DEFAULT_GRID_EDITOR_UNITS,
  GRID_EXTENT_EDITOR_UNITS,
  GRID_INCREMENTS,
  normalizeGridExtentEditorUnits,
} from '../core/units.js';
import { normalizeDisplayMode } from './viewport/viewportPrefs.js';
import { clampGameViewHide, DEFAULT_GAME_VIEW_HIDE } from '../runtime/viewport/gameViewHide.js';
import {
  DEFAULT_MEASURE_DISPLAY_UNIT,
  normalizeMeasureDisplayUnit,
} from './viewport/measureTool.js';
import {
  clampPlayWindowSize,
  normalizePlayWindowPresetId,
  PLAY_WINDOW_FULL_ID,
} from './play/playWindowPresets.js';
import {
  DEFAULT_CHARACTER_HEIGHT_METERS,
  clampCharacterHeightMeters,
  eyeHeightFromStatureMeters,
} from '../core/characterHeightPresets.js';

export { characterHeightOverridesFromSettings } from '../core/characterHeightPresets.js';

const STORAGE_KEY = 'bloodbound.editor.settings.v1';
const USER_DEFAULTS_KEY = 'bloodbound.editor.settings.defaults.v1';
/** Bump to force one-shot migrations on existing installs. */
export const EDITOR_SETTINGS_SCHEMA = 10;

/** Allowed rotation snap steps (degrees) when grid snap is on. */
export const ROTATION_SNAP_INCREMENTS = [1, 5, 15, 30, 45, 90];
/** Allowed scale snap steps when grid snap is on. */
export const SCALE_SNAP_INCREMENTS = [0.05, 0.1, 0.25, 0.5, 1];

/** Factory defaults — snappy cameras (no orbit float). */
export const DEFAULT_EDITOR_SETTINGS = {
  settingsSchema: EDITOR_SETTINGS_SCHEMA,
  /** 0 = snappy (no inertia); 100 = very floaty coast after orbit / pan. */
  cameraOrbitFloatiness: 0,
  /** OrbitControls.rotateSpeed multiplier. */
  cameraOrbitSpeed: 1,
  /** OrbitControls.zoomSpeed multiplier. */
  cameraOrbitZoomSpeed: 1,
  /** Shift+middle-mouse pan (OrbitControls.panSpeed). Default is fast. */
  cameraOrbitPanSpeed: 2,
  /** Multiplier on free-fly mouse look sensitivity. */
  cameraFlyLookSensitivity: 1.5,
  /** Display unit for the middle-mouse measuring tape. */
  measureDisplayUnit: DEFAULT_MEASURE_DISPLAY_UNIT,
  /** Free-fly move speed in editor units/sec (legacy default 450). */
  cameraFlySpeed: 450,
  /** Shift boost multiplier while free-flying. */
  cameraFlyBoost: 2.75,
  /** Invert vertical look for orbit, freelook, and play. */
  cameraInvertY: false,

  /** Play-mode mouse look multiplier (base 0.002). */
  playLookSensitivity: 1,

  /**
   * Play-in-Editor window preset id (`full`, `16x9_720`, `custom`, …).
   * Letterboxes the Play canvas inside the viewport shell.
   */
  playWindowPresetId: PLAY_WINDOW_FULL_ID,
  /** Custom Play window size when playWindowPresetId is `custom`. */
  playWindowCustomWidth: 1280,
  playWindowCustomHeight: 720,

  /** Construction grid size in editor units (toolbar + View menu). */
  gridSize: DEFAULT_GRID_EDITOR_UNITS,
  /**
   * Construction grid visual extent in editor units (how far the grid draws).
   * Presets: 2400 / 4800 / 9600 / 19200 (24–192 m).
   */
  gridExtentEditorUnits: GRID_EXTENT_EDITOR_UNITS,
  /** Draw the construction grid in the Level viewport and the Skybox preview. */
  showGrid: true,
  /** When true, placement/gizmo moves/rotates/scales snap. */
  gridSnap: true,
  /** Gizmo rotate snap step in degrees (when grid snap is on). Alt = free. */
  rotationSnapDegrees: 5,
  /** Gizmo scale snap step (when grid snap is on). Alt = free. */
  scaleSnapIncrement: 0.1,
  /** Default / applied viewport shading mode (lit, wireframe, …). */
  defaultDisplayMode: 'lit',

  /** Viewport / editor scene colors (CSS #rrggbb). */
  viewportBackground: '#0e1218',
  viewportGridMajor: '#4a5568',
  viewportGridMinor: '#2a3038',
  viewportSelection: '#ffcc33',
  viewportSubtract: '#c23b4a',
  /** Opacity (0–1) of the selection-colored tint on selected faces and objects. */
  selectionOpacity: 0.5,
  /** Yellow box drawn around each selected object (the object tint is separate). */
  showSelectionBounds: true,

  /** Edit-mode subtract fill volume. */
  showSubtractVolumes: true,
  /** Edit-mode subtract cutter edge lines (the red wireframe). */
  showSubtractEdges: true,
  /** Translucent fill opacity when subtract volumes are shown (0–1). */
  subtractVolumeOpacity: 0.14,
  /** Edit-mode light gizmos/helpers (actual lights still illuminate). */
  showLightHelpers: true,
  /** On-screen size (px) of the 2D light icons in the viewport. */
  lightIconSize: 28,
  /** Which helpers Game View (G) hides. Defaults hide every listed helper. */
  gameViewHide: { ...DEFAULT_GAME_VIEW_HIDE },

  /**
   * When false (default), Texture / Material / Image Editor open as floating windows.
   * When true, they open as Viewport dock tabs (and redock on the next open).
   * Layers always floats and ignores this. Settings label: "Open floating windows already tabbed".
   */
  openAlreadyTabbed: false,

  /**
   * When true (default), non-quiet `notify(...)` messages open a Notice dialog
   * (status bar still updates). When false, notices stay status-bar only unless
   * the call passes `{ dialog: true }`. Confirm / spend / prompt dialogs are unchanged.
   */
  showNoticeDialogs: true,

  /**
   * When true (default), the Level Editor Content Browser panel shows Project Art under
   * the folder tree so images can be previewed and sent to generation without leaving Level.
   */
  showLevelProjectArt: true,

  /** Meshy / Tripo Character Age **eye** heights (meters). Marks + scale-to-eyes. */
  characterHeightAdultMeters: DEFAULT_CHARACTER_HEIGHT_METERS.adult,
  characterHeightTeenagerMeters: DEFAULT_CHARACTER_HEIGHT_METERS.teenager,
  characterHeightChildMeters: DEFAULT_CHARACTER_HEIGHT_METERS.child,
};

/** Allowed light icon sizes in px (toolbar slider range). */
export const LIGHT_ICON_SIZE_RANGE = { min: 12, max: 64 };
const SPEED_01_3 = { min: 0.25, max: 4 };
const FLY_SPEED = { min: 100, max: 1200 };
const FLY_BOOST = { min: 1, max: 5 };

export function normalizeHexColor(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const v = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return `#${v.slice(1).toLowerCase()}`;
  if (/^#[0-9a-fA-F]{3}$/.test(v)) {
    const r = v[1];
    const g = v[2];
    const b = v[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

/** Parse #rrggbb to a Three.js-compatible integer. */
export function hexToColorInt(hex, fallback = 0xffffff) {
  const n = normalizeHexColor(hex, null);
  if (!n) return fallback;
  const parsed = Number.parseInt(n.slice(1), 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clampMul(value, fallback, { min, max }) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

export function clampEditorSettings(partial = {}) {
  const next = { ...DEFAULT_EDITOR_SETTINGS, ...partial };

  const schema = Number(next.settingsSchema);
  next.settingsSchema = Number.isFinite(schema)
    ? Math.max(1, Math.floor(schema))
    : EDITOR_SETTINGS_SCHEMA;

  const floatiness = Number(next.cameraOrbitFloatiness);
  next.cameraOrbitFloatiness = Number.isFinite(floatiness)
    ? Math.min(100, Math.max(0, Math.round(floatiness)))
    : DEFAULT_EDITOR_SETTINGS.cameraOrbitFloatiness;

  next.cameraOrbitSpeed = clampMul(
    next.cameraOrbitSpeed,
    DEFAULT_EDITOR_SETTINGS.cameraOrbitSpeed,
    SPEED_01_3,
  );
  next.cameraOrbitZoomSpeed = clampMul(
    next.cameraOrbitZoomSpeed,
    DEFAULT_EDITOR_SETTINGS.cameraOrbitZoomSpeed,
    SPEED_01_3,
  );
  next.cameraOrbitPanSpeed = clampMul(
    next.cameraOrbitPanSpeed,
    DEFAULT_EDITOR_SETTINGS.cameraOrbitPanSpeed,
    SPEED_01_3,
  );
  next.cameraFlyLookSensitivity = clampMul(
    next.cameraFlyLookSensitivity,
    DEFAULT_EDITOR_SETTINGS.cameraFlyLookSensitivity,
    SPEED_01_3,
  );
  next.playLookSensitivity = clampMul(
    next.playLookSensitivity,
    DEFAULT_EDITOR_SETTINGS.playLookSensitivity,
    SPEED_01_3,
  );

  next.playWindowPresetId = normalizePlayWindowPresetId(next.playWindowPresetId);
  const customSize = clampPlayWindowSize(
    next.playWindowCustomWidth,
    next.playWindowCustomHeight,
  );
  next.playWindowCustomWidth = customSize.width;
  next.playWindowCustomHeight = customSize.height;

  const flySpeed = Number(next.cameraFlySpeed);
  next.cameraFlySpeed = Number.isFinite(flySpeed)
    ? Math.min(FLY_SPEED.max, Math.max(FLY_SPEED.min, Math.round(flySpeed)))
    : DEFAULT_EDITOR_SETTINGS.cameraFlySpeed;

  next.cameraFlyBoost = clampMul(
    next.cameraFlyBoost,
    DEFAULT_EDITOR_SETTINGS.cameraFlyBoost,
    FLY_BOOST,
  );

  next.cameraInvertY = Boolean(next.cameraInvertY);
  next.measureDisplayUnit = normalizeMeasureDisplayUnit(next.measureDisplayUnit);

  const grid = Number(next.gridSize);
  next.gridSize = GRID_INCREMENTS.includes(grid)
    ? grid
    : DEFAULT_EDITOR_SETTINGS.gridSize;
  next.gridExtentEditorUnits = normalizeGridExtentEditorUnits(
    next.gridExtentEditorUnits ?? DEFAULT_EDITOR_SETTINGS.gridExtentEditorUnits,
  );
  next.gridSnap = next.gridSnap !== false;
  next.showGrid = next.showGrid !== false;

  const rotSnap = Number(next.rotationSnapDegrees);
  next.rotationSnapDegrees = ROTATION_SNAP_INCREMENTS.includes(rotSnap)
    ? rotSnap
    : DEFAULT_EDITOR_SETTINGS.rotationSnapDegrees;

  const scaleSnap = Number(next.scaleSnapIncrement);
  next.scaleSnapIncrement = SCALE_SNAP_INCREMENTS.includes(scaleSnap)
    ? scaleSnap
    : DEFAULT_EDITOR_SETTINGS.scaleSnapIncrement;

  next.defaultDisplayMode = normalizeDisplayMode(next.defaultDisplayMode);

  next.viewportBackground = normalizeHexColor(
    next.viewportBackground,
    DEFAULT_EDITOR_SETTINGS.viewportBackground,
  );
  next.viewportGridMajor = normalizeHexColor(
    next.viewportGridMajor,
    DEFAULT_EDITOR_SETTINGS.viewportGridMajor,
  );
  next.viewportGridMinor = normalizeHexColor(
    next.viewportGridMinor,
    DEFAULT_EDITOR_SETTINGS.viewportGridMinor,
  );
  next.viewportSelection = normalizeHexColor(
    next.viewportSelection,
    DEFAULT_EDITOR_SETTINGS.viewportSelection,
  );
  next.viewportSubtract = normalizeHexColor(
    next.viewportSubtract,
    DEFAULT_EDITOR_SETTINGS.viewportSubtract,
  );

  const selectionOpacity = Number(next.selectionOpacity);
  next.selectionOpacity = Number.isFinite(selectionOpacity)
    ? Math.min(1, Math.max(0, Math.round(selectionOpacity * 100) / 100))
    : DEFAULT_EDITOR_SETTINGS.selectionOpacity;

  next.showSubtractVolumes = next.showSubtractVolumes !== false;
  next.showSubtractEdges = next.showSubtractEdges !== false;
  const subtractOpacity = Number(next.subtractVolumeOpacity);
  next.subtractVolumeOpacity = Number.isFinite(subtractOpacity)
    ? Math.min(1, Math.max(0, Math.round(subtractOpacity * 100) / 100))
    : DEFAULT_EDITOR_SETTINGS.subtractVolumeOpacity;
  next.showLightHelpers = next.showLightHelpers !== false;
  next.gameViewHide = clampGameViewHide(next.gameViewHide);
  next.showSelectionBounds = next.showSelectionBounds !== false;
  const lightIconSize = Number(next.lightIconSize);
  next.lightIconSize = Number.isFinite(lightIconSize)
    ? Math.min(LIGHT_ICON_SIZE_RANGE.max, Math.max(LIGHT_ICON_SIZE_RANGE.min, Math.round(lightIconSize)))
    : DEFAULT_EDITOR_SETTINGS.lightIconSize;

  delete next.previewOrbitLag;

  // Missing key (older saves) follows the factory default: docked beside Viewport.
  next.openAlreadyTabbed = next.openAlreadyTabbed == null
    ? DEFAULT_EDITOR_SETTINGS.openAlreadyTabbed
    : next.openAlreadyTabbed === true;

  // Missing key (older saves) keeps Notice dialogs on.
  next.showNoticeDialogs = next.showNoticeDialogs == null
    ? DEFAULT_EDITOR_SETTINGS.showNoticeDialogs
    : next.showNoticeDialogs !== false;

  // Missing key (older saves) keeps the Level Project Art rail on.
  next.showLevelProjectArt = next.showLevelProjectArt == null
    ? DEFAULT_EDITOR_SETTINGS.showLevelProjectArt
    : next.showLevelProjectArt !== false;

  next.characterHeightAdultMeters = clampCharacterHeightMeters(
    next.characterHeightAdultMeters,
    DEFAULT_CHARACTER_HEIGHT_METERS.adult,
  );
  next.characterHeightTeenagerMeters = clampCharacterHeightMeters(
    next.characterHeightTeenagerMeters,
    DEFAULT_CHARACTER_HEIGHT_METERS.teenager,
  );
  next.characterHeightChildMeters = clampCharacterHeightMeters(
    next.characterHeightChildMeters,
    DEFAULT_CHARACTER_HEIGHT_METERS.child,
  );

  return next;
}

/**
 * Map user-facing floatiness (0–100) to OrbitControls damping.
 * Higher floatiness → lower dampingFactor (more coast).
 */
export function orbitDampingFromFloatiness(floatiness) {
  const f = Math.min(100, Math.max(0, Number(floatiness) || 0));
  if (f <= 0) {
    return { enableDamping: false, dampingFactor: 0.05 };
  }
  const t = f / 100;
  const dampingFactor = 0.22 * (1 - t) + 0.015 * t;
  return { enableDamping: true, dampingFactor };
}

/** Apply Level orbit floatiness onto OrbitControls. Zero turns damping off. */
export function applyOrbitDampingFromFloatiness(controls, floatiness) {
  if (!controls) return;
  const damp = orbitDampingFromFloatiness(floatiness);
  controls.enableDamping = damp.enableDamping;
  controls.dampingFactor = damp.dampingFactor;
}

function clampDampingPercent(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(0, Math.round(n)));
}

/**
 * Schema 10: one Camera Damping value. Keep a nonzero `cameraOrbitFloatiness`;
 * otherwise copy the retired Preview view lag (`previewOrbitLag`).
 * Schema 2 still clears leftover floatiness on installs older than that bump.
 */
export function consolidateCameraDamping(parsed = {}, prevSchema = 1) {
  const schema = Number(prevSchema) || 1;
  const floatiness = schema < 2
    ? 0
    : clampDampingPercent(parsed.cameraOrbitFloatiness, 0);
  if (floatiness > 0) return floatiness;
  return clampDampingPercent(parsed.previewOrbitLag, 0);
}

/** SceneView-friendly color ints from settings. */
export function viewportColorsFromSettings(settings) {
  const s = clampEditorSettings(settings || {});
  return {
    background: hexToColorInt(s.viewportBackground, 0x0e1218),
    gridMajor: hexToColorInt(s.viewportGridMajor, 0x4a5568),
    gridMinor: hexToColorInt(s.viewportGridMinor, 0x2a3038),
    selection: hexToColorInt(s.viewportSelection, 0xffcc33),
    subtract: hexToColorInt(s.viewportSubtract, 0xc23b4a),
  };
}

/** Live copy of editor settings so viewports can read Camera Damping without localStorage each frame. */
let liveEditorSettings = null;

function rememberLiveEditorSettings(settings) {
  liveEditorSettings = settings;
  return settings;
}

/** Current editor settings. Loads once if nothing has been saved yet this session. */
export function peekLiveEditorSettings() {
  if (!liveEditorSettings) liveEditorSettings = loadEditorSettings();
  return liveEditorSettings;
}

/** Shared Camera Damping (0–100) for every interactive editor 3D viewport. */
export function liveCameraOrbitFloatiness() {
  return peekLiveEditorSettings().cameraOrbitFloatiness ?? 0;
}

/** Apply the live Camera Damping setting onto OrbitControls. */
export function applyLiveEditorOrbitDamping(controls) {
  applyOrbitDampingFromFloatiness(controls, liveCameraOrbitFloatiness());
}

function migrateLoadedEditorSettings(parsed) {
  const loaded = clampEditorSettings(parsed);
  const prevSchema = Number(parsed?.settingsSchema) || 1;
  if (prevSchema >= EDITOR_SETTINGS_SCHEMA) {
    return loaded;
  }
  const statureToEye = (value, fallbackEye) => {
    if (prevSchema >= 9) return value;
    return eyeHeightFromStatureMeters(value, fallbackEye);
  };
  const migrated = clampEditorSettings({
    ...loaded,
    cameraOrbitFloatiness: consolidateCameraDamping(parsed, prevSchema),
    // Schema 3: faster middle-mouse pan + fly look (only if still at old factory 1).
    cameraOrbitPanSpeed:
      prevSchema < 3 && Number(parsed.cameraOrbitPanSpeed) === 1
        ? DEFAULT_EDITOR_SETTINGS.cameraOrbitPanSpeed
        : loaded.cameraOrbitPanSpeed,
    cameraFlyLookSensitivity:
      prevSchema < 3 && Number(parsed.cameraFlyLookSensitivity) === 1
        ? DEFAULT_EDITOR_SETTINGS.cameraFlyLookSensitivity
        : loaded.cameraFlyLookSensitivity,
    characterHeightAdultMeters: statureToEye(
      parsed.characterHeightAdultMeters ?? loaded.characterHeightAdultMeters,
      DEFAULT_CHARACTER_HEIGHT_METERS.adult,
    ),
    characterHeightTeenagerMeters: statureToEye(
      parsed.characterHeightTeenagerMeters ?? loaded.characterHeightTeenagerMeters,
      DEFAULT_CHARACTER_HEIGHT_METERS.teenager,
    ),
    characterHeightChildMeters: statureToEye(
      parsed.characterHeightChildMeters ?? loaded.characterHeightChildMeters,
      DEFAULT_CHARACTER_HEIGHT_METERS.child,
    ),
    settingsSchema: EDITOR_SETTINGS_SCHEMA,
  });
  return migrated;
}

/** User-saved defaults used by Reset / Save as Default (falls back to factory). */
export function loadUserDefaultSettings() {
  try {
    const raw = localStorage.getItem(USER_DEFAULTS_KEY);
    if (!raw) return { ...DEFAULT_EDITOR_SETTINGS };
    const parsed = JSON.parse(raw);
    const prevSchema = Number(parsed?.settingsSchema) || 1;
    if (prevSchema < EDITOR_SETTINGS_SCHEMA) {
      const migrated = migrateLoadedEditorSettings(parsed);
      try {
        localStorage.setItem(USER_DEFAULTS_KEY, JSON.stringify(migrated));
      } catch {
        /* ignore quota */
      }
      return migrated;
    }
    return clampEditorSettings(parsed);
  } catch {
    return { ...DEFAULT_EDITOR_SETTINGS };
  }
}

export function saveUserDefaultSettings(prefs) {
  try {
    const next = clampEditorSettings({
      ...prefs,
      settingsSchema: EDITOR_SETTINGS_SCHEMA,
    });
    localStorage.setItem(USER_DEFAULTS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return clampEditorSettings(prefs);
  }
}

export function loadEditorSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return rememberLiveEditorSettings({ ...loadUserDefaultSettings() });
    const parsed = JSON.parse(raw);
    const prevSchema = Number(parsed.settingsSchema) || 1;
    if (prevSchema < EDITOR_SETTINGS_SCHEMA) {
      const migrated = migrateLoadedEditorSettings(parsed);
      saveEditorSettings(migrated);
      return migrated;
    }
    return rememberLiveEditorSettings(clampEditorSettings(parsed));
  } catch {
    return rememberLiveEditorSettings({ ...DEFAULT_EDITOR_SETTINGS });
  }
}

export function saveEditorSettings(prefs) {
  const next = clampEditorSettings(prefs);
  rememberLiveEditorSettings(next);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
}
