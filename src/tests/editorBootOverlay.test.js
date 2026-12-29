// @vitest-environment jsdom
/**
 * Startup bar: release when no viewport will build the world, and stay hidden
 * when a later level opens with meshes still loading.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';

const state = vi.hoisted(() => ({
  assetsReady: true,
  startupReady: true,
  world: { id: 'world-a' },
  runtime: null,
  workspace: 'level',
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({ assetsReady: state.assetsReady }),
}));
vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({
    startupReady: state.startupReady,
    world: state.world,
    runtimeRef: { current: state.runtime },
  }),
}));
vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({ layout: { workspace: state.workspace } }),
}));

const { EditorBootOverlay } = await import('../editor/layout/EditorBootOverlay.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

function sceneWithPending() {
  return {
    traverse(visit) {
      visit({ userData: { placeholder: true } });
    },
  };
}

async function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(EditorBootOverlay));
  });
}

async function frames(count = 3) {
  for (let i = 0; i < count; i += 1) {
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    });
  }
}

function barVisible() {
  return !!container.querySelector('.bb-editor-boot');
}

describe('editor boot overlay', () => {
  beforeEach(() => {
    state.assetsReady = true;
    state.startupReady = true;
    state.world = { id: 'world-a' };
    state.runtime = null;
    state.workspace = 'level';
  });

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('releases when the restored workspace has no viewport', async () => {
    state.workspace = 'projectArt';
    await mount();
    await frames();
    expect(barVisible()).toBe(false);
  });

  it('releases when the level viewport runtime has been disposed', async () => {
    state.runtime = { _disposed: true, world: state.world };
    await mount();
    await frames();
    expect(barVisible()).toBe(false);
  });

  it('stays up while the level viewport has not built the world', async () => {
    await mount();
    await frames();
    expect(barVisible()).toBe(true);
  });

  it('does not cover the editor again when a later level still has pending meshes', async () => {
    const world = state.world;
    state.runtime = {
      world,
      sceneView: { scene: { traverse() {} } },
    };
    await mount();
    await frames();
    expect(barVisible()).toBe(false);

    const next = { id: 'world-b' };
    state.world = next;
    state.runtime = { world: next, sceneView: { scene: sceneWithPending() } };
    await act(async () => {
      root.render(h(EditorBootOverlay));
    });
    await frames(4);
    expect(barVisible()).toBe(false);
  });
});
