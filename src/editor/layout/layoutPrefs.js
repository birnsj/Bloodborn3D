import { DEFAULT_VIEW_SCALE, normalizeViewScale } from './viewScale.js';
import {
  COLOR_THEME_SET,
  DEFAULT_COLOR_THEME,
  DEFAULT_CUSTOM_THEME,
  normalizeColorTheme,
  normalizeCustomTheme,
} from '../../ui/colorThemes.js';
import {
  DEFAULT_VIEWPORT_VIEW,
  normalizeViewportView,
} from '../viewport/viewportPrefs.js';

const STORAGE_KEY_V1 = 'bloodbound.editor.layout.v1';
const STORAGE_KEY = 'bloodbound.editor.layout.v2';

/**
 * Bump when the factory dock arrangement changes so existing sessions
 * pick up the new default once (named layouts keep their own snapshots).
 */
export const DOCK_FACTORY_REVISION = 8;

export const WORKSPACES = [
  { id: 'level', label: 'Level Editor' },
  { id: 'characters', label: 'Avatars' },
  { id: 'animation', label: 'Motion Shop' },
  { id: 'video', label: 'Movie Works' },
  { id: 'projectArt', label: 'Project Art' },
  { id: 'ai', label: 'AI Assets' },
  { id: 'canvas', label: 'Whiteboard' },
  { id: 'scripting', label: 'Visual Scripting' },
  { id: 'dialogue', label: 'Dialogue' },
  { id: 'ui', label: 'UI Editor' },
];

export const DEFAULT_LAYOUT = {
  workspace: 'level',
  outlinerVisible: true,
  detailsVisible: true,
  /** World Settings is its own dock tab (sibling of Details). */
  worldSettingsVisible: true,
  contentVisible: true,
  /** When false, Engine Content is hidden in the Content Browser tree. */
  engineContentVisible: true,
  assetViewerVisible: true,
  /** Academy (tutorials) starts closed; open via Help → Academy (floats). */
  tutorialsVisible: false,
  /** Layers panel starts closed; open via the Level toolbar Layers button or Window → Layers. */
  layersVisible: false,
  /** Ask ChatGPT dock panel starts closed; open via Window → Ask ChatGPT (dock). */
  askChatgptVisible: false,
  /** Texture Editor starts closed; open via Asset Viewer right-click → Open Preview. */
  textureEditorVisible: false,
  /** Material Editor starts closed; open via Asset Viewer click on a material. */
  materialEditorVisible: false,
  /** Prefab Editor starts closed; open via Prefabs button or Asset Viewer. */
  prefabEditorVisible: false,
  /** Particle Editor starts closed; open via Particles button or Asset Viewer. */
  particleEditorVisible: false,
  /** Skybox Editor starts closed; open via Skybox button or Asset Viewer. */
  skyboxEditorVisible: false,
  /** Lensflare Editor starts closed; open via Lensflare button or Asset Viewer. */
  lensflareEditorVisible: false,
  /** Image Editor starts closed; open via Image Editor button or Send to Image Editor. */
  imageEditorVisible: false,
  /** Avatars / Motion Shop / Movie Works start closed; they open as dockable floats. */
  charactersEditorVisible: false,
  animationEditorVisible: false,
  videoEditorVisible: false,
  viewportMaximized: false,
  /** Single/multi viewport chrome (also stored on named layouts). */
  viewportView: { ...DEFAULT_VIEWPORT_VIEW },
  contentViewMode: 'grid',
  contentFolder: 'Project Content/Materials',
  /** Asset Viewer thumbnail size in CSS pixels. */
  contentThumbSize: 56,
  /** UI view scale percent (STA-style). Not browser zoom. */
  uiScale: DEFAULT_VIEW_SCALE,
  /** View → Theme. Dark is the current Grid Works look. */
  colorTheme: DEFAULT_COLOR_THEME,
  /** Theme-id set. Missing / older values migrate Midnight to Dark. */
  colorThemeSet: COLOR_THEME_SET,
  customTheme: { ...DEFAULT_CUSTOM_THEME },
  /**
   * Serialized dockview layout (`api.toJSON()`).
   * null → apply default dock arrangement on next ready.
   */
  dockLayout: null,
  /** Active named workspace layout id (catalog lives separately). */
  activeLayoutId: 'factory-default',
  /** Tracks which factory dock arrangement this session last applied. */
  dockFactoryRevision: DOCK_FACTORY_REVISION,
};

