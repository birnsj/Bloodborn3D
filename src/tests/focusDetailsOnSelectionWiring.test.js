// @vitest-environment jsdom
/**
 * FocusDetailsOnSelection switches the Level dock to Details when selection appears.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';

const editorState = { selectedActorIds: [] };
const assetState = { selectedAssetId: null };
const detailsPanel = { api: { setActive: vi.fn() } };
const dockApi = {
  getPanel: (id) => (id === 'details' ? detailsPanel : null),
};

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => editorState,
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => assetState,
}));

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({
    dockApiRef: { current: dockApi },
    persistDockLayout: vi.fn(),
  }),
}));

const { FocusDetailsOnSelection } = await import('../editor/layout/FocusDetailsOnSelection.jsx');

afterEach(async () => {
  await cleanupMounted();
  editorState.selectedActorIds = [];
  assetState.selectedAssetId = null;
  detailsPanel.api.setActive.mockClear();
});

describe('FocusDetailsOnSelection wiring', () => {
  it('activates Details when an actor is selected, and leaves World Settings alone when nothing is selected', async () => {
    const view = await mount(h(FocusDetailsOnSelection, { dockReady: true }));
    expect(detailsPanel.api.setActive).not.toHaveBeenCalled();

    editorState.selectedActorIds = ['wall_n'];
    await view.rerender(h(FocusDetailsOnSelection, { dockReady: true }));
    expect(detailsPanel.api.setActive).toHaveBeenCalledTimes(1);

    await view.rerender(h(FocusDetailsOnSelection, { dockReady: true }));
    expect(detailsPanel.api.setActive).toHaveBeenCalledTimes(1);
  });

  it('activates Details when an asset is selected', async () => {
    const view = await mount(h(FocusDetailsOnSelection, { dockReady: true }));
    assetState.selectedAssetId = 'tex_studio';
    await view.rerender(h(FocusDetailsOnSelection, { dockReady: true }));
    expect(detailsPanel.api.setActive).toHaveBeenCalledTimes(1);
  });
});
