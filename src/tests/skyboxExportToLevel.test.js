// @vitest-environment jsdom
/**
 * Skybox workspace "Export to level": saves a dirty draft first, asks before replacing a different
 * Skybox already on the level, and places through placeEnvironment (the same undoable path as the
 * creation toolbar and drag-and-drop). These tests mount the real workspace with mocked contexts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { createEnvironmentActor } from '../editor/environmentFactory.js';
import { createSkyboxDefinition, skyboxRegistryMeta } from '../skybox/SkyboxDefinition.js';
import { normalizeAssetEntry } from '../assets/AssetRegistry.js';

const state = {
  world: null,
  mode: 'edit',
  placeEnvironment: null,
  registry: null,
  saveSkyboxDefinition: null,
  setStatus: null,
  confirm: null,
};

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({
    world: state.world,
    mode: state.mode,
    placeEnvironment: state.placeEnvironment,
  }),
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: state.registry,
    selectedAssetId: 'sky_draft',
    selectAsset: () => {},
    createNewSkybox: async () => {},
    duplicateSkybox: async () => {},
    saveSkyboxDefinition: state.saveSkyboxDefinition,
    setStatus: state.setStatus,
  }),
}));

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({ setWorkspaceLeaveGuard: () => {} }),
}));

vi.mock('../ui/dialogs/EditorDialogContext.jsx', () => ({
  useEditorDialogs: () => ({ confirm: (...args) => state.confirm(...args) }),
}));

vi.mock('../editor/skybox/SkyboxPreviewCanvas.jsx', () => ({
  SkyboxPreviewCanvas: () => null,
}));

// The top bar reads the editor settings; this file tests Export, so the bar is stubbed.
vi.mock('../editor/skybox/SkyboxToolBar.jsx', () => ({
  SkyboxToolBar: () => null,
}));

// The nested sky scene editor is stubbed to a marker, so the view switch can be checked without WebGL.
vi.mock('../editor/skybox/SkySceneEditor.jsx', async () => {
  const { createElement: h } = await import('react');
  return { SkySceneEditor: () => h('div', { className: 'sky-scene-stub' }) };
});

const { SkyboxWorkspace } = await import('../editor/skybox/SkyboxWorkspace.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const draftDef = createSkyboxDefinition({ id: 'sky_draft', name: 'Draft Sky' });
const otherDef = createSkyboxDefinition({ id: 'sky_other', name: 'Other Sky' });

function registryWith(...defs) {
  return {
    schemaVersion: 1,
    folders: [],
    assets: defs.map((def) => normalizeAssetEntry({
      id: def.id, kind: 'skybox', name: def.name, path: `skyboxes/${def.id}.json`, meta: skyboxRegistryMeta(def),
    })),
  };
}

/** A level with the Skybox actor already placed, optionally with an asset. */
function worldWithSkybox(assetId) {
  return { actors: [createEnvironmentActor({ envType: 'skybox', skyboxAssetId: assetId })] };
}

let container;
let root;

async function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(SkyboxWorkspace));
  });
}

function exportButton() {
  return [...container.querySelectorAll('button')].find((b) => b.textContent === 'Export to level');
}

async function clickExport() {
  await act(async () => { exportButton().click(); });
  // Let the awaited confirm / save resolve.
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
}

async function typeName(value) {
  const input = [...container.querySelectorAll('label.bb-field')]
    .find((l) => l.querySelector('.bb-field__label')?.textContent === 'Name')
    ?.querySelector('input');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  state.registry = registryWith(draftDef, otherDef);
  state.world = { actors: [] };
  state.mode = 'edit';
  state.placeEnvironment = vi.fn(() => ({ id: 'actor_sky' }));
  state.saveSkyboxDefinition = vi.fn(async () => ({}));
  state.setStatus = vi.fn();
  state.confirm = vi.fn(async () => true);
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  container?.remove();
  document.body.querySelectorAll('.bb-dialog-root').forEach((n) => n.remove());
  vi.unstubAllGlobals();
});

