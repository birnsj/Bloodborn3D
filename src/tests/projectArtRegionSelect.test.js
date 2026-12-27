// @vitest-environment jsdom
/** Project Art floating preview: Select Region / Edit Region / Clear Region keep the store in step. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, StrictMode } from 'react';
import { buttonByText, cleanupMounted, click, mount } from './helpers/reactTestUtils.js';

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    notify: vi.fn(), setStatus: vi.fn(), registry: { assets: [] }, refreshRegistry: vi.fn(),
  }),
}));
vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({ setWorkspace: vi.fn() }),
}));

const { ProjectArtFloatWindow } = await import('../editor/projectArt/ProjectArtFloatWindow.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { EditorContextMenuProvider } = await import('../ui/contextMenu/EditorContextMenu.jsx');
const { __testResetProjectArt } = await import('../editor/projectArt/projectArtStore.js');
const { clearSelectedRegion, getAiAssetsUiState } = await import('../editor/aiAssets/aiAssetsUiStore.js');

const win = {
  id: 'preview_1',
  item: { id: 'art_1', title: 'Hall', relativePath: 'rooms/hall.png', source: 'local' },
  x: 40,
  y: 40,
  w: 320,
  h: 280,
};

const pointer = (target, type, x, y) => act(async () => {
  target.dispatchEvent(new MouseEvent(type, {
    bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y,
  }));
});

beforeEach(() => {
  __testResetProjectArt();
  clearSelectedRegion();
});

afterEach(async () => {
  await cleanupMounted();
});

describe('Project Art float region', () => {
  it('draws, moves a corner and clears a region', async () => {
    await mount(h(StrictMode, null, h(EditorDialogProvider, null,
      h(EditorContextMenuProvider, null, h(ProjectArtFloatWindow, { win })))));
    const panel = document.querySelector('.bb-project-art-preview');
    const img = panel.querySelector('img');
    Object.defineProperties(img, {
      naturalWidth: { value: 100 },
      naturalHeight: { value: 100 },
      clientWidth: { value: 100 },
      clientHeight: { value: 100 },
    });
    img.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
    await act(async () => { img.dispatchEvent(new Event('load')); });

    const stage = panel.querySelector('.bb-project-art-preview__stage');
    await click(buttonByText(panel, 'Select Region'));
    await pointer(stage, 'pointerdown', 10, 20);
    await pointer(stage, 'pointermove', 60, 80);
    await pointer(stage, 'pointerup', 60, 80);
    expect(getAiAssetsUiState().selectedRegion).toMatchObject({ itemId: 'art_1', x: 0.1, y: 0.2 });

    await click(buttonByText(panel, 'Edit Region'));
    const before = getAiAssetsUiState().selectedRegion;
    const corner = panel.querySelector('button[aria-label="Move NW corner"]');
    await pointer(corner, 'pointerdown', 10, 20);
    await pointer(corner, 'pointermove', 5, 5);
    await pointer(corner, 'pointerup', 5, 5);
    expect(getAiAssetsUiState().selectedRegion).not.toEqual(before);

    await click(buttonByText(panel, 'Clear Region'));
    expect(getAiAssetsUiState().selectedRegion).toBeNull();
    expect(buttonByText(panel, 'Edit Region') || null).toBeNull();
  });

  it('shows no hover card over the window or picture, only on controls', async () => {
    await mount(h(EditorDialogProvider, null,
      h(EditorContextMenuProvider, null, h(ProjectArtFloatWindow, { win }))));
    const panel = document.querySelector('.bb-project-art-preview');
    expect(panel.hasAttribute('data-bb-help')).toBe(false);
    expect(panel.querySelector('.bb-project-art-preview__stage').hasAttribute('data-bb-help')).toBe(false);
    expect(buttonByText(panel, 'Select Region').getAttribute('data-bb-help')).toBe('projectArt.region.select');
  });
});
