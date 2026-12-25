// @vitest-environment jsdom
/**
 * Project Art floating preview image right-click menu.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import {
  buttonByText,
  cleanupMounted,
  click,
  mount,
} from './helpers/reactTestUtils.js';

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    notify: vi.fn(),
    setStatus: vi.fn(),
    registry: { assets: [] },
    refreshRegistry: vi.fn(),
  }),
}));

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({ setWorkspace: vi.fn() }),
}));

const { ProjectArtFloatWindow } = await import('../editor/projectArt/ProjectArtFloatWindow.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { EditorContextMenuProvider } = await import('../ui/contextMenu/EditorContextMenu.jsx');
const { __testResetProjectArt } = await import('../editor/projectArt/projectArtStore.js');
const {
  clearSelectedRegion,
  setSelectedRegion,
} = await import('../editor/aiAssets/aiAssetsUiStore.js');

const item = {
  id: 'art_1',
  title: 'Hall',
  relativePath: 'rooms/hall.png',
  source: 'local',
};

const win = {
  id: 'preview_1',
  item,
  x: 40,
  y: 40,
  w: 320,
  h: 280,
};

function wrap(node) {
  return h(EditorDialogProvider, null, h(EditorContextMenuProvider, null, node));
}

function menuLabels() {
  return [...document.querySelectorAll('[role="menu"] [role="menuitem"]')]
    .map((el) => el.textContent.trim());
}

async function rightClickImage() {
  const img = document.querySelector('.bb-project-art-preview__img');
  if (!img) throw new Error('preview image not found');
  await act(async () => {
    img.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 80,
      clientY: 90,
    }));
  });
}

beforeEach(() => {
  __testResetProjectArt();
  clearSelectedRegion();
});

afterEach(async () => {
  await cleanupMounted();
});

describe('Project Art float image menu', () => {
  it('right-click on the image opens the Project Art image menu', async () => {
    await mount(wrap(h(ProjectArtFloatWindow, { win })));
    await rightClickImage();
    expect(menuLabels()).toEqual(expect.arrayContaining([
      'Open Preview',
      'Use as Reference',
      'Send to OpenArt',
    ]));
  });

  it('Select Region keeps the image menu closed', async () => {
    await mount(wrap(h(ProjectArtFloatWindow, { win })));
    const panel = document.querySelector('.bb-project-art-preview');
    await click(buttonByText(panel, 'Select Region'));
    await rightClickImage();
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it('Edit Region keeps the image menu closed', async () => {
    setSelectedRegion({
      itemId: item.id,
      relativePath: item.relativePath,
      title: item.title,
      x: 0.1,
      y: 0.1,
      width: 0.4,
      height: 0.3,
      naturalWidth: 100,
      naturalHeight: 80,
    });
    await mount(wrap(h(ProjectArtFloatWindow, { win })));
    const panel = document.querySelector('.bb-project-art-preview');
    await click(buttonByText(panel, 'Edit Region'));
    await rightClickImage();
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });
});
