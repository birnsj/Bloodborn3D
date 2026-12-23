// @vitest-environment jsdom
/**
 * The real Content Browser folder tree: what it lists, how selection / collapse behave, and that
 * its menus and dialogs send the right folder operation to the asset browser (`mutateFolders`).
 * The asset browser and layout are fakes with spies; dialogs and the context menu are real.
 * Folder-op logic itself is covered by contentFolders* tests. jsdom has no real drag-and-drop, so
 * dragging folders or asset tiles onto folders is NOT covered here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { buttonByText, cleanupMounted, click, mount, setValue } from './helpers/reactTestUtils.js';

const fake = vi.hoisted(() => ({
  folders: [],
  folderMeta: {},
  assets: [],
  contentFolder: 'Materials',
  patch: null,
  ensurePanel: null,
  mutateFolders: null,
  notify: null,
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    folders: fake.folders,
    folderMeta: fake.folderMeta,
    folderTree: null,
    registry: { schemaVersion: 1, assets: fake.assets, folderMeta: fake.folderMeta },
    mutateFolders: fake.mutateFolders,
    queryAssets: undefined,
    selectedAssetIds: [],
    notify: fake.notify,
  }),
}));

// Stateful so a click's `patch({ contentFolder })` really moves the open folder, as in the editor.
vi.mock('../editor/layout/LayoutContext.jsx', async () => {
  const { useState } = await import('react');
  return {
    useLayout: () => {
      const [contentFolder, setContentFolder] = useState(fake.contentFolder);
      return {
        layout: { contentFolder },
        patch: (next) => {
          fake.patch(next);
          if (next.contentFolder) setContentFolder(next.contentFolder);
        },
        ensurePanel: fake.ensurePanel,
      };
    },
  };
});

const { ContentBrowser } = await import('../editor/layout/ContentBrowser.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { EditorContextMenuProvider } = await import('../ui/contextMenu/EditorContextMenu.jsx');

beforeEach(() => {
  localStorage.clear();
  fake.folders = ['Meshes', 'Materials', 'Textures', 'Props', 'Props/Crates', 'Empty'];
  fake.folderMeta = {};
  fake.assets = [
    { id: 'a1', name: 'Crate A', folder: 'Props/Crates' },
    { id: 'a2', name: 'Crate B', folder: 'Props/Crates' },
    { id: 'a3', name: 'Wall', folder: 'Props' },
  ];
  fake.contentFolder = 'Materials';
  fake.patch = vi.fn();
  fake.ensurePanel = vi.fn();
  fake.mutateFolders = vi.fn(async (op) => ({ path: op.name || op.path }));
  fake.notify = vi.fn();
});

afterEach(async () => {
  await cleanupMounted();
  document.body.innerHTML = '';
});

async function mountBrowser() {
  return mount(
    h(EditorDialogProvider, null,
      h(EditorContextMenuProvider, null, h(ContentBrowser))),
  );
}

const folderNames = (c) => [...c.querySelectorAll('.bb-content-folder__name, .bb-content-category__name')].map((n) => n.textContent);
const rowFor = (c, name) => [...c.querySelectorAll('.bb-content-folder-row')]
  .find((r) => r.querySelector('.bb-content-folder__name, .bb-content-category__name')?.textContent === name) || null;
const buttonFor = (c, name) => rowFor(c, name)?.querySelector('.bb-content-folder, .bb-content-category');
const countFor = (c, name) => rowFor(c, name)?.querySelector('.bb-content-folder__count')?.textContent;
const selectedNames = (c) => [...c.querySelectorAll('.bb-content-folder.is-selected .bb-content-folder__name')].map((n) => n.textContent);

async function rightClick(el) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 30, clientY: 30 }));
  });
}
const menuItem = (label) => [...document.querySelectorAll('.bb-ctx-menu [role="menuitem"]')]
  .find((i) => i.textContent.trim().startsWith(label)) || null;
const dialogButton = (label) => [...document.querySelectorAll('.bb-dialog__footer button')]
  .find((b) => b.textContent.trim() === label) || null;

describe('Content Browser folder tree', () => {
  it('lists folders with nesting and the number of assets directly in each', async () => {
    const { container } = await mountBrowser();
    // Built-in folders are always added; check our own folders, in order, nested under their parent.
    const names = folderNames(container);
    expect(names.filter((n) => ['Props', 'Crates', 'Empty'].includes(n))).toEqual(['Props', 'Crates', 'Empty']);
    expect(countFor(container, 'Props')).toBe('1');
    expect(countFor(container, 'Crates')).toBe('2');
    expect(countFor(container, 'Empty')).toBe('0');
    expect(rowFor(container, 'Crates').style.paddingLeft).not.toBe(rowFor(container, 'Props').style.paddingLeft);
  });

  it('shows the open folder as selected', async () => {
    const { container } = await mountBrowser();
    expect(selectedNames(container)).toEqual(['Materials']);
  });

  it('search keeps a matching folder and its parents', async () => {
    const { container } = await mountBrowser();
    const input = container.querySelector('.bb-input--search');
    await setValue(input, 'crate');
    const names = folderNames(container);
    expect(names).toContain('Props');
    expect(names).toContain('Crates');
    expect(names).not.toContain('Materials');
    await setValue(input, '');
    expect(folderNames(container)).toContain('Materials');
  });

  it('a click opens the folder: sets the content folder and shows the Asset Viewer', async () => {
    const { container } = await mountBrowser();
    await click(buttonFor(container, 'Textures'));
    expect(fake.patch).toHaveBeenCalledWith({ contentFolder: 'Textures' });
    expect(fake.ensurePanel).toHaveBeenCalledWith('assetViewer');
    expect(selectedNames(container)).toEqual(['Textures']);
  });

  it('a plain click on a folder with children also collapses it, and the twist reopens it', async () => {
    const { container } = await mountBrowser();
    await click(buttonFor(container, 'Props'));
    expect(folderNames(container)).not.toContain('Crates');
    await click(rowFor(container, 'Props').querySelector('.bb-outliner-twist'));
    expect(folderNames(container)).toContain('Crates');
  });

  it('Ctrl-click adds folders to the selection and opens the last one', async () => {
    const { container } = await mountBrowser();
    await click(buttonFor(container, 'Meshes'));
    await click(buttonFor(container, 'Textures'), { ctrlKey: true });
    expect(selectedNames(container).sort()).toEqual(['Meshes', 'Textures']);
    expect(fake.patch).toHaveBeenLastCalledWith({ contentFolder: 'Textures' });
    // Modifier clicks never collapse a folder.
    await click(buttonFor(container, 'Props'), { ctrlKey: true });
    expect(folderNames(container)).toContain('Crates');
  });

  it('Collapse All hides nested folders, then Expand All shows root folders again', async () => {
    const { container } = await mountBrowser();
    await click(buttonByText(container, 'Collapse All'));
    expect(folderNames(container)).not.toContain('Crates');
    expect(buttonByText(container, 'Expand All')).not.toBeNull();
    await click(buttonByText(container, 'Expand All'));
    expect(buttonByText(container, 'Collapse All')).not.toBeNull();
    expect(folderNames(container)).toContain('Props');
  });

  it('the Collapse All state survives a remount', async () => {
    const first = await mountBrowser();
    await click(buttonByText(first.container, 'Collapse All'));
    await first.unmount();
    const second = await mountBrowser();
    expect(buttonByText(second.container, 'Expand All')).not.toBeNull();
    expect(folderNames(second.container)).not.toContain('Crates');
  });

  it('a category header groups the folders that follow it and shows no asset count', async () => {
    fake.folders = ['Meshes', 'Materials', 'Textures', 'Game Stuff', 'Props'];
    fake.folderMeta = { 'Game Stuff': { kind: 'category' } };
    const { container } = await mountBrowser();
    expect(container.querySelector('.bb-content-category__name').textContent).toBe('Game Stuff');
    expect(rowFor(container, 'Game Stuff').querySelector('.bb-content-folder__count')).toBeNull();
    expect(rowFor(container, 'Props').style.paddingLeft).not.toBe(rowFor(container, 'Game Stuff').style.paddingLeft);
  });
});

describe('Content Browser folder operations', () => {
  it('New creates a folder under the open folder after naming it in a dialog', async () => {
    fake.contentFolder = 'Props';
    const { container } = await mountBrowser();
    await click(buttonByText(container, 'New'));
    const input = document.querySelector('.bb-dialog__input');
    expect(input.value).toBe('New Folder');
    input.value = 'Barrels';
    await click(dialogButton('OK'));
    expect(fake.mutateFolders).toHaveBeenCalledWith({ type: 'create', parent: 'Props', name: 'Barrels' });
    // The new folder is opened.
    expect(fake.patch).toHaveBeenCalledWith({ contentFolder: 'Barrels' });
  });

  it('cancelling the name dialog creates nothing', async () => {
    const { container } = await mountBrowser();
    await click(buttonByText(container, 'New'));
    await click(dialogButton('Cancel'));
    expect(fake.mutateFolders).not.toHaveBeenCalled();
  });

  it('Category creates a top-level category', async () => {
    const { container } = await mountBrowser();
    await click(buttonByText(container, 'Category'));
    document.querySelector('.bb-dialog__input').value = 'Characters';
    await click(dialogButton('OK'));
    expect(fake.mutateFolders).toHaveBeenCalledWith({
      type: 'create', parent: null, name: 'Characters', kind: 'category',
    });
  });

  it('right-click on empty space offers New Folder and Add Category', async () => {
    const { container } = await mountBrowser();
    await rightClick(container.querySelector('.bb-content__body'));
    expect(menuItem('New Folder')).not.toBeNull();
    expect(menuItem('Add Category')).not.toBeNull();
    await click(menuItem('New Folder'));
    document.querySelector('.bb-dialog__input').value = 'Top';
    await click(dialogButton('OK'));
    expect(fake.mutateFolders).toHaveBeenCalledWith({ type: 'create', parent: null, name: 'Top' });
  });

  it('a folder menu opens the folder and Rename sends the new name', async () => {
    const { container } = await mountBrowser();
    await rightClick(rowFor(container, 'Empty'));
    expect(fake.patch).toHaveBeenCalledWith({ contentFolder: 'Empty' });
    await click(menuItem('Rename'));
    expect(document.querySelector('.bb-dialog__input').value).toBe('Empty');
    document.querySelector('.bb-dialog__input').value = 'Spare';
    await click(dialogButton('OK'));
    expect(fake.mutateFolders).toHaveBeenCalledWith({ type: 'rename', path: 'Empty', name: 'Spare' });
  });

  it('Delete on an empty folder asks first and then deletes it', async () => {
    const { container } = await mountBrowser();
    await rightClick(rowFor(container, 'Empty'));
    await click(menuItem('Delete'));
    expect(fake.mutateFolders).not.toHaveBeenCalled();
    await click(dialogButton('Delete'));
    expect(fake.mutateFolders).toHaveBeenCalledWith({ type: 'delete', path: 'Empty' });
  });

  it('cancelling the Delete confirmation deletes nothing', async () => {
    const { container } = await mountBrowser();
    await rightClick(rowFor(container, 'Empty'));
    await click(menuItem('Delete'));
    await click(dialogButton('Cancel'));
    expect(fake.mutateFolders).not.toHaveBeenCalled();
  });

  it('a folder holding assets, and built-in folders, cannot be deleted or renamed from the menu', async () => {
    const { container } = await mountBrowser();
    await rightClick(rowFor(container, 'Props'));
    expect(menuItem('Delete').disabled).toBe(true);
    expect(menuItem('Rename').disabled).toBe(false);
    await rightClick(rowFor(container, 'Textures'));
    expect(menuItem('Delete').disabled).toBe(true);
    expect(menuItem('Rename').disabled).toBe(true);
    expect(menuItem('Duplicate').disabled).toBe(true);
  });

  it('Duplicate asks first, then copies the folder structure beside the original', async () => {
    const { container } = await mountBrowser();
    await rightClick(rowFor(container, 'Crates'));
    await click(menuItem('Duplicate'));
    expect(fake.mutateFolders).not.toHaveBeenCalled();
    await click(dialogButton('Duplicate'));
    expect(fake.mutateFolders).toHaveBeenCalledWith({ type: 'copy', path: 'Props/Crates', parent: 'Props' });
  });

  it('Move Up and Move Down send reorder, and are disabled at the ends of the list', async () => {
    const { container } = await mountBrowser();
    await rightClick(rowFor(container, 'Materials'));
    expect(menuItem('Move Up').disabled).toBe(false);
    await click(menuItem('Move Up'));
    expect(fake.mutateFolders).toHaveBeenCalledWith({ type: 'reorder', path: 'Materials', direction: 'up' });

    await rightClick(rowFor(container, 'Meshes'));
    expect(menuItem('Move Up').disabled).toBe(true);
    await rightClick(rowFor(container, 'Empty'));
    expect(menuItem('Move Down').disabled).toBe(true);
  });

  it('a failed operation is reported through notify instead of throwing', async () => {
    fake.mutateFolders = vi.fn(async () => { throw new Error('Folder already exists'); });
    const { container } = await mountBrowser();
    await rightClick(rowFor(container, 'Empty'));
    await click(menuItem('Delete'));
    await click(dialogButton('Delete'));
    expect(fake.notify).toHaveBeenCalledWith('Folder already exists', { dialog: true });
  });
});
