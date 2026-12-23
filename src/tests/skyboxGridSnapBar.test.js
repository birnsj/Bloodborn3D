// @vitest-environment jsdom
/**
 * The Skybox top bar drives the same global editor state as the Level top bar (grid size,
 * rotation and scale snap). Grid snap lives on the display. These tests mount the real bar
 * with the real EditorProvider and check that its controls write that state, and that
 * rotation/scale snap follow the shared snap flag.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, Fragment } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('../io/levelFileApi.js', async () => {
  const { serializeLevel } = await import('../serialization/LevelSerializer.js');
  const { World } = await import('../core/World.js');
  return {
    loadLevelFile: vi.fn(async () => serializeLevel(new World({ name: 'Empty', schemaVersion: 2 }))),
    saveLevelFile: vi.fn(async () => ({ ok: true })),
    listLevels: vi.fn(async () => []),
  };
});

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    assetResolver: {},
    revision: 0,
    savePrefabDefinition: async () => null,
    getPrefabDefinition: async () => null,
    getPrefabDefinitionSync: () => null,
  }),
}));

const { EditorProvider, useEditor } = await import('../editor/EditorContext.jsx');
const { EditorSettingsProvider } = await import('../editor/EditorSettingsContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { SkyboxToolBar } = await import('../editor/skybox/SkyboxToolBar.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const latest = { editor: null };
function Probe({ capture }) {
  capture(useEditor());
  return null;
}
const editor = () => latest.editor;

let container;
let root;

async function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const capture = (value) => { latest.editor = value; };
  await act(async () => {
    root.render(h(
      EditorDialogProvider,
      null,
      h(
        EditorSettingsProvider,
        null,
        h(EditorProvider, null, h(Fragment, null, h(SkyboxToolBar), h(Probe, { capture }))),
      ),
    ));
  });
}

/** The bar field whose text (Grid, Rot, Scale, Snap) matches, so tests do not depend on DOM order. */
function field(text) {
  const label = [...container.querySelectorAll('label.bb-toolbar-field')]
    .find((l) => [...l.querySelectorAll('span')].some((s) => s.textContent === text));
  if (!label) throw new Error(`No bar field labelled "${text}"`);
  return label;
}

/** React listens for `change`, so set the value through the native setter first. */
async function chooseOption(select, value) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, String(value));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  container?.remove();
  document.body.querySelectorAll('.bb-dialog-root').forEach((n) => n.remove());
  vi.unstubAllGlobals();
});

describe('Skybox top bar: grid and snap', () => {
  it('uses the Level toolbar markup with the shared grid, snap, rotation and scale fields', async () => {
    await mount();
    expect(container.querySelector('.bb-level-toolbar')).not.toBeNull();
    for (const label of ['Grid', 'Rot', 'Scale']) {
      expect(field(label).querySelector('select')).not.toBeNull();
    }
    expect(container.querySelector('label.bb-toolbar-field input[type="checkbox"]')).toBeNull();
    // Top bar owns Grid size; Level panes only override visibility via Show → Grid.
    expect(field('Grid').querySelector('input[aria-label="Show grid"]')).toBeNull();
  });

  it('writes grid size to the shared editor state', async () => {
    await mount();
    const next = editor().gridIncrements.find((n) => n !== editor().gridSize);
    expect(next).toBeDefined();

    await chooseOption(field('Grid').querySelector('select'), next);

    expect(editor().gridSize).toBe(next);
  });

  it('starts with snap on and disables rotation and scale snap while snap is off', async () => {
    await mount();
    expect(editor().gridSnap).toBe(true);
    const rot = field('Rot').querySelector('select');
    const scale = field('Scale').querySelector('select');
    expect(rot.disabled).toBe(false);
    expect(scale.disabled).toBe(false);

    await act(async () => { editor().setGridSnap(false); });
    expect(editor().gridSnap).toBe(false);
    expect(rot.disabled).toBe(true);
    expect(scale.disabled).toBe(true);

    await act(async () => { editor().setGridSnap(true); });
    expect(editor().gridSnap).toBe(true);
    expect(rot.disabled).toBe(false);
    expect(scale.disabled).toBe(false);
  });

  it('starts with snap on even when saved settings left snap off', async () => {
    localStorage.setItem('bloodbound.editor.settings.v1', JSON.stringify({
      settingsSchema: 9,
      gridSnap: false,
    }));
    await mount();
    expect(editor().gridSnap).toBe(true);
  });
});
