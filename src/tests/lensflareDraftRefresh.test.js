// @vitest-environment jsdom
/**
 * Light Works unsaved edits survive an asset registry refresh. Mocked editor contexts and canvases.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';

const browser = { registry: null, revision: 0 };
const getLensflareDefinition = vi.fn(async () => ({ id: 'flare_a', name: 'Saved name', elements: [] }));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: browser.registry,
    revision: browser.revision,
    getLensflareDefinition,
    selectAsset: () => {},
  }),
}));
vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({ selectedActorIds: [], world: null, updateSelectedLight: () => {} }),
}));
vi.mock('../editor/layout/LayoutContext.jsx', () => ({ useLayout: () => ({ setWorkspace: () => {} }) }));
vi.mock('../ui/dialogs/EditorDialogContext.jsx', () => ({ useEditorDialogs: () => ({ prompt: async () => null }) }));
vi.mock('../editor/lensflare/LensflarePreviewCanvas.jsx', () => ({ LensflarePreviewCanvas: () => null }));
vi.mock('../editor/lensflare/LensflareGeneratePreview.jsx', () => ({ LensflareGeneratePreview: () => null }));
vi.mock('../editor/layout/MeasuringDisplayChip.jsx', () => ({ MeasuringStageChrome: ({ children }) => children ?? null }));

const { LensflareWorkspace } = await import('../editor/lensflare/LensflareWorkspace.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const registryWithFlare = () => ({
  folders: [],
  assets: [{ id: 'flare_a', kind: 'lensflare', name: 'Saved name', path: 'Lensflares/flare_a.json' }],
});

let container;
let root;

async function render() {
  await act(async () => { root.render(h(LensflareWorkspace)); });
}

const nameField = () => [...container.querySelectorAll('input')].find((input) => input.type === 'text');

beforeEach(async () => {
  browser.registry = registryWithFlare();
  browser.revision = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await render();
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  document.body.replaceChildren();
});

describe('Light Works draft', () => {
  it('keeps unsaved edits when the asset registry refreshes', async () => {
    expect(nameField().value).toBe('Saved name');
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    await act(async () => {
      setValue.call(nameField(), 'Edited name');
      nameField().dispatchEvent(new Event('input', { bubbles: true }));
    });

    browser.registry = registryWithFlare();
    browser.revision = 1;
    await render();

    expect(nameField().value).toBe('Edited name');
  });
});
