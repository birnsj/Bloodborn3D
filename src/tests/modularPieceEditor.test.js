/** @vitest-environment jsdom */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConvexBrushComponent } from '../components/ConvexBrushComponent.js';
import { Actor } from '../core/Actor.js';
import { captureBrushPiece } from '../editor/modularPieces/captureBrush.js';
import { createDraftStore, createPieceRow, rowName, rowErrors } from '../editor/modularPieces/draftStore.js';
import ModularPieceWindow from '../editor/modularPieces/ModularPieceWindow.jsx';
import { PieceList } from '../editor/modularPieces/PieceList.jsx';
import { createLazyThumbnailRenderer, ISOMETRIC_YAW, previewYaw } from '../editor/modularPieces/thumbnailRenderer.js';
import { PYRAMID } from './fixtures/modularPieceGeometry.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// The editor services the floating window reads; the list and its shortcuts stay real.
vi.mock('../io/projectsClient.js', () => ({ fetchActiveProject: async () => ({ id: 'keys' }) }));
const savedPieces = vi.hoisted(() => ({ partials: [], failed: [] }));
vi.mock('../editor/modularPieces/existingPieces.js', () => ({
  loadExistingModularPieces: async () => ({ partials: savedPieces.partials, failed: savedPieces.failed }),
}));
vi.mock('../editor/modularPieces/measurePreviewMaps.js', async (importOriginal) => ({
  ...(await importOriginal()),
  loadMeasurePreviewMaps: () => {},
}));
vi.mock('../editor/EditorContext.jsx', () => ({ useEditor: () => ({ world: null, selectedActorIds: [] }) }));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({ registry: { folders: [], assets: [] }, refreshRegistry: async () => {} }),
}));
vi.mock('../ui/dialogs/EditorDialogContext.jsx', () => ({ useEditorDialogs: () => ({ confirm: async () => false }) }));

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
  };
}

