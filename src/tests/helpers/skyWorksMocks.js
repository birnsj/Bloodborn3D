/**
 * Module mocks shared by tests that render Sky Works (no dev API, no WebGL previews).
 * Import this first, then load the components with `await import(...)`.
 * Set `skyWorksMocks.registry` to the assets a test needs.
 */
import { vi } from 'vitest';

const state = vi.hoisted(() => ({
  registry: { assets: [] },
  importTexture: null,
  updateTextureMeta: null,
  convert: null,
}));
state.importTexture = vi.fn(async () => null);
state.updateTextureMeta = vi.fn(async () => {});
state.convert = vi.fn(async () => null);

export const skyWorksMocks = state;

vi.mock('../../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: state.registry,
    importTexture: state.importTexture,
    updateTextureMeta: state.updateTextureMeta,
    selectAsset: () => {},
    createNewSkybox: async () => {},
    duplicateSkybox: async () => {},
    removeSkybox: async () => {},
    saveSkyboxDefinition: async () => ({}),
    getPrefabDefinition: async () => null,
    setStatus: () => {},
    notify: () => {},
  }),
}));

vi.mock('../../editor/skybox/convertLdrImageToHdr.js', () => ({
  convertLdrImageUrlToHdr: (...args) => state.convert(...args),
}));

vi.mock('../../io/skySceneFileApi.js', () => ({
  skySceneExists: async () => true,
  loadSkySceneFile: async () => ({ schemaVersion: 2, name: 'sky_preview-scene', actors: [] }),
  saveSkySceneFile: async () => ({ ok: true }),
}));

vi.mock('../../editor/EditorContext.jsx', () => ({
  useEditor: () => ({
    world: null,
    mode: 'edit',
    placeEnvironment: null,
    isSkyScene: false,
    beginSkySceneSession: async () => null,
    endSkySceneSession: async () => null,
    saveLevel: async () => {},
    saveSkySceneAs: async () => null,
    levelName: null,
    isDirty: false,
  }),
}));

vi.mock('../../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({ setWorkspaceLeaveGuard: () => {} }),
}));

vi.mock('../../editor/assets/useAssetReferences.js', () => ({
  useAssetReferences: () => ({ confirmDelete: async () => true, findReferences: async () => {}, referencesMenuItem: () => null }),
}));

vi.mock('../../ui/dialogs/EditorDialogContext.jsx', () => ({
  useEditorDialogs: () => ({ confirm: async () => true, prompt: async () => null }),
}));

vi.mock('../../editor/skybox/SkyboxPreviewCanvas.jsx', () => ({ SkyboxPreviewCanvas: () => null }));
vi.mock('../../editor/skybox/SkySceneWorkspacePreview.jsx', () => ({ SkySceneWorkspacePreview: () => null }));
vi.mock('../../editor/skybox/SkyboxToolBar.jsx', () => ({ SkyboxToolBar: () => null }));
