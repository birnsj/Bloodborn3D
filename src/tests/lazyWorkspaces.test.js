// @vitest-environment jsdom
/**
 * Lazy editor workspaces: a loading state while the chunk downloads, the workspace once it resolves,
 * a visible recoverable error when the download fails, and idle preloading that never throws.
 * Rapier loading is covered by the loader contract at the bottom (no editor import of the library).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { LazyWorkspaceHost } from '../editor/layout/lazyWorkspaces.jsx';
import { LAZY_WORKSPACE_IDS, preloadWorkspacesWhenIdle } from '../editor/layout/lazyWorkspaceLoaders.js';
import { loadRapier, isRapierLoaded } from '../runtime/physics/rapierModule.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root = null;
let container = null;

async function mount(node) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(node); });
}

afterEach(async () => {
  if (root) await act(async () => { root.unmount(); });
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
});

describe('lazy editor workspaces', () => {
  it('shows a loading state, then the workspace when the chunk resolves', async () => {
    let resolveChunk;
    const Pending = lazy(() => new Promise((res) => { resolveChunk = res; }));
    await mount(h(LazyWorkspaceHost, { label: 'Characters' }, h(Pending)));
    const loading = container.querySelector('[data-workspace-loading]');
    expect(loading).toBeInstanceOf(HTMLElement);
    expect(loading.textContent).toContain('Characters');

    await act(async () => { resolveChunk({ default: () => h('section', { id: 'ws' }, 'ready') }); });
    expect(container.querySelector('[data-workspace-loading]')).toBeNull();
    expect(container.querySelector('#ws')?.textContent).toBe('ready');
  });

  it('shows a visible, recoverable error when the chunk fails to download', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')));
    await mount(h(LazyWorkspaceHost, { label: 'Animation' }, h(Broken)));
    const alert = container.querySelector('[data-workspace-load-error]');
    expect(alert).toBeInstanceOf(HTMLElement);
    expect(alert.textContent).toContain('Animation');
    expect(alert.textContent).toContain('Failed to fetch dynamically imported module');
    expect([...alert.querySelectorAll('button')].some((b) => b.textContent === 'Reload editor')).toBe(true);
  });

  it('covers every non-Level workspace the shell can open', () => {
    expect([...LAZY_WORKSPACE_IDS].sort()).toEqual(['ai', 'animation', 'canvas', 'characters', 'projectArt', 'video']);
  });

  it('idle preload is cancellable and does not throw', () => {
    vi.useFakeTimers();
    try {
      const cancel = preloadWorkspacesWhenIdle({ delayMs: 10 });
      expect(typeof cancel).toBe('function');
      cancel();
      vi.advanceTimersByTime(50);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('rapier loader', () => {
  it('resolves to an initialised library and exposes it through the live binding', async () => {
    const lib = await loadRapier();
    expect(isRapierLoaded()).toBe(true);
    expect(typeof lib.World).toBe('function');
    const mod = await import('../runtime/physics/rapierModule.js');
    expect(mod.RAPIER).toBe(lib);
    // A second call reuses the same initialised library.
    expect(await loadRapier()).toBe(lib);
    const world = new mod.RAPIER.World({ x: 0, y: -9.81, z: 0 });
    expect(world.gravity.y).toBeCloseTo(-9.81);
    world.free();
  });

  it('uses a statically provided library instead of a dynamic import (player entries)', async () => {
    vi.resetModules();
    const fresh = await import('../runtime/physics/rapierModule.js');
    const init = vi.fn(async () => {});
    const fake = { init, World: class {} };
    fresh.provideRapier(fake);
    expect(fresh.isRapierLoaded()).toBe(false);
    expect(await fresh.loadRapier()).toBe(fake);
    expect(init).toHaveBeenCalledTimes(1);
    expect(fresh.isRapierLoaded()).toBe(true);
  });

  it('a failed load can be retried instead of caching the rejection', async () => {
    vi.resetModules();
    const fresh = await import('../runtime/physics/rapierModule.js');
    const init = vi.fn()
      .mockRejectedValueOnce(new Error('wasm download failed'))
      .mockResolvedValueOnce(undefined);
    fresh.provideRapier({ init });
    await expect(fresh.loadRapier()).rejects.toThrow('wasm download failed');
    expect(fresh.isRapierLoaded()).toBe(false);
    await expect(fresh.loadRapier()).resolves.toBeTruthy();
    expect(fresh.isRapierLoaded()).toBe(true);
  });
});
