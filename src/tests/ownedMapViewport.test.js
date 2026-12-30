// @vitest-environment jsdom
/**
 * The shared owned-map viewport, mounted through both editors that use it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import * as THREE from 'three';
import { ASSET_DRAG_MIME, ASSET_DRAG_MIME_SKYBOX } from '../assets/assetCatalog.js';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import { focusOwnedMapSelection } from '../editor/ownedMap/ownedMapKeyboardScope.js';
import { SKY_SCENE_PREVIEW_CAMERA_FAR_M } from '../editor/skybox/skyScenePreviewLookHelpers.js';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';

const env = vi.hoisted(() => ({ views: [], rigs: [], skies: [], status: null, failView: false, prefs: null }));

vi.mock('../runtime/SceneView.js', async () => {
  const T = await import('three');
  class SceneView {
    constructor({ canvas }) {
      if (env.failView) throw new Error('no WebGL');
      this.canvas = canvas;
      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(50, 1, 0.05, 500);
      this.renderer = {};
      this.cloudMesh = new T.Mesh();
      this.skyCloudSphere = { mesh: this.cloudMesh, tick: vi.fn(), setPerspectiveVisible: vi.fn() };
      this.syncFromWorld = vi.fn(() => { this.scene.clear(); });
      this.setPlacementPreview = vi.fn();
      this.setSkyCloudOverride = vi.fn();
      this.pickActorId = vi.fn(() => null);
      this.setSelection = vi.fn();
      this.setSize = vi.fn();
      this.dispose = vi.fn();
      env.views.push(this);
    }

    setAssetResolver(r) { this.assetResolver = r; }

    pickWorldHits() { return []; }

    pickConstructionPoint() { return { x: 100, y: 0, z: 100 }; }
  }
  return { SceneView };
});

vi.mock('three/addons/controls/TransformControls.js', async () => {
  const T = await import('three');
  return {
    TransformControls: class {
      constructor() {
        this.dragging = false;
        this.axis = null;
        this._helper = new T.Group();
      }
      setSize() {}
      setMode() {}
      setSpace() {}
      attach() {}
      detach() {}
      addEventListener() {}
      getHelper() { return this._helper; }
      dispose() {}
    },
  };
});

vi.mock('three/addons/controls/OrbitControls.js', async () => {
  const T = await import('three');
  return {
    OrbitControls: class {
      constructor() { this.target = new T.Vector3(); }
      update() {}
      dispose() {}
    },
  };
});

vi.mock('../editor/preview/previewCameraRig.js', async () => {
  const T = await import('three');
  return {
    createPreviewCameraRig: ({ canvas, camera }) => {
      canvas.tabIndex = 0;
      const pane = new T.PerspectiveCamera(50, 1, 0.05, 500);
      const rig = {
        camera,
        pane,
        host: { pointerNorm: () => ({ nx: 0, ny: 0, camera }), getCamera: () => pane },
        resize() {},
        update() {},
        render() {},
        dispose: vi.fn(),
      };
      env.rigs.push(rig);
      return rig;
    },
  };
});

vi.mock('../runtime/previewSky.js', () => ({
  applySkyboxDefinition: vi.fn((renderer, scene, def) => {
    const sky = { def, update: vi.fn((next) => { sky.def = next; }), dispose: vi.fn() };
    env.skies.push(sky);
    return sky;
  }),
  setPreviewSkyRotation: vi.fn(),
}));

vi.mock('../editor/preview/usePreviewMultiViewport.js', () => ({
  usePreviewMultiViewport: (key) => {
    env.storageKey = key;
    return env.multi;
  },
}));
vi.mock('../editor/viewport/ViewportLayout.jsx', () => ({ ViewportLayout: () => null }));
vi.mock('../editor/viewport/useViewportScaleMarks.js', () => ({ useViewportScaleMarks: () => {} }));
vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({ gridSize: 25, gridSnap: true, mode: 'edit', transformMode: 'move' }),
}));
vi.mock('../editor/EditorSettingsContext.jsx', () => ({ useEditorSettings: () => ({ settings: {} }) }));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({ useAssetBrowser: () => env.browser }));

const { SkySceneWorkspacePreview } = await import('../editor/skybox/SkySceneWorkspacePreview.jsx');
const { PrefabEditorPreview } = await import('../editor/prefabs/PrefabEditorPreview.jsx');
const { PREVIEW_VIEWPORT_STORAGE } = await import('../editor/preview/previewMultiViewport.js');

const registry = {
  assets: [
    { id: 'mesh_a', kind: 'mesh', name: 'Crate' },
    { id: 'prefab_a', kind: 'prefab', name: 'Box' },
    { id: 'mat_a', kind: 'material', name: 'Mat' },
  ],
};

const assetDrag = (id, kind) => ({ [ASSET_DRAG_MIME]: JSON.stringify({ id, kind }) });

async function fireDrag(el, type, data = {}) {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'dataTransfer', {
    value: { types: Object.keys(data), getData: (m) => data[m] || '', dropEffect: '' },
  });
  Object.assign(ev, { clientX: 10, clientY: 10 });
  await act(async () => {
    el.dispatchEvent(ev);
    await new Promise((r) => setTimeout(r, 0));
  });
  return ev;
}

function newSession() {
  const session = createOwnedMapSession();
  session.loadEmpty('map');
  return session;
}

const props = (session, extra = {}) => {
  const { world, revision, selectedActorIds } = session.snapshot();
  return { session, world, revision, selectedActorIds, ...extra };
};

beforeEach(() => {
  env.views = [];
  env.rigs = [];
  env.skies = [];
  env.failView = false;
  env.status = vi.fn();
  env.multi = { enabled: false, prefs: null, hostAccess: {} };
  env.browser = {
    registry,
    assetResolver: { id: 'resolver' },
    setStatus: env.status,
    getPrefabDefinition: async (id) => ({ id, actors: [] }),
  };
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterEach(async () => {
  await cleanupMounted();
  vi.unstubAllGlobals();
});

describe.each([
  ['Sky Works', SkySceneWorkspacePreview, PREVIEW_VIEWPORT_STORAGE.skyScene, 'Sky scene preview'],
  ['Prefab Editor', PrefabEditorPreview, PREVIEW_VIEWPORT_STORAGE.prefab, 'Prefab preview'],
])('%s on the shared viewport', (_name, Editor, storageKey, ariaLabel) => {
  it('mounts a canvas with its own layout storage and the asset resolver', async () => {
    const session = newSession();
    const { container, unmount } = await mount(h(Editor, props(session)));
    expect(container.querySelector('.bb-owned-map-viewport').getAttribute('aria-label')).toBe(ariaLabel);
    expect(container.querySelector('.bb-owned-map-viewport__host > canvas.bb-owned-map-viewport__canvas')).toBeTruthy();
    expect(container.querySelector('.bb-skybox-preview__host')).toBeNull();
    expect(env.storageKey).toBe(storageKey);
    expect(container.querySelector('.bb-owned-map-viewport__hint span').hidden).toBe(true);
    expect(env.views[0].assetResolver).toBe(env.browser.assetResolver);
    expect(env.views[0].syncFromWorld).toHaveBeenCalledWith(session.world);
    await unmount();
    expect(env.views[0].dispose).toHaveBeenCalled();
    expect(env.rigs[0].dispose).toHaveBeenCalled();
  });

  it('highlights while a placeable is dragged over and clears when it leaves', async () => {
    const { container } = await mount(h(Editor, props(newSession())));
    const root = container.querySelector('.bb-owned-map-viewport');
    await fireDrag(root, 'dragover', assetDrag('mesh_a', 'mesh'));
    expect(root.classList.contains('is-drop-target')).toBe(true);
    expect(env.views[0].setPlacementPreview).toHaveBeenLastCalledWith(expect.objectContaining({ valid: true }));
    await fireDrag(root, 'dragleave');
    expect(root.classList.contains('is-drop-target')).toBe(false);
    expect(env.views[0].setPlacementPreview).toHaveBeenLastCalledWith(null);
  });

  it('places a dropped mesh under the cursor', async () => {
    const session = newSession();
    const { container } = await mount(h(Editor, props(session)));
    const root = container.querySelector('.bb-owned-map-viewport');
    await fireDrag(root, 'dragover', assetDrag('mesh_a', 'mesh'));
    await fireDrag(root, 'drop', assetDrag('mesh_a', 'mesh'));
    expect(root.classList.contains('is-drop-target')).toBe(false);
    expect(session.world.actors).toHaveLength(1);
    expect(session.world.actors[0].transform.position.x).toBe(100);
    expect(env.status).toHaveBeenLastCalledWith(expect.stringContaining('Placed “Crate”'));
  });

  it('reports a drop it cannot place', async () => {
    const session = newSession();
    const { container } = await mount(h(Editor, props(session)));
    await fireDrag(container.querySelector('.bb-owned-map-viewport'), 'drop', assetDrag('mat_a', 'material'));
    expect(session.world.actors).toHaveLength(0);
    expect(env.status).toHaveBeenLastCalledWith(expect.stringMatching(/mesh, prefab, or particle/));
  });

  it('selects the actor clicked on the canvas and keeps focus there', async () => {
    const session = newSession();
    const actor = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 0, z: 0 });
    session.selectActor(null);
    const { container } = await mount(h(Editor, props(session)));
    env.views[0].pickActorId.mockReturnValue(actor.id);
    const canvas = container.querySelector('canvas');
    await act(async () => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
    });
    expect(session.snapshot().selectedActorIds).toEqual([actor.id]);
    expect(document.activeElement).toBe(canvas);
  });

  it('frames the selected actor when F is pressed in its editor', async () => {
    const session = newSession();
    const actor = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 0, z: 0 });
    const { unmount } = await mount(h(Editor, props(session)));
    const group = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    group.position.set(20, 0, 0);
    group.updateMatrixWorld(true);
    env.views[0]._actorMeshes = new Map([[actor.id, { group }]]);
    const camera = env.rigs[0].camera;
    camera.position.set(0, 0, 10);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    focusOwnedMapSelection(session);
    expect(camera.position.x).toBeCloseTo(20);
    await unmount();
    camera.position.set(0, 0, 10);
    focusOwnedMapSelection(session);
    expect(camera.position.x).toBe(0);
  });

  it('says when WebGL is unavailable', async () => {
    env.failView = true;
    const { container } = await mount(h(Editor, props(newSession())));
    const note = container.querySelector('.bb-owned-map-viewport__hint span');
    expect(note.hidden).toBe(false);
    expect(note.textContent).toContain('needs WebGL');
  });
});

describe('Prefab Editor actor framing', () => {
  it('frames a small prefab on open so the actors fill the view', async () => {
    const session = newSession();
    const actor = session.placeMeshAsset({ id: 'mesh_a', name: 'Pistol' }, { x: 0, y: 0, z: 0 });
    const { rerender } = await mount(h(PrefabEditorPreview, props(session, { prefabId: 'prefab_blockout' })));
    const group = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.22));
    group.position.set(0, 0.03, -0.07);
    group.updateMatrixWorld(true);
    env.views[0]._actorMeshes = new Map([[actor.id, { group }]]);
    const camera = env.rigs[0].camera;
    camera.position.set(6, 5, 8);
    camera.lookAt(0, 1.5, 0);
    camera.updateMatrixWorld(true);
    const snap = session.snapshot();
    await rerender(h(PrefabEditorPreview, {
      ...props(session, { prefabId: 'prefab_blockout' }),
      revision: snap.revision + 1,
    }));
    expect(camera.position.distanceTo(new THREE.Vector3(0, 0.03, -0.07))).toBeLessThan(1);
  });

  it('leaves Sky Works on the level-scale home pose', async () => {
    const session = newSession();
    const actor = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 0, z: 0 });
    const { rerender } = await mount(h(SkySceneWorkspacePreview, props(session, { definition: { id: 'sky' } })));
    const group = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.22));
    group.updateMatrixWorld(true);
    env.views[0]._actorMeshes = new Map([[actor.id, { group }]]);
    const camera = env.views[0].camera;
    const before = camera.position.clone();
    const snap = session.snapshot();
    await rerender(h(SkySceneWorkspacePreview, {
      ...props(session, { definition: { id: 'sky' } }),
      revision: snap.revision + 1,
    }));
    expect(camera.position.x).toBeCloseTo(before.x);
    expect(camera.position.y).toBeCloseTo(before.y);
    expect(camera.position.z).toBeCloseTo(before.z);
  });
});

describe('Sky Works viewport additions', () => {
  it('draws the draft sky, clouds and look helpers with the longer camera range', async () => {
    const session = newSession();
    const def = { id: 'sky', rotation: 0 };
    const { rerender } = await mount(h(SkySceneWorkspacePreview, props(session, { definition: def })));
    const view = env.views[0];
    expect(env.skies).toHaveLength(1);
    expect(view.setSkyCloudOverride).toHaveBeenLastCalledWith(def);
    expect(view.cloudMesh.parent).toBe(view.scene);
    expect(view.skyCloudSphere.tick).toHaveBeenCalled();
    expect(view.scene.getObjectByName('bb-sky-scene-look-helpers')).toBeTruthy();
    expect(view.camera.far).toBe(SKY_SCENE_PREVIEW_CAMERA_FAR_M);
    expect(env.rigs[0].pane.far).toBe(SKY_SCENE_PREVIEW_CAMERA_FAR_M);

    const next = { id: 'sky', rotation: 90 };
    await rerender(h(SkySceneWorkspacePreview, props(session, { definition: next })));
    expect(env.skies[0].def).toBe(next);

    // A world sync clears the scene; the helpers and the latest sky come back.
    env.skies[0].update.mockClear();
    session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 0, z: 0 });
    await rerender(h(SkySceneWorkspacePreview, props(session, { definition: next })));
    expect(env.skies[0].update).toHaveBeenCalledWith(next);
    expect(view.scene.getObjectByName('bb-sky-scene-look-helpers')).toBeTruthy();
    expect(view.cloudMesh.parent).toBe(view.scene);
  });

  it('lets sky look drags bubble to the stage', async () => {
    const { container } = await mount(h(SkySceneWorkspacePreview, props(newSession())));
    const root = container.querySelector('.bb-owned-map-viewport');
    const look = { [ASSET_DRAG_MIME_SKYBOX]: 'sky', ...assetDrag('sky', 'skybox') };
    const over = await fireDrag(root, 'dragover', look);
    expect(over.defaultPrevented).toBe(false);
    expect(root.classList.contains('is-drop-target')).toBe(false);
    const drop = await fireDrag(root, 'drop', look);
    expect(drop.defaultPrevented).toBe(false);
  });

  it('exposes surface picking for the first drop and releases it on unmount', async () => {
    const apiRef = { current: null };
    const { unmount } = await mount(h(SkySceneWorkspacePreview, props(newSession(), { apiRef, definition: { rotation: 0 } })));
    expect(apiRef.current.resolvePoseFromEvent({ clientX: 1, clientY: 1 }).position).toEqual({ x: 100, y: 0, z: 100 });
    await unmount();
    expect(apiRef.current).toBeNull();
    expect(env.skies[0].dispose).toHaveBeenCalled();
    expect(env.views[0].scene.getObjectByName('bb-sky-scene-look-helpers')).toBeUndefined();
  });
});

describe('Prefab Editor viewport additions', () => {
  it('adds no sky to the scene', async () => {
    await mount(h(PrefabEditorPreview, props(newSession())));
    expect(env.skies).toHaveLength(0);
    expect(env.views[0].scene.getObjectByName('bb-sky-scene-look-helpers')).toBeUndefined();
    expect(env.views[0].camera).toBeInstanceOf(THREE.PerspectiveCamera);
    expect(env.views[0].camera.far).toBe(500);
  });

  it('refuses to nest the open prefab inside itself', async () => {
    const session = newSession();
    const { container } = await mount(h(PrefabEditorPreview, props(session, { prefabId: 'prefab_a' })));
    await fireDrag(container.querySelector('.bb-owned-map-viewport'), 'drop', assetDrag('prefab_a', 'prefab'));
    expect(session.world.actors).toHaveLength(0);
    expect(env.status).toHaveBeenLastCalledWith('That prefab cannot nest inside itself.');
  });
});
