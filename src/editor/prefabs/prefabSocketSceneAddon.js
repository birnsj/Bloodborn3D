/**
 * Prefab Editor socket helpers and transform gizmo. Sky Works does not use this.
 */
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { toEditorUnits, toMeters } from '../../core/units.js';
import { clonePrefabSockets } from '../../prefabs/prefabSockets.js';

const HELPER_NAME = 'bb-prefab-socket';

function applySocketPose(object, socket) {
  object.position.set(
    toMeters(socket.position?.x || 0),
    toMeters(socket.position?.y || 0),
    toMeters(socket.position?.z || 0),
  );
  object.rotation.set(
    THREE.MathUtils.degToRad(socket.rotation?.x || 0),
    THREE.MathUtils.degToRad(socket.rotation?.y || 0),
    THREE.MathUtils.degToRad(socket.rotation?.z || 0),
  );
  object.scale.set(
    socket.scale?.x || 1,
    socket.scale?.y || 1,
    socket.scale?.z || 1,
  );
}

function readSocketPose(object) {
  return {
    position: {
      x: toEditorUnits(object.position.x),
      y: toEditorUnits(object.position.y),
      z: toEditorUnits(object.position.z),
    },
    rotation: {
      x: THREE.MathUtils.radToDeg(object.rotation.x),
      y: THREE.MathUtils.radToDeg(object.rotation.y),
      z: THREE.MathUtils.radToDeg(object.rotation.z),
    },
    scale: {
      x: object.scale.x,
      y: object.scale.y,
      z: object.scale.z,
    },
  };
}

function makeHelper(socket) {
  const group = new THREE.Group();
  group.name = socket.id;
  group.userData.bbPrefabSocket = true;
  const axes = new THREE.AxesHelper(0.06);
  axes.userData.bbPrefabSocket = true;
  group.add(axes);
  const pip = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.018),
    new THREE.MeshBasicMaterial({ color: 0xf0c14a, depthTest: true }),
  );
  pip.name = HELPER_NAME;
  pip.userData.bbPrefabSocket = true;
  pip.userData.socketId = socket.id;
  group.add(pip);
  applySocketPose(group, socket);
  return group;
}

function disposeHelper(group) {
  group.traverse((obj) => {
    obj.geometry?.dispose?.();
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
      else obj.material.dispose?.();
    }
  });
}

/**
 * @param {import('../../runtime/SceneView.js').SceneView} view
 */
export function createPrefabSocketViewportAddon(view) {
  const root = new THREE.Group();
  root.name = 'bb-prefab-sockets';
  view.scene.add(root);
  const helpers = new Map();
  const raycaster = new THREE.Raycaster();
  let state = {
    sockets: [],
    selectedSocketId: null,
    transformMode: 'move',
    gizmoSpace: 'world',
    onSelectSocket: null,
    onCommitSocket: null,
  };
  let transform = null;
  let dragging = false;
  let dragBefore = null;

  const cameraOf = (rig) => rig?.camera || view.camera;

  const ensureTransform = (camera, canvas) => {
    if (transform) return transform;
    transform = new TransformControls(camera, canvas);
    transform.setSize(0.7);
    view.scene.add(transform.getHelper());
    transform.addEventListener('dragging-changed', (event) => {
      dragging = Boolean(event.value);
      const id = state.selectedSocketId;
      const helper = id ? helpers.get(id) : null;
      if (dragging && helper) {
        const socket = (state.sockets || []).find((s) => s.id === id);
        dragBefore = socket ? clonePrefabSockets([socket])[0] : null;
      }
      if (!dragging && helper && dragBefore) {
        const pose = readSocketPose(helper);
        state.onCommitSocket?.(id, { ...dragBefore, ...pose });
        dragBefore = null;
      }
    });
    return transform;
  };

  const syncHelpers = () => {
    const keep = new Set();
    for (const socket of state.sockets || []) {
      keep.add(socket.id);
      let helper = helpers.get(socket.id);
      if (!helper) {
        helper = makeHelper(socket);
        helpers.set(socket.id, helper);
      } else {
        applySocketPose(helper, socket);
      }
      const parent = socket.parentId
        ? view._actorMeshes?.get(socket.parentId)?.group
        : null;
      (parent || root).add(helper);
    }
    for (const [id, helper] of helpers) {
      if (keep.has(id)) continue;
      helper.parent?.remove(helper);
      disposeHelper(helper);
      helpers.delete(id);
    }
  };

  const syncGizmo = (rig) => {
    const canvas = view.canvas;
    const camera = cameraOf(rig);
    if (!canvas || !camera) return;
    const controls = ensureTransform(camera, canvas);
    controls.camera = camera;
    const mode = state.transformMode === 'rotate'
      ? 'rotate'
      : state.transformMode === 'scale'
        ? 'scale'
        : 'translate';
    controls.setMode(mode);
    controls.setSpace(state.gizmoSpace === 'local' ? 'local' : 'world');
    const helper = state.selectedSocketId ? helpers.get(state.selectedSocketId) : null;
    if (helper) controls.attach(helper);
    else controls.detach();
  };

  return {
    setState(next) {
      state = { ...state, ...(next || {}) };
      syncHelpers();
    },
    afterSync() {
      syncHelpers();
    },
    afterCamera(rig) {
      syncGizmo(rig);
    },
    isBlocking() {
      return dragging || Boolean(transform?.dragging);
    },
      onPointerDown(event, pick) {
      if (transform?.dragging || transform?.axis) return 'gizmo';
      if (!pick?.camera || !view.canvas) return false;
      const rect = view.canvas.getBoundingClientRect();
      const nx = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      const ny = -((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
      raycaster.setFromCamera({ x: nx, y: ny }, pick.camera);
      const hits = raycaster.intersectObjects([...helpers.values()], true);
      const hit = hits.find((h) => h.object?.userData?.socketId || h.object?.parent?.userData?.bbPrefabSocket);
      const id = hit?.object?.userData?.socketId || hit?.object?.parent?.name;
      if (!id || !helpers.has(id)) return false;
      state.onSelectSocket?.(id);
      return 'select';
    },
    dispose() {
      transform?.detach();
      transform?.dispose?.();
      if (transform?.getHelper()?.parent) transform.getHelper().parent.remove(transform.getHelper());
      transform = null;
      for (const helper of helpers.values()) {
        helper.parent?.remove(helper);
        disposeHelper(helper);
      }
      helpers.clear();
      root.parent?.remove(root);
    },
  };
}