describe('Skybox workspace: Export to level', () => {
  it('places the Skybox actor with the draft asset when the level has none', async () => {
    await mount();
    await clickExport();
    expect(state.placeEnvironment).toHaveBeenCalledWith('skybox', { x: 0, y: 0, z: 0 }, { skyboxAssetId: 'sky_draft' });
    expect(state.confirm).not.toHaveBeenCalled();
    expect(state.setStatus).toHaveBeenLastCalledWith('Exported "Draft Sky" to the level Skybox.');
  });

  it('asks before replacing a different Skybox already on the level, and does nothing when declined', async () => {
    state.world = worldWithSkybox('sky_other');
    state.confirm = vi.fn(async () => false);
    await mount();
    await clickExport();
    // EditorDialogContext.confirm takes (message, options). An object as the first argument renders as "[object Object]".
    expect(state.confirm).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ title: 'Replace level Skybox', confirmLabel: 'Replace' }));
    expect(state.confirm.mock.calls[0][0]).toContain('"Other Sky"');
    expect(state.placeEnvironment).not.toHaveBeenCalled();
  });

  it('replaces the level Skybox when the user confirms', async () => {
    state.world = worldWithSkybox('sky_other');
    await mount();
    await clickExport();
    expect(state.placeEnvironment).toHaveBeenCalledWith('skybox', expect.anything(), { skyboxAssetId: 'sky_draft' });
  });

  it('does not ask when the level Skybox already uses this asset', async () => {
    state.world = worldWithSkybox('sky_draft');
    await mount();
    await clickExport();
    expect(state.confirm).not.toHaveBeenCalled();
    expect(state.placeEnvironment).toHaveBeenCalledTimes(1);
  });

  it('saves a dirty draft first and exports the saved copy', async () => {
    await mount();
    await typeName('Renamed Sky');
    await clickExport();
    expect(state.confirm).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ title: 'Unsaved skybox' }));
    expect(state.saveSkyboxDefinition).toHaveBeenCalledWith('sky_draft', expect.objectContaining({ name: 'Renamed Sky' }));
    expect(state.placeEnvironment).toHaveBeenCalledWith('skybox', expect.anything(), { skyboxAssetId: 'sky_draft' });
  });

  it('stops without exporting when the user cancels the save prompt', async () => {
    await mount();
    await typeName('Renamed Sky');
    state.confirm = vi.fn(async () => false);
    await clickExport();
    expect(state.saveSkyboxDefinition).not.toHaveBeenCalled();
    expect(state.placeEnvironment).not.toHaveBeenCalled();
  });

  it('does not export when the save fails', async () => {
    state.saveSkyboxDefinition = vi.fn(async () => { throw new Error('disk'); });
    await mount();
    await typeName('Renamed Sky');
    await clickExport();
    expect(state.placeEnvironment).not.toHaveBeenCalled();
  });

  it('is disabled in Play', async () => {
    state.mode = 'play';
    await mount();
    expect(exportButton().disabled).toBe(true);
  });

  it('still exports to the outer level while the sky scene view is open', async () => {
    // A linked draft opens the sky scene view. Export is the outer editor's placement, so it must
    // not go to the nested sky scene editor (which refuses Skybox actors).
    state.registry = registryWith({ ...draftDef, skySceneLevel: 'sky_draft-scene' }, otherDef);
    await mount();
    const sceneButton = [...container.querySelectorAll('.bb-skybox-editor__switch button')]
      .find((b) => b.textContent === 'Sky scene');
    await act(async () => { sceneButton.click(); });
    expect(container.querySelector('.sky-scene-stub')).not.toBeNull();
    await clickExport();
    expect(state.placeEnvironment).toHaveBeenCalledWith('skybox', { x: 0, y: 0, z: 0 }, { skyboxAssetId: 'sky_draft' });
  });
});
