// @vitest-environment jsdom
/**
 * The real Find References provider and window, and the delete confirmation that uses them.
 * The editor state, asset browser and the dev API client are fakes; dialogs are real.
 * Graph logic is covered by assetDependencies.test.js; this checks the wiring a user sees.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, useEffect } from 'react';
import { buttonByText, cleanupMounted, click, mount } from './helpers/reactTestUtils.js';
import { buildDependencyGraph } from '../assets/assetDependencies.js';

const fake = vi.hoisted(() => ({
  editor: { world: null, levelName: 'one.json', isDirty: false, levelSession: { kind: 'level' } },
  registry: { assets: [] },
  fetchGraph: null,
  serialize: null,
}));

vi.mock('../editor/EditorContext.jsx', () => ({ useEditor: () => fake.editor }));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({ registry: fake.registry }),
}));
vi.mock('../io/assetReferencesClient.js', () => ({ fetchAssetReferenceGraph: () => fake.fetchGraph() }));
vi.mock('../serialization/LevelSerializer.js', () => ({ serializeLevel: (w) => fake.serialize(w) }));
vi.mock('../editor/assets/revealAssetFolder.js', () => ({ requestRevealAssetFolder: vi.fn() }));

const { AssetReferencesProvider } = await import('../editor/assets/AssetReferencesContext.jsx');
const { useAssetReferences } = await import('../editor/assets/useAssetReferences.js');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { requestRevealAssetFolder } = await import('../editor/assets/revealAssetFolder.js');

const REGISTRY = {
  assets: [
    { id: 'tex_a', kind: 'texture', name: 'Brick', folder: 'Project Content/Textures' },
    { id: 'mat_a', kind: 'material', name: 'Wall Paint', folder: 'Project Content/Materials' },
    { id: 'mat_free', kind: 'material', name: 'Spare', folder: 'Project Content/Materials' },
    { id: 'level_one', kind: 'level', name: 'one', folder: 'Project Content/Levels', meta: { levelFile: 'one.json' } },
  ],
};
const graph = () => buildDependencyGraph({
  registry: REGISTRY,
  documents: [
    { ownerId: 'mat_a', json: { baseColorMapId: 'tex_a' } },
    { ownerId: 'level_one', json: { actors: [{ components: [{ materialId: 'mat_a' }, { materialId: 'mat_a' }, { materialId: 'mat_gone' }] }] } },
  ],
  gameSettings: { startingMap: 'one.json' },
});

// Latest hook value, captured in an effect so the test can call it like a user action would.
const probe = { api: null };
function Probe() {
  const value = useAssetReferences();
  useEffect(() => { probe.api = value; });
  return null;
}

async function mountProvider() {
  return mount(h(EditorDialogProvider, null, h(AssetReferencesProvider, null, h(Probe))));
}
const dialogText = () => document.body.textContent;

beforeEach(() => {
  fake.editor = { world: null, levelName: 'one.json', isDirty: false, levelSession: { kind: 'level' } };
  fake.registry = REGISTRY;
  fake.fetchGraph = vi.fn(async () => graph());
  fake.serialize = vi.fn();
  probe.api = null;
});

afterEach(async () => {
  await cleanupMounted();
  document.body.innerHTML = '';
});

describe('Find References window', () => {
  it('opens from the shared menu item and lists users with counts, uses and missing refs', async () => {
    await mountProvider();
    const item = probe.api.referencesMenuItem('mat_a');
    expect(item).toMatchObject({ id: 'find-references', label: 'Find References…' });
    await act(async () => { item.onSelect(); });
    const text = dialogText();
    expect(text).toContain('References · Wall Paint');
    expect(document.querySelector('[data-testid="refs-summary"]').textContent)
      .toBe('Used by 1 asset in 2 places.');
    expect(text).toContain('one');          // the level that uses it
    expect(text).toContain('Material ×2');  // two use sites, labelled
    expect(text).toContain('Brick');        // what it uses

    // The level lists its dangling reference under Missing.
    await act(async () => { probe.api.findReferences('level_one'); });
    expect(dialogText()).toContain('Missing');
    expect(dialogText()).toContain('mat_gone');
    expect(dialogText()).toContain('Game Settings'); // the Starting Map links to it
  });

  it('says plainly when an asset is unused, and closes on Escape', async () => {
    await mountProvider();
    await act(async () => { probe.api.findReferences('mat_free'); });
    expect(document.querySelector('[data-testid="refs-summary"]').textContent)
      .toBe('Not used by anything in this project.');
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(document.querySelector('.bb-dialog--references')).toBeNull();
  });

  it('closing before the answer arrives does not reopen the window', async () => {
    let release;
    fake.fetchGraph = vi.fn(() => new Promise((resolve) => { release = () => resolve(graph()); }));
    await mountProvider();
    await act(async () => { probe.api.findReferences('mat_a'); });
    expect(dialogText()).toContain('Reading project files');
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    await act(async () => { release(); });
    expect(document.querySelector('.bb-dialog--references')).toBeNull();
  });

  it('shows the error when the references cannot be read', async () => {
    fake.fetchGraph = vi.fn(async () => { throw new Error('offline'); });
    await mountProvider();
    await act(async () => { probe.api.findReferences('mat_a'); });
    expect(dialogText()).toContain('offline');
  });

  it('lets a row reveal its asset in the Content Browser and closes the window', async () => {
    await mountProvider();
    await act(async () => { probe.api.findReferences('mat_a'); });
    const link = [...document.querySelectorAll('.bb-refs__name--link')].find((b) => b.textContent === 'Brick');
    await click(link);
    expect(requestRevealAssetFolder).toHaveBeenCalledWith('tex_a');
    expect(document.querySelector('.bb-dialog--references')).toBeNull();
  });

  it('includes unsaved changes of the open level', async () => {
    fake.editor = { world: { w: 1 }, levelName: 'one.json', isDirty: true, levelSession: { kind: 'level' } };
    fake.serialize = vi.fn(() => ({ actors: [{ components: [{ materialId: 'mat_free' }] }] }));
    await mountProvider();
    await act(async () => { probe.api.findReferences('mat_free'); });
    expect(fake.serialize).toHaveBeenCalled();
    expect(document.querySelector('[data-testid="refs-summary"]').textContent).toBe('Used by 1 asset.');
    expect(dialogText()).toContain('Includes unsaved changes in the open level');
  });

  it('ignores unsaved tutorial sessions (no registry level to attribute them to)', async () => {
    fake.editor = { world: { w: 1 }, levelName: 'one.json', isDirty: true, levelSession: { kind: 'tutorial' } };
    await mountProvider();
    await act(async () => { probe.api.findReferences('mat_free'); });
    expect(fake.serialize).not.toHaveBeenCalled();
  });
});

describe('delete confirmation', () => {
  async function askDelete(ids) {
    await mountProvider();
    let answer;
    const pending = probe.api.confirmDelete(ids, { message: 'Delete the thing?', title: 'Delete Thing' })
      .then((v) => { answer = v; });
    await act(async () => { await Promise.resolve(); });
    return { pending, get answer() { return answer; } };
  }

  it('lists what still uses the asset and waits for the choice', async () => {
    const ask = await askDelete(['mat_a']);
    expect(dialogText()).toContain('Delete the thing?');
    expect(dialogText()).toContain('Still in use:');
    expect(dialogText()).toContain('Wall Paint is used by one');
    await click(buttonByText(document.body, 'Cancel'));
    await ask.pending;
    expect(ask.answer).toBe(false);
  });

  it('returns true when the user deletes anyway', async () => {
    const ask = await askDelete(['mat_a']);
    await click(buttonByText(document.body, 'Delete'));
    await ask.pending;
    expect(ask.answer).toBe(true);
  });

  it('shows only the plain question when nothing uses it', async () => {
    const ask = await askDelete(['mat_free']);
    expect(dialogText()).toContain('Delete the thing?');
    expect(dialogText()).not.toContain('Still in use');
    await click(buttonByText(document.body, 'Delete'));
    await ask.pending;
    expect(ask.answer).toBe(true);
  });

  it('warns that the Starting Map level is in use', async () => {
    const ask = await askDelete(['level_one']);
    expect(dialogText()).toContain('one is used by Game Settings');
    await click(buttonByText(document.body, 'Cancel'));
    await ask.pending;
  });

  it('still asks the plain question when references cannot be read', async () => {
    fake.fetchGraph = vi.fn(async () => { throw new Error('offline'); });
    const ask = await askDelete(['mat_a']);
    expect(dialogText()).toContain('Delete the thing?');
    expect(dialogText()).not.toContain('Still in use');
    await click(buttonByText(document.body, 'Cancel'));
    await ask.pending;
  });
});