describe('modular piece draft list', () => {
  it('names rows from dimensions until the name is overridden', () => {
    const store = createDraftStore();
    const id = store.addRow();
    const row = () => store.getSnapshot().rows[0];
    expect(rowName(row())).toBe('Box_128x128x128');
    store.updateRows([id], { params: { depth: 32, height: 256 } });
    expect(rowName(row())).toBe('Box_128x256x32');
    store.updateRows([id], { name: 'Doorframe' });
    store.updateRows([id], { params: { width: 64 } });
    expect(rowName(row())).toBe('Doorframe');
    store.updateRows([id], { autoName: true });
    expect(rowName(row())).toBe('Box_64x256x32');
  });

  it('carries shared dimensions across a shape change', () => {
    const store = createDraftStore();
    const id = store.addRow({ params: { width: 256, height: 256, depth: 32 } });
    store.updateRows([id], { shape: 'arch' });
    expect(rowName(store.getSnapshot().rows[0])).toBe('Arch_256x256x32');
    const fresh = store.addRow();
    store.updateRows([fresh], { shape: 'arch' });
    expect(rowName(store.getSnapshot().rows[1])).toBe('Arch_256x256x32');
  });

  it('duplicates, deletes and bulk edits as single undo steps', () => {
    const store = createDraftStore();
    const first = store.addRow();
    store.addRow({ shape: 'cylinder' });
    store.addRow({ shape: 'sphere' });
    store.select(first, { checked: true });
    store.select(store.getSnapshot().rows[1].id, { checked: true, range: true });
    expect(store.getSnapshot().selected.size).toBe(2);

    store.duplicateSelected();
    expect(store.getSnapshot().rows.map((r) => r.shape))
      .toEqual(['box', 'box', 'cylinder', 'cylinder', 'sphere']);
    expect(store.getSnapshot().selected.size).toBe(2);

    store.updateRows([...store.getSnapshot().selected], { color: '#FF0000' }, 'Set color');
    expect(store.getSnapshot().rows.filter((r) => r.color === '#ff0000')).toHaveLength(2);
    store.undo();
    expect(store.getSnapshot().rows.filter((r) => r.color === '#ff0000')).toHaveLength(0);

    store.deleteSelected();
    expect(store.getSnapshot().rows).toHaveLength(3);
    store.undo();
    expect(store.getSnapshot().rows).toHaveLength(5);
  });

  it('turns one drag into one undo step and does not clamp through small typed values', () => {
    const store = createDraftStore();
    const id = store.addRow({ shape: 'arch' });
    const riseBefore = store.getSnapshot().rows[0].params.rise;
    store.previewRow(id, { params: { width: 2 } });
    store.previewRow(id, { params: { width: 256 } });
    expect(store.getSnapshot().rows[0].params.rise).toBe(riseBefore);
    store.previewRow(id, { params: { width: 300 } });
    store.commitPreview();
    store.undo();
    expect(store.getSnapshot().rows[0].params.width).toBe(256);
    store.redo();
    expect(store.getSnapshot().rows[0].params.width).toBe(300);
  });

  it('keeps the list between sessions', () => {
    const storage = memoryStorage();
    const store = createDraftStore({ storage, key: 'k' });
    store.addRow({ color: '#123456', autoName: false, name: 'Pillar', grid: { measure: '1024' } });
    store.markExported([{ rowId: store.getSnapshot().rows[0].id, prefabId: 'prefab_a', folder: 'Engine Content/Modular Pieces' }]);
    const reopened = createDraftStore({ storage, key: 'k' }).getSnapshot();
    expect(reopened.rows[0]).toMatchObject({ name: 'Pillar', color: '#123456', exports: [{ prefabId: 'prefab_a' }] });
    expect(reopened.rows[0].grid).toMatchObject({ style: 'measure', measure: '1024' });
    expect(createDraftStore({ storage: memoryStorage() }).getSnapshot().rows).toEqual([]);
  });

  it('keeps export links through undo and redo of edits and deletes', () => {
    const storage = memoryStorage();
    const store = createDraftStore({ storage, key: 'k' });
    const id = store.addRow();
    store.updateRows([id], { params: { width: 256 } });
    store.markExported([{ rowId: id, prefabId: 'prefab_a', folder: 'Engine Content/Modular Pieces' }]);
    const links = [{ prefabId: 'prefab_a', folder: 'Engine Content/Modular Pieces' }];
    const row = () => store.getSnapshot().rows[0];

    store.undo();
    expect(row().params.width).toBe(128);
    expect(row().exports).toEqual(links);
    store.redo();
    expect(row().exports).toEqual(links);

    store.select(id, { checked: true });
    store.deleteSelected();
    store.undo();
    expect(row().exports).toEqual(links);
    expect(createDraftStore({ storage, key: 'k' }).getSnapshot().rows[0].exports).toEqual(links);
  });

  it('does not let undo take a reload back', () => {
    const store = createDraftStore();
    store.addRow({ name: 'Loose', autoName: false });
    const saved = {
      id: 'prefab_wall',
      shape: 'box',
      exports: [{ prefabId: 'prefab_wall', folder: 'Engine Content/Modular Pieces' }],
    };

    store.syncSavedPieces([saved]);
    expect(store.getSnapshot()).toMatchObject({ canUndo: false, canRedo: false });
    store.undo();
    expect(store.getSnapshot().rows).toHaveLength(2);

    // A reload that finds nothing new leaves the history usable.
    store.updateRows(['prefab_wall'], { params: { width: 300 } });
    store.syncSavedPieces([saved]);
    expect(store.getSnapshot().canUndo).toBe(true);
  });

  it('reports invalid dimensions instead of silently changing them', () => {
    const row = createPieceRow({ params: { width: 0 } });
    expect(rowErrors(row)[0]).toMatch(/Width/);
  });
});

