// @vitest-environment jsdom
// Material definitions often carry an older updatedAt than the registry (thumbnail upload).
// A focus refresh must not refetch those, and an unchanged registry must not bump revision
// (that rebuilds the open level). A newer registry stamp still re-reads the definition.
import { createElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ registry: null, definitions: {}, fetched: [], gate: null }));

vi.mock('../io/assetFileApi.js', async (original) => ({
  ...(await original()),
  fetchAssetRegistry: async () => structuredClone(server.registry),
  fetchMaterialDefinition: async (id) => {
    server.fetched.push(id);
    const snapshot = structuredClone(server.definitions[id]);
    if (server.gate) await server.gate;
    return snapshot;
  },
}));
vi.mock('../editor/assets/materialThumbnailBake.js', () => ({ enqueueMissingMaterialThumbnails: async () => {} }));
vi.mock('../editor/assets/prefabThumbnailBake.js', () => ({ enqueueMissingPrefabThumbnails: async () => {} }));
vi.mock('../editor/assets/meshThumbnailBake.js', () => ({ enqueueMissingMeshThumbnails: async () => false }));

const { clearSharedDefinitionCaches, loadMaterialDefinition, useRegistryRefresh } = await import('../editor/assets/browser/useRegistryRefresh.js');

const material = (id, updatedAt, name) => ({
  schemaVersion: 1, id, name, type: 'material', updatedAt, baseColor: '#888888',
});

function publish(definition, registryStamp = definition.updatedAt) {
  server.definitions[definition.id] = definition;
  server.registry = {
    version: 1,
    folders: ['Engine Content'],
    assets: [{
      id: definition.id, kind: 'material', name: definition.name, folder: 'Engine Content',
      path: `Engine Content/${definition.id}.json`, createdAt: 1, updatedAt: registryStamp,
      meta: { previewPath: 'x.png', previewRenderer: 'webgl', previewStyle: 'sphere-fill' },
    }],
  };
}

async function mount() {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const cache = { current: {} };
  const prefabs = { current: {} };
  const registryRef = { current: { assets: [], folders: [] } };
  let refresh;
  let revision = 0;
  const setRegistry = (next) => {
    registryRef.current = typeof next === 'function' ? next(registryRef.current) : next;
  };
  const setRevision = (next) => {
    revision = typeof next === 'function' ? next(revision) : next;
  };
  const noop = () => {};
  function Probe() {
    ({ refreshRegistry: refresh } = useRegistryRefresh({
      notify: noop, registryRef, setRegistry, setRevision, setMaterialDefs: noop,
      setPrefabDefs: noop, materialCacheRef: cache, prefabCacheRef: prefabs,
    }));
    return null;
  }
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(createElement(Probe)));
  return {
    cache,
    refresh: () => act(() => refresh()),
    revision: () => revision,
    unmount: () => act(() => root.unmount()),
  };
}

describe('registry refresh and cached materials', () => {
  afterEach(() => {
    clearSharedDefinitionCaches();
    server.gate = null;
  });

  it('re-reads a material when the registry stamp is newer', async () => {
    publish(material('mat_wall', 1000, 'Wall'));
    const app = await mount();
    await app.refresh();
    expect(app.cache.current.mat_wall.name).toBe('Wall');

    publish(material('mat_wall', 2000, 'Stone'));
    await app.refresh();
    expect(app.cache.current.mat_wall.name).toBe('Stone');
    await app.unmount();
  });

  it('does not fetch an unchanged material again when only the registry stamp is newer', async () => {
    publish(material('mat_floor', 1000, 'Floor'), 1500);
    const app = await mount();
    await app.refresh();
    expect(app.cache.current.mat_floor.updatedAt).toBe(1500);
    server.fetched.length = 0;
    const revisionAfterFirst = app.revision();
    await app.refresh();
    await app.refresh();
    expect(server.fetched).toEqual([]);
    expect(app.revision()).toBe(revisionAfterFirst);
    await app.unmount();
  });

  it('bumps revision when a material definition actually changes', async () => {
    publish(material('mat_wood', 1000, 'Wood'));
    const app = await mount();
    await app.refresh();
    const revisionAfterFirst = app.revision();
    publish(material('mat_wood', 2000, 'Oak'));
    await app.refresh();
    expect(app.cache.current.mat_wood.name).toBe('Oak');
    expect(app.revision()).toBeGreaterThan(revisionAfterFirst);
    await app.unmount();
  });

  it('does not reuse an in-flight material read after the registry stamp moves', async () => {
    publish(material('mat_stamp', 1000, 'Old'));
    server.fetched.length = 0;
    let release;
    server.gate = new Promise((resolve) => { release = resolve; });
    const first = loadMaterialDefinition({
      id: 'mat_stamp', updatedAt: 1000, path: 'Engine Content/mat_stamp.json',
    });
    await vi.waitFor(() => expect(server.fetched).toEqual(['mat_stamp']));
    publish(material('mat_stamp', 2000, 'New'));
    const second = loadMaterialDefinition({
      id: 'mat_stamp', updatedAt: 2000, path: 'Engine Content/mat_stamp.json',
    });
    server.gate = null;
    release();
    const [, next] = await Promise.all([first, second]);
    expect(server.fetched).toEqual(['mat_stamp', 'mat_stamp']);
    expect(next.name).toBe('New');
  });

  it('overlapping refreshes fetch each material once', async () => {
    publish(material('mat_overlap', 1000, 'Overlap'));
    const app = await mount();
    await app.refresh();
    app.cache.current = {};
    publish(material('mat_overlap', 2000, 'Overlap 2'));
    server.fetched.length = 0;
    await Promise.all([app.refresh(), app.refresh(), app.refresh()]);
    expect(server.fetched).toEqual(['mat_overlap']);
    expect(app.cache.current.mat_overlap.name).toBe('Overlap 2');
    await app.unmount();
  });
});
