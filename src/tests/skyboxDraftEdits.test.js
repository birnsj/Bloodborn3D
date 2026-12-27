// @vitest-environment jsdom
/**
 * Skybox workspace draft: unsaved edits survive a registry rewrite of the same Skybox (a save of
 * the sky scene link, or a change from elsewhere). Choosing another Skybox still loads its saved copy.
 * Mocked contexts, same pattern as skyboxExportToLevel.test.js.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { createSkyboxDefinition, skyboxRegistryMeta } from '../skybox/SkyboxDefinition.js';
import { normalizeAssetEntry } from '../assets/AssetRegistry.js';

const state = { registry: null };

vi.mock('../io/skySceneFileApi.js', () => ({
  skySceneExists: async () => true,
  loadSkySceneFile: async () => ({ schemaVersion: 2, name: 'sky_draft-scene', actors: [] }),
  saveSkySceneFile: async () => ({ ok: true }),
}));

vi.mock('../editor/EditorContext.jsx', () => ({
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

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({ setWorkspaceLeaveGuard: () => {} }),
}));

vi.mock('../editor/assets/useAssetReferences.js', () => ({
  useAssetReferences: () => ({ confirmDelete: async () => true, findReferences: async () => {}, referencesMenuItem: () => null }),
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
vi.mock('../editor/skybox/SkySceneWorkspacePreview.jsx', () => ({ SkySceneWorkspacePreview: () => null }));
vi.mock('../editor/skybox/SkyboxToolBar.jsx', () => ({ SkyboxToolBar: () => null }));

const { SkyboxWorkspace } = await import('../editor/skybox/SkyboxWorkspace.jsx');
const { setSkyboxEditorAssetId } = await import('../editor/skybox/skyboxEditorSession.js');
const { installAssetClosePrompt, resetAssetCloseGuardsForTests } = await import('../editor/persistence/assetCloseGuard.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const draftDef = createSkyboxDefinition({ id: 'sky_draft', name: 'Draft Sky', updatedAt: 100 });
const otherDef = createSkyboxDefinition({ id: 'sky_other', name: 'Other Sky', updatedAt: 100 });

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

async function render() {
  await act(async () => { root.render(h(SkyboxWorkspace)); });
}

async function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await render();
}

function nameInput() {
  return [...container.querySelectorAll('label.bb-field')]
    .find((l) => l.querySelector('.bb-field__label')?.textContent === 'Name')
    ?.querySelector('input');
}

/** Library save status line ("Saved" or "Unsaved changes…"). */
function statusText() {
  const line = [...container.querySelectorAll('.bb-muted')]
    .map((el) => el.textContent || '')
    .find((t) => /^(Saved|Unsaved)/.test(t.trim()));
  if (!line) return null;
  if (line.includes('Unsaved')) return 'Unsaved';
  if (line.includes('Saved')) return 'Saved';
  return null;
}

async function typeName(value) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(nameInput(), value);
    nameInput().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  state.registry = registryWith([draftDef, otherDef]);
  setSkyboxEditorAssetId('sky_draft');
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  container?.remove();
  vi.unstubAllGlobals();
  resetAssetCloseGuardsForTests();
});

describe('Skybox workspace color boxes', () => {
  it('uses the editor color box (bb-input) for every color field, labelled "color"', async () => {
    await mount();
    const boxes = [...container.querySelectorAll('input[type="color"]')];
    expect(boxes).toHaveLength(4);
    for (const box of boxes) expect(box.classList.contains('bb-input')).toBe(true);
    const labels = [...container.querySelectorAll('.bb-field__label')].map((l) => l.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Color', 'Ground color', 'Key color', 'Ambient color']));
    expect(labels.some((t) => /colour/i.test(t))).toBe(false);
  });
});

describe('Skybox workspace draft', () => {
  it('keeps unsaved edits when the same Skybox is rewritten in the registry', async () => {
    await mount();
    await typeName('Edited Sky');
    // The saved copy changes elsewhere (for example the sky scene link is written).
    state.registry = registryWith([{ ...draftDef, updatedAt: 200, skySceneLevel: 'sky_draft-scene' }, otherDef]);
    await render();
    expect(nameInput().value).toBe('Edited Sky');
    expect(statusText()).toBe('Unsaved');
  });

  it('takes the saved copy when the Skybox has no unsaved edits', async () => {
    await mount();
    state.registry = registryWith([{ ...draftDef, updatedAt: 200, name: 'Renamed Elsewhere' }, otherDef]);
    await render();
    expect(nameInput().value).toBe('Renamed Elsewhere');
    expect(statusText()).toBe('Saved');
  });

  it('asks before another Skybox replaces unsaved edits, and keeps them on Cancel', async () => {
    const prompt = vi.fn(async () => 'cancel');
    installAssetClosePrompt(prompt);
    await mount();
    await typeName('Edited Sky');
    await act(async () => { await setSkyboxEditorAssetId('sky_other'); });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(nameInput().value).toBe('Edited Sky');
    expect(statusText()).toBe('Unsaved');
  });

  it('loads the other Skybox on Don\'t Save, and the draft is gone when coming back', async () => {
    installAssetClosePrompt(async () => 'discard');
    await mount();
    await typeName('Edited Sky');
    await act(async () => { await setSkyboxEditorAssetId('sky_other'); });
    expect(nameInput().value).toBe('Other Sky');
    await act(async () => { await setSkyboxEditorAssetId('sky_draft'); });
    expect(nameInput().value).toBe('Draft Sky');
    expect(statusText()).toBe('Saved');
  });
});