describe('modular piece capture from a convex brush', () => {
  const brushActor = (geometry, scale = { x: 1, y: 1, z: 1 }) => {
    const actor = new Actor({ name: 'Spire' });
    actor.transform.scale = scale;
    actor.addComponent(new ConvexBrushComponent({ geometry, color: '#336699' }));
    return actor;
  };

  it('bakes actor scale into a custom piece that survives a reopen', () => {
    const captured = captureBrushPiece([brushActor(PYRAMID, { x: 2, y: 1, z: -1 })]);
    expect(captured.ok).toBe(true);
    const storage = memoryStorage();
    createDraftStore({ storage, key: 'k' }).addRow(captured.row);
    const row = createDraftStore({ storage, key: 'k' }).getSnapshot().rows[0];
    expect(rowErrors(row)).toEqual([]);
    expect(rowName(row)).toBe('Custom_320x128x128');
    expect(row.color).toBe('#336699');
    expect(Math.min(...row.params.geometry.vertices.map((v) => v.p[1]))).toBe(0);
  });

  it('refuses anything that is not one valid convex brush, with a reason', () => {
    expect(captureBrushPiece([]).message).toMatch(/Select one/);
    expect(captureBrushPiece([new Actor({ name: 'Lamp' })]).message).toMatch(/not a Convex Brush/);
    const dented = structuredClone(PYRAMID);
    dented.vertices[2].p = [150, 10, 130];
    expect(captureBrushPiece([brushActor(dented)]).ok).toBe(false);

    const sides = 40;
    const ring = (y) => Array.from({ length: sides }, (_, i) => ({
      id: `v${y}_${i}`,
      p: [500 * Math.cos((2 * Math.PI * i) / sides), y, 500 * Math.sin((2 * Math.PI * i) / sides)],
    }));
    const prism = {
      vertices: [...ring(0), ...ring(100)],
      faces: [
        { id: 'f0', loop: ring(0).map((v) => v.id) },
        { id: 'f1', loop: ring(100).map((v) => v.id).reverse() },
        ...ring(0).map((v, i) => ({
          id: `f${i + 2}`,
          loop: [v.id, `v100_${i}`, `v100_${(i + 1) % sides}`, `v0_${(i + 1) % sides}`],
        })),
      ],
    };
    expect(captureBrushPiece([brushActor(prism)]).message).toMatch(/exceeds limits/);
  });
});

describe('modular piece preview renderer', () => {
  it('creates its context on first draw, releases it, and reports a missing WebGL once', () => {
    const inner = { draw: vi.fn(), dispose: vi.fn() };
    const create = vi.fn(() => inner);
    const handle = createLazyThumbnailRenderer(null, create);
    expect(create).not.toHaveBeenCalled();
    handle.draw('canvas', 'row', { isometric: true });
    handle.draw('canvas', 'row', { yaw: 1, isometric: false });
    handle.release();
    handle.draw('canvas', 'row', { isometric: true });
    expect(create).toHaveBeenCalledTimes(2);
    expect(inner.dispose).toHaveBeenCalledTimes(1);

    const unavailable = vi.fn();
    const broken = createLazyThumbnailRenderer(unavailable, () => null);
    broken.draw();
    broken.draw();
    expect(unavailable).toHaveBeenCalledTimes(1);
  });
});

