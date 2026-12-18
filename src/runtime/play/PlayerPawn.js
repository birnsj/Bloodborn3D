import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { seatCharacterMesh } from './seatCharacterMesh.js';
import { disposeObjectTree } from '../gpuResources.js';
import {
  createCollisionWireframeGroup,
  disposeCollisionWireframeGroup,
} from './collisionShapeVisuals.js';

/** Named attachment points under the player pawn (extensible). */
export const PLAYER_PAWN_SLOTS = Object.freeze({
  mesh: 'mesh',
  boom: 'boom',
  camera: 'camera',
  attachments: 'attachments',
});

/**
 * Extensible Unreal-style player pawn hierarchy (meters).
 * Root syncs to the Rapier capsule; boom + camera are children.
 * Extra sockets (mesh, attachments) are ready for future children.
 */
export class PlayerPawn {
  /**
   * @param {{ scene: THREE.Scene, fov?: number }} options
   */
  constructor({ scene, fov = 60 }) {
    this.scene = scene;
    this.root = new THREE.Object3D();
    this.root.name = 'PlayerPawn';

    this.slots = {
      mesh: new THREE.Object3D(),
      boom: new THREE.Object3D(),
      attachments: new THREE.Object3D(),
    };
    this.slots.mesh.name = 'PlayerPawn.mesh';
    this.slots.boom.name = 'PlayerPawn.boom';
    this.slots.attachments.name = 'PlayerPawn.attachments';

    this.root.add(this.slots.mesh);
    this.root.add(this.slots.boom);
    this.root.add(this.slots.attachments);

    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 5000);
    this.camera.name = 'PlayerPawn.camera';
    this.camera.rotation.order = 'YXZ';
    this.slots.boom.add(this.camera);

    this._ortho = null;
    this._useOrtho = false;
    this._bodyMesh = null;
    this._collisionWire = null;
    this._characterMesh = null;
    this.authoredOffsets = {
      root: { x: 0, y: 0, z: 0 },
      boom: { x: 0, y: 0, z: 0 },
      camera: { x: 0, y: 0, z: 0 },
    };

