// @vitest-environment jsdom
/**
 * A sky scene already linked on the Skybox is not labeled "(unsaved)" before the
 * saved-scene list has loaded. After the list loads, a scene on disk stays unlabeled.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { createSkyboxDefinition, skyboxRegistryMeta } from '../skybox/SkyboxDefinition.js';
import { normalizeAssetEntry } from '../assets/AssetRegistry.js';

const state = { registry: null };

vi.mock('../io/skySceneFileApi.js', () => ({
  listSkyScenes: vi.fn(async () => [{ name: 'sky_draft-scene' }]),
}));

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({
    world: { name: 'Test Room' },
    mode: 'edit',
    placeEnvironment: null,
    placeMeshAsset: () => null,
    placePrefabAsset: async () => null,
    isSkyScene: false,
    beginSkySceneSession: async () => null,
    endSkySceneSession: async () => null,
    saveLevel: async () => 'sky_draft-scene',
    saveSkySceneAs: async () => null,
    levelName: null,
    isDirty: false,
    runtimeRef: { current: null },
  }),
}));

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({ setWorkspaceLeaveGuard: () => {} }),
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: state.registry,
    selectAsset: () => {},
    createNewSkybox: async () => {},
    duplicateSkybox: async () => {},
    saveSkyboxDefinition: async () => ({}),
    setStatus: () => {},
  }),
}));

vi.mock('../ui/dialogs/EditorDialogContext.jsx', () => ({
  useEditorDialogs: () => ({ confirm: async () => true, prompt: async () => null }),
}));

vi.mock('../editor/skybox/SkyboxPreviewCanvas.jsx', () => ({ SkyboxPreviewCanvas: () => null }));
vi.mock('../editor/skybox/SkyboxToolBar.jsx', () => ({ SkyboxToolBar: () => null }));

const { SkyboxWorkspace } = await import('../editor/skybox/SkyboxWorkspace.jsx');
const { setSkyboxEditorAssetId } = await import('../editor/skybox/skyboxEditorSession.js');
const { listSkyScenes } = await import('../io/skySceneFileApi.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const draftDef = createSkyboxDefinition({
  id: 'sky_draft',
  name: 'Draft Sky',
  skySceneLevel: 'sky_draft-scene',
  updatedAt: 100,
});

function registryWith(defs) {
  return {
    schemaVersion: 1,
    folders: [],
    assets: defs.map((def) => normalizeAssetEntry({
      id: def.id,
      kind: 'skybox',
      name: def.name,
      path: `skyboxes/${def.id}.json`,
      updatedAt: def.updatedAt,
      meta: skyboxRegistryMeta(def),
    })),
  };
}

let container;
let root;

beforeEach(() => {
  state.registry = registryWith([draftDef]);
  setSkyboxEditorAssetId('sky_draft');
  listSkyScenes.mockClear();
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  container?.remove();
  vi.unstubAllGlobals();
});

describe('Skybox sky scene list', () => {
  it('does not label a saved sky scene unsaved before the list loads', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => { root.render(h(SkyboxWorkspace)); });
    await act(async () => { await Promise.resolve(); });

    const select = [...container.querySelectorAll('label.bb-field')]
      .find((label) => label.querySelector('.bb-field__label')?.textContent === 'Sky scene level')
      ?.querySelector('select');
    const before = [...(select?.options || [])].map((option) => option.textContent);
    expect(before).toContain('sky_draft-scene');
    expect(before.some((label) => label.includes('(unsaved)'))).toBe(false);

    await act(async () => {
      select.focus();
      select.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      await Promise.resolve();
    });
    expect(listSkyScenes).toHaveBeenCalled();
    const after = [...(select?.options || [])].map((option) => option.textContent);
    expect(after).toContain('sky_draft-scene');
    expect(after.some((label) => label.includes('(unsaved)'))).toBe(false);
  });
});