describe('modular piece window shortcuts', () => {
  let container;
  let root;
  const levelKeys = vi.fn();

  const click = (element) => act(async () => { element.click(); });
  const press = (element, key, mods = {}) => act(async () => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...mods }));
  });
  const button = (label) => [...document.body.querySelectorAll('button')]
    .find((item) => item.textContent.trim() === label || item.getAttribute('aria-label') === label);
  const count = () => container.querySelector('.bb-modpiece__count').textContent;

  async function openWindow() {
    window.localStorage.clear();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => { root.render(React.createElement(ModularPieceWindow)); });
  }

  async function openWithOneSelectedPiece() {
    await openWindow();
    await click(button('Add Piece'));
    await click(container.querySelector('.bb-modpiece__row [type="checkbox"]'));
    window.addEventListener('keydown', levelKeys);
  }

  afterEach(async () => {
    window.removeEventListener('keydown', levelKeys);
    levelKeys.mockClear();
    await act(async () => root?.unmount());
    container?.remove();
  });

  it('says which saved pieces could not be read when the window opens', async () => {
    savedPieces.failed = ['Broken', 'Missing'];
    try {
      await openWindow();
      expect(container.querySelector('.bb-modpiece__status').textContent).toBe('Could not read 2 saved pieces.');
    } finally {
      savedPieces.failed = [];
    }
  });

  it('uses the shared editor title, action bar order, and buttons', async () => {
    await openWithOneSelectedPiece();
    const frame = container.querySelector('.bb-modpiece');
    expect(frame.querySelector('[data-bb-editor-identity="modularPieces"]')).toBeTruthy();
    const actions = [...frame.querySelectorAll('.bb-editor-actions__group button')];
    expect(actions.map((item) => item.getAttribute('aria-label'))).toEqual([
      'Export All', 'Export Selected', 'Undo', 'Redo',
      'Add Piece', 'Duplicate Selected', 'Delete Selected', 'Reload Pieces', 'Capture Brush',
    ]);
    expect(button('Export All').classList.contains('bb-btn--material-lg')).toBe(true);
    for (const item of frame.querySelectorAll('button:not(.bb-window-chrome *)')) {
      expect(item.matches('.bb-btn, .bb-input'), item.outerHTML.slice(0, 80)).toBe(true);
    }
  });

  it('leaves the list alone for keys pressed in the export dialog, which Escape closes', async () => {
    await openWithOneSelectedPiece();
    await click(button('Export All'));
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog.parentElement.contains(document.activeElement)).toBe(true);

    const cancel = button('Cancel');
    await press(cancel, 'Delete');
    await press(cancel, 'd', { ctrlKey: true });
    expect(count()).toBe('1 pieces');
    await press(document.activeElement, 'Escape');
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(levelKeys).not.toHaveBeenCalled();

    await press(document.activeElement, 'Delete');
    expect(count()).toBe('0 pieces');
    expect(levelKeys).not.toHaveBeenCalled();
  });

  it('closes the large preview with Escape and ignores list shortcuts while it is open', async () => {
    await openWithOneSelectedPiece();
    const thumb = container.querySelector('.bb-modpiece__thumb');
    await act(async () => { thumb.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
    const viewer = document.body.querySelector('.bb-modpiece-viewer');
    expect(viewer.contains(document.activeElement)).toBe(true);

    await press(document.activeElement, 'Delete');
    expect(count()).toBe('1 pieces');
    await press(document.activeElement, 'Escape');
    expect(document.body.querySelector('.bb-modpiece-viewer')).toBeNull();
    expect(container.querySelector('.bb-modpiece').contains(document.activeElement)).toBe(true);
    expect(levelKeys).not.toHaveBeenCalled();
  });
});

