/**
 * On-face UV widget for Level Editor UV mode.
 * Scroll arrows, a rotate ring, and a scale handle sit on the selected face.
 * Three.js lives only here; UV math stays in rules/uvEditOps.js.
 */

import * as THREE from 'three';
import { computeGizmoScreenScale } from './BrushGizmo.js';

const HANDLE_COLORS = {
  e1: 0xe74c3c,
  e2: 0x2ecc71,
  rotate: 0xf0c040,
  scale: 0xffffff,
};

function overlayMaterial(color) {
  return new THREE.MeshBasicMaterial({
    color,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
}

function markHandle(mesh, handle) {
  mesh.userData.editorOnly = true;
  mesh.userData.pickable = true;
  mesh.userData.uvHandle = handle;
  mesh.renderOrder = 22;
  return mesh;
}

function makeArrow(handle, color) {
  const group = new THREE.Group();
  const shaft = markHandle(
    new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.52, 8), overlayMaterial(color)),
    handle,
  );
  const head = markHandle(
    new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 10), overlayMaterial(color)),
    handle,
  );
  const pick = markHandle(
    new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.72, 8), overlayMaterial(color)),
    handle,
  );
  pick.material.opacity = 0;
  pick.material.transparent = true;
  if (handle === 'e1') {
    shaft.rotation.z = -Math.PI / 2;
    head.rotation.z = -Math.PI / 2;
    pick.rotation.z = -Math.PI / 2;
    shaft.position.x = 0.34;
    head.position.x = 0.68;
    pick.position.x = 0.40;
  } else {
    shaft.position.y = 0.34;
    head.position.y = 0.68;
    pick.position.y = 0.40;
  }
  group.add(shaft, head, pick);
  return { group, handles: [shaft, head, pick] };
}

export class UvFaceWidget {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'UvFaceWidget';
    this.root.userData.editorOnly = true;
    this.root.visible = false;
    this.root.renderOrder = 21;
    scene.add(this.root);

    this.scrollGroup = new THREE.Group();
    this.rotateGroup = new THREE.Group();
    this.scaleGroup = new THREE.Group();
    this.root.add(this.scrollGroup, this.rotateGroup, this.scaleGroup);

    this.mode = 'move';
    this._handles = [];
    this._screenScale = 1;
    this._build();
    this._applyModeVisibility();
  }

  _build() {
    const e1 = makeArrow('e1', HANDLE_COLORS.e1);
    const e2 = makeArrow('e2', HANDLE_COLORS.e2);
    this.scrollGroup.add(e1.group, e2.group);

    const ring = markHandle(
      new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.022, 8, 48), overlayMaterial(HANDLE_COLORS.rotate)),
      'rotate',
    );
    const ringPick = markHandle(
      new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.07, 8, 32), overlayMaterial(HANDLE_COLORS.rotate)),
      'rotate',
    );
    ringPick.material.opacity = 0;
    this.rotateGroup.add(ring, ringPick);

    const scale = markHandle(
      new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), overlayMaterial(HANDLE_COLORS.scale)),
      'scale',
    );
    this.scaleGroup.add(scale);

    this._handles = [...e1.handles, ...e2.handles, ring, ringPick, scale];
  }

  _applyModeVisibility() {
    this.scrollGroup.visible = this.mode === 'move';
    this.rotateGroup.visible = this.mode === 'rotate';
    this.scaleGroup.visible = this.mode === 'scale';
  }

  setMode(mode) {
    const next = mode === 'rotate' || mode === 'scale' ? mode : 'move';
    if (this.mode === next) return;
    this.mode = next;
    this._applyModeVisibility();
  }

  setVisible(visible) {
    this.root.visible = Boolean(visible);
  }

  /**
   * Place the widget on the face frame (world metres).
   * @param {{ center: number[], e1: number[], e2: number[], normal: number[] }} frame
   * @param {'move'|'rotate'|'scale'} mode
   */
  update(frame, mode = 'move') {
    if (!frame?.center || !frame?.e1 || !frame?.e2 || !frame?.normal) {
      this.setVisible(false);
      return;
    }
    this.setMode(mode);
    this.root.position.set(frame.center[0], frame.center[1], frame.center[2]);
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(frame.e1[0], frame.e1[1], frame.e1[2]).normalize(),
      new THREE.Vector3(frame.e2[0], frame.e2[1], frame.e2[2]).normalize(),
      new THREE.Vector3(frame.normal[0], frame.normal[1], frame.normal[2]).normalize(),
    );
    this.root.quaternion.setFromRotationMatrix(basis);
    this.root.updateMatrixWorld(true);
  }

  updateScreenScale(camera) {
    if (!camera || !this.root.visible) return this._screenScale;
    const scale = computeGizmoScreenScale(camera, this.root.position);
    if (Math.abs(scale - this._screenScale) < 1e-4) return this._screenScale;
    this._screenScale = scale;
    this.root.scale.setScalar(scale);
    this.root.updateMatrixWorld(true);
    return scale;
  }

  pick(raycaster) {
    if (!this.root.visible) return null;
    const visible = this._handles.filter((mesh) => {
      let node = mesh;
      while (node) {
        if (!node.visible) return false;
        node = node.parent;
      }
      return true;
    });
    const hits = raycaster.intersectObjects(visible, false);
    if (!hits.length) return null;
    return { handle: hits[0].object.userData.uvHandle, point: hits[0].point.clone() };
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((obj) => {
      obj.geometry?.dispose?.();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
