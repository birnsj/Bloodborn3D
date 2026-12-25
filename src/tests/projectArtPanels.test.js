// @vitest-environment jsdom
/**
 * Project Art panel pieces (gallery, generation-references tray, preview detail):
 * rendered with spy callbacks to check what the user sees and what each click, key,
 * drag and drop sends on. These are the interactions that previously had only manual checks.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import {
  buttonByText,
  cleanupMounted,
  click,
  mount,
  setValue,
} from './helpers/reactTestUtils.js';

const store = vi.hoisted(() => ({
  updateItem: null,
  createPrompt: null,
  createReferenceSet: null,
  openFolder: null,
  selectOnly: null,
  openFloat: null,
  editImage: null,
  sendToGeneration: null,
  sendToMeshy: null,
  sendRegion: null,
}));

vi.mock('../editor/projectArt/projectArtStore.js', async (importOriginal) => {
  const real = await importOriginal();
  store.updateItem = vi.fn(async () => ({}));
  store.createPrompt = vi.fn(async () => ({ promptId: 'prompt_1' }));
  store.createReferenceSet = vi.fn(async () => ({}));
  store.openFolder = vi.fn(async () => {});
  store.selectOnly = vi.fn();
  return {
    ...real,
    projectArtUpdateItem: store.updateItem,
    projectArtCreatePrompt: store.createPrompt,
    projectArtCreateReferenceSet: store.createReferenceSet,
    openFolder: store.openFolder,
    selectOnly: store.selectOnly,
  };
});

vi.mock('../editor/projectArt/projectArtFloatStore.js', () => {
  store.openFloat = vi.fn();
  return { openProjectArtFloat: store.openFloat };
});

vi.mock('../editor/imageEdit/imageEditLaunch.js', async (importOriginal) => {
  const real = await importOriginal();
  store.editImage = vi.fn(() => true);
  return { ...real, editImage: store.editImage };
});

vi.mock('../editor/projectArt/generationHandoff.js', async (importOriginal) => {
  const real = await importOriginal();
  store.sendToGeneration = vi.fn(async () => ({ message: 'Sent to Generation' }));
  store.sendToMeshy = vi.fn(async () => ({ message: 'Sent to Meshy' }));
  store.sendRegion = vi.fn(async () => ({ message: 'Region sent' }));
  return {
    ...real,
    sendProjectArtToGeneration: store.sendToGeneration,
    sendProjectArtToMeshy: store.sendToMeshy,
    sendRegionToGeneration: store.sendRegion,
  };
});

vi.mock('../editor/canvas/useSendToWhiteboard.js', () => ({
  useSendToWhiteboard: () => ({
    sendArt: vi.fn(),
    sendUrl: vi.fn(),
    sendTexture: vi.fn(),
    artMenuItem: () => ({ id: 'send-whiteboard', label: 'Send to Whiteboard', disabled: false, onSelect: () => {} }),
    urlMenuItem: () => ({ id: 'send-whiteboard', label: 'Send to Whiteboard', disabled: false, onSelect: () => {} }),
    textureMenuItem: () => ({ id: 'send-whiteboard', label: 'Send to Whiteboard', disabled: false, onSelect: () => {} }),
  }),
}));

const { ArtGallery } = await import('../editor/projectArt/ProjectArtGallery.jsx');
const { GenerationReferencesTray } = await import('../editor/projectArt/GenerationReferencesTray.jsx');
const { ArtPreviewDetail } = await import('../editor/projectArt/ArtPreviewDetail.jsx');
const { PROJECT_ART_ITEMS_DRAG_MIME } = await import('../editor/projectArt/projectArtDrag.js');
const {
  clearGenerationReferences,
  getAiAssetsUiState,
  addGenerationReferences,
  clearSelectedRegion,
  setSelectedRegion,
} = await import('../editor/aiAssets/aiAssetsUiStore.js');

const itemA = { id: 'a', title: 'Hall', relativePath: 'rooms/hall.png', tags: ['gothic'] };
const itemB = { id: 'b', title: 'Crypt', relativePath: 'rooms/crypt.png' };
const driveItem = { id: 'g', title: 'Cloud', relativePath: 'drive/cloud.png', source: 'gdrive', driveFileId: 'f1' };
const lockedItem = { id: 'r', title: 'Locked', relativePath: 'rooms/locked.png', readOnly: true };

beforeEach(() => {
  for (const key of ['updateItem', 'createPrompt', 'createReferenceSet', 'openFolder', 'selectOnly', 'openFloat', 'editImage', 'sendToGeneration', 'sendToMeshy', 'sendRegion']) {
    store[key]?.mockClear();
  }
  clearGenerationReferences();
  clearSelectedRegion();
});
afterEach(async () => { await cleanupMounted(); });

function galleryProps(overrides = {}) {
  return {
    entries: [
      { type: 'dir', path: 'rooms/upper', name: 'upper' },
      { type: 'file', item: itemA },
      { type: 'file', item: itemB },
    ],
    selectedIds: [],
    busy: false,
    onSelectOnly: vi.fn(),
    onToggleCtrl: vi.fn(),
    onRangeShift: vi.fn(),
    onSelectAll: vi.fn(),
    onDeselectAll: vi.fn(),
    onSetSelection: vi.fn(),
    onOpenFolder: vi.fn(),
    onFolderContextMenu: vi.fn(),
    onItemContextMenu: vi.fn(),
    onBackgroundContextMenu: vi.fn(),
    onImportFiles: vi.fn(),
    onArtDragEnd: vi.fn(),
    notify: vi.fn(),
    ...overrides,
  };
}

const tile = (container, id) => container.querySelector(`[data-id="${id}"]`);

function dragEvent(type, dataTransfer) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  event.dataTransfer = dataTransfer;
  return event;
}

describe('Project Art gallery', () => {
  it('draws folders and image tiles, marks selection, and explains an empty folder', async () => {
    const { container } = await mount(h(ArtGallery, galleryProps({ selectedIds: ['b'] })));
    expect(container.querySelectorAll('.bb-project-art__folder-tile')).toHaveLength(1);
    expect(container.querySelectorAll('.bb-project-art__tile')).toHaveLength(2);
    expect(tile(container, 'a').classList.contains('is-selected')).toBe(false);
    expect(tile(container, 'b').classList.contains('is-selected')).toBe(true);
    expect(tile(container, 'b').textContent).toContain('✓');
    expect(tile(container, 'a').title).toContain('Hall');
    expect(tile(container, 'a').title).toContain('Tags: gothic');

    const empty = await mount(h(ArtGallery, galleryProps({ entries: [] })));
    expect(empty.container.textContent).toContain('No items — Import or drop images here.');
    const busy = await mount(h(ArtGallery, galleryProps({ entries: [], busy: true })));
    expect(busy.container.textContent).not.toContain('No items');
  });

  it('plain, Ctrl and Shift clicks select differently', async () => {
    const props = galleryProps();
    const { container } = await mount(h(ArtGallery, props));
    await click(tile(container, 'a'));
    expect(props.onSelectOnly).toHaveBeenLastCalledWith('a');
    await click(tile(container, 'b'), { ctrlKey: true });
    expect(props.onToggleCtrl).toHaveBeenLastCalledWith('b');
    await click(tile(container, 'b'), { metaKey: true });
    expect(props.onToggleCtrl).toHaveBeenCalledTimes(2);
    await click(tile(container, 'b'), { shiftKey: true });
    expect(props.onRangeShift).toHaveBeenLastCalledWith('b');
    expect(props.onSelectOnly).toHaveBeenCalledTimes(1);
  });

  it('double-clicking an image selects it and opens the Image Editor on it; folders open on click', async () => {
    const props = galleryProps();
    const { container } = await mount(h(ArtGallery, props));
    await act(async () => {
      tile(container, 'a').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    });
    expect(props.onSelectOnly).toHaveBeenLastCalledWith('a');
    expect(store.editImage).toHaveBeenCalledTimes(1);
    expect(store.editImage.mock.calls[0][0]).toMatchObject({ origin: 'projectArt', name: 'Hall', folder: 'rooms' });
    await click(container.querySelector('.bb-project-art__folder-tile'));
    expect(props.onOpenFolder).toHaveBeenLastCalledWith('rooms/upper');
  });

  it('Ctrl+A selects all and Escape deselects, but typing in a text field is left alone', async () => {
    const props = galleryProps();
    await mount(h(ArtGallery, props));
    const press = (target, key, init = {}) => act(async () => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
    });
    await press(document.body, 'a', { ctrlKey: true });
    expect(props.onSelectAll).toHaveBeenCalledTimes(1);
    await press(document.body, 'Escape');
    expect(props.onDeselectAll).toHaveBeenCalledTimes(1);

    const field = document.createElement('input');
    document.body.appendChild(field);
    await press(field, 'a', { ctrlKey: true });
    await press(field, 'Escape');
    field.remove();
    expect(props.onSelectAll).toHaveBeenCalledTimes(1);
    expect(props.onDeselectAll).toHaveBeenCalledTimes(1);
  });

  it('right-click routes to the item, folder or background handler', async () => {
    const props = galleryProps();
    const { container } = await mount(h(ArtGallery, props));
    const rightClick = (el) => act(async () => {
      el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    await rightClick(tile(container, 'a'));
    expect(props.onItemContextMenu).toHaveBeenCalledTimes(1);
    expect(props.onItemContextMenu.mock.calls[0][1]).toBe(itemA);
    await rightClick(container.querySelector('.bb-project-art__folder-tile'));
    expect(props.onFolderContextMenu).toHaveBeenCalledTimes(1);
    expect(props.onBackgroundContextMenu).not.toHaveBeenCalled();
    await rightClick(container.querySelector('.bb-project-art__gallery'));
    expect(props.onBackgroundContextMenu).toHaveBeenCalledTimes(1);
  });

  it('local and Drive images are draggable; Drive drags mark the copy-to-folder mime', async () => {
    const props = galleryProps({
      entries: [itemA, driveItem, lockedItem].map((item) => ({ type: 'file', item })),
    });
    const { container } = await mount(h(ArtGallery, props));
    expect(tile(container, 'a').draggable).toBe(true);
    expect(tile(container, 'g').draggable).toBe(true);
    expect(tile(container, 'r').draggable).toBe(true);
    const dt = { setData: vi.fn(), effectAllowed: '' };
    await act(async () => { tile(container, 'g').dispatchEvent(dragEvent('dragstart', dt)); });
    expect(dt.setData.mock.calls.some((c) => c[0] === PROJECT_ART_ITEMS_DRAG_MIME)).toBe(true);
    expect(dt.setData.mock.calls.some((c) => c[0] === 'application/x-bloodbound-project-art-gdrive')).toBe(true);
  });

  it('dragging a selected image drags the whole selection; an unselected one drags alone', async () => {
    const props = galleryProps({ selectedIds: ['a', 'b'] });
    const { container } = await mount(h(ArtGallery, props));
    const dt = { setData: vi.fn(), effectAllowed: '' };
    await act(async () => { tile(container, 'a').dispatchEvent(dragEvent('dragstart', dt)); });
    const payload = dt.setData.mock.calls.find((c) => c[0] === PROJECT_ART_ITEMS_DRAG_MIME)[1];
    expect(JSON.parse(payload)).toEqual({ itemIds: ['a', 'b'] });
    // copyMove: collections copy, Project Art folder rows move.
    expect(dt.effectAllowed).toBe('copyMove');

    const lone = galleryProps({ selectedIds: ['b'] });
    const second = await mount(h(ArtGallery, lone));
    const dt2 = { setData: vi.fn(), effectAllowed: '' };
    await act(async () => { tile(second.container, 'a').dispatchEvent(dragEvent('dragstart', dt2)); });
    const payload2 = dt2.setData.mock.calls.find((c) => c[0] === PROJECT_ART_ITEMS_DRAG_MIME)[1];
    expect(JSON.parse(payload2)).toEqual({ itemIds: ['a'] });

    await act(async () => { tile(container, 'a').dispatchEvent(dragEvent('dragend', dt)); });
    expect(props.onArtDragEnd).toHaveBeenCalledTimes(1);
  });

  it('dropping image files imports them; other drops are explained; internal drags are ignored', async () => {
    const props = galleryProps();
    const { container } = await mount(h(ArtGallery, props));
    const gallery = container.querySelector('.bb-project-art__gallery');
    const png = new File(['x'], 'a.png', { type: 'image/png' });
    const txt = new File(['x'], 'a.txt', { type: 'text/plain' });

    await act(async () => { gallery.dispatchEvent(dragEvent('drop', { types: ['Files'], files: [png, txt] })); });
    expect(props.onImportFiles).toHaveBeenCalledWith([png]);

    await act(async () => { gallery.dispatchEvent(dragEvent('drop', { types: ['Files'], files: [txt] })); });
    expect(props.notify).toHaveBeenCalledWith('Drop image files to import');
    expect(props.onImportFiles).toHaveBeenCalledTimes(1);

    await act(async () => {
      gallery.dispatchEvent(dragEvent('drop', { types: [PROJECT_ART_ITEMS_DRAG_MIME], files: [png] }));
    });
    expect(props.onImportFiles).toHaveBeenCalledTimes(1);
    expect(props.notify).toHaveBeenCalledTimes(1);
  });

  describe('marquee selection', () => {
    function rect(left, top, right, bottom) {
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }
    async function setup(overrides) {
      const props = galleryProps(overrides);
      const view = await mount(h(ArtGallery, props));
      const gallery = view.container.querySelector('.bb-project-art__gallery');
      gallery.getBoundingClientRect = () => rect(0, 0, 400, 300);
      tile(view.container, 'a').getBoundingClientRect = () => rect(10, 10, 60, 60);
      tile(view.container, 'b').getBoundingClientRect = () => rect(100, 10, 150, 60);
      const pointer = (target, type, x, y, init = {}) => act(async () => {
        target.dispatchEvent(new MouseEvent(type, {
          bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, ...init,
        }));
      });
      return { props, gallery, pointer, container: view.container };
    }

    it('dragging across tiles selects the ones touched, growing as the box grows', async () => {
      const { props, gallery, pointer } = await setup();
      await pointer(gallery, 'pointerdown', 0, 0);
      await pointer(gallery, 'pointermove', 70, 70);
      expect(props.onSetSelection).toHaveBeenLastCalledWith(['a']);
      await pointer(gallery, 'pointermove', 160, 70);
      expect(props.onSetSelection).toHaveBeenLastCalledWith(['a', 'b']);
      await pointer(gallery, 'pointerup', 160, 70);
      await pointer(gallery, 'pointermove', 0, 0);
      expect(props.onSetSelection).toHaveBeenCalledTimes(2);
    });

    it('Ctrl-drag keeps the existing selection and adds to it', async () => {
      const { props, gallery, pointer } = await setup({ selectedIds: ['b'] });
      await pointer(gallery, 'pointerdown', 0, 0, { ctrlKey: true });
      await pointer(gallery, 'pointermove', 70, 70, { ctrlKey: true });
      expect(props.onSetSelection).toHaveBeenLastCalledWith(['b', 'a']);
    });

    it('a press that starts on a tile never starts a marquee', async () => {
      const { props, container, pointer } = await setup();
      await pointer(tile(container, 'a'), 'pointerdown', 20, 20);
      await pointer(tile(container, 'a'), 'pointermove', 200, 200);
      expect(props.onSetSelection).not.toHaveBeenCalled();
    });

    it('a tiny twitch does not change the selection', async () => {
      const { props, gallery, pointer } = await setup();
      await pointer(gallery, 'pointerdown', 200, 200);
      await pointer(gallery, 'pointermove', 201, 201);
      expect(props.onSetSelection).not.toHaveBeenCalled();
    });
  });
});

describe('Generation references tray', () => {
  const refs = [
    { id: 'a', title: 'Hall', relativePath: 'rooms/hall.png' },
    { id: 'b', title: 'Crypt', relativePath: 'crypt.png' },
  ];
  function trayProps(overrides = {}) {
    return {
      refs,
      selectedItems: [],
      notify: vi.fn(),
      setStatus: vi.fn(),
      prompt: vi.fn(async () => 'My Set'),
      confirm: vi.fn(async () => true),
      openFromEvent: vi.fn(),
      ...overrides,
    };
  }

  it('shows the count and thumbnails, or a hint when empty', async () => {
    const { container } = await mount(h(GenerationReferencesTray, trayProps()));
    expect(container.querySelector('.bb-field-caption').textContent).toContain('(2)');
    expect(container.querySelectorAll('.bb-project-art__tray-thumb')).toHaveLength(2);
    const empty = await mount(h(GenerationReferencesTray, trayProps({ refs: [] })));
    expect(empty.container.textContent).toContain('Drop Project Art images here');
    expect(buttonByText(empty.container, 'Save Reference Set').disabled).toBe(true);
  });

  it('+ pins the selected items, and is disabled with no selection', async () => {
    const none = await mount(h(GenerationReferencesTray, trayProps()));
    expect(buttonByText(none.container, '+').disabled).toBe(true);

    const props = trayProps({ refs: [], selectedItems: [itemA, itemB] });
    const { container } = await mount(h(GenerationReferencesTray, props));
    await click(buttonByText(container, '+'));
    expect(getAiAssetsUiState().generationReferences.map((r) => r.id)).toEqual(['a', 'b']);
    expect(props.setStatus).toHaveBeenCalledWith('Added 2 reference(s)');
  });

  it('× removes just that reference', async () => {
    addGenerationReferences(refs);
    const { container } = await mount(h(GenerationReferencesTray, trayProps()));
    await click(container.querySelector('[aria-label="Remove Hall"]'));
    expect(getAiAssetsUiState().generationReferences.map((r) => r.id)).toEqual(['b']);
  });

  it('Save Reference Set asks for a name and saves the reference ids', async () => {
    const props = trayProps();
    const { container } = await mount(h(GenerationReferencesTray, props));
    await click(buttonByText(container, 'Save Reference Set'));
    expect(props.prompt).toHaveBeenCalledWith('Reference set name', { title: 'Save Reference Set', initialValue: 'Reference Set' });
    expect(store.createReferenceSet).toHaveBeenCalledWith({ name: 'My Set', itemIds: ['a', 'b'] });
    expect(props.setStatus).toHaveBeenCalledWith('Saved reference set “My Set”');
  });

  it('cancelling the name saves nothing, and a save failure is reported', async () => {
    const cancelled = trayProps({ prompt: vi.fn(async () => null) });
    const first = await mount(h(GenerationReferencesTray, cancelled));
    await click(buttonByText(first.container, 'Save Reference Set'));
    expect(store.createReferenceSet).not.toHaveBeenCalled();

    store.createReferenceSet.mockRejectedValueOnce(new Error('disk full'));
    const failing = trayProps();
    const second = await mount(h(GenerationReferencesTray, failing));
    await click(buttonByText(second.container, 'Save Reference Set'));
    expect(failing.notify).toHaveBeenCalledWith('disk full');
  });

  it('the background menu offers Add / Save / Clear, and Clear All asks before emptying the tray', async () => {
    addGenerationReferences(refs);
    const props = trayProps({ selectedItems: [itemA] });
    const { container } = await mount(h(GenerationReferencesTray, props));
    await act(async () => {
      container.querySelector('.bb-project-art__tray-head')
        .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    const items = props.openFromEvent.mock.calls[0][1];
    expect(items.map((i) => i.id)).toEqual(['add-selection', 'save-set', 'clear']);
    expect(items.every((i) => !i.disabled)).toBe(true);

    await act(async () => { await items.find((i) => i.id === 'clear').onSelect(); });
    expect(props.confirm).toHaveBeenCalledWith('Clear 2 generation reference(s)?', expect.objectContaining({ title: 'Clear References' }));
    expect(getAiAssetsUiState().generationReferences).toEqual([]);

    addGenerationReferences(refs);
    const declining = trayProps({ confirm: vi.fn(async () => false) });
    const second = await mount(h(GenerationReferencesTray, declining));
    await act(async () => {
      second.container.querySelector('.bb-project-art__tray-head')
        .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    await act(async () => { await declining.openFromEvent.mock.calls[0][1].find((i) => i.id === 'clear').onSelect(); });
    expect(getAiAssetsUiState().generationReferences).toHaveLength(2);
  });

  it('a thumbnail menu can open the image in the library or remove it', async () => {
    addGenerationReferences(refs);
    const props = trayProps();
    const { container } = await mount(h(GenerationReferencesTray, props));
    await act(async () => {
      container.querySelector('.bb-project-art__tray-thumb')
        .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    const items = props.openFromEvent.mock.calls[0][1];
    await act(async () => { await items.find((i) => i.id === 'open').onSelect(); });
    expect(store.openFolder).toHaveBeenCalledWith('rooms');
    expect(store.selectOnly).toHaveBeenCalledWith('a');
    await act(async () => { items.find((i) => i.id === 'remove').onSelect(); });
    expect(getAiAssetsUiState().generationReferences.map((r) => r.id)).toEqual(['b']);
  });
});

describe('Art preview detail', () => {
  const item = {
    id: 'a',
    title: 'Hall',
    relativePath: 'rooms/hall.png',
    tags: ['gothic', 'stone'],
    rating: 2,
    favorite: false,
    description: 'Big hall',
    createdAt: '2026-01-01T00:00:00Z',
    generationPrompt: 'a gothic hall',
    provenance: { provider: 'openart', model: 'model-x', generationId: 'gen-1' },
  };
  function detailProps(overrides = {}) {
    return {
      item,
      selectedItems: [],
      trayRefs: [],
      selectedTemplateId: null,
      currentFolder: 'rooms',
      collections: [],
      busy: false,
      notify: vi.fn(),
      setStatus: vi.fn(),
      openFromEvent: vi.fn(),
      runItemAction: vi.fn(),
      ...overrides,
    };
  }

  it('asks for a selection when there is no item', async () => {
    const { container } = await mount(h(ArtPreviewDetail, detailProps({ item: null })));
    expect(container.textContent).toContain('Select an image to preview.');
  });

  it('shows file details first, and the tabs switch between Details, Prompt and Generation', async () => {
    const { container } = await mount(h(ArtPreviewDetail, detailProps()));
    expect(container.querySelector('.bb-project-art-detail__filename').textContent).toBe('hall.png');
    expect(container.textContent).toContain('rooms');
    expect(container.querySelector('input.bb-input').value).toBe('gothic, stone');

    await click(buttonByText(container, 'Prompt'));
    expect(container.querySelector('textarea').value).toBe('a gothic hall');
    await click(buttonByText(container, 'Generation'));
    expect(container.textContent).toContain('model-x');
    expect(container.textContent).toContain('gen-1');
    expect(container.textContent).toContain('Generation References tray below the gallery');
    await click(buttonByText(container, 'Details'));
    expect(container.querySelector('input.bb-input').value).toBe('gothic, stone');
  });

  it('favorite and rating save immediately; clicking the current rating clears it', async () => {
    const { container } = await mount(h(ArtPreviewDetail, detailProps()));
    await click(container.querySelector('[aria-label="Add favorite"]'));
    expect(store.updateItem).toHaveBeenLastCalledWith('a', { favorite: true });
    expect(container.querySelector('[aria-label="Remove favorite"]')).not.toBeNull();

    const stars = container.querySelectorAll('.bb-project-art-detail__star');
    await click(stars[3]);
    expect(store.updateItem).toHaveBeenLastCalledWith('a', { rating: 4 });
    await click(container.querySelectorAll('.bb-project-art-detail__star')[3]);
    expect(store.updateItem).toHaveBeenLastCalledWith('a', { rating: 0 });
  });

  it('tags are split on commas and saved when the field loses focus', async () => {
    const { container } = await mount(h(ArtPreviewDetail, detailProps()));
    const tags = container.querySelector('input.bb-input');
    await setValue(tags, 'a, b ,, c');
    expect(store.updateItem).not.toHaveBeenCalled();
    await act(async () => { tags.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
    expect(store.updateItem).toHaveBeenLastCalledWith('a', { tags: ['a', 'b', 'c'] });
  });

  it('a failed save is reported, not swallowed', async () => {
    store.updateItem.mockRejectedValueOnce(new Error('read-only library'));
    const props = detailProps();
    const { container } = await mount(h(ArtPreviewDetail, props));
    await click(container.querySelector('[aria-label="Add favorite"]'));
    expect(props.notify).toHaveBeenCalledWith('read-only library');
  });

  it('busy disables saving and sending', async () => {
    const { container } = await mount(h(ArtPreviewDetail, detailProps({ busy: true })));
    expect(container.querySelector('[aria-label="Add favorite"]').disabled).toBe(true);
    expect(buttonByText(container, 'Send to OpenArt').disabled).toBe(true);
    expect(buttonByText(container, 'Use as Reference').disabled).toBe(true);
    expect(buttonByText(container, 'Select Region').disabled).toBe(true);
  });

  it('Save Prompt needs text, saves it on the image and records a prompt', async () => {
    const props = detailProps();
    const { container } = await mount(h(ArtPreviewDetail, props));
    await click(buttonByText(container, 'Prompt'));
    const save = buttonByText(container, 'Save Prompt');
    await setValue(container.querySelector('textarea'), '   ');
    expect(save.disabled).toBe(true);
    await setValue(container.querySelector('textarea'), 'a lit crypt');
    await click(buttonByText(container, 'Save Prompt'));
    expect(store.updateItem).toHaveBeenCalledWith('a', { generationPrompt: 'a lit crypt' });
    expect(store.createPrompt).toHaveBeenCalledWith(expect.objectContaining({
      promptText: 'a lit crypt', itemIds: ['a'],
    }));
    expect(props.setStatus).toHaveBeenCalledWith('Prompt saved with image');
  });

  it('Send to OpenArt sends the working prompt, the target images and the tray', async () => {
    const trayRefs = [{ id: 't', title: 'T', relativePath: 't.png' }];
    const props = detailProps({ trayRefs });
    const { container } = await mount(h(ArtPreviewDetail, props));
    await click(buttonByText(container, 'Send to OpenArt'));
    expect(store.sendToGeneration).toHaveBeenCalledTimes(1);
    const args = store.sendToGeneration.mock.calls[0][0];
    expect(args.promptText).toBe('a gothic hall');
    expect(args.items).toEqual([item]);
    expect(args.trayRefs).toBe(trayRefs);
    expect(args.folderPath).toBe('rooms');
    expect(props.setStatus).toHaveBeenCalledWith('Sent to Generation');
  });

  it('with several images selected, they are all sent', async () => {
    const props = detailProps({ selectedItems: [item, { ...item, id: 'b', title: 'Crypt' }] });
    const { container } = await mount(h(ArtPreviewDetail, props));
    await click(buttonByText(container, 'Send to OpenArt'));
    expect(store.sendToGeneration.mock.calls[0][0].items.map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('Use as Reference pins the image in the tray', async () => {
    const props = detailProps();
    const { container } = await mount(h(ArtPreviewDetail, props));
    await click(buttonByText(container, 'Use as Reference'));
    expect(getAiAssetsUiState().generationReferences.map((r) => r.id)).toEqual(['a']);
    expect(props.setStatus).toHaveBeenCalledWith('Added to Generation References');
  });

  it('Send to Meshy sends the item; Send Region needs a region first', async () => {
    const props = detailProps();
    const { container } = await mount(h(ArtPreviewDetail, props));
    expect(buttonByText(container, 'Send Region to OpenArt').disabled).toBe(true);
    await click(buttonByText(container, 'Send to Meshy'));
    expect(store.sendToMeshy).toHaveBeenCalledWith(expect.objectContaining({ item, region: null, folderPath: 'rooms' }));
    expect(props.notify).toHaveBeenCalledWith('Sent to Meshy');
  });

  it('Select Region toggles drawing mode', async () => {
    const { container } = await mount(h(ArtPreviewDetail, detailProps()));
    const button = buttonByText(container, 'Select Region');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    await click(button);
    const active = buttonByText(container, 'Drawing… (drag on image)');
    expect(active.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('.bb-project-art-detail__region-mode')).not.toBeNull();
  });

  it('Edit Region appears after a selection and turns on corner editing', async () => {
    setSelectedRegion({
      itemId: 'a',
      relativePath: 'hall.png',
      title: 'Hall',
      x: 0.1,
      y: 0.1,
      width: 0.4,
      height: 0.3,
      naturalWidth: 100,
      naturalHeight: 80,
    });
    const { container } = await mount(h(ArtPreviewDetail, detailProps()));
    const edit = buttonByText(container, 'Edit Region');
    expect(edit).not.toBeNull();
    await click(edit);
    const active = buttonByText(container, 'Editing corners…');
    expect(active.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('.bb-project-art-detail__hero-stage.is-editing')).not.toBeNull();
  });

  it('right-click on the preview image opens the image menu', async () => {
    const props = detailProps();
    const { container } = await mount(h(ArtPreviewDetail, props));
    await act(async () => {
      container.querySelector('.bb-project-art-detail__preview').dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 30 }),
      );
    });
    expect(props.openFromEvent).toHaveBeenCalledTimes(1);
    const items = props.openFromEvent.mock.calls[0][1];
    expect(items.some((entry) => entry.label === 'Open Preview')).toBe(true);
    expect(items.some((entry) => entry.label === 'Use as Reference')).toBe(true);
  });

  it('Select Region and Edit Region keep the preview image menu closed', async () => {
    const props = detailProps();
    const { container } = await mount(h(ArtPreviewDetail, props));
    const rightClick = async () => {
      await act(async () => {
        container.querySelector('.bb-project-art-detail__preview').dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
        );
      });
    };
    await click(buttonByText(container, 'Select Region'));
    await rightClick();
    expect(props.openFromEvent).not.toHaveBeenCalled();
  });

  it('Edit Region keeps the preview image menu closed', async () => {
    setSelectedRegion({
      itemId: 'a',
      relativePath: 'rooms/hall.png',
      title: 'Hall',
      x: 0.1,
      y: 0.1,
      width: 0.4,
      height: 0.3,
      naturalWidth: 100,
      naturalHeight: 80,
    });
    const props = detailProps();
    const { container } = await mount(h(ArtPreviewDetail, props));
    await click(buttonByText(container, 'Edit Region'));
    await act(async () => {
      container.querySelector('.bb-project-art-detail__preview').dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      );
    });
    expect(props.openFromEvent).not.toHaveBeenCalled();
  });

  it('a different item resets the tab to Details and reloads the fields', async () => {
    const view = await mount(h(ArtPreviewDetail, detailProps()));
    await click(buttonByText(view.container, 'Prompt'));
    await view.rerender(h(ArtPreviewDetail, detailProps({
      item: { ...item, id: 'z', relativePath: 'z.png', title: 'Zed', tags: ['new'] },
    })));
    expect(view.container.querySelector('.bb-project-art-detail__filename').textContent).toBe('z.png');
    expect(view.container.querySelector('input.bb-input').value).toBe('new');
  });
});
