// @vitest-environment jsdom
/**
 * Dropping a Project Art image in the Level Editor opens the floating preview.
 * Folder and collection targets still organize files.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  PROJECT_ART_ITEMS_DRAG_MIME,
} from '../editor/projectArt/projectArtDrag.js';
import {
  closeAllProjectArtFloats,
  getProjectArtFloatState,
} from '../editor/projectArt/projectArtFloatStore.js';
import {
  firstProjectArtItemForPreview,
  installLevelProjectArtPreviewDrop,
  isLevelProjectArtOrganizeDropTarget,
  openProjectArtFloatFromDrop,
  shouldPreviewProjectArtDrop,
} from '../editor/layout/levelProjectArtPreviewDrop.js';

function fakeTransfer(itemIds) {
  const payload = JSON.stringify({ itemIds });
  return {
    types: [PROJECT_ART_ITEMS_DRAG_MIME],
    dropEffect: 'none',
    getData: (type) => (type === PROJECT_ART_ITEMS_DRAG_MIME ? payload : ''),
  };
}

const crate = {
  id: 'art_crate',
  title: 'Crate',
  relativePath: 'Props/crate.png',
  source: 'local',
};

afterEach(() => {
  closeAllProjectArtFloats();
  document.body.innerHTML = '';
});

describe('level Project Art preview drop', () => {
  it('treats Project Art folders and collections as organize targets', () => {
    const folder = document.createElement('div');
    folder.className = 'bb-project-art__tree-row';
    const label = document.createElement('span');
    folder.appendChild(label);
    document.body.appendChild(folder);

    const collection = document.createElement('button');
    collection.className = 'bb-project-art__collection';
    document.body.appendChild(collection);

    const viewport = document.createElement('div');
    viewport.className = 'bb-viewport';
    document.body.appendChild(viewport);

    expect(isLevelProjectArtOrganizeDropTarget(label)).toBe(true);
    expect(isLevelProjectArtOrganizeDropTarget(collection)).toBe(true);
    expect(isLevelProjectArtOrganizeDropTarget(viewport)).toBe(false);
  });

  it('previews a drop on the viewport and leaves folder drops alone', () => {
    const viewport = document.createElement('div');
    const folder = document.createElement('div');
    folder.className = 'bb-project-art__tree-row';
    expect(shouldPreviewProjectArtDrop({
      dataTransfer: fakeTransfer(['art_crate']),
      target: viewport,
    })).toBe(true);
    expect(shouldPreviewProjectArtDrop({
      dataTransfer: fakeTransfer(['art_crate']),
      target: folder,
    })).toBe(false);
  });

  it('opens the floating preview for the first dropped library item', () => {
    const item = openProjectArtFloatFromDrop(fakeTransfer(['art_crate']), [crate]);
    expect(item?.id).toBe('art_crate');
    expect(getProjectArtFloatState().visible).toBe(true);
    expect(getProjectArtFloatState().item?.id).toBe('art_crate');
    expect(firstProjectArtItemForPreview(['missing', 'art_crate'], [crate])?.id).toBe('art_crate');
  });

  it('capture drop on the dock host opens the preview', () => {
    const host = document.createElement('div');
    const viewport = document.createElement('div');
    viewport.className = 'bb-viewport';
    host.appendChild(viewport);
    document.body.appendChild(host);
    const dispose = installLevelProjectArtPreviewDrop(host, { getItems: () => [crate] });

    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: fakeTransfer(['art_crate']) });
    viewport.dispatchEvent(drop);

    expect(getProjectArtFloatState().visible).toBe(true);
    expect(getProjectArtFloatState().item?.relativePath).toBe('Props/crate.png');
    dispose();
  });

  it('opens the preview at the drop point', () => {
    const host = document.createElement('div');
    const viewport = document.createElement('div');
    viewport.className = 'bb-viewport';
    host.appendChild(viewport);
    document.body.appendChild(host);
    const dispose = installLevelProjectArtPreviewDrop(host, { getItems: () => [crate] });

    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: fakeTransfer(['art_crate']) });
    Object.defineProperty(drop, 'clientX', { value: 480 });
    Object.defineProperty(drop, 'clientY', { value: 360 });
    viewport.dispatchEvent(drop);

    expect(getProjectArtFloatState().visible).toBe(true);
    expect(getProjectArtFloatState().x).toBe(456);
    expect(getProjectArtFloatState().y).toBe(344);
    dispose();
  });
});