describe('modular piece list view', () => {
  let container;
  let root;

  afterEach(async () => {
    await act(async () => root?.unmount());
    container?.remove();
  });

  it('mounts only the visible rows and draws each through one shared renderer', async () => {
    const store = createDraftStore();
    for (let i = 0; i < 500; i += 1) store.addRow();
    const renderer = { draw: vi.fn() };
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(PieceList, {
        rows: store.getSnapshot().rows,
        selected: new Set(),
        store,
        renderer,
        scrollToEndToken: 0,
      }));
    });
    const mounted = container.querySelectorAll('.bb-modpiece__row').length;
    expect(mounted).toBeGreaterThan(0);
    expect(mounted).toBeLessThan(20);
    expect(renderer.draw).toHaveBeenCalledTimes(mounted);
    expect(renderer.draw.mock.calls[0][2]).toEqual({ yaw: previewYaw('box'), isometric: true });
    expect(previewYaw('ramp')).toBe(ISOMETRIC_YAW + Math.PI);
    expect(previewYaw('corner')).toBe(previewYaw('ramp'));
    expect(previewYaw('arch')).toBe(ISOMETRIC_YAW);
  });

  it('locks each preview to the isometric view and offers the measuring textures', async () => {
    const store = createDraftStore();
    store.addRow();
    const renderer = { draw: vi.fn() };
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(PieceList, {
        rows: store.getSnapshot().rows,
        selected: new Set(),
        store,
        renderer,
        scrollToEndToken: 0,
      }));
    });
    const lock = container.querySelector('.bb-modpiece__lock');
    expect(lock.getAttribute('aria-pressed')).toBe('true');
    expect(lock.querySelector('svg')).toBeTruthy();
    expect(lock.textContent.trim()).toBe('');
    expect(container.querySelector('[aria-label="Rotate preview"] svg')).toBeTruthy();
    expect(container.querySelector('[aria-label="Reset preview"] svg')).toBeTruthy();
    expect(container.querySelector('.bb-modpiece__thumb').classList.contains('is-locked')).toBe(true);
    const material = container.querySelector('[aria-label="Grid material"]');
    await act(async () => { material.click(); });
    expect([...document.body.querySelectorAll('[role="option"]')].map((option) => option.getAttribute('data-value')))
      .toEqual(['solid', '128', '256', '512', '1024', '2048', '4096', '1m']);
    expect([...document.body.querySelectorAll('[role="option"]')].map((option) => option.textContent.trim()))
      .toEqual(['Solid Color', 'Measure 128', 'Measure 256', 'Measure 512', 'Measure 1024', 'Measure 2048', 'Measure 4096', 'Measure 1M']);
    await act(async () => { material.click(); });
    await act(async () => { lock.click(); });
    expect(lock.getAttribute('aria-pressed')).toBe('false');
    expect(renderer.draw.mock.calls.at(-1)[2].isometric).toBe(false);
    const startYaw = renderer.draw.mock.calls.at(-1)[2].yaw;
    await act(async () => { container.querySelector('[aria-label="Rotate preview"]').click(); });
    expect(renderer.draw.mock.calls.at(-1)[2].yaw).toBeCloseTo(startYaw + Math.PI / 2);
    await act(async () => { container.querySelector('[aria-label="Reset preview"]').click(); });
    expect(container.querySelector('.bb-modpiece__lock').getAttribute('aria-pressed')).toBe('true');
    expect(renderer.draw.mock.calls.at(-1)[2]).toEqual({ yaw: previewYaw('box'), isometric: true });
  });

  it('offsets scrolled rows with padding so the grid dropdowns stay usable', async () => {
    const store = createDraftStore();
    for (let i = 0; i < 40; i += 1) store.addRow();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(PieceList, {
        rows: store.getSnapshot().rows,
        selected: new Set(),
        store,
        renderer: { draw: () => {} },
        scrollToEndToken: 0,
      }));
    });
    const scroller = container.querySelector('.bb-modpiece__scroll');
    scroller.scrollTop = 800;
    await act(async () => { scroller.dispatchEvent(new Event('scroll')); });
    const rowHost = container.querySelector('.bb-modpiece__spacer > div');
    expect(rowHost.style.transform).toBe('');
    expect(Number.parseFloat(rowHost.style.paddingTop)).toBeGreaterThan(0);
    expect(rowHost.querySelector('[aria-label="Grid material"]')).toBeTruthy();
  });

  it('applies the grid material chosen from the row menu', async () => {
    const store = createDraftStore();
    store.addRow();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(PieceList, {
        rows: store.getSnapshot().rows,
        selected: new Set(),
        store,
        renderer: { draw: () => {} },
        scrollToEndToken: 0,
      }));
    });
    const trigger = container.querySelector('[aria-label="Grid material"]');
    await act(async () => { trigger.click(); });
    const option = [...document.body.querySelectorAll('[role="option"]')]
      .find((item) => item.textContent === 'Measure 4096');
    expect(option).toBeTruthy();
    await act(async () => { option.click(); });
    await act(async () => {
      root.render(React.createElement(PieceList, {
        rows: store.getSnapshot().rows,
        selected: new Set(),
        store,
        renderer: { draw: () => {} },
        scrollToEndToken: 0,
      }));
    });
    expect(store.getSnapshot().rows[0].grid.measure).toBe('4096');
    expect(container.querySelector('[aria-label="Grid material"]').textContent).toContain('Measure 4096');
  });

  it('opens the larger preview from a double-click and keeps Rotate and Reset', async () => {
    const store = createDraftStore();
    const id = store.addRow();
    const renderer = { draw: vi.fn() };
    const opened = [];
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(PieceList, {
        rows: store.getSnapshot().rows,
        selected: new Set(),
        store,
        renderer,
        onOpenPreview: (rowId) => opened.push(rowId),
        scrollToEndToken: 0,
      }));
    });
    const thumb = container.querySelector('.bb-modpiece__thumb');
    await act(async () => { thumb.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
    expect(opened).toEqual([id]);

    const { PiecePreviewViewer } = await import('../editor/modularPieces/PiecePreviewViewer.jsx');
    await act(async () => {
      root.render(React.createElement(PiecePreviewViewer, {
        row: store.getSnapshot().rows[0],
        renderer,
        onClose: () => {},
      }));
    });
    expect(document.body.querySelector('.bb-modpiece-viewer__canvas')).toBeTruthy();
    expect(document.body.querySelector('[aria-label="Unlock preview"] svg')).toBeTruthy();
    expect(document.body.querySelector('[aria-label="Rotate preview"] svg')).toBeTruthy();
    expect(document.body.querySelector('[aria-label="Reset preview"] svg')).toBeTruthy();
    const startYaw = renderer.draw.mock.calls.at(-1)[2].yaw;
    await act(async () => { document.body.querySelector('[aria-label="Rotate preview"]').click(); });
    expect(renderer.draw.mock.calls.at(-1)[2].yaw).toBeCloseTo(startYaw + Math.PI / 2);
    await act(async () => { document.body.querySelector('[aria-label="Reset preview"]').click(); });
    expect(renderer.draw.mock.calls.at(-1)[2]).toEqual({ yaw: previewYaw('box'), isometric: true });
  });

  it('puts mouse-over help on row controls and leaves the row quiet', async () => {
    const store = createDraftStore();
    store.addRow();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(PieceList, {
        rows: store.getSnapshot().rows,
        selected: new Set(),
        store,
        renderer: { draw: () => {} },
        scrollToEndToken: 0,
      }));
    });
    const row = container.querySelector('.bb-modpiece__row');
    expect(row.getAttribute('data-bb-help')).toBeNull();
    expect(container.querySelector('[aria-label="Select all"]').getAttribute('data-bb-help')).toBe('modularPiece.selectAll');
    expect(row.querySelector('[aria-label^="Select "]').getAttribute('data-bb-help')).toBe('modularPiece.select');
    expect(row.querySelector('[aria-label="Shape"]').getAttribute('data-bb-help')).toBe('modularPiece.shape');
    expect(row.querySelector('[aria-label="Name"]').getAttribute('data-bb-help')).toBe('modularPiece.name');
    expect(row.querySelector('.bb-modpiece__swatch')).toBeNull();
    expect(row.querySelector('[aria-label="Grid material"]').getAttribute('data-bb-help')).toBe('modularPiece.material');
    expect(row.querySelector('.bb-modpiece__thumb').getAttribute('data-bb-help')).toBe('modularPiece.previewOpen');
    expect(row.querySelector('[type="number"]').getAttribute('data-bb-help')).toBe('modularPiece.dimension');
  });
});