export function clampLayout(partial = {}) {
  const raw = partial && typeof partial === 'object' ? partial : {};
  const next = { ...DEFAULT_LAYOUT, ...raw };
  // Old sessions stored Avatars / Motion Shop / Movie Works as the current workspace.
  // Those editors are dockable windows now; land on Level and reopen the window.
  if (next.workspace === 'characters') {
    next.workspace = 'level';
    next.charactersEditorVisible = true;
  } else if (next.workspace === 'animation') {
    next.workspace = 'level';
    next.animationEditorVisible = true;
  } else if (next.workspace === 'video') {
    next.workspace = 'level';
    next.videoEditorVisible = true;
  } else if (next.workspace === 'world') {
    // World Map left the workspace bar; a map UI belongs in the UI Editor later.
    next.workspace = 'level';
  }
  if (!WORKSPACES.some((w) => w.id === next.workspace)) {
    next.workspace = 'level';
  }
  next.uiScale = normalizeViewScale(next.uiScale);
  {
    const set = Number(raw.colorThemeSet) || 0;
    let theme = raw.colorTheme;
    if (set < COLOR_THEME_SET) {
      // Sessions saved while Midnight was the only look keep that look as Dark.
      if (!theme || theme === 'midnight' || theme === 'bloodbound' || theme === 'forge') {
        theme = DEFAULT_COLOR_THEME;
      } else if (theme === 'contrast') {
        theme = 'contrast';
      }
    }
    next.colorTheme = normalizeColorTheme(theme);
    next.colorThemeSet = COLOR_THEME_SET;
    next.customTheme = normalizeCustomTheme(raw.customTheme || next.customTheme);
  }
  next.outlinerVisible = Boolean(next.outlinerVisible);
  next.detailsVisible = Boolean(next.detailsVisible);
  next.worldSettingsVisible = next.worldSettingsVisible !== false;
  next.contentVisible = Boolean(next.contentVisible);
  next.engineContentVisible = next.engineContentVisible !== false;
  next.assetViewerVisible = next.assetViewerVisible !== false;
  if (
    typeof next.contentFolder === 'string'
    && next.engineContentVisible === false
    && (next.contentFolder === 'Engine Content' || next.contentFolder.startsWith('Engine Content/'))
  ) {
    next.contentFolder = DEFAULT_LAYOUT.contentFolder;
  }
  next.tutorialsVisible = Boolean(next.tutorialsVisible);
  next.layersVisible = Boolean(next.layersVisible);
  next.askChatgptVisible = Boolean(next.askChatgptVisible);
  next.textureEditorVisible = Boolean(next.textureEditorVisible);
  next.materialEditorVisible = Boolean(next.materialEditorVisible);
  next.prefabEditorVisible = Boolean(next.prefabEditorVisible);
  next.particleEditorVisible = Boolean(next.particleEditorVisible);
  next.skyboxEditorVisible = Boolean(next.skyboxEditorVisible);
  next.lensflareEditorVisible = Boolean(next.lensflareEditorVisible);
  next.imageEditorVisible = Boolean(next.imageEditorVisible);
  next.charactersEditorVisible = Boolean(next.charactersEditorVisible);
  next.animationEditorVisible = Boolean(next.animationEditorVisible);
  next.videoEditorVisible = Boolean(next.videoEditorVisible);
  delete next.openartVisible; // retired — OpenArt lives in AI Assets workspace
  next.viewportMaximized = false;
  next.viewportView = normalizeViewportView(next.viewportView);
  if (next.contentViewMode !== 'list' && next.contentViewMode !== 'grid') {
    next.contentViewMode = 'grid';
  }
  if (typeof next.contentFolder !== 'string' || !next.contentFolder) {
    next.contentFolder = DEFAULT_LAYOUT.contentFolder;
  }
  {
    const thumb = Number(next.contentThumbSize);
    next.contentThumbSize = Number.isFinite(thumb)
      ? Math.min(128, Math.max(32, Math.round(thumb)))
      : DEFAULT_LAYOUT.contentThumbSize;
  }
  if (next.dockLayout != null && typeof next.dockLayout !== 'object') {
    next.dockLayout = null;
  }
  if (typeof next.activeLayoutId !== 'string' || !next.activeLayoutId) {
    next.activeLayoutId = DEFAULT_LAYOUT.activeLayoutId;
  }
  // Missing revision must stay 0 — do not inherit DEFAULT_LAYOUT's current rev
  // or factory-dock migrations never fire for older localStorage blobs.
  if (!Object.prototype.hasOwnProperty.call(raw, 'dockFactoryRevision')) {
    next.dockFactoryRevision = 0;
  } else {
    const rev = Number(raw.dockFactoryRevision);
    next.dockFactoryRevision = Number.isFinite(rev)
      ? Math.max(0, Math.floor(rev))
      : 0;
  }
  return next;
}

function migrateFromV1(raw) {
  try {
    const v1 = JSON.parse(raw);
    return clampLayout({
      workspace: v1.workspace,
      outlinerVisible: v1.outlinerVisible,
      detailsVisible: v1.detailsVisible,
      contentVisible: v1.contentVisible,
      viewportMaximized: false,
      contentViewMode: v1.contentViewMode,
      contentFolder: v1.contentFolder,
      uiScale: v1.uiScale,
      dockLayout: null,
    });
  } catch {
    return { ...DEFAULT_LAYOUT };
  }
}

export function loadLayoutPrefs() {
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const loaded = clampLayout(JSON.parse(rawV2));
      // One-shot: drop saved dock JSON when factory arrangement changes,
      // but only while still on the protected Default / Autosaved working copy.
      if (loaded.dockFactoryRevision < DOCK_FACTORY_REVISION) {
        // Always drop the saved dock so the new factory arrangement appears.
        const migrated = clampLayout({
          ...loaded,
          dockLayout: null,
          dockFactoryRevision: DOCK_FACTORY_REVISION,
        });
        saveLayoutPrefs(migrated);
        return migrated;
      }
      return loaded;
    }
    const rawV1 = localStorage.getItem(STORAGE_KEY_V1);
    if (rawV1) {
      const migrated = migrateFromV1(rawV1);
      saveLayoutPrefs(migrated);
      return migrated;
    }
    return { ...DEFAULT_LAYOUT };
  } catch {
    return { ...DEFAULT_LAYOUT };
  }
}

export function saveLayoutPrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clampLayout(prefs)));
  } catch {
    /* ignore quota */
  }
}

/** Test helper — expose storage keys without coupling callers to internals. */
export const LAYOUT_STORAGE = {
  v1: STORAGE_KEY_V1,
  v2: STORAGE_KEY,
};