    scene?.add?.(this.root);
  }

  /** @param {string} name */
  getSlot(name) {
    if (name === PLAYER_PAWN_SLOTS.camera) return this.camera;
    return this.slots[name] || null;
  }

  /**
   * Placeholder body for third-person / isometric Play (editor units).
   * Root is capsule center; cylinder is centered on the root.
   */
  setBodyCylinder({
    heightEditorUnits = 160,
    radiusEditorUnits = 30,
    visible = true,
  } = {}) {
    this.clearBodyMesh();
    if (!visible) return null;

    const height = Math.max(0.05, toMeters(heightEditorUnits));
    const radius = Math.max(0.02, toMeters(radiusEditorUnits));
    const geometry = new THREE.CylinderGeometry(radius, radius, height, 16);
    const material = new THREE.MeshStandardMaterial({
      color: 0x4a7ab0,
      roughness: 0.65,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'PlayerPawn.bodyCylinder';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.slots.mesh.add(mesh);
    this._bodyMesh = mesh;
    return mesh;
  }

  /**
   * Wireframe collision shapes (same series as hierarchy / Play physics).
   * @param {object|null} hierarchy pawn hierarchy or null for default capsule
   * @param {boolean} visible
   */
  setBodyCollisionWireframes(hierarchy, visible = true) {
    this.clearCollisionWireframes();
    if (!visible) return null;
    const group = createCollisionWireframeGroup(hierarchy);
    group.name = 'PlayerPawn.collisionWire';
    this.slots.mesh.add(group);
    this._collisionWire = group;
    return group;
  }

  clearCollisionWireframes() {
    if (!this._collisionWire) return;
    this.slots.mesh.remove(this._collisionWire);
    disposeCollisionWireframeGroup(this._collisionWire);
    this._collisionWire = null;
  }

  clearBodyMesh() {
    if (!this._bodyMesh) return;
    this.slots.mesh.remove(this._bodyMesh);
    this._bodyMesh.geometry?.dispose?.();
    this._bodyMesh.material?.dispose?.();
    this._bodyMesh = null;
  }

  /**
   * Show a Character's mesh in the mesh slot. Feet sit on the capsule bottom.
   * A centered or off-size GLB (typical Tripo export) is shifted, and scaled to the
   * capsule when it is clearly not already human-sized. Static pose (v0).
   * @param {THREE.Object3D} meshRoot cloned instance (owned by the pawn from here on)
   * @param {number} capsuleHeightEditorUnits
   */
  setCharacterMesh(meshRoot, capsuleHeightEditorUnits = 160) {
    this.clearCharacterMesh();
    if (!meshRoot) return;
    seatCharacterMesh(meshRoot, capsuleHeightEditorUnits);
    this.slots.mesh.add(meshRoot);
    this._characterMesh = meshRoot;
  }

  /** The Character mesh currently on the pawn (after async load), or null. */
  getCharacterMesh() {
    return this._characterMesh;
  }

  clearCharacterMesh() {
    if (!this._characterMesh) return;
    this.slots.mesh.remove(this._characterMesh);
    // Geometry stays in the mesh cache (tagged shared); only instance-owned materials go.
    disposeObjectTree(this._characterMesh);
    this._characterMesh = null;
  }

  /** Face the body mesh toward look yaw (radians). */
  setBodyYaw(yawRadians) {
    this.slots.mesh.rotation.y = Number.isFinite(yawRadians) ? yawRadians : 0;
  }

  /**
   * Sync root to capsule center (meters). Capsule center is mid-height of the body.
   * @param {{ x: number, y: number, z: number }|null} capsulePosMeters
   */
  syncFromCapsule(capsulePosMeters) {
    if (!capsulePosMeters) return;
    const o = this.authoredOffsets.root;
    this.root.position.set(
      capsulePosMeters.x + o.x,
      capsulePosMeters.y + o.y,
      capsulePosMeters.z + o.z,
    );
  }

  /**
   * Local offsets authored on the pawn hierarchy for the controller-driven sockets
   * (root / boom / camera), meters. Controllers add them to their computed poses.
   */
  setAuthoredOffsets({ root = null, boom = null, camera = null } = {}) {
    const put = (target, v) => {
      target.x = Number(v?.x) || 0;
      target.y = Number(v?.y) || 0;
      target.z = Number(v?.z) || 0;
    };
    put(this.authoredOffsets.root, root);
    put(this.authoredOffsets.boom, boom);
    put(this.authoredOffsets.camera, camera);
  }

  /**
   * Place boom relative to pawn root (editor units → meters).
   * Local: -Z back, +Y up, +X right (shoulder).
   */
  setBoomLocalEditorUnits({
    length = 350,
    height = 120,
    shoulder = 0,
  } = {}) {
    this.slots.boom.position.set(
      toMeters(shoulder),
      toMeters(height),
      toMeters(length),
    );
  }

  /**
   * First-person: camera at eye; boom at origin.
   * Eye height is measured from the feet; the root sits at the capsule's mid-height, so the
   * eye is `eyeHeight − capsuleHeight/2` above the root (equals eyeHeight/2 for a capsule
   * as tall as the eye height, the default).
   */
  setFirstPersonEye(eyeHeightEditorUnits, capsuleHeightEditorUnits = eyeHeightEditorUnits) {
    const { boom, camera } = this.authoredOffsets;
    this.slots.boom.position.set(boom.x, boom.y, boom.z);
    const eyeAboveRoot = toMeters(eyeHeightEditorUnits - capsuleHeightEditorUnits * 0.5);
    this.camera.position.set(camera.x, eyeAboveRoot + camera.y, camera.z);
    this.camera.rotation.set(0, 0, 0);
  }

  /** Third-person: camera at boom origin looking toward pawn (negative local Z after boom offset). */
  setThirdPersonCameraAtBoom() {
    const c = this.authoredOffsets.camera;
    this.camera.position.set(c.x, c.y, c.z);
    this.camera.rotation.set(0, 0, 0);
  }

  setPerspectiveFov(fov) {
    this._useOrtho = false;
    if (!(this.camera instanceof THREE.PerspectiveCamera)) {
      const aspect = this.camera.aspect || 1;
      const cam = new THREE.PerspectiveCamera(fov, aspect, 0.05, 5000);
      cam.name = 'PlayerPawn.camera';
      cam.rotation.order = 'YXZ';
      this.slots.boom.remove(this.camera);
      this.camera = cam;
      this.slots.boom.add(cam);
    } else {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  setOrthographic(halfHeightMeters, aspect) {
    this._useOrtho = true;
    const a = Math.max(0.01, aspect || 1);
    const h = Math.max(0.1, halfHeightMeters);
    const w = h * a;
    if (!(this.camera instanceof THREE.OrthographicCamera)) {
      const cam = new THREE.OrthographicCamera(-w, w, h, -h, 0.05, 5000);
      cam.name = 'PlayerPawn.camera';
      cam.rotation.order = 'YXZ';
      this.slots.boom.remove(this.camera);
      this.camera = cam;
      this.slots.boom.add(cam);
    } else {
      this.camera.left = -w;
      this.camera.right = w;
      this.camera.top = h;
      this.camera.bottom = -h;
      this.camera.updateProjectionMatrix();
    }
  }

  setAspect(aspect) {
    const a = Math.max(0.01, aspect || 1);
    if (this.camera.isPerspectiveCamera) {
      this.camera.aspect = a;
      this.camera.updateProjectionMatrix();
    } else if (this.camera.isOrthographicCamera) {
      const h = this.camera.top;
      const w = h * a;
      this.camera.left = -w;
      this.camera.right = w;
      this.camera.updateProjectionMatrix();
    }
  }

  dispose() {
    this.scene?.remove(this.root);
    // Shared (cached GLB) geometry must survive Stop; everything else is disposed.
    disposeObjectTree(this.root);
    this._characterMesh = null;
    this.scene = null;
  }
}
