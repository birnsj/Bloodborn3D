// @vitest-environment jsdom
/**
 * Level bar stays grouped by purpose and does not grow when UV or Snap turns on.
 * Face / Object and Snap 2D stay available on the viewport mode controls.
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

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({
    layout: { layersVisible: false },
    togglePanel: () => {},
  }),
}));

const { EditorProvider, useEditor } = await import('../editor/EditorContext.jsx');
const { EditorSettingsProvider } = await import('../editor/EditorSettingsContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { LevelToolBar } = await import('../editor/layout/LevelToolBar.jsx');
const { LevelToolModeControls } = await import('../editor/layout/LevelToolModeControls.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const latest = { editor: null };
function Probe({ capture }) {
  capture(useEditor());
  return null;
}

let container;
let root;

async function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(
      EditorDialogProvider,
      null,
      h(
        EditorSettingsProvider,
        null,
        h(
          EditorProvider,
          null,
          h(Fragment, null, h(LevelToolBar), h(LevelToolModeControls), h(Probe, {
            capture: (value) => { latest.editor = value; },
          })),
        ),
      ),
    ));
  });
}

function bar() {
  return container.querySelector('.bb-level-toolbar');
}

function modeControls() {
  return container.querySelector('.bb-level-mode-controls');
}

function buttonNamed(root, name) {
  return [...root.querySelectorAll('button')].find((btn) => btn.textContent.trim() === name);
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })));
});

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  container?.remove();
  vi.unstubAllGlobals();
});

describe('Level toolbar purpose groups', () => {
  it('keeps the Quality and Play menus outside the part that scrolls', async () => {
    await mount();
    const tools = bar().querySelector('.bb-level-toolbar__tools');
    expect(tools.querySelector('[aria-label="File"]')).not.toBeNull();
    expect(tools.querySelector('[aria-label="View"]')).not.toBeNull();
    // A scrolling box clips anything that drops below it.
    expect(tools.querySelector('.bb-btn--quality')).toBeNull();
    expect(tools.querySelector('.bb-play-window')).toBeNull();
    const end = bar().querySelector('.bb-level-toolbar__end');
    expect(end.querySelector('.bb-btn--quality')).not.toBeNull();
    expect(end.querySelector('.bb-play-window')).not.toBeNull();
  });

  it('keeps the same tools in named groups and does not add mode buttons to the bar', async () => {
    await mount();
    const groups = [...bar().querySelectorAll('[role="group"]')].map((el) => el.getAttribute('aria-label'));
    expect(groups).toEqual(expect.arrayContaining(['File', 'Edit', 'Brush', 'Layers', 'Grid', 'Transform', 'View']));
    expect(groups.indexOf('Layers')).toBeLessThan(groups.indexOf('Grid'));
    expect(bar().querySelector('.bb-toolbar-group__name')).toBeNull();

    const file = bar().querySelector('[aria-label="File"]');
    const undo = file.querySelector('button[aria-label="Undo"]');
    const redo = file.querySelector('button[aria-label="Redo"]');
    expect(undo.className).toContain('bb-btn--icon');
    expect(redo.className).toContain('bb-btn--icon');
    expect(undo.className).not.toContain('bb-btn--history');
    expect(redo.className).not.toContain('bb-btn--history');
    expect(undo.querySelector('svg')?.getAttribute('width')).toBe('14');
    expect(redo.querySelector('svg')?.getAttribute('width')).toBe('14');

    const edit = bar().querySelector('[aria-label="Edit"]');
    expect([...edit.querySelectorAll('button')].map((btn) => btn.textContent.trim())).toEqual([
      'Select', 'Surface', 'Align', 'UV',
    ]);
    const brush = bar().querySelector('[aria-label="Brush"]');
    expect([...brush.querySelectorAll('button')].map((btn) => btn.textContent.trim())).toEqual([
      'Face', 'Edge', 'Vertex',
    ]);
    const layers = bar().querySelector('[aria-label="Layers"]');
    expect([...layers.querySelectorAll('button')].map((btn) => btn.textContent.trim())).toEqual(['Layers']);
    const layerFills = [...layers.querySelectorAll('svg path')].map((path) => path.getAttribute('fill'));
    expect(layerFills).toHaveLength(3);
    expect(new Set(layerFills).size).toBe(3);
    const view = bar().querySelector('[aria-label="View"]');
    const resetViews = view.querySelector('button[aria-label="Reset Views"]');
    expect(resetViews).toBeInstanceOf(HTMLButtonElement);
    expect(resetViews.className).toContain('bb-viewport-pane-reset');
    expect(resetViews.querySelector('svg')).toBeInstanceOf(SVGElement);
    expect(resetViews.textContent.trim()).toBe('');
    expect([...view.querySelectorAll('button')].map((btn) => btn.getAttribute('aria-label') || btn.textContent.trim())).toEqual([
      'Reset Views', 'Note', 'Checklist',
    ]);
    const grid = bar().querySelector('[aria-label="Grid"]');
    expect(grid.querySelector('select[aria-label="Grid size"]')).toBeInstanceOf(HTMLSelectElement);
    expect(grid.querySelector('select[aria-label="Grid extent"]')).toBeInstanceOf(HTMLSelectElement);
    expect([...grid.querySelectorAll('label.bb-toolbar-field > span')].map((span) => span.textContent)).toEqual([
      'Grid', 'Extent', 'Rot', 'Scale',
    ]);
    expect(bar().querySelector('.bb-toolbar-status')).toBeNull();
    expect(bar().querySelector('button[aria-label="Record session"]')).toBeInstanceOf(HTMLButtonElement);
    expect(bar().querySelector('button[aria-label="Stop"]')).toBeInstanceOf(HTMLButtonElement);
    expect(bar().querySelector('button[aria-label="Launch Game"]')).toBeInstanceOf(HTMLButtonElement);
    expect(bar().textContent).not.toContain('Launch Game');
    expect(bar().textContent).toMatch(/Play/);
    const quality = bar().querySelector('.bb-btn--quality .bb-play-window__label');
    expect(quality?.textContent).toBe('Auto');
    expect(quality?.closest('.bb-toolbar-field')?.querySelector('span')?.textContent).toBe('Quality');
    const snapHelper = [...grid.querySelectorAll('button')].find((btn) => btn.textContent.trim() === 'Snap');
    expect(snapHelper).toBeTruthy();
    expect(grid.querySelector('label.bb-toolbar-field input[type="checkbox"]')).toBeNull();
    expect(grid.textContent).not.toMatch(/\bSnap\b.*Snap/);
    expect(buttonNamed(bar(), 'Pivot')).toBeTruthy();
    expect(modeControls()).toBeNull();

    const idleButtons = [...bar().querySelectorAll('button')].map((btn) => btn.textContent.trim());
    await act(async () => { buttonNamed(bar(), 'UV').click(); });
    expect(latest.editor.tool).toBe('uv');
    expect([...bar().querySelectorAll('button')].map((btn) => btn.textContent.trim())).toEqual(idleButtons);
    expect(buttonNamed(bar(), 'Object')).toBeUndefined();
    expect(modeControls()?.textContent).toMatch(/Face/);
    expect(modeControls()?.textContent).toMatch(/Object/);

    await act(async () => { buttonNamed(modeControls(), 'Object').click(); });
    expect(latest.editor.uvEdit.target).toBe('object');

    await act(async () => { buttonNamed(bar(), 'Snap').click(); });
    expect(latest.editor.tool).toBe('snap');
    expect(buttonNamed(bar(), '2D')).toBeUndefined();
    expect(modeControls()?.textContent).toMatch(/2D/);
    await act(async () => { buttonNamed(modeControls(), '2D').click(); });
    expect(latest.editor.snapTwoD).toBe(true);
    expect([...bar().querySelectorAll('button')].map((btn) => btn.textContent.trim())).toEqual(idleButtons);
  });
});
